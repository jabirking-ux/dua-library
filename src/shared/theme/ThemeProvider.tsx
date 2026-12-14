import React, { createContext, useContext, useMemo, useState } from "react";
import { useColorScheme } from "react-native";
import { COLORS, ThemeColors } from "./tokens";

export type ThemeMode = "system" | "light" | "dark";

interface ThemeContextValue {
  colors: ThemeColors;
  isDark: boolean;
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [themeMode, setThemeMode] = useState<ThemeMode>("system");

  const value = useMemo<ThemeContextValue>(() => {
    const isDark =
      themeMode === "system" ? systemScheme === "dark" : themeMode === "dark";
    return {
      colors: isDark ? COLORS.dark : COLORS.light,
      isDark,
      themeMode,
      setThemeMode,
    };
  }, [systemScheme, themeMode]);

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return ctx;
}
