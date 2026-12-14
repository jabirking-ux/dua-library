import React, { useCallback, useRef, useState } from "react";
import {
  Dimensions,
  FlatList,
  Image,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DuaImage } from "@/features/duas/types/dua";
import { SvgIcon } from "@/shared/components/SvgIcon";
import { RADII, SPACING, TYPOGRAPHY } from "@/shared/theme/tokens";

interface FullScreenImageModalProps {
  visible: boolean;
  images: DuaImage[];
  initialIndex?: number;
  onClose: () => void;
}

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");

export function FullScreenImageModal({
  visible,
  images,
  initialIndex = 0,
  onClose,
}: FullScreenImageModalProps) {
  const insets = useSafeAreaInsets();
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const flatListRef = useRef<FlatList<DuaImage>>(null);

  const handleMomentumScrollEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const offsetX = event.nativeEvent.contentOffset.x;
      const nextIndex = Math.round(offsetX / SCREEN_WIDTH);
      if (nextIndex >= 0 && nextIndex < images.length) {
        setCurrentIndex(nextIndex);
      }
    },
    [images.length],
  );

  const renderItem = useCallback(
    ({ item }: { item: DuaImage }) => (
      <View style={styles.slide}>
        <ScrollView
          style={styles.zoomScroll}
          contentContainerStyle={styles.zoomContent}
          maximumZoomScale={4}
          minimumZoomScale={1}
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
          centerContent
          bouncesZoom
        >
          <Image
            source={{ uri: item.originalUri }}
            style={styles.fullImage}
            resizeMode="contain"
          />
        </ScrollView>
      </View>
    ),
    [],
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.backdrop}>
        <View
          style={[
            styles.topBar,
            { paddingTop: Math.max(insets.top, SPACING.md) },
          ]}
        >
          <View style={styles.counterPill}>
            <Text style={styles.counterText}>
              {images.length > 0
                ? `${currentIndex + 1} / ${images.length}`
                : "0 / 0"}
            </Text>
          </View>
          <Pressable
            onPress={onClose}
            style={styles.closeButton}
            accessibilityLabel="Close image viewer"
            hitSlop={12}
          >
            <SvgIcon name="actions/back" size={22} color="#FFFFFF" />
          </Pressable>
        </View>

        <FlatList
          ref={flatListRef}
          data={images}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={
            initialIndex >= 0 && initialIndex < images.length ? initialIndex : 0
          }
          getItemLayout={(_, index) => ({
            length: SCREEN_WIDTH,
            offset: SCREEN_WIDTH * index,
            index,
          })}
          onMomentumScrollEnd={handleMomentumScrollEnd}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "#000000",
  },
  topBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.sm,
  },
  counterPill: {
    backgroundColor: "rgba(20, 26, 24, 0.72)",
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 2,
    borderRadius: RADII.full,
  },
  counterText: {
    ...TYPOGRAPHY.callout,
    color: "#FFFFFF",
  },
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: RADII.full,
    backgroundColor: "rgba(20, 26, 24, 0.72)",
    alignItems: "center",
    justifyContent: "center",
  },
  slide: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT,
    justifyContent: "center",
    alignItems: "center",
  },
  zoomScroll: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT,
  },
  zoomContent: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT,
    justifyContent: "center",
    alignItems: "center",
  },
  fullImage: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT * 0.85,
  },
});
