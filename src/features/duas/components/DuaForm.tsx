import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Crypto from 'expo-crypto';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Dua,
  DuaImage,
  DuaReference,
  DuaSectionType,
} from '@/features/duas/types/dua';
import { useDuaStore } from '@/features/duas/store/useDuaStore';
import { validateDuaInput } from '@/features/duas/validation/duaValidation';
import { imageStorageService } from '@/core/storage/imageStorageService';
import { SvgIcon } from '@/shared/components/SvgIcon';
import { useTheme } from '@/shared/theme/ThemeProvider';
import { RADII, SPACING, TYPOGRAPHY } from '@/shared/theme/tokens';

interface DuaFormProps {
  initialDua?: Dua;
  onSuccess?: (savedDua: Dua) => void;
}

interface DraftImage {
  localKey: string;
  uri: string;
  stored?: DuaImage;
}

function toDraftImages(images: DuaImage[]): DraftImage[] {
  return [...images]
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map((img) => ({
      localKey: img.id,
      uri: img.thumbnailUri ?? img.originalUri,
      stored: img,
    }));
}

export function DuaForm({ initialDua, onSuccess }: DuaFormProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();

  const categories = useDuaStore((s) => s.categories);
  const tags = useDuaStore((s) => s.tags);
  const createDua = useDuaStore((s) => s.createDua);
  const updateDua = useDuaStore((s) => s.updateDua);

  const isEditing = Boolean(initialDua);

  const [title, setTitle] = useState(initialDua?.title ?? '');
  const [notes, setNotes] = useState(initialDua?.notes ?? '');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | undefined>(
    initialDua?.category?.id,
  );
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>(
    initialDua?.tags.map((t) => t.id) ?? [],
  );

  // Section 1: The Dua (IMAGES ONLY — never text)
  const [duaImages, setDuaImages] = useState<DraftImage[]>(() =>
    toDraftImages(initialDua?.duaSection.images ?? []),
  );

  // Section 2: The Meaning (Images + Text)
  const [meaningText, setMeaningText] = useState(
    initialDua?.meaningSection.text ?? '',
  );
  const [meaningImages, setMeaningImages] = useState<DraftImage[]>(() =>
    toDraftImages(initialDua?.meaningSection.images ?? []),
  );

  // Section 3: The Benefits (Images + Text)
  const [benefitsText, setBenefitsText] = useState(
    initialDua?.benefitsSection.text ?? '',
  );
  const [benefitsImages, setBenefitsImages] = useState<DraftImage[]>(() =>
    toDraftImages(initialDua?.benefitsSection.images ?? []),
  );

  // Optional Reference Metadata
  const [refSource, setRefSource] = useState(initialDua?.reference?.source ?? '');
  const [refCollection, setRefCollection] = useState(
    initialDua?.reference?.collection ?? '',
  );
  const [refNumber, setRefNumber] = useState(
    initialDua?.reference?.reference ?? '',
  );
  const [refAuthenticity, setRefAuthenticity] = useState(
    initialDua?.reference?.authenticityInfo ?? '',
  );

  const [removedStoredImages, setRemovedStoredImages] = useState<DuaImage[]>([]);
  const [saving, setSaving] = useState(false);

  const toggleTag = useCallback((tagId: string) => {
    setSelectedTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId],
    );
  }, []);

  const pickImagesForSection = useCallback(async (section: DuaSectionType) => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        'Permission Required',
        'Please allow access to your photo library to attach images.',
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      quality: 1,
    });

    if (result.canceled || result.assets.length === 0) {
      return;
    }

    const picked: DraftImage[] = result.assets.map((asset) => ({
      localKey: `${Crypto.randomUUID()}-${asset.uri}`,
      uri: asset.uri,
    }));

    if (section === 'dua') {
      setDuaImages((prev) => [...prev, ...picked]);
    } else if (section === 'meaning') {
      setMeaningImages((prev) => [...prev, ...picked]);
    } else {
      setBenefitsImages((prev) => [...prev, ...picked]);
    }
  }, []);

  const moveImage = useCallback(
    (section: DuaSectionType, index: number, direction: -1 | 1) => {
      const setter =
        section === 'dua'
          ? setDuaImages
          : section === 'meaning'
            ? setMeaningImages
            : setBenefitsImages;

      setter((prev) => {
        const targetIndex = index + direction;
        if (targetIndex < 0 || targetIndex >= prev.length) return prev;
        const item = prev[index];
        if (!item) return prev;
        const next = [...prev];
        next.splice(index, 1);
        next.splice(targetIndex, 0, item);
        return next;
      });
    },
    [],
  );

  const removeImage = useCallback(
    (section: DuaSectionType, index: number) => {
      const setter =
        section === 'dua'
          ? setDuaImages
          : section === 'meaning'
            ? setMeaningImages
            : setBenefitsImages;

      setter((prev) => {
        const target = prev[index];
        if (target?.stored) {
          setRemovedStoredImages((removed) => [...removed, target.stored!]);
        }
        return prev.filter((_, i) => i !== index);
      });
    },
    [],
  );

  const resolveSectionImages = async (
    drafts: DraftImage[],
    duaId: string,
    section: DuaSectionType,
  ): Promise<DuaImage[]> => {
    const newDrafts = drafts.filter((d) => !d.stored);
    const imported =
      newDrafts.length > 0
        ? await imageStorageService.importImages({
            sourceUris: newDrafts.map((d) => d.uri),
            duaId,
            section,
            startingOrder: 0,
          })
        : [];

    let importCursor = 0;
    const resolved: DuaImage[] = [];
    for (let index = 0; index < drafts.length; index += 1) {
      const draft = drafts[index];
      if (draft?.stored) {
        resolved.push({ ...draft.stored, displayOrder: index });
      } else {
        const nextImported = imported[importCursor];
        importCursor += 1;
        if (nextImported) {
          resolved.push({ ...nextImported, displayOrder: index });
        }
      }
    }
    return resolved;
  };

  const handleSave = useCallback(async () => {
    if (!title.trim()) {
      Alert.alert('Validation Error', 'Please enter a title for this Dua.');
      return;
    }

    setSaving(true);
    try {
      const duaId = initialDua?.id ?? Crypto.randomUUID();
      const now = new Date().toISOString();

      const [resolvedDuaImages, resolvedMeaningImages, resolvedBenefitsImages] =
        await Promise.all([
          resolveSectionImages(duaImages, duaId, 'dua'),
          resolveSectionImages(meaningImages, duaId, 'meaning'),
          resolveSectionImages(benefitsImages, duaId, 'benefits'),
        ]);

      const category = categories.find((c) => c.id === selectedCategoryId);
      const selectedTags = tags.filter((t) => selectedTagIds.includes(t.id));

      const reference: DuaReference | undefined =
        refSource.trim() ||
        refCollection.trim() ||
        refNumber.trim() ||
        refAuthenticity.trim()
          ? {
              source: refSource.trim() || undefined,
              collection: refCollection.trim() || undefined,
              reference: refNumber.trim() || undefined,
              authenticityInfo: refAuthenticity.trim() || undefined,
            }
          : undefined;

      const duaPayload: Dua = {
        id: duaId,
        title: title.trim(),
        notes: notes.trim() || undefined,
        category,
        tags: selectedTags,
        isFavorite: initialDua?.isFavorite ?? false,
        duaSection: {
          images: resolvedDuaImages,
        },
        meaningSection: {
          text: meaningText.trim(),
          images: resolvedMeaningImages,
        },
        benefitsSection: {
          text: benefitsText.trim(),
          images: resolvedBenefitsImages,
        },
        reference,
        createdAt: initialDua?.createdAt ?? now,
        updatedAt: now,
      };

      validateDuaInput(duaPayload);

      const saved = isEditing
        ? await updateDua(duaPayload)
        : await createDua(duaPayload);

      if (removedStoredImages.length > 0) {
        await Promise.all(
          removedStoredImages.map((img) =>
            imageStorageService.deleteStoredImage(img),
          ),
        );
      }

      if (onSuccess) {
        onSuccess(saved);
      } else {
        router.replace(`/duas/${saved.id}`);
      }
    } catch (err) {
      Alert.alert(
        'Save Failed',
        err instanceof Error ? err.message : 'Could not save Dua.',
      );
    } finally {
      setSaving(false);
    }
  }, [
    title,
    notes,
    initialDua,
    duaImages,
    meaningImages,
    benefitsImages,
    meaningText,
    benefitsText,
    categories,
    selectedCategoryId,
    tags,
    selectedTagIds,
    refSource,
    refCollection,
    refNumber,
    refAuthenticity,
    isEditing,
    updateDua,
    createDua,
    removedStoredImages,
    onSuccess,
    router,
  ]);

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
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
          accessibilityLabel="Cancel"
          hitSlop={8}
        >
          <SvgIcon name="actions/back" size={22} color={colors.textPrimary} />
        </Pressable>

        <Text style={[TYPOGRAPHY.headline, { color: colors.textPrimary }]}>
          {isEditing ? 'Edit Dua' : 'New Dua'}
        </Text>

        <Pressable
          onPress={handleSave}
          disabled={saving}
          style={[
            styles.saveButton,
            { backgroundColor: colors.accent, opacity: saving ? 0.6 : 1 },
          ]}
        >
          {saving ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={[TYPOGRAPHY.callout, { color: '#FFFFFF' }]}>Save</Text>
          )}
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, SPACING.xxl) },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Basic Info */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
            TITLE *
          </Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Enter Dua title..."
            placeholderTextColor={colors.textTertiary}
            style={[
              styles.input,
              {
                color: colors.textPrimary,
                backgroundColor: colors.surfaceElevated,
                borderColor: colors.border,
              },
            ]}
          />

          <Text
            style={[
              TYPOGRAPHY.caption,
              { color: colors.textSecondary, marginTop: SPACING.sm },
            ]}
          >
            NOTES (OPTIONAL)
          </Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="Personal notes or context..."
            placeholderTextColor={colors.textTertiary}
            multiline
            style={[
              styles.input,
              styles.multilineInput,
              {
                color: colors.textPrimary,
                backgroundColor: colors.surfaceElevated,
                borderColor: colors.border,
              },
            ]}
          />
        </View>

        {/* Category & Tags */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[TYPOGRAPHY.caption, { color: colors.textSecondary }]}>
            CATEGORY
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
          >
            {categories.map((cat) => {
              const active = selectedCategoryId === cat.id;
              return (
                <Pressable
                  key={cat.id}
                  onPress={() =>
                    setSelectedCategoryId(active ? undefined : cat.id)
                  }
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active
                        ? colors.accent
                        : colors.surfaceElevated,
                      borderColor: active ? colors.accent : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      TYPOGRAPHY.callout,
                      { color: active ? '#FFFFFF' : colors.textPrimary },
                    ]}
                  >
                    {cat.name}
                  </Text>
                </Pressable>
              );
            })}
            {categories.length === 0 && (
              <Text style={[TYPOGRAPHY.body, { color: colors.textTertiary }]}>
                No categories available
              </Text>
            )}
          </ScrollView>

          <Text
            style={[
              TYPOGRAPHY.caption,
              { color: colors.textSecondary, marginTop: SPACING.sm },
            ]}
          >
            TAGS
          </Text>
          <View style={styles.chipWrap}>
            {tags.map((tag) => {
              const active = selectedTagIds.includes(tag.id);
              return (
                <Pressable
                  key={tag.id}
                  onPress={() => toggleTag(tag.id)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active
                        ? colors.accentSoft
                        : colors.surfaceElevated,
                      borderColor: active ? colors.accent : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      TYPOGRAPHY.callout,
                      { color: active ? colors.accent : colors.textSecondary },
                    ]}
                  >
                    #{tag.name}
                  </Text>
                </Pressable>
              );
            })}
            {tags.length === 0 && (
              <Text style={[TYPOGRAPHY.body, { color: colors.textTertiary }]}>
                No tags available
              </Text>
            )}
          </View>
        </View>

        {/* Section 1: The Dua — IMAGES ONLY (NO TextInput) */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.sectionTitleRow}>
            <Text style={[TYPOGRAPHY.headline, { color: colors.textPrimary }]}>
              The Dua
            </Text>
            <Text style={[TYPOGRAPHY.caption, { color: colors.textTertiary }]}>
              Images only
            </Text>
          </View>

          <ImageDraftList
            images={duaImages}
            onAdd={() => pickImagesForSection('dua')}
            onMove={(idx, dir) => moveImage('dua', idx, dir)}
            onRemove={(idx) => removeImage('dua', idx)}
          />
        </View>

        {/* Section 2: The Meaning — Images + Multiline TextInput */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[TYPOGRAPHY.headline, { color: colors.textPrimary }]}>
            The Meaning
          </Text>

          <ImageDraftList
            images={meaningImages}
            onAdd={() => pickImagesForSection('meaning')}
            onMove={(idx, dir) => moveImage('meaning', idx, dir)}
            onRemove={(idx) => removeImage('meaning', idx)}
          />

          <TextInput
            value={meaningText}
            onChangeText={setMeaningText}
            placeholder="Type the meaning or translation..."
            placeholderTextColor={colors.textTertiary}
            multiline
            style={[
              styles.input,
              styles.multilineInput,
              {
                color: colors.textPrimary,
                backgroundColor: colors.surfaceElevated,
                borderColor: colors.border,
              },
            ]}
          />
        </View>

        {/* Section 3: The Benefits — Images + Multiline TextInput */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[TYPOGRAPHY.headline, { color: colors.textPrimary }]}>
            The Benefits
          </Text>

          <ImageDraftList
            images={benefitsImages}
            onAdd={() => pickImagesForSection('benefits')}
            onMove={(idx, dir) => moveImage('benefits', idx, dir)}
            onRemove={(idx) => removeImage('benefits', idx)}
          />

          <TextInput
            value={benefitsText}
            onChangeText={setBenefitsText}
            placeholder="Type the virtues or benefits..."
            placeholderTextColor={colors.textTertiary}
            multiline
            style={[
              styles.input,
              styles.multilineInput,
              {
                color: colors.textPrimary,
                backgroundColor: colors.surfaceElevated,
                borderColor: colors.border,
              },
            ]}
          />
        </View>

        {/* Optional Reference Metadata */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[TYPOGRAPHY.headline, { color: colors.textPrimary }]}>
            Reference (Optional)
          </Text>

          <TextInput
            value={refSource}
            onChangeText={setRefSource}
            placeholder="Source (e.g. Sahih al-Bukhari)"
            placeholderTextColor={colors.textTertiary}
            style={[
              styles.input,
              {
                color: colors.textPrimary,
                backgroundColor: colors.surfaceElevated,
                borderColor: colors.border,
              },
            ]}
          />

          <TextInput
            value={refCollection}
            onChangeText={setRefCollection}
            placeholder="Collection (e.g. Hisn al-Muslim)"
            placeholderTextColor={colors.textTertiary}
            style={[
              styles.input,
              {
                color: colors.textPrimary,
                backgroundColor: colors.surfaceElevated,
                borderColor: colors.border,
              },
            ]}
          />

          <TextInput
            value={refNumber}
            onChangeText={setRefNumber}
            placeholder="Reference number / Hadith #"
            placeholderTextColor={colors.textTertiary}
            style={[
              styles.input,
              {
                color: colors.textPrimary,
                backgroundColor: colors.surfaceElevated,
                borderColor: colors.border,
              },
            ]}
          />

          <TextInput
            value={refAuthenticity}
            onChangeText={setRefAuthenticity}
            placeholder="Authenticity / Grading"
            placeholderTextColor={colors.textTertiary}
            style={[
              styles.input,
              {
                color: colors.textPrimary,
                backgroundColor: colors.surfaceElevated,
                borderColor: colors.border,
              },
            ]}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function ImageDraftList({
  images,
  onAdd,
  onMove,
  onRemove,
}: {
  images: DraftImage[];
  onAdd: () => void;
  onMove: (index: number, direction: -1 | 1) => void;
  onRemove: (index: number) => void;
}) {
  const { colors } = useTheme();

  return (
    <View style={styles.imageListContainer}>
      {images.map((item, index) => (
        <View
          key={item.localKey}
          style={[
            styles.imageRow,
            {
              backgroundColor: colors.surfaceElevated,
              borderColor: colors.border,
            },
          ]}
        >
          <Image
            source={{ uri: item.uri }}
            style={styles.thumbPreview}
            resizeMode="cover"
          />

          <Text
            style={[
              TYPOGRAPHY.callout,
              { color: colors.textSecondary, flex: 1 },
            ]}
          >
            Image {index + 1}
          </Text>

          <View style={styles.imageControls}>
            <Pressable
              onPress={() => onMove(index, -1)}
              disabled={index === 0}
              style={[styles.iconBtn, { opacity: index === 0 ? 0.3 : 1 }]}
              accessibilityLabel="Move image up"
            >
              <SvgIcon
                name="actions/back"
                size={18}
                color={colors.textPrimary}
              />
            </Pressable>

            <Pressable
              onPress={() => onMove(index, 1)}
              disabled={index === images.length - 1}
              style={[
                styles.iconBtn,
                { opacity: index === images.length - 1 ? 0.3 : 1 },
              ]}
              accessibilityLabel="Move image down"
            >
              <SvgIcon
                name="actions/filter"
                size={18}
                color={colors.textPrimary}
              />
            </Pressable>

            <Pressable
              onPress={() => onRemove(index)}
              style={styles.iconBtn}
              accessibilityLabel="Remove image"
            >
              <SvgIcon name="actions/delete" size={18} color={colors.danger} />
            </Pressable>
          </View>
        </View>
      ))}

      <Pressable
        onPress={onAdd}
        style={[
          styles.addImageButton,
          { backgroundColor: colors.accentSoft, borderColor: colors.accent },
        ]}
      >
        <SvgIcon name="actions/add" size={18} color={colors.accent} />
        <Text style={[TYPOGRAPHY.callout, { color: colors.accent }]}>
          Add Images
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButton: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 2,
    borderRadius: RADII.full,
    minWidth: 72,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    padding: SPACING.md,
    gap: SPACING.md,
  },
  card: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  input: {
    ...TYPOGRAPHY.body,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
  },
  multilineInput: {
    minHeight: 96,
    textAlignVertical: 'top',
  },
  chipRow: {
    gap: SPACING.xs,
    paddingVertical: SPACING.xs,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  chip: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 2,
    borderRadius: RADII.full,
    borderWidth: 1,
  },
  imageListContainer: {
    gap: SPACING.sm,
  },
  imageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.xs + 2,
    borderRadius: RADII.md,
    borderWidth: 1,
  },
  thumbPreview: {
    width: 52,
    height: 52,
    borderRadius: RADII.sm,
  },
  imageControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  iconBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addImageButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    paddingVertical: SPACING.sm + 2,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
});
