import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:uuid/uuid.dart';

import '../../../app/providers/app_providers.dart';
import '../../../app/theme/app_theme.dart';
import '../domain/entities/dua.dart';
import '../domain/entities/dua_section.dart';

/// Create & Edit Dua screen.
///
/// Enforces the three-section model:
/// 1. The Dua — images ONLY (no text field)
/// 2. The Meaning — images + multiline text
/// 3. The Benefits — images + multiline text
class DuaFormScreen extends ConsumerStatefulWidget {
  const DuaFormScreen({
    super.key,
    this.duaId,
  });

  final String? duaId;

  bool get isEditing => duaId != null;

  @override
  ConsumerState<DuaFormScreen> createState() => _DuaFormScreenState();
}

class _EditableImage {
  _EditableImage.existing(this.existing)
      : pendingPath = null,
        keyId = existing!.id;

  _EditableImage.pending(this.pendingPath, this.keyId) : existing = null;

  final DuaImage? existing;
  final String? pendingPath;
  final String keyId;

  String get displayPath =>
      existing?.thumbnailPath ?? existing?.originalPath ?? pendingPath!;
}

class _DuaFormScreenState extends ConsumerState<DuaFormScreen> {
  final _formKey = GlobalKey<FormState>();
  final _picker = ImagePicker();
  final _uuid = const Uuid();

  final _titleController = TextEditingController();
  final _notesController = TextEditingController();
  final _meaningTextController = TextEditingController();
  final _benefitsTextController = TextEditingController();
  final _sourceController = TextEditingController();
  final _referenceController = TextEditingController();
  final _collectionController = TextEditingController();
  final _authenticityController = TextEditingController();

  String? _selectedCategoryId;
  final Set<String> _selectedTagIds = <String>{};

  final List<_EditableImage> _duaImages = [];
  final List<_EditableImage> _meaningImages = [];
  final List<_EditableImage> _benefitsImages = [];
  final List<DuaImage> _removedExistingImages = [];

  Dua? _existingDua;
  bool _isLoading = false;
  bool _isSaving = false;

  @override
  void initState() {
    super.initState();
    if (widget.isEditing) {
      _loadExistingDua();
    }
  }

  Future<void> _loadExistingDua() async {
    setState(() => _isLoading = true);
    try {
      final dua =
          await ref.read(duaRepositoryProvider).getDuaById(widget.duaId!);
      if (dua != null && mounted) {
        _existingDua = dua;
        _titleController.text = dua.title;
        _notesController.text = dua.notes ?? '';
        _meaningTextController.text = dua.meaningSection.text;
        _benefitsTextController.text = dua.benefitsSection.text;
        _sourceController.text = dua.reference?.source ?? '';
        _referenceController.text = dua.reference?.reference ?? '';
        _collectionController.text = dua.reference?.collection ?? '';
        _authenticityController.text = dua.reference?.authenticityInfo ?? '';
        _selectedCategoryId = dua.category?.id;
        _selectedTagIds
          ..clear()
          ..addAll(dua.tags.map((t) => t.id));
        _duaImages
          ..clear()
          ..addAll(dua.duaSection.images.map(_EditableImage.existing));
        _meaningImages
          ..clear()
          ..addAll(dua.meaningSection.images.map(_EditableImage.existing));
        _benefitsImages
          ..clear()
          ..addAll(dua.benefitsSection.images.map(_EditableImage.existing));
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Failed to load Dua: $e')),
        );
      }
    } finally {
      if (mounted) {
        setState(() => _isLoading = false);
      }
    }
  }

  @override
  void dispose() {
    _titleController.dispose();
    _notesController.dispose();
    _meaningTextController.dispose();
    _benefitsTextController.dispose();
    _sourceController.dispose();
    _referenceController.dispose();
    _collectionController.dispose();
    _authenticityController.dispose();
    super.dispose();
  }

  Future<void> _pickImages(List<_EditableImage> targetList) async {
    try {
      final picked = await _picker.pickMultiImage();
      if (picked.isEmpty) return;
      setState(() {
        for (final file in picked) {
          targetList.add(_EditableImage.pending(file.path, _uuid.v4()));
        }
      });
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Failed to pick images: $e')),
        );
      }
    }
  }

  void _removeImage(List<_EditableImage> targetList, int index) {
    setState(() {
      final removed = targetList.removeAt(index);
      if (removed.existing != null) {
        _removedExistingImages.add(removed.existing!);
      }
    });
  }

  void _reorderImages(
    List<_EditableImage> targetList,
    int oldIndex,
    int newIndex,
  ) {
    setState(() {
      if (newIndex > oldIndex) {
        newIndex -= 1;
      }
      final item = targetList.removeAt(oldIndex);
      targetList.insert(newIndex, item);
    });
  }

  Future<List<DuaImage>> _persistSectionImages({
    required List<_EditableImage> items,
    required String duaId,
    required DuaSectionType section,
  }) async {
    final imageStorage = ref.read(imageStorageServiceProvider);
    final result = <DuaImage>[];

    for (var i = 0; i < items.length; i++) {
      final item = items[i];
      if (item.existing != null) {
        result.add(item.existing!.copyWith(displayOrder: i));
      } else if (item.pendingPath != null) {
        final imported = await imageStorage.importImage(
          sourceFilePath: item.pendingPath!,
          duaId: duaId,
          section: section,
          displayOrder: i,
        );
        result.add(imported);
      }
    }
    return result;
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    if (_isSaving) return;

    setState(() => _isSaving = true);
    try {
      final repo = ref.read(duaRepositoryProvider);
      final imageStorage = ref.read(imageStorageServiceProvider);
      final now = DateTime.now();
      final duaId = _existingDua?.id ?? _uuid.v4();

      final categories = await ref.read(categoriesProvider.future);
      final tags = await ref.read(tagsProvider.future);

      Category? selectedCategory;
      if (_selectedCategoryId != null) {
        for (final c in categories) {
          if (c.id == _selectedCategoryId) {
            selectedCategory = c;
            break;
          }
        }
      }

      final selectedTags =
          tags.where((t) => _selectedTagIds.contains(t.id)).toList();

      final duaImages = await _persistSectionImages(
        items: _duaImages,
        duaId: duaId,
        section: DuaSectionType.dua,
      );
      final meaningImages = await _persistSectionImages(
        items: _meaningImages,
        duaId: duaId,
        section: DuaSectionType.meaning,
      );
      final benefitsImages = await _persistSectionImages(
        items: _benefitsImages,
        duaId: duaId,
        section: DuaSectionType.benefits,
      );

      final reference = DuaReference(
        source: _nullIfEmpty(_sourceController.text),
        reference: _nullIfEmpty(_referenceController.text),
        collection: _nullIfEmpty(_collectionController.text),
        authenticityInfo: _nullIfEmpty(_authenticityController.text),
      );

      final dua = Dua(
        id: duaId,
        title: _titleController.text.trim(),
        notes: _nullIfEmpty(_notesController.text),
        category: selectedCategory,
        tags: selectedTags,
        isFavorite: _existingDua?.isFavorite ?? false,
        duaSection: DuaImageSection(images: duaImages),
        meaningSection: DuaMixedSection(
          text: _meaningTextController.text,
          images: meaningImages,
        ),
        benefitsSection: DuaMixedSection(
          text: _benefitsTextController.text,
          images: benefitsImages,
        ),
        reference: reference.isEmpty ? null : reference,
        createdAt: _existingDua?.createdAt ?? now,
        updatedAt: now,
      );

      if (widget.isEditing) {
        await repo.updateDua(dua);
      } else {
        await repo.createDua(dua);
      }

      for (final removed in _removedExistingImages) {
        await imageStorage.deleteStoredImage(removed);
      }

      ref.invalidate(duaListProvider);
      if (widget.isEditing) {
        ref.invalidate(duaDetailProvider(duaId));
      }

      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(widget.isEditing ? 'Dua updated' : 'Dua created'),
          ),
        );
        context.pop();
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Failed to save Dua: $e')),
        );
      }
    } finally {
      if (mounted) {
        setState(() => _isSaving = false);
      }
    }
  }

  String? _nullIfEmpty(String value) {
    final trimmed = value.trim();
    return trimmed.isEmpty ? null : trimmed;
  }

  @override
  Widget build(BuildContext context) {
    final categoriesAsync = ref.watch(categoriesProvider);
    final tagsAsync = ref.watch(tagsProvider);

    return Scaffold(
      appBar: AppBar(
        title: Text(widget.isEditing ? 'Edit Dua' : 'New Dua'),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: AppSpacing.sm),
            child: FilledButton(
              onPressed: (_isLoading || _isSaving) ? null : _save,
              child: _isSaving
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Text('Save'),
            ),
          ),
        ],
      ),
      body: _isLoading
          ? const Center(child: CircularProgressIndicator())
          : Form(
              key: _formKey,
              child: ListView(
                padding: const EdgeInsets.all(AppSpacing.md),
                children: [
                  TextFormField(
                    controller: _titleController,
                    decoration: const InputDecoration(
                      labelText: 'Title *',
                      hintText: 'e.g., Morning Remembrance',
                    ),
                    textInputAction: TextInputAction.next,
                    validator: (value) {
                      if (value == null || value.trim().isEmpty) {
                        return 'Please enter a title';
                      }
                      return null;
                    },
                  ),
                  const SizedBox(height: AppSpacing.md),
                  TextFormField(
                    controller: _notesController,
                    decoration: const InputDecoration(
                      labelText: 'Notes (optional)',
                      hintText: 'Personal context or occasion',
                    ),
                    maxLines: 2,
                  ),
                  const SizedBox(height: AppSpacing.md),

                  // Category selector
                  categoriesAsync.when(
                    loading: () => const LinearProgressIndicator(),
                    error: (e, _) => Text('Failed to load categories: $e'),
                    data: (categories) => DropdownButtonFormField<String?>(
                      value: _selectedCategoryId,
                      decoration: const InputDecoration(
                        labelText: 'Category',
                      ),
                      items: [
                        const DropdownMenuItem<String?>(
                          value: null,
                          child: Text('None'),
                        ),
                        ...categories.map(
                          (c) => DropdownMenuItem<String?>(
                            value: c.id,
                            child: Text(c.name),
                          ),
                        ),
                      ],
                      onChanged: (value) {
                        setState(() => _selectedCategoryId = value);
                      },
                    ),
                  ),
                  const SizedBox(height: AppSpacing.md),

                  // Tag multi-selector
                  tagsAsync.when(
                    loading: () => const SizedBox.shrink(),
                    error: (e, _) => Text('Failed to load tags: $e'),
                    data: (tags) {
                      if (tags.isEmpty) return const SizedBox.shrink();
                      return Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Tags',
                            style: Theme.of(context).textTheme.titleSmall,
                          ),
                          const SizedBox(height: AppSpacing.xs),
                          Wrap(
                            spacing: AppSpacing.xs,
                            runSpacing: AppSpacing.xs,
                            children: tags.map((tag) {
                              final selected = _selectedTagIds.contains(tag.id);
                              return FilterChip(
                                label: Text(tag.name),
                                selected: selected,
                                onSelected: (value) {
                                  setState(() {
                                    if (value) {
                                      _selectedTagIds.add(tag.id);
                                    } else {
                                      _selectedTagIds.remove(tag.id);
                                    }
                                  });
                                },
                              );
                            }).toList(),
                          ),
                          const SizedBox(height: AppSpacing.md),
                        ],
                      );
                    },
                  ),

                  // Section 1: The Dua (Images ONLY — NO text field)
                  _ImageSectionEditor(
                    title: '1. The Dua (Images Only)',
                    subtitle: 'Upload images of the Dua. Reorder or remove as needed.',
                    images: _duaImages,
                    onPickImages: () => _pickImages(_duaImages),
                    onRemove: (i) => _removeImage(_duaImages, i),
                    onReorder: (oldIdx, newIdx) =>
                        _reorderImages(_duaImages, oldIdx, newIdx),
                  ),
                  const SizedBox(height: AppSpacing.md),

                  // Section 2: The Meaning (Images + typed text)
                  _ImageSectionEditor(
                    title: '2. The Meaning',
                    subtitle: 'Add meaning images and/or typed translation.',
                    images: _meaningImages,
                    onPickImages: () => _pickImages(_meaningImages),
                    onRemove: (i) => _removeImage(_meaningImages, i),
                    onReorder: (oldIdx, newIdx) =>
                        _reorderImages(_meaningImages, oldIdx, newIdx),
                    textController: _meaningTextController,
                    textLabel: 'Meaning Text',
                    textHint: 'Enter the translation or meaning...',
                  ),
                  const SizedBox(height: AppSpacing.md),

                  // Section 3: The Benefits (Images + typed text)
                  _ImageSectionEditor(
                    title: '3. The Benefits',
                    subtitle: 'Add benefits images and/or typed notes.',
                    images: _benefitsImages,
                    onPickImages: () => _pickImages(_benefitsImages),
                    onRemove: (i) => _removeImage(_benefitsImages, i),
                    onReorder: (oldIdx, newIdx) =>
                        _reorderImages(_benefitsImages, oldIdx, newIdx),
                    textController: _benefitsTextController,
                    textLabel: 'Benefits Text',
                    textHint: 'Enter virtues, rewards, or benefits...',
                  ),
                  const SizedBox(height: AppSpacing.md),

                  // Optional Reference Metadata
                  Card(
                    child: ExpansionTile(
                      title: const Text('Reference Metadata (Optional)'),
                      childrenPadding: const EdgeInsets.fromLTRB(
                        AppSpacing.md,
                        0,
                        AppSpacing.md,
                        AppSpacing.md,
                      ),
                      children: [
                        TextFormField(
                          controller: _sourceController,
                          decoration: const InputDecoration(
                            labelText: 'Source',
                            hintText: 'e.g., Sahih al-Bukhari',
                          ),
                        ),
                        const SizedBox(height: AppSpacing.sm),
                        TextFormField(
                          controller: _referenceController,
                          decoration: const InputDecoration(
                            labelText: 'Reference',
                            hintText: 'e.g., Hadith 6306',
                          ),
                        ),
                        const SizedBox(height: AppSpacing.sm),
                        TextFormField(
                          controller: _collectionController,
                          decoration: const InputDecoration(
                            labelText: 'Collection',
                            hintText: 'e.g., Hisn al-Muslim',
                          ),
                        ),
                        const SizedBox(height: AppSpacing.sm),
                        TextFormField(
                          controller: _authenticityController,
                          decoration: const InputDecoration(
                            labelText: 'Authenticity Info',
                            hintText: 'e.g., Sahih',
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xxl),
                ],
              ),
            ),
    );
  }
}

class _ImageSectionEditor extends StatelessWidget {
  const _ImageSectionEditor({
    required this.title,
    required this.subtitle,
    required this.images,
    required this.onPickImages,
    required this.onRemove,
    required this.onReorder,
    this.textController,
    this.textLabel,
    this.textHint,
  });

  final String title;
  final String subtitle;
  final List<_EditableImage> images;
  final VoidCallback onPickImages;
  final ValueChanged<int> onRemove;
  final void Function(int oldIndex, int newIndex) onReorder;
  final TextEditingController? textController;
  final String? textLabel;
  final String? textHint;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        title,
                        style: theme.textTheme.titleMedium?.copyWith(
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        subtitle,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ),
                ),
                FilledButton.tonalIcon(
                  onPressed: onPickImages,
                  icon: const Icon(Icons.add_photo_alternate_outlined, size: 18),
                  label: const Text('Add'),
                ),
              ],
            ),
            if (images.isNotEmpty) ...[
              const SizedBox(height: AppSpacing.sm),
              ReorderableListView.builder(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                itemCount: images.length,
                onReorder: onReorder,
                itemBuilder: (context, index) {
                  final item = images[index];
                  final file = File(item.displayPath);
                  return ListTile(
                    key: ValueKey(item.keyId),
                    contentPadding: EdgeInsets.zero,
                    leading: ClipRRect(
                      borderRadius: BorderRadius.circular(AppRadii.sm),
                      child: SizedBox(
                        width: 48,
                        height: 48,
                        child: file.existsSync()
                            ? Image.file(
                                file,
                                fit: BoxFit.cover,
                                errorBuilder: (_, __, ___) =>
                                    const Icon(Icons.broken_image_outlined),
                              )
                            : const Icon(Icons.broken_image_outlined),
                      ),
                    ),
                    title: Text('Image ${index + 1}'),
                    trailing: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        IconButton(
                          tooltip: 'Remove image',
                          icon: Icon(
                            Icons.delete_outline_rounded,
                            color: theme.colorScheme.error,
                          ),
                          onPressed: () => onRemove(index),
                        ),
                        const Icon(Icons.drag_handle_rounded),
                      ],
                    ),
                  );
                },
              ),
            ],
            if (textController != null) ...[
              const SizedBox(height: AppSpacing.md),
              TextFormField(
                controller: textController,
                decoration: InputDecoration(
                  labelText: textLabel,
                  hintText: textHint,
                  alignLabelWithHint: true,
                ),
                maxLines: 5,
                minLines: 3,
                keyboardType: TextInputType.multiline,
              ),
            ],
          ],
        ),
      ),
    );
  }
}
