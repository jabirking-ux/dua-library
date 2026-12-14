import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useDuaStore } from "@/features/duas/store/useDuaStore";
import { Dua } from "@/features/duas/types/dua";
import { DuaCard } from "@/shared/components/DuaCard";
import { EmptyState } from "@/shared/components/EmptyState";
import { SvgIcon } from "@/shared/components/SvgIcon";
import { useTheme } from "@/shared/theme/ThemeProvider";
import { RADII, SPACING, TYPOGRAPHY } from "@/shared/theme/tokens";

export default function SearchScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const repository = useDuaStore((state) => state.repository);
  const toggleFavorite = useDuaStore((state) => state.toggleFavorite);

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Dua[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const runSearch = useCallback(
    async (searchText: string) => {
      if (!repository) return;
      const trimmed = searchText.trim();
      if (!trimmed) {
        setResults([]);
        return;
      }
      setIsSearching(true);
      try {
        const found = await repository.listDuas({
          searchQuery: trimmed,
          sortOrder: "recentlyUpdated",
          limit: 50,
          offset: 0,
        });
        setResults(found);
      } finally {
        setIsSearching(false);
      }
    },
    [repository],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void runSearch(query);
    }, 200);
    return () => clearTimeout(timer);
  }, [query, runSearch]);

  const handleToggleFavorite = useCallback(
    async (id: string) => {
      await toggleFavorite(id);
      await runSearch(query);
    },
    [toggleFavorite, runSearch, query],
  );

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.background }]}
      edges={["top"]}
    >
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>
          Search
        </Text>
      </View>

      <View style={styles.searchBoxWrapper}>
        <View
          style={[
            styles.searchBox,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
        >
          <SvgIcon
            name="navigation/search"
            size={18}
            color={colors.textTertiary}
          />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search titles, meanings, benefits, notes..."
            placeholderTextColor={colors.textTertiary}
            style={[styles.input, { color: colors.textPrimary }]}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
          />
          {query.length > 0 ? (
            <Pressable onPress={() => setQuery("")} hitSlop={8}>
              <Text style={[styles.clearText, { color: colors.accent }]}>
                Clear
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {isSearching ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="small" color={colors.accent} />
        </View>
      ) : (
        <FlatList
          data={results}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <DuaCard
              dua={item}
              onPress={() => router.push(`/duas/${item.id}`)}
              onToggleFavorite={() => void handleToggleFavorite(item.id)}
            />
          )}
          contentContainerStyle={[
            styles.listContent,
            results.length === 0 && styles.emptyListContent,
          ]}
          ListEmptyComponent={
            query.trim().length > 0 ? (
              <EmptyState
                icon="empty-states/empty-search"
                title="No Matching Duas"
                description={`No Duas matched "${query.trim()}". Try another keyword.`}
              />
            ) : (
              <EmptyState
                icon="empty-states/empty-search"
                title="Search Your Library"
                description="Find Duas by title, meaning, benefits, notes, or references."
              />
            )
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  header: {
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.sm,
  },
  title: {
    ...TYPOGRAPHY.largeTitle,
  },
  searchBoxWrapper: {
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.sm,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    height: 44,
    borderRadius: RADII.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  input: {
    ...TYPOGRAPHY.body,
    flex: 1,
    paddingVertical: 0,
  },
  clearText: {
    ...TYPOGRAPHY.caption,
    fontWeight: "600",
  },
  loadingContainer: {
    paddingTop: SPACING.xl,
    alignItems: "center",
  },
  listContent: {
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.xs,
    paddingBottom: SPACING.xl,
  },
  emptyListContent: {
    flexGrow: 1,
  },
});
