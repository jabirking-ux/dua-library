import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { useDuaStore } from "@/features/duas/store/useDuaStore";
import { Dua } from "@/features/duas/types/dua";
import { DuaCard } from "@/shared/components/DuaCard";
import { EmptyState } from "@/shared/components/EmptyState";
import { useTheme } from "@/shared/theme/ThemeProvider";
import { SPACING, TYPOGRAPHY } from "@/shared/theme/tokens";

export default function FavoritesScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const repository = useDuaStore((state) => state.repository);
  const toggleFavorite = useDuaStore((state) => state.toggleFavorite);

  const [favorites, setFavorites] = useState<Dua[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const loadFavorites = useCallback(async () => {
    if (!repository) return;
    setIsLoading(true);
    try {
      const items = await repository.listDuas({
        favoritesOnly: true,
        sortOrder: "recentlyUpdated",
        limit: 100,
        offset: 0,
      });
      setFavorites(items);
    } finally {
      setIsLoading(false);
    }
  }, [repository]);

  useFocusEffect(
    useCallback(() => {
      void loadFavorites();
    }, [loadFavorites]),
  );

  const handleToggleFavorite = useCallback(
    async (id: string) => {
      await toggleFavorite(id);
      await loadFavorites();
    },
    [toggleFavorite, loadFavorites],
  );

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.background }]}
      edges={["top"]}
    >
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>
          Favorites
        </Text>
      </View>

      {isLoading && favorites.length === 0 ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      ) : (
        <FlatList
          data={favorites}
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
            favorites.length === 0 && styles.emptyListContent,
          ]}
          refreshing={isLoading}
          onRefresh={() => void loadFavorites()}
          ListEmptyComponent={
            <EmptyState
              icon="empty-states/empty-favorites"
              title="No Favorites Yet"
              description="Tap the heart icon on any Dua to keep it close at hand."
            />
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
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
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
