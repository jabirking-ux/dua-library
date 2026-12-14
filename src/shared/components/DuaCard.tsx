import React from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Dua } from "@/features/duas/types/dua";
import { useTheme } from "@/shared/theme/ThemeProvider";
import { RADII, SPACING, TYPOGRAPHY } from "@/shared/theme/tokens";
import { SvgIcon } from "./SvgIcon";

export interface DuaCardProps {
  dua: Dua;
  onPress: () => void;
  onToggleFavorite: () => void;
}

export function DuaCard({ dua, onPress, onToggleFavorite }: DuaCardProps) {
  const { colors } = useTheme();

  const totalImages =
    dua.duaSection.images.length +
    dua.meaningSection.images.length +
    dua.benefitsSection.images.length;

  const firstImage =
    dua.duaSection.images[0] ??
    dua.meaningSection.images[0] ??
    dua.benefitsSection.images[0];
  const thumbnailUri = firstImage
    ? (firstImage.thumbnailUri ?? firstImage.originalUri)
    : null;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          opacity: pressed ? 0.92 : 1,
        },
      ]}
    >
      <View style={styles.row}>
        {thumbnailUri ? (
          <Image
            source={{ uri: thumbnailUri }}
            style={[
              styles.thumbnail,
              { backgroundColor: colors.surfaceElevated },
            ]}
            resizeMode="cover"
          />
        ) : (
          <View
            style={[
              styles.thumbnailPlaceholder,
              { backgroundColor: colors.accentSoft },
            ]}
          >
            <SvgIcon name="sections/dua" size={26} color={colors.accent} />
          </View>
        )}

        <View style={styles.content}>
          <View style={styles.headerRow}>
            <Text
              numberOfLines={2}
              style={[styles.title, { color: colors.textPrimary }]}
            >
              {dua.title}
            </Text>
            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                onToggleFavorite();
              }}
              hitSlop={10}
              accessibilityLabel={
                dua.isFavorite ? "Remove from favorites" : "Add to favorites"
              }
              style={({ pressed }) => [
                styles.favoriteButton,
                { opacity: pressed ? 0.6 : 1 },
              ]}
            >
              <SvgIcon
                name="navigation/favorites"
                size={20}
                color={dua.isFavorite ? colors.favorite : colors.textTertiary}
                filled={dua.isFavorite}
              />
            </Pressable>
          </View>

          <View style={styles.metaRow}>
            {dua.category ? (
              <View
                style={[
                  styles.categoryPill,
                  { backgroundColor: colors.accentSoft },
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[styles.categoryText, { color: colors.accent }]}
                >
                  {dua.category.name}
                </Text>
              </View>
            ) : null}

            <Text style={[styles.imageCount, { color: colors.textSecondary }]}>
              {totalImages === 1 ? "1 image" : `${totalImages} images`}
            </Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: RADII.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: SPACING.md,
    marginBottom: SPACING.sm + 4,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
  },
  thumbnail: {
    width: 64,
    height: 64,
    borderRadius: RADII.md,
  },
  thumbnailPlaceholder: {
    width: 64,
    height: 64,
    borderRadius: RADII.md,
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    flex: 1,
    gap: SPACING.sm,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  title: {
    ...TYPOGRAPHY.headline,
    flex: 1,
  },
  favoriteButton: {
    padding: 2,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: SPACING.sm,
  },
  categoryPill: {
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: 3,
    borderRadius: RADII.full,
    maxWidth: 160,
  },
  categoryText: {
    ...TYPOGRAPHY.caption,
    fontWeight: "600",
  },
  imageCount: {
    ...TYPOGRAPHY.caption,
  },
});
