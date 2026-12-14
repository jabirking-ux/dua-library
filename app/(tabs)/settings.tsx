import React, { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { BackupRepository } from '@/features/backup/services/zipBackupService';
import { useDuaStore } from '@/features/duas/store/useDuaStore';
import { SvgIcon } from '@/shared/components/SvgIcon';
import { ThemeMode, useTheme } from '@/shared/theme/ThemeProvider';
import { RADII, SPACING, TYPOGRAPHY } from '@/shared/theme/tokens';

const THEME_MODES: { value: ThemeMode; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export default function SettingsScreen() {
  const { colors, themeMode, setThemeMode } = useTheme();
  const { repository, refreshDuas } = useDuaStore();
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const backupService = useMemo(() => {
    if (!repository) return null;
    const backupRepo: BackupRepository = {
      getAllDuas: () => repository.listDuas({ limit: 10000, offset: 0 }),
      getAllCategories: () => repository.listCategories(),
      getAllTags: () => repository.listTags(),
      mergeBackupData: async (data) => {
        const existingCats = new Set(
          (await repository.listCategories()).map((c) => c.id),
        );
        for (const cat of data.categories) {
          if (!existingCats.has(cat.id)) {
            await repository.createCategory(cat.name);
          }
        }
        const existingTags = new Set(
          (await repository.listTags()).map((t) => t.id),
        );
        for (const tag of data.tags) {
          if (!existingTags.has(tag.id)) {
            await repository.createTag(tag.name);
          }
        }
        const existingDuas = new Set(
          (await repository.listDuas({ limit: 10000, offset: 0 })).map(
            (d) => d.id,
          ),
        );
        for (const dua of data.duas) {
          if (!existingDuas.has(dua.id)) {
            await repository.createDua({
              id: dua.id,
              title: dua.title,
              notes: dua.notes,
              categoryId: dua.category?.id ?? null,
              tagIds: dua.tags.map((t) => t.id),
              isFavorite: dua.isFavorite,
              duaSection: dua.duaSection,
              meaningSection: dua.meaningSection,
              benefitsSection: dua.benefitsSection,
              reference: dua.reference,
            });
          }
        }
      },
      replaceBackupData: async (data) => {
        const existingDuas = await repository.listDuas({
          limit: 10000,
          offset: 0,
        });
        for (const dua of existingDuas) {
          await repository.deleteDua(dua.id);
        }
        for (const cat of data.categories) {
          await repository.createCategory(cat.name);
        }
        for (const tag of data.tags) {
          await repository.createTag(tag.name);
        }
        for (const dua of data.duas) {
          await repository.createDua({
            id: dua.id,
            title: dua.title,
            notes: dua.notes,
            categoryId: dua.category?.id ?? null,
            tagIds: dua.tags.map((t) => t.id),
            isFavorite: dua.isFavorite,
            duaSection: dua.duaSection,
            meaningSection: dua.meaningSection,
            benefitsSection: dua.benefitsSection,
            reference: dua.reference,
          });
        }
      },
    };
    return backupRepo;
  }, [repository]);

  const getBackupService = async () => {
    if (!backupService) {
      throw new Error('Database is not initialized yet.');
    }
    const { createZipBackupService } = await import(
      '@/features/backup/services/zipBackupService'
    );
    return createZipBackupService({ repository: backupService });
  };

  const handleExportBackup = async () => {
    if (!backupService) {
      Alert.alert('Unavailable', 'Database is not initialized yet.');
      return;
    }
    setBusyAction('export');
    try {
      if (Platform.OS === 'web') {
        Alert.alert('Export', 'ZIP export is available on mobile.');
        return;
      }
      const FileSystem = await import('expo-file-system');
      const Sharing = await import('expo-sharing');
      const service = await getBackupService();
      const cacheDir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
      if (!cacheDir) {
        throw new Error('No writable directory available for backup.');
      }
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const destUri = `${cacheDir}dua-library-backup-${timestamp}.zip`;
      const result = await service.exportLibrary(destUri);

      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(result.destinationZipUri, {
          mimeType: 'application/zip',
          dialogTitle: 'Export Dua Library Backup',
        });
      } else {
        Alert.alert(
          'Backup Created',
          `Exported ${result.duaCount} Duas and ${result.imageCount} images to ${result.destinationZipUri}`,
        );
      }
    } catch (err) {
      Alert.alert(
        'Export Failed',
        err instanceof Error ? err.message : 'Could not export backup.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleRestoreBackup = async () => {
    if (!backupService) {
      Alert.alert('Unavailable', 'Database is not initialized yet.');
      return;
    }
    try {
      if (Platform.OS === 'web') {
        Alert.alert('Restore', 'ZIP restore is available on mobile.');
        return;
      }
      const DocumentPicker = await import('expo-document-picker');
      const picked = await DocumentPicker.getDocumentAsync({
        type: ['application/zip', 'application/x-zip-compressed', '*/*'],
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets[0]) return;

      const zipUri = picked.assets[0].uri;
      setBusyAction('inspect');
      const service = await getBackupService();
      const inspection = await service.inspectBackup(zipUri);
      setBusyAction(null);

      Alert.alert(
        'Restore Backup',
        `Found ${inspection.duaCount} Duas (${inspection.newDuaCount} new, ${inspection.duplicateCount} existing), ${inspection.categoryCount} categories, ${inspection.tagCount} tags, and ${inspection.imageCount} images.\n\nChoose how to restore:`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Merge',
            onPress: () => void executeRestore(zipUri, 'merge'),
          },
          {
            text: 'Replace All',
            style: 'destructive',
            onPress: () => void executeRestore(zipUri, 'replace'),
          },
        ],
      );
    } catch (err) {
      setBusyAction(null);
      Alert.alert(
        'Restore Failed',
        err instanceof Error ? err.message : 'Could not read backup file.',
      );
    }
  };

  const executeRestore = async (
    zipUri: string,
    mode: 'merge' | 'replace',
  ) => {
    if (!backupService) return;
    setBusyAction('restore');
    try {
      const service = await getBackupService();
      const result = await service.restoreBackup(zipUri, mode);
      await refreshDuas();
      Alert.alert(
        'Restore Complete',
        `Restored ${result.restoredDuaCount} Duas and ${result.restoredImageCount} images.`,
      );
    } catch (err) {
      Alert.alert(
        'Restore Failed',
        err instanceof Error ? err.message : 'Could not restore backup.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCleanupOrphanedImages = async () => {
    if (!repository) {
      Alert.alert('Unavailable', 'Database is not initialized yet.');
      return;
    }
    setBusyAction('cleanup');
    try {
      const allDuas = await repository.listDuas({ limit: 10000, offset: 0 });
      const referencedUris = new Set<string>();
      for (const dua of allDuas) {
        const images = [
          ...dua.duaSection.images,
          ...dua.meaningSection.images,
          ...dua.benefitsSection.images,
        ];
        for (const img of images) {
          if (img.originalUri) referencedUris.add(img.originalUri);
          if (img.thumbnailUri) referencedUris.add(img.thumbnailUri);
        }
      }
      let removedCount = 0;
      if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
        const { invoke } = await import('@tauri-apps/api/core');
        removedCount = await invoke<number>('cleanup_orphaned_images_cmd', {
          referencedUris: Array.from(referencedUris),
        });
      } else {
        const { imageStorageService } = await import(
          '@/core/storage/imageStorageService'
        );
        removedCount =
          await imageStorageService.cleanupOrphanedFiles(referencedUris);
      }
      Alert.alert(
        'Storage Cleaned',
        removedCount === 0
          ? 'No orphaned image files found.'
          : `Removed ${removedCount} orphaned image file${removedCount === 1 ? '' : 's'}.`,
      );
    } catch (err) {
      Alert.alert(
        'Cleanup Failed',
        err instanceof Error ? err.message : 'Could not clean up images.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.background }]}
      edges={['top']}
    >
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>
          Settings
        </Text>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
            APPEARANCE
          </Text>
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={styles.themeRow}>
              {THEME_MODES.map((mode) => {
                const active = themeMode === mode.value;
                return (
                  <Pressable
                    key={mode.value}
                    onPress={() => setThemeMode(mode.value)}
                    style={[
                      styles.themeOption,
                      {
                        backgroundColor: active
                          ? colors.accent
                          : colors.surfaceElevated,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.themeOptionText,
                        {
                          color: active ? '#FFFFFF' : colors.textPrimary,
                        },
                      ]}
                    >
                      {mode.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
            BACKUP & RESTORE
          </Text>
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Pressable
              onPress={() => void handleExportBackup()}
              disabled={busyAction !== null}
              style={({ pressed }) => [
                styles.actionRow,
                { opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <View style={styles.actionLeft}>
                <SvgIcon
                  name="backup/backup"
                  size={22}
                  color={colors.accent}
                />
                <View style={styles.actionTextGroup}>
                  <Text
                    style={[styles.actionTitle, { color: colors.textPrimary }]}
                  >
                    Export ZIP Backup
                  </Text>
                  <Text
                    style={[
                      styles.actionSubtitle,
                      { color: colors.textSecondary },
                    ]}
                  >
                    Save all Duas, categories, tags, and images
                  </Text>
                </View>
              </View>
              {busyAction === 'export' ? (
                <ActivityIndicator size="small" color={colors.accent} />
              ) : null}
            </Pressable>

            <View
              style={[styles.divider, { backgroundColor: colors.border }]}
            />

            <Pressable
              onPress={() => void handleRestoreBackup()}
              disabled={busyAction !== null}
              style={({ pressed }) => [
                styles.actionRow,
                { opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <View style={styles.actionLeft}>
                <SvgIcon
                  name="backup/restore"
                  size={22}
                  color={colors.accent}
                />
                <View style={styles.actionTextGroup}>
                  <Text
                    style={[styles.actionTitle, { color: colors.textPrimary }]}
                  >
                    Restore from ZIP Backup
                  </Text>
                  <Text
                    style={[
                      styles.actionSubtitle,
                      { color: colors.textSecondary },
                    ]}
                  >
                    Merge with existing library or replace all data
                  </Text>
                </View>
              </View>
              {busyAction === 'inspect' || busyAction === 'restore' ? (
                <ActivityIndicator size="small" color={colors.accent} />
              ) : null}
            </Pressable>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
            STORAGE
          </Text>
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Pressable
              onPress={() => void handleCleanupOrphanedImages()}
              disabled={busyAction !== null}
              style={({ pressed }) => [
                styles.actionRow,
                { opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <View style={styles.actionLeft}>
                <SvgIcon
                  name="actions/delete"
                  size={22}
                  color={colors.danger}
                />
                <View style={styles.actionTextGroup}>
                  <Text
                    style={[styles.actionTitle, { color: colors.textPrimary }]}
                  >
                    Clean Up Orphaned Images
                  </Text>
                  <Text
                    style={[
                      styles.actionSubtitle,
                      { color: colors.textSecondary },
                    ]}
                  >
                    Remove unreferenced image files from local storage
                  </Text>
                </View>
              </View>
              {busyAction === 'cleanup' ? (
                <ActivityIndicator size="small" color={colors.accent} />
              ) : null}
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    padding: SPACING.md,
    paddingBottom: SPACING.xxl,
  },
  title: {
    ...TYPOGRAPHY.largeTitle,
    marginBottom: SPACING.lg,
  },
  section: {
    marginBottom: SPACING.lg,
  },
  sectionTitle: {
    ...TYPOGRAPHY.caption,
    fontWeight: '600',
    marginBottom: SPACING.sm,
    marginLeft: SPACING.xs,
  },
  card: {
    borderRadius: RADII.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  themeRow: {
    flexDirection: 'row',
    padding: SPACING.sm,
    gap: SPACING.sm,
  },
  themeOption: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: RADII.md,
    alignItems: 'center',
  },
  themeOptionText: {
    ...TYPOGRAPHY.callout,
    fontWeight: '600',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: SPACING.md,
  },
  actionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    flex: 1,
  },
  actionTextGroup: {
    flex: 1,
    gap: 2,
  },
  actionTitle: {
    ...TYPOGRAPHY.headline,
    fontSize: 16,
  },
  actionSubtitle: {
    ...TYPOGRAPHY.caption,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: SPACING.md + 22 + SPACING.md,
  },
});
