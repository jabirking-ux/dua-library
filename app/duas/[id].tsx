import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Dua, DuaImage } from "@/features/duas/types/dua";
import { useDuaStore } from "@/features/duas/store/useDuaStore";
import { FullScreenImageModal } from "@/features/duas/components/FullScreenImageModal";
import { SvgIcon } from "@/shared/components/SvgIcon";
import { useTheme } from "@/shared/theme/ThemeProvider";
import { RADII, SPACING, TYPOGRAPHY } from "@/shared/theme/tokens";

export default function DuaReaderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();

  const getDuaById = useDuaStore((s) => s.getDuaById);
  const toggleFavorite = useDuaStore((s) => s.toggleFavorite);
  const duplicateDua = useDuaStore((s) => s.duplicateDua);
  const deleteDua = useDuaStore((s) => s.deleteDua);
  const duas = useDuaStore((s) => s.duas);

  const [dua, setDua] = useState<Dua | null>(null);
  const [loading, setLoading] = useState(true);
  const [viewerImages, setViewerImages] = useState<DuaImage[]>([]);
  const [viewerIndex, setViewerIndex] = useState(0);
  const [viewerVisible, setViewerVisible] = useState(false);

  const loadDua = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const result = await getDuaById(id);
      setDua(result);
    } finally {
      setLoading(false);
    }
  }, [id, getDuaById]);

  useEffect(() => {
    void loadDua();
  }, [loadDua, duas]);

  const openViewer = useCallback((images: DuaImage[], index: number) => {
    setViewerImages(images);
    setViewerIndex(index);
    setViewerVisible(true);
  }, []);

  const handleToggleFavorite = useCallback(async () => {
    if (!dua) return;
    await toggleFavorite(dua.id);
    setDua((prev) => (prev ? { ...prev, isFavorite: !prev.isFavorite } : prev));
  }, [dua, toggleFavorite]);

  const handleDuplicate = useCallback(async () => {
    if (!dua) return;
    try {
      const copy = await duplicateDua(dua.id);
      router.replace(`/duas/${copy.id}`);
    } catch (err) {
      Alert.alert(
        "Duplicate Failed",
        err instanceof Error ? err.message : "Could not duplicate Dua.",
      );
    }
  }, [dua, duplicateDua, router]);

  const handleDelete = useCallback(() => {
    if (!dua) return;
    Alert.alert(
      "Delete Dua",
      `Are you sure you want to delete "${dua.title}"? This action cannot be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await deleteDua(dua.id);
              router.back();
            } catch (err) {
              Alert.alert(
                "Delete Failed",
                err instanceof Error ? err.message : "Could not delete Dua.",
              );
            }
          },
        },
      ],
    );
  }, [dua, deleteDua, router]);

  if (loading && !dua) {
    return (
      <View
        style={[
          styles.centered,
          { backgroundColor: colors.background, paddingTop: insets.top },
        ]}
      >
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  if (!dua) {
    return (
      <View
        style={[
          styles.centered,
          { backgroundColor: colors.background, paddingTop: insets.top },
        ]}
      >
        <Text style={[TYPOGRAPHY.headline, { color: colors.textPrimary }]}>
          Dua not found
        </Text>
        <Pressable
          onPress={() => router.back()}
          style={[styles.backPill, { backgroundColor: colors.accentSoft }]}
        >
          <Text style={[TYPOGRAPHY.callout, { color: colors.accent }]}>
            Go Back
          </Text>
        </Pressable>
      </View>
    );
  }

  const hasReference =
    Boolean(dua.reference?.source) ||
    Boolean(dua.reference?.reference) ||
    Boolean(dua.reference?.collection) ||
    Boolean(dua.reference?.authenticityInfo);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.header,
          {
            paddingTop: Math.max(insets.top, SPACING.sm),
            backgroundColor: colors.surface,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <Pressable
          onPress={() => router.back()}
          style={styles.headerButton}
          accessibilityLabel="Back"
          hitSlop={8}
        >
          <SvgIcon name="actions/back" size={22} color={colors.textPrimary} />
        </Pressable>

        <View style={styles.headerActions}>
          <Pressable
            onPress={handleToggleFavorite}
            style={styles.headerButton}
            accessibilityLabel="Toggle favorite"
            hitSlop={8}
          >
            <SvgIcon
              name="navigation/favorites"
              size={22}
              color={dua.isFavorite ? colors.favorite : colors.textSecondary}
            />
          </Pressable>

          <Pressable
            onPress={handleDuplicate}
            style={styles.headerButton}
            accessibilityLabel="Duplicate Dua"
            hitSlop={8}
          >
            <SvgIcon
              name="actions/duplicate"
              size={20}
              color={colors.textSecondary}
            />
          </Pressable>

          <Pressable
            onPress={() => router.push(`/duas/edit/${dua.id}`)}
            style={styles.headerButton}
            accessibilityLabel="Edit Dua"
            hitSlop={8}
          >
            <SvgIcon name="actions/edit" size={20} color={colors.accent} />
          </Pressable>

          <Pressable
            onPress={handleDelete}
            style={styles.headerButton}
            accessibilityLabel="Delete Dua"
            hitSlop={8}
          >
            <SvgIcon name="actions/delete" size={20} color={colors.danger} />
          </Pressable>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, SPACING.xl) },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.titleBlock}>
          <Text style={[TYPOGRAPHY.largeTitle, { color: colors.textPrimary }]}>
            {dua.title}
          </Text>

          {(dua.category || dua.tags.length > 0) && (
            <View style={styles.metaRow}>
              {dua.category && (
                <View
                  style={[
                    styles.categoryBadge,
                    { backgroundColor: colors.accentSoft },
                  ]}
                >
                  <Text style={[TYPOGRAPHY.caption, { color: colors.accent }]}>
                    {dua.category.name}
                  </Text>
                </View>
              )}
              {dua.tags.map((tag) => (
                <View
                  key={tag.id}
                  style={[
                    styles.tagChip,
                    {
                      backgroundColor: colors.surfaceElevated,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      TYPOGRAPHY.caption,
                      { color: colors.textSecondary },
                    ]}
                  >
                    #{tag.name}
                  </Text>
                </View>
              ))}
            </View>
          )}

          {Boolean(dua.notes?.trim()) && (
            <Text
              selectable
              style={[
                TYPOGRAPHY.body,
                { color: colors.textSecondary, marginTop: SPACING.sm },
              ]}
            >
              {dua.notes}
            </Text>
          )}
        </View>

        {/* Section 1: The Dua — IMAGES ONLY */}
        <View
          style={[
            styles.sectionCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.sectionHeader}>
            <SvgIcon name="sections/dua" size={18} color={colors.accent} />
            <Text style={[TYPOGRAPHY.headline, { color: colors.textPrimary }]}>
              The Dua
            </Text>
          </View>

          {dua.duaSection.images.length === 0 ? (
            <Text style={[TYPOGRAPHY.body, { color: colors.textTertiary }]}>
              No Dua images attached.
            </Text>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.galleryRow}
            >
              {dua.duaSection.images.map((img, idx) => (
                <Pressable
                  key={img.id}
                  onPress={() => openViewer(dua.duaSection.images, idx)}
                  style={[styles.galleryItem, { borderColor: colors.border }]}
                >
                  <Image
                    source={{ uri: img.thumbnailUri ?? img.originalUri }}
                    style={styles.galleryImage}
                    resizeMode="cover"
                  />
                </Pressable>
              ))}
            </ScrollView>
          )}
        </View>

        {/* Section 2: The Meaning — Images + Selectable Text */}
        <View
          style={[
            styles.sectionCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.sectionHeader}>
            <SvgIcon name="sections/meaning" size={18} color={colors.accent} />
            <Text style={[TYPOGRAPHY.headline, { color: colors.textPrimary }]}>
              The Meaning
            </Text>
          </View>

          {dua.meaningSection.images.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.galleryRow}
            >
              {dua.meaningSection.images.map((img, idx) => (
                <Pressable
                  key={img.id}
                  onPress={() => openViewer(dua.meaningSection.images, idx)}
                  style={[styles.galleryItem, { borderColor: colors.border }]}
                >
                  <Image
                    source={{ uri: img.thumbnailUri ?? img.originalUri }}
                    style={styles.galleryImage}
                    resizeMode="cover"
                  />
                </Pressable>
              ))}
            </ScrollView>
          )}

          {Boolean(dua.meaningSection.text.trim()) ? (
            <Text
              selectable
              style={[
                TYPOGRAPHY.body,
                {
                  color: colors.textPrimary,
                  marginTop:
                    dua.meaningSection.images.length > 0 ? SPACING.md : 0,
                },
              ]}
            >
              {dua.meaningSection.text}
            </Text>
          ) : dua.meaningSection.images.length === 0 ? (
            <Text style={[TYPOGRAPHY.body, { color: colors.textTertiary }]}>
              No meaning added yet.
            </Text>
          ) : null}
        </View>

        {/* Section 3: The Benefits — Images + Selectable Text */}
        <View
          style={[
            styles.sectionCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.sectionHeader}>
            <SvgIcon name="sections/benefits" size={18} color={colors.accent} />
            <Text style={[TYPOGRAPHY.headline, { color: colors.textPrimary }]}>
              The Benefits
            </Text>
          </View>

          {dua.benefitsSection.images.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.galleryRow}
            >
              {dua.benefitsSection.images.map((img, idx) => (
                <Pressable
                  key={img.id}
                  onPress={() => openViewer(dua.benefitsSection.images, idx)}
                  style={[styles.galleryItem, { borderColor: colors.border }]}
                >
                  <Image
                    source={{ uri: img.thumbnailUri ?? img.originalUri }}
                    style={styles.galleryImage}
                    resizeMode="cover"
                  />
                </Pressable>
              ))}
            </ScrollView>
          )}

          {Boolean(dua.benefitsSection.text.trim()) ? (
            <Text
              selectable
              style={[
                TYPOGRAPHY.body,
                {
                  color: colors.textPrimary,
                  marginTop:
                    dua.benefitsSection.images.length > 0 ? SPACING.md : 0,
                },
              ]}
            >
              {dua.benefitsSection.text}
            </Text>
          ) : dua.benefitsSection.images.length === 0 ? (
            <Text style={[TYPOGRAPHY.body, { color: colors.textTertiary }]}>
              No benefits added yet.
            </Text>
          ) : null}
        </View>

        {/* Optional Reference Metadata Card */}
        {hasReference && (
          <View
            style={[
              styles.sectionCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={styles.sectionHeader}>
              <SvgIcon
                name="sections/meaning"
                size={18}
                color={colors.accent}
              />
              <Text
                style={[TYPOGRAPHY.headline, { color: colors.textPrimary }]}
              >
                Reference
              </Text>
            </View>

            {Boolean(dua.reference?.source) && (
              <ReferenceRow
                label="Source"
                value={dua.reference!.source!}
                textColor={colors.textPrimary}
                labelColor={colors.textSecondary}
              />
            )}
            {Boolean(dua.reference?.collection) && (
              <ReferenceRow
                label="Collection"
                value={dua.reference!.collection!}
                textColor={colors.textPrimary}
                labelColor={colors.textSecondary}
              />
            )}
            {Boolean(dua.reference?.reference) && (
              <ReferenceRow
                label="Reference"
                value={dua.reference!.reference!}
                textColor={colors.textPrimary}
                labelColor={colors.textSecondary}
              />
            )}
            {Boolean(dua.reference?.authenticityInfo) && (
              <ReferenceRow
                label="Authenticity"
                value={dua.reference!.authenticityInfo!}
                textColor={colors.textPrimary}
                labelColor={colors.textSecondary}
              />
            )}
          </View>
        )}
      </ScrollView>

      <FullScreenImageModal
        visible={viewerVisible}
        images={viewerImages}
        initialIndex={viewerIndex}
        onClose={() => setViewerVisible(false)}
      />
    </View>
  );
}

function ReferenceRow({
  label,
  value,
  textColor,
  labelColor,
}: {
  label: string;
  value: string;
  textColor: string;
  labelColor: string;
}) {
  return (
    <View style={styles.refRow}>
      <Text style={[TYPOGRAPHY.caption, { color: labelColor }]}>{label}</Text>
      <Text selectable style={[TYPOGRAPHY.body, { color: textColor }]}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: SPACING.md,
  },
  backPill: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.full,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: RADII.full,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.xs,
  },
  scrollContent: {
    padding: SPACING.md,
    gap: SPACING.md,
  },
  titleBlock: {
    gap: SPACING.xs,
  },
  metaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: SPACING.xs,
    marginTop: SPACING.xs,
  },
  categoryBadge: {
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: SPACING.xs,
    borderRadius: RADII.full,
  },
  tagChip: {
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: SPACING.xs,
    borderRadius: RADII.full,
    borderWidth: 1,
  },
  sectionCard: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
  },
  galleryRow: {
    gap: SPACING.sm,
    paddingVertical: SPACING.xs,
  },
  galleryItem: {
    width: 180,
    height: 180,
    borderRadius: RADII.md,
    overflow: "hidden",
    borderWidth: 1,
  },
  galleryImage: {
    width: "100%",
    height: "100%",
  },
  refRow: {
    gap: 2,
    marginTop: SPACING.xs,
  },
});
