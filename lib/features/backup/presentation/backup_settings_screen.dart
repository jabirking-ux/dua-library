import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../app/providers/app_providers.dart';
import '../../../app/theme/app_theme.dart';
import '../domain/backup_service.dart';

/// Backup, Restore, and Storage Maintenance screen.
class BackupSettingsScreen extends ConsumerStatefulWidget {
  const BackupSettingsScreen({super.key});

  @override
  ConsumerState<BackupSettingsScreen> createState() =>
      _BackupSettingsScreenState();
}

class _BackupSettingsScreenState extends ConsumerState<BackupSettingsScreen> {
  bool _isBusy = false;

  void _showSnackBar(String message, {bool isError = false}) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(message),
        backgroundColor: isError ? Theme.of(context).colorScheme.error : null,
      ),
    );
  }

  Future<void> _exportLibrary() async {
    final destinationPath = await FilePicker.platform.saveFile(
      dialogTitle: 'Export Dua Library Backup',
      fileName:
          'dua_library_backup_${DateTime.now().toIso8601String().split('T').first}.zip',
      type: FileType.custom,
      allowedExtensions: const ['zip'],
    );
    if (destinationPath == null) return;

    setState(() => _isBusy = true);
    try {
      final result = await ref
          .read(backupServiceProvider)
          .exportLibrary(destinationZipPath: destinationPath);
      _showSnackBar(result.message, isError: !result.success);
    } catch (e) {
      _showSnackBar('Export failed: $e', isError: true);
    } finally {
      if (mounted) setState(() => _isBusy = false);
    }
  }

  Future<void> _inspectAndRestore() async {
    final picked = await FilePicker.platform.pickFiles(
      dialogTitle: 'Select Dua Library Backup ZIP',
      type: FileType.custom,
      allowedExtensions: const ['zip'],
    );
    final zipPath = picked?.files.single.path;
    if (zipPath == null) return;

    setState(() => _isBusy = true);
    BackupPreview preview;
    try {
      preview = await ref
          .read(backupServiceProvider)
          .inspectBackup(zipPath: zipPath);
    } catch (e) {
      if (mounted) setState(() => _isBusy = false);
      _showSnackBar('Could not read backup: $e', isError: true);
      return;
    } finally {
      if (mounted) setState(() => _isBusy = false);
    }

    if (!mounted) return;
    final mode = await showDialog<RestoreMode>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Backup Preview'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (!preview.isCompatible)
              Padding(
                padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                child: Text(
                  preview.incompatibilityReason ??
                      'This backup format is not compatible.',
                  style: TextStyle(color: Theme.of(context).colorScheme.error),
                ),
              ),
            Text('Format version: ${preview.formatVersion}'),
            Text('Duas: ${preview.duaCount}'),
            Text('Categories: ${preview.categoryCount}'),
            Text('Tags: ${preview.tagCount}'),
            Text('Images: ${preview.imageCount}'),
            if (preview.duplicateDuaCount > 0)
              Text(
                'Duplicates already in library: ${preview.duplicateDuaCount}',
              ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Cancel'),
          ),
          if (preview.isCompatible) ...[
            FilledButton.tonal(
              onPressed: () => Navigator.pop(context, RestoreMode.merge),
              child: const Text('Merge'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(context, RestoreMode.replace),
              child: const Text('Replace'),
            ),
          ],
        ],
      ),
    );
    if (mode == null) return;

    setState(() => _isBusy = true);
    try {
      final result = await ref
          .read(backupServiceProvider)
          .restoreBackup(zipPath: zipPath, mode: mode);
      if (result.success) {
        ref.invalidate(duaListProvider);
        ref.invalidate(categoriesProvider);
        ref.invalidate(tagsProvider);
      }
      _showSnackBar(result.message, isError: !result.success);
    } catch (e) {
      _showSnackBar('Restore failed: $e', isError: true);
    } finally {
      if (mounted) setState(() => _isBusy = false);
    }
  }

  Future<void> _cleanupOrphanedImages() async {
    setState(() => _isBusy = true);
    try {
      final repo = ref.read(duaRepositoryProvider);
      final storage = ref.read(imageStorageServiceProvider);
      final referencedPaths = await repo.getAllReferencedImagePaths();
      final removedCount = await storage.cleanupOrphanedFiles(
        referencedPaths.toSet(),
      );
      _showSnackBar(
        removedCount == 0
            ? 'No orphaned image files found.'
            : 'Cleaned up $removedCount orphaned image ${removedCount == 1 ? 'file' : 'files'}.',
      );
    } catch (e) {
      _showSnackBar('Cleanup failed: $e', isError: true);
    } finally {
      if (mounted) setState(() => _isBusy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('Backup & Settings')),
      body: ListView(
        padding: const EdgeInsets.all(AppSpacing.md),
        children: [
          if (_isBusy) ...[
            const LinearProgressIndicator(),
            const SizedBox(height: AppSpacing.md),
          ],
          Text(
            'Library Backup',
            style: theme.textTheme.titleMedium?.copyWith(
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: AppSpacing.sm),
          Card(
            child: Column(
              children: [
                ListTile(
                  leading: const Icon(Icons.archive_outlined),
                  title: const Text('Export Library to ZIP'),
                  subtitle: const Text(
                    'Saves all Duas, metadata, and original images.',
                  ),
                  trailing: const Icon(Icons.chevron_right_rounded),
                  onTap: _isBusy ? null : _exportLibrary,
                ),
                const Divider(height: 1),
                ListTile(
                  leading: const Icon(Icons.unarchive_outlined),
                  title: const Text('Restore from ZIP Backup'),
                  subtitle: const Text(
                    'Inspect a backup archive and merge or replace.',
                  ),
                  trailing: const Icon(Icons.chevron_right_rounded),
                  onTap: _isBusy ? null : _inspectAndRestore,
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.xl),
          Text(
            'Storage Maintenance',
            style: theme.textTheme.titleMedium?.copyWith(
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: AppSpacing.sm),
          Card(
            child: ListTile(
              leading: const Icon(Icons.cleaning_services_outlined),
              title: const Text('Clean Up Orphaned Images'),
              subtitle: const Text(
                'Removes unreferenced image files from local storage.',
              ),
              trailing: const Icon(Icons.chevron_right_rounded),
              onTap: _isBusy ? null : _cleanupOrphanedImages,
            ),
          ),
        ],
      ),
    );
  }
}
