import Feather from "@react-native-vector-icons/feather";
import * as Haptics from "expo-haptics";
import { createContext, ReactNode, useCallback, useContext, useRef, useState } from "react";
import { View } from "react-native";
import Animated, { FadeInUp, FadeOutUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Txt } from "@/src/components/ui";
import { radius, spacing, useTheme } from "@/src/theme";

type Tone = "success" | "error" | "info";
const ToastContext = createContext<(message: string, tone?: Tone) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ message: string; tone: Tone; key: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const show = useCallback((message: string, tone: Tone = "success") => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ message, tone, key: Date.now() });
    Haptics.notificationAsync(tone === "error" ? Haptics.NotificationFeedbackType.Error : Haptics.NotificationFeedbackType.Success).catch(() => {});
    timer.current = setTimeout(() => setToast(null), 3200);
  }, []);
  const icon = toast?.tone === "error" ? "alert-circle" : toast?.tone === "info" ? "info" : "check-circle";
  const accent = toast?.tone === "error" ? colors.error : toast?.tone === "info" ? colors.onSurfaceInverse : colors.brand;
  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast ? (
        <View pointerEvents="none" style={{ position: "absolute", top: insets.top + spacing.sm, left: spacing.lg, right: spacing.lg }}>
          <Animated.View key={toast.key} entering={FadeInUp} exiting={FadeOutUp} testID="toast" style={{ backgroundColor: colors.surfaceInverse, borderRadius: radius.card, padding: spacing.lg, flexDirection: "row", gap: spacing.md, alignItems: "center" }}>
            <Feather name={icon as any} size={18} color={accent} />
            <Txt variant="label" color={colors.onSurfaceInverse} style={{ flex: 1 }} testID="toast-message">
              {toast.message}
            </Txt>
          </Animated.View>
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
