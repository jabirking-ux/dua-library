import React, { Component, ErrorInfo, ReactNode, useEffect } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import {
  SafeAreaProvider,
  initialWindowMetrics,
} from "react-native-safe-area-context";
import { useDuaStore } from "@/features/duas/store/useDuaStore";
import { ThemeProvider, useTheme } from "@/shared/theme/ThemeProvider";

class AppErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  override state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("AppErrorBoundary caught:", error, info);
  }

  override render() {
    if (this.state.error) {
      return (
        <View style={styles.errorContainer}>
          <Text style={styles.errorTitle}>Startup Error</Text>
          <Text style={styles.errorBody}>{this.state.error.message}</Text>
        </View>
      );
    }
    return this.props.children;
  }
}

function RootNavigator() {
  const { colors, isDark } = useTheme();
  const initialize = useDuaStore((state) => state.initialize);

  useEffect(() => {
    void initialize();
  }, [initialize]);

  return (
    <>
      <StatusBar style={isDark ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: Platform.OS === "web" ? "none" : "default",
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="categories/index"
          options={{
            headerShown: false,
            presentation: "card",
          }}
        />
        <Stack.Screen
          name="duas/new"
          options={{
            headerShown: false,
            presentation: "modal",
          }}
        />
        <Stack.Screen
          name="duas/[id]"
          options={{
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="duas/edit/[id]"
          options={{
            headerShown: false,
            presentation: "modal",
          }}
        />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const RootWrapper = Platform.OS === "web" ? View : GestureHandlerRootView;
  return (
    <AppErrorBoundary>
      <RootWrapper style={styles.root}>
        <SafeAreaProvider
          initialMetrics={
            initialWindowMetrics ?? {
              frame: { x: 0, y: 0, width: 0, height: 0 },
              insets: { top: 0, left: 0, right: 0, bottom: 0 },
            }
          }
        >
          <ThemeProvider>
            <RootNavigator />
          </ThemeProvider>
        </SafeAreaProvider>
      </RootWrapper>
    </AppErrorBoundary>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  errorContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
    backgroundColor: "#F6F7F5",
  },
  errorTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#C63D3D",
    marginBottom: 8,
  },
  errorBody: {
    fontSize: 14,
    color: "#141A18",
    textAlign: "center",
  },
});
