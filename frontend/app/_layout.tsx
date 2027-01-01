import { QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Stack, useRouter } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { StyleSheet } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";

import { ErrorBoundary } from "@/src/components/error-boundary";
import { ConfirmSheet } from "@/src/components/ui";
import { AuthProvider, useAuth } from "@/src/auth";
import { LangProvider, useLang } from "@/src/i18n";
import { PAGE_TRANSITION_MS } from "@/src/navigation";
import { queryClient } from "@/src/query-client";
import { ToastProvider } from "@/src/toast";
import { useTheme } from "@/src/theme";

SplashScreen.preventAutoHideAsync().catch(() => {});

function SessionExpiredSheet() {
  const { sessionExpired, dismissExpired } = useAuth();
  const router = useRouter();
  return (
    <ConfirmSheet
      testID="session-expired-sheet"
      visible={sessionExpired}
      onClose={() => {
        dismissExpired();
        router.replace("/sign-in");
      }}
      title="Session expired"
      message="For your security you've been signed out. Sign in again to continue where you left off."
      confirm="Sign in"
      onConfirm={() => {
        dismissExpired();
        router.replace("/sign-in");
      }}
    />
  );
}

function LangSync() {
  const { user } = useAuth();
  const { setLang } = useLang();
  useEffect(() => {
    if (user?.language === "sw" || user?.language === "en") setLang(user.language);
  }, [user?.language, setLang]);
  return null;
}

export default function RootLayout() {
  const { colors } = useTheme();
  const [loaded, error] = useFonts({
    "Geist-Regular": require("../assets/fonts/Geist-Regular.ttf"),
    "Geist-Medium": require("../assets/fonts/Geist-Medium.ttf"),
    "Geist-SemiBold": require("../assets/fonts/Geist-SemiBold.ttf"),
    "Geist-Bold": require("../assets/fonts/Geist-Bold.ttf"),
    "SpaceMono-Regular": require("../assets/fonts/SpaceMono-Regular.ttf"),
  });
  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync().catch(() => {});
  }, [loaded, error]);
  if (!loaded && !error) return null;

  return (
    <GestureHandlerRootView style={styles.root}>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <KeyboardProvider>
            <LangProvider>
            <AuthProvider>
              <ToastProvider>
                <LangSync />
                <StatusBar style="dark" />
                <Stack
                  screenOptions={{
                    headerShown: false,
                    contentStyle: { backgroundColor: colors.canvas },
                    animation: "default",
                    animationDuration: PAGE_TRANSITION_MS,
                    gestureEnabled: true,
                    fullScreenGestureEnabled: true,
                  }}
                >
                  <Stack.Screen name="index" options={{ animation: "fade", animationDuration: PAGE_TRANSITION_MS }} />
                  <Stack.Screen name="(tabs)" options={{ animation: "fade", animationDuration: PAGE_TRANSITION_MS }} />
                  <Stack.Screen name="order-success" options={{ gestureEnabled: false, animation: "default", animationDuration: PAGE_TRANSITION_MS }} />
                  <Stack.Screen name="add-funds" options={{ presentation: "modal", animation: "slide_from_bottom", animationDuration: PAGE_TRANSITION_MS }} />
                </Stack>
                <SessionExpiredSheet />
              </ToastProvider>
            </AuthProvider>
            </LangProvider>
          </KeyboardProvider>
        </QueryClientProvider>
      </ErrorBoundary>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
