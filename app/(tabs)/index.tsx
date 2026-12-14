import React, { useCallback } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useDuaStore } from '@/features/duas/store/useDuaStore';
import { Dua, DuaSortOrder } from '@/features/duas/types/dua';
import { DuaCard } from '@/shared/components/DuaCard';
import { EmptyState } from '@/shared/components/EmptyState';
import { SvgIcon } from '@/shared/components/SvgIcon';
import { useTheme } from '@/shared/theme/ThemeProvider';
import { RADII, SPACING, TYPOGRAPHY } from '@/shared/theme/tokens';

const SORT_OPTIONS: { value: DuaSortOrder; label: string }[] = [
  { value: 'recentlyUpdated', label: 'Updated' },
  { value: 'recentlyAdded', label: 'Added' },
  { value: 'alphabetical', label: 'A–Z' },
];

export default function LibraryScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const {
    duas,
    categories,
    filter,
    isLoading,
    setFilter,
    toggleFavorite,
    refreshDuas,
  } = useDuaStore();

  const handleSelectCategory = useCallback(
    (categoryId?: string) => {
      void setFilter({ categoryId });
    },
    [setFilter],
  );

  const handleSelectSort = useCallback(
    (sortOrder: DuaSortOrder) => {
      void setFilter({ sortOrder });
    },
    [setFilter],
  );

  const renderItem = useCallback(
    ({ item }: { item: Dua }) => (
      <DuaCard
        dua={item}
        onPress={() => router.push(`/duas/${item.id}`)}
        onToggleFavorite={() => void toggleFavorite(item.id)}
      />
    ),
    [router, toggleFavorite],
  );

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.background }]}
      edges={['top']}
    >
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>
          Dua Library
        </Text>
        <Pressable
          onPress={() => router.push('/categories')}
          style={({ pressed }) => [
            styles.categoriesButton,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              opacity: pressed ? 0.75 : 1,
            },
          ]}
        >
          <SvgIcon name="actions/filter" size={16} color={colors.accent} />
          <Text style={[styles.categoriesButtonText, { color: colors.accent }]}>
            Categories
          </Text>
        </Pressable>
      </View>

      <View style={styles.controls}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          <Pressable
            onPress={() => handleSelectCategory(undefined)}
            style={[
              styles.chip,
              {
                backgroundColor: !filter.categoryId
                  ? colors.accent
                  : colors.surface,
                borderColor: !filter.categoryId ? colors.accent : colors.border,
              },
            ]}
          >
            <Text
              style={[
                styles.chipText,
                {
                  color: !filter.categoryId ? '#FFFFFF' : colors.textSecondary,
                },
              ]}
            >
              All
            </Text>
          </Pressable>

          {categories.map((cat) => {
            const active = filter.categoryId === cat.id;
            return (
              <Pressable
                key={cat.id}
                onPress={() => handleSelectCategory(cat.id)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.accent : colors.surface,
                    borderColor: active ? colors.accent : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? '#FFFFFF' : colors.textSecondary },
                  ]}
                >
                  {cat.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.sortRow}>
          {SORT_OPTIONS.map((option) => {
            const active =
              (filter.sortOrder ?? 'recentlyUpdated') === option.value;
            return (
              <Pressable
                key={option.value}
                onPress={() => handleSelectSort(option.value)}
                style={[
                  styles.sortPill,
                  {
                    backgroundColor: active
                      ? colors.accentSoft
                      : 'transparent',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.sortText,
                    {
                      color: active ? colors.accent : colors.textSecondary,
                      fontWeight: active ? '600' : '500',
                    },
                  ]}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {isLoading && duas.length === 0 ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      ) : (
        <FlatList
          data={duas}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={[
            styles.listContent,
            duas.length === 0 && styles.emptyListContent,
          ]}
          refreshing={isLoading}
          onRefresh={() => void refreshDuas()}
          ListEmptyComponent={
            <EmptyState
              icon="empty-states/empty-library"
              title="Your Library is Empty"
              description="Add your first Dua with images, meaning, and benefits to build your personal collection."
              actionLabel="Add Dua"
              onAction={() => router.push('/duas/new')}
            />
          }
        />
      )}

      <Pressable
        onPress={() => router.push('/duas/new')}
        accessibilityLabel="Add new Dua"
        style={({ pressed }) => [
          styles.fab,
          {
            backgroundColor: colors.accent,
            opacity: pressed ? 0.88 : 1,
          },
        ]}
      >
        <SvgIcon name="actions/add" size={26} color="#FFFFFF" />
      </Pressable>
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
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.sm,
  },
  title: {
    ...TYPOGRAPHY.largeTitle,
  },
  categoriesButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADII.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  categoriesButtonText: {
    ...TYPOGRAPHY.caption,
    fontWeight: '600',
  },
  controls: {
    gap: SPACING.sm,
    paddingBottom: SPACING.sm,
  },
  chipsRow: {
    paddingHorizontal: SPACING.md,
    gap: SPACING.sm,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADII.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipText: {
    ...TYPOGRAPHY.callout,
    fontSize: 13,
  },
  sortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    gap: SPACING.xs,
  },
  sortPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.full,
  },
  sortText: {
    ...TYPOGRAPHY.caption,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.xs,
    paddingBottom: 96,
  },
  emptyListContent: {
    flexGrow: 1,
  },
  fab: {
    position: 'absolute',
    right: SPACING.lg,
    bottom: SPACING.lg,
    width: 56,
    height: 56,
    borderRadius: RADII.full,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 5,
  },
});
