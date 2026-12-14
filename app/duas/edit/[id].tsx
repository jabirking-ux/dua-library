import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Dua } from "@/features/duas/types/dua";
import { useDuaStore } from "@/features/duas/store/useDuaStore";
import { DuaForm } from "@/features/duas/components/DuaForm";
import { useTheme } from "@/shared/theme/ThemeProvider";
import { RADII, SPACING, TYPOGRAPHY } from "@/shared/theme/tokens";

export default function EditDuaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const getDuaById = useDuaStore((s) => s.getDuaById);

  const [dua, setDua] = useState<Dua | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!id) {
        setLoading(false);
        return;
      }
      try {
        const result = await getDuaById(id);
        if (active) setDua(result);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [id, getDuaById]);

  if (loading) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  if (!dua) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background }]}>
        <Text style={[TYPOGRAPHY.headline, { color: colors.textPrimary }]}>
          Dua not found
        </Text>
        <Pressable
          onPress={() => router.back()}
          style={[styles.backButton, { backgroundColor: colors.accentSoft }]}
        >
          <Text style={[TYPOGRAPHY.callout, { color: colors.accent }]}>
            Go Back
          </Text>
        </Pressable>
      </View>
    );
  }

  return (
    <DuaForm
      initialDua={dua}
      onSuccess={() => {
        router.back();
      }}
    />
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: SPACING.md,
  },
  backButton: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.full,
  },
});
