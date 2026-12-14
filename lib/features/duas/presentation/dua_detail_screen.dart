import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../app/providers/app_providers.dart';
import '../../../app/theme/app_theme.dart';
import '../../../shared/widgets/empty_state_view.dart';
import '../domain/entities/dua.dart';
import '../domain/entities/dua_section.dart';
import 'full_screen_image_viewer.dart';

/// Dua Reader screen displaying metadata and the three core sections:
/// 1. The Dua (images ONLY)
/// 2. The Meaning (images + typed text)
/// 3. The Benefits (images + typed text)
class DuaDetailScreen extends ConsumerWidget {
  const DuaDetailScreen({
    super.key,
    required this.duaId,
  });

  final String duaId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final duaAsync = ref.watch(duaDetailProvider(duaId));

    return duaAsync.when(
      loading: () => Scaffold(
        appBar: AppBar(),
        body: const Center(child: CircularProgressIndicator()),
      ),
      error: (error, _) => Scaffold(
        appBar: AppBar(),
        body: ErrorStateView(
          message: error.toString(),
          onRetry: () => ref.invalidate(duaDetailProvider(duaId)),
        ),
      ),
      data: (dua) {
        if (dua == null) {
          return Scaffold(
            appBar: AppBar(),
            body: EmptyStateView(
              icon: Icons.menu_book_outlined,
              title: 'Dua not found',
              subtitle: 'This Dua may have been deleted.',
              actionLabel: 'Go Back',
              onAction: () => context.pop(),
            ),
          );
        }

        return _DuaDetailBody(dua: dua);
      },
    );
  }
}

class _DuaDetailBody extends ConsumerWidget {
  const _DuaDetailBody({required this.dua});

  final Dua dua;

  Future<void> _toggleFavorite(BuildContext context, WidgetRef ref) async {
    try {
      await ref.read(duaRepositoryProvider).toggleFavorite(dua.id);
      ref.invalidate(duaDetailProvider(dua.id));
      ref.invalidate(duaListProvider);
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Failed to update favorite: $e')),
        );
      }
    }
  }

  Future<void> _duplicateDua(BuildContext context, WidgetRef ref) async {
    try {
      final duplicated =
          await ref.read(duaRepositoryProvider).duplicateDua(dua.id);
      ref.invalidate(duaListProvider);
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Duplicated "${dua.title}"')),
        );
        context.pushReplacement('/duas/${duplicated.id}');
      }
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Failed to duplicate Dua: $e')),
        );
      }
    }
  }

  Future<void> _confirmDelete(BuildContext context, WidgetRef ref) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Delete Dua'),
        content: Text(
          'Are you sure you want to delete "${dua.title}"? This cannot be undone.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: Theme.of(dialogContext).colorScheme.error,
              foregroundColor: Theme.of(dialogContext).colorScheme.onError,
            ),
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: const Text('Delete'),
          ),
        ],
      ),
    );

    if (confirmed != true || !context.mounted) return;

    try {
      await ref.read(duaRepositoryProvider).deleteDua(dua.id);
      ref.invalidate(duaListProvider);
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Deleted "${dua.title}"')),
        );
        context.pop();
      }
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Failed to delete Dua: $e')),
        );
      }
    }
  }

  void _openViewer(
    BuildContext context,
    List<DuaImage> images,
    int initialIndex,
    String sectionTitle,
  ) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => FullScreenImageViewer(
          images: images,
          initialIndex: initialIndex,
          title: '${dua.title} — $sectionTitle',
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final theme = Theme.of(context);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Dua Reader'),
        actions: [
          IconButton(
            tooltip: dua.isFavorite ? 'Remove from favorites' : 'Add to favorites',
            icon: Icon(
              dua.isFavorite
                  ? Icons.favorite_rounded
                  : Icons.favorite_border_rounded,
              color: dua.isFavorite ? theme.colorScheme.error : null,
            ),
            onPressed: () => _toggleFavorite(context, ref),
          ),
          IconButton(
            tooltip: 'Edit Dua',
            icon: const Icon(Icons.edit_outlined),
            onPressed: () => context.push('/duas/${dua.id}/edit'),
          ),
          PopupMenuButton<String>(
            onSelected: (value) {
              if (value == 'duplicate') {
                _duplicateDua(context, ref);
              } else if (value == 'delete') {
                _confirmDelete(context, ref);
              }
            },
            itemBuilder: (context) => [
              const PopupMenuItem(
                value: 'duplicate',
                child: ListTile(
                  leading: Icon(Icons.copy_outlined),
                  title: Text('Duplicate'),
                  contentPadding: EdgeInsets.zero,
                ),
              ),
              PopupMenuItem(
                value: 'delete',
                child: ListTile(
                  leading: Icon(
                    Icons.delete_outline_rounded,
                    color: theme.colorScheme.error,
                  ),
                  title: Text(
                    'Delete',
                    style: TextStyle(color: theme.colorScheme.error),
                  ),
                  contentPadding: EdgeInsets.zero,
                ),
              ),
            ],
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(AppSpacing.md),
        children: [
          // Title & Metadata Header
          Text(
            dua.title,
            style: theme.textTheme.headlineSmall?.copyWith(
              fontWeight: FontWeight.w700,
              letterSpacing: -0.3,
            ),
          ),
          if (dua.notes != null && dua.notes!.trim().isNotEmpty) ...[
            const SizedBox(height: AppSpacing.xs),
            Text(
              dua.notes!,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: theme.colorScheme.onSurfaceVariant,
              ),
            ),
          ],
          if (dua.category != null || dua.tags.isNotEmpty) ...[
            const SizedBox(height: AppSpacing.sm),
            Wrap(
              spacing: AppSpacing.xs,
              runSpacing: AppSpacing.xs,
              children: [
                if (dua.category != null)
                  Chip(
                    avatar: const Icon(Icons.folder_outlined, size: 16),
                    label: Text(dua.category!.name),
                    visualDensity: VisualDensity.compact,
                  ),
                ...dua.tags.map(
                  (tag) => Chip(
                    avatar: const Icon(Icons.label_outline_rounded, size: 16),
                    label: Text(tag.name),
                    visualDensity: VisualDensity.compact,
                  ),
                ),
              ],
            ),
          ],
          const SizedBox(height: AppSpacing.lg),

          // Section 1: The Dua (Images ONLY — never typed text)
          _SectionCard(
            title: 'The Dua',
            icon: Icons.image_outlined,
            child: dua.duaSection.images.isEmpty
                ? const _EmptySectionNotice(message: 'No Dua images added yet.')
                : _ImageGalleryStrip(
                    images: dua.duaSection.images,
                    onTapImage: (index) => _openViewer(
                      context,
                      dua.duaSection.images,
                      index,
                      'The Dua',
                    ),
                  ),
          ),
          const SizedBox(height: AppSpacing.md),

          // Section 2: The Meaning (Images + typed text simultaneously)
          _SectionCard(
            title: 'The Meaning',
            icon: Icons.translate_rounded,
            child: dua.meaningSection.isEmpty
                ? const _EmptySectionNotice(message: 'No meaning added yet.')
                : Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (dua.meaningSection.images.isNotEmpty) ...[
                        _ImageGalleryStrip(
                          images: dua.meaningSection.images,
                          onTapImage: (index) => _openViewer(
                            context,
                            dua.meaningSection.images,
                            index,
                            'The Meaning',
                          ),
                        ),
                        if (dua.meaningSection.text.trim().isNotEmpty)
                          const SizedBox(height: AppSpacing.md),
                      ],
                      if (dua.meaningSection.text.trim().isNotEmpty)
                        SelectableText(
                          dua.meaningSection.text,
                          style: theme.textTheme.bodyLarge?.copyWith(
                            height: 1.55,
                          ),
                        ),
                    ],
                  ),
          ),
          const SizedBox(height: AppSpacing.md),

          // Section 3: The Benefits (Images + typed text simultaneously)
          _SectionCard(
            title: 'The Benefits',
            icon: Icons.auto_awesome_outlined,
            child: dua.benefitsSection.isEmpty
                ? const _EmptySectionNotice(message: 'No benefits added yet.')
                : Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (dua.benefitsSection.images.isNotEmpty) ...[
                        _ImageGalleryStrip(
                          images: dua.benefitsSection.images,
                          onTapImage: (index) => _openViewer(
                            context,
                            dua.benefitsSection.images,
                            index,
                            'The Benefits',
                          ),
                        ),
                        if (dua.benefitsSection.text.trim().isNotEmpty)
                          const SizedBox(height: AppSpacing.md),
                      ],
                      if (dua.benefitsSection.text.trim().isNotEmpty)
                        SelectableText(
                          dua.benefitsSection.text,
                          style: theme.textTheme.bodyLarge?.copyWith(
                            height: 1.55,
                          ),
                        ),
                    ],
                  ),
          ),

          // Optional Reference Metadata Card
          if (dua.reference != null && !dua.reference!.isEmpty) ...[
            const SizedBox(height: AppSpacing.md),
            _ReferenceCard(reference: dua.reference!),
          ],
          const SizedBox(height: AppSpacing.xl),
        ],
      ),
    );
  }
}

class _SectionCard extends StatelessWidget {
  const _SectionCard({
    required this.title,
    required this.icon,
    required this.child,
  });

  final String title;
  final IconData icon;
  final Widget child;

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
                Icon(icon, size: 20, color: theme.colorScheme.primary),
                const SizedBox(width: AppSpacing.sm),
                Text(
                  title,
                  style: theme.textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.md),
            child,
          ],
        ),
      ),
    );
  }
}

class _EmptySectionNotice extends StatelessWidget {
  const _EmptySectionNotice({required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Text(
      message,
      style: theme.textTheme.bodyMedium?.copyWith(
        color: theme.colorScheme.onSurfaceVariant,
        fontStyle: FontStyle.italic,
      ),
    );
  }
}

class _ImageGalleryStrip extends StatelessWidget {
  const _ImageGalleryStrip({
    required this.images,
    required this.onTapImage,
  });

  final List<DuaImage> images;
  final ValueChanged<int> onTapImage;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return SizedBox(
      height: 180,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        itemCount: images.length,
        separatorBuilder: (_, __) => const SizedBox(width: AppSpacing.sm),
        itemBuilder: (context, index) {
          final image = images[index];
          final displayPath = image.thumbnailPath ?? image.originalPath;
          final file = File(displayPath);

          return GestureDetector(
            onTap: () => onTapImage(index),
            child: ClipRRect(
              borderRadius: BorderRadius.circular(AppRadii.sm),
              child: Container(
                width: 160,
                color: theme.colorScheme.surfaceContainerHighest,
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    if (file.existsSync())
                      Image.file(
                        file,
                        fit: BoxFit.cover,
                        errorBuilder: (_, __, ___) => const _BrokenThumb(),
                      )
                    else
                      const _BrokenThumb(),
                    Positioned(
                      right: 6,
                      bottom: 6,
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 6,
                          vertical: 2,
                        ),
                        decoration: BoxDecoration(
                          color: Colors.black.withValues(alpha: 0.6),
                          borderRadius: BorderRadius.circular(AppRadii.sm),
                        ),
                        child: Text(
                          '${index + 1}/${images.length}',
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 11,
                            fontWeight: FontWeight.w500,
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          );
        },
      ),
    );
  }
}

class _BrokenThumb extends StatelessWidget {
  const _BrokenThumb();

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Icon(
        Icons.broken_image_outlined,
        size: 32,
        color: Theme.of(context).colorScheme.onSurfaceVariant,
      ),
    );
  }
}

class _ReferenceCard extends StatelessWidget {
  const _ReferenceCard({required this.reference});

  final DuaReference reference;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final rows = <(String, String)>[
      if (reference.source != null && reference.source!.trim().isNotEmpty)
        ('Source', reference.source!.trim()),
      if (reference.reference != null && reference.reference!.trim().isNotEmpty)
        ('Reference', reference.reference!.trim()),
      if (reference.collection != null &&
          reference.collection!.trim().isNotEmpty)
        ('Collection', reference.collection!.trim()),
      if (reference.authenticityInfo != null &&
          reference.authenticityInfo!.trim().isNotEmpty)
        ('Authenticity', reference.authenticityInfo!.trim()),
    ];

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(
                  Icons.library_books_outlined,
                  size: 20,
                  color: theme.colorScheme.primary,
                ),
                const SizedBox(width: AppSpacing.sm),
                Text(
                  'Reference',
                  style: theme.textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.sm),
            ...rows.map(
              (row) => Padding(
                padding: const EdgeInsets.only(top: AppSpacing.xs),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    SizedBox(
                      width: 100,
                      child: Text(
                        row.$1,
                        style: theme.textTheme.bodySmall?.copyWith(
                          color: theme.colorScheme.onSurfaceVariant,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                    Expanded(
                      child: SelectableText(
                        row.$2,
                        style: theme.textTheme.bodyMedium,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
