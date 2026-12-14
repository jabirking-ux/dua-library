import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useDuaStore } from '@/features/duas/store/useDuaStore';
import { SvgIcon } from '@/shared/components/SvgIcon';
import { useTheme } from '@/shared/theme/ThemeProvider';
import { RADII, SPACING, TYPOGRAPHY } from '@/shared/theme/tokens';

export default function CategoriesScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const {
    categories,
    tags,
    createCategory,
    renameCategory,
    deleteCategory,
    createTag,
    deleteTag,
  } = useDuaStore();

  const [newCategoryName, setNewCategoryName] = useState('');
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(
    null,
  );
  const [editingCategoryName, setEditingCategoryName] = useState('');
  const [newTagName, setNewTagName] = useState('');

  const handleCreateCategory = async () => {
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    try {
      await createCategory(trimmed);
      setNewCategoryName('');
    } catch (err) {
      Alert.alert(
        'Error',
        err instanceof Error ? err.message : 'Could not create category.',
      );
    }
  };

  const handleSaveRename = async (id: string) => {
    const trimmed = editingCategoryName.trim();
    if (!trimmed) return;
    try {
      await renameCategory(id, trimmed);
      setEditingCategoryId(null);
      setEditingCategoryName('');
    } catch (err) {
      Alert.alert(
        'Error',
        err instanceof Error ? err.message : 'Could not rename category.',
      );
    }
  };

  const handleDeleteCategory = (id: string, name: string) => {
    Alert.alert(
      'Delete Category',
      `Delete "${name}"? Duas in this category will remain in your library.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => void deleteCategory(id),
        },
      ],
    );
  };

  const handleCreateTag = async () => {
    const trimmed = newTagName.trim();
    if (!trimmed) return;
    try {
      await createTag(trimmed);
      setNewTagName('');
    } catch (err) {
      Alert.alert(
        'Error',
        err instanceof Error ? err.message : 'Could not create tag.',
      );
    }
  };

  const handleDeleteTag = (id: string, name: string) => {
    Alert.alert('Delete Tag', `Delete tag "${name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => void deleteTag(id),
      },
    ]);
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.background }]}
      edges={['top']}
    >
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={10}
          style={styles.backButton}
        >
          <SvgIcon name="actions/back" size={24} color={colors.textPrimary} />
        </Pressable>
        <Text style={[styles.title, { color: colors.textPrimary }]}>
          Categories & Tags
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
            CATEGORIES
          </Text>
          <View style={styles.addRow}>
            <TextInput
              value={newCategoryName}
              onChangeText={setNewCategoryName}
              placeholder="New category name"
              placeholderTextColor={colors.textTertiary}
              style={[
                styles.input,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                },
              ]}
              returnKeyType="done"
              onSubmitEditing={() => void handleCreateCategory()}
            />
            <Pressable
              onPress={() => void handleCreateCategory()}
              style={[styles.addButton, { backgroundColor: colors.accent }]}
            >
              <SvgIcon name="actions/add" size={20} color="#FFFFFF" />
            </Pressable>
          </View>

          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            {categories.length === 0 ? (
              <Text
                style={[styles.emptyText, { color: colors.textSecondary }]}
              >
                No categories yet.
              </Text>
            ) : (
              categories.map((cat, index) => {
                const isEditing = editingCategoryId === cat.id;
                return (
                  <View key={cat.id}>
                    {index > 0 ? (
                      <View
                        style={[
                          styles.divider,
                          { backgroundColor: colors.border },
                        ]}
                      />
                    ) : null}
                    <View style={styles.itemRow}>
                      {isEditing ? (
                        <TextInput
                          value={editingCategoryName}
                          onChangeText={setEditingCategoryName}
                          autoFocus
                          style={[
                            styles.inlineInput,
                            {
                              color: colors.textPrimary,
                              borderColor: colors.accent,
                            },
                          ]}
                          returnKeyType="done"
                          onSubmitEditing={() => void handleSaveRename(cat.id)}
                        />
                      ) : (
                        <Text
                          style={[
                            styles.itemName,
                            { color: colors.textPrimary },
                          ]}
                        >
                          {cat.name}
                        </Text>
                      )}

                      <View style={styles.itemActions}>
                        {isEditing ? (
                          <Pressable
                            onPress={() => void handleSaveRename(cat.id)}
                            hitSlop={8}
                          >
                            <Text
                              style={[
                                styles.saveText,
                                { color: colors.accent },
                              ]}
                            >
                              Save
                            </Text>
                          </Pressable>
                        ) : (
                          <Pressable
                            onPress={() => {
                              setEditingCategoryId(cat.id);
                              setEditingCategoryName(cat.name);
                            }}
                            hitSlop={8}
                          >
                            <SvgIcon
                              name="actions/edit"
                              size={18}
                              color={colors.textSecondary}
                            />
                          </Pressable>
                        )}
                        <Pressable
                          onPress={() =>
                            handleDeleteCategory(cat.id, cat.name)
                          }
                          hitSlop={8}
                        >
                          <SvgIcon
                            name="actions/delete"
                            size={18}
                            color={colors.danger}
                          />
                        </Pressable>
                      </View>
                    </View>
                  </View>
                );
              })
            )}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
            TAGS
          </Text>
          <View style={styles.addRow}>
            <TextInput
              value={newTagName}
              onChangeText={setNewTagName}
              placeholder="New tag name"
              placeholderTextColor={colors.textTertiary}
              style={[
                styles.input,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                },
              ]}
              returnKeyType="done"
              onSubmitEditing={() => void handleCreateTag()}
            />
            <Pressable
              onPress={() => void handleCreateTag()}
              style={[styles.addButton, { backgroundColor: colors.accent }]}
            >
              <SvgIcon name="actions/add" size={20} color="#FFFFFF" />
            </Pressable>
          </View>

          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            {tags.length === 0 ? (
              <Text
                style={[styles.emptyText, { color: colors.textSecondary }]}
              >
                No tags yet.
              </Text>
            ) : (
              tags.map((tag, index) => (
                <View key={tag.id}>
                  {index > 0 ? (
                    <View
                      style={[
                        styles.divider,
                        { backgroundColor: colors.border },
                      ]}
                    />
                  ) : null}
                  <View style={styles.itemRow}>
                    <Text
                      style={[styles.itemName, { color: colors.textPrimary }]}
                    >
                      {tag.name}
                    </Text>
                    <Pressable
                      onPress={() => handleDeleteTag(tag.id, tag.name)}
                      hitSlop={8}
                    >
                      <SvgIcon
                        name="actions/delete"
                        size={18}
                        color={colors.danger}
                      />
                    </Pressable>
                  </View>
                </View>
              ))
            )}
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  backButton: {
    padding: 4,
  },
  title: {
    ...TYPOGRAPHY.title,
  },
  scrollContent: {
    padding: SPACING.md,
    paddingBottom: SPACING.xxl,
  },
  section: {
    marginBottom: SPACING.xl,
  },
  sectionTitle: {
    ...TYPOGRAPHY.caption,
    fontWeight: '600',
    marginBottom: SPACING.sm,
    marginLeft: SPACING.xs,
  },
  addRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  input: {
    ...TYPOGRAPHY.body,
    flex: 1,
    height: 44,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  addButton: {
    width: 44,
    height: 44,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    borderRadius: RADII.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  emptyText: {
    ...TYPOGRAPHY.body,
    padding: SPACING.md,
    textAlign: 'center',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingVertical: 14,
    gap: SPACING.sm,
  },
  itemName: {
    ...TYPOGRAPHY.body,
    flex: 1,
  },
  inlineInput: {
    ...TYPOGRAPHY.body,
    flex: 1,
    borderBottomWidth: 1,
    paddingVertical: 2,
  },
  itemActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  saveText: {
    ...TYPOGRAPHY.callout,
    fontWeight: '600',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: SPACING.md,
  },
});
