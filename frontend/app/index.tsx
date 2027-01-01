import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { useWindowDimensions, View } from "react-native";
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/src/auth";
import { Txt } from "@/src/components/ui";
import { storage } from "@/src/utils/storage";
import { spacing, useTheme } from "@/src/theme";

const LOGO_RATIO = 864 / 182;

export default function Splash() {
  const { colors } = useTheme();
  const { ready, token } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [minDone, setMinDone] = useState(false);
  const bar = useSharedValue(0);

  useEffect(() => {
    bar.value = withRepeat(withTiming(1, { duration: 900 }), -1, false);
    const t = setTimeout(() => setMinDone(true), 1200);
    return () => clearTimeout(t);
  }, [bar]);

  useEffect(() => {
    if (!ready || !minDone) return;
    (async () => {
      if (token) return router.replace("/(tabs)");
      const seen = await storage.getItem("onboarding_seen", false);
      router.replace(seen ? "/sign-in" : "/onboarding");
    })();
  }, [ready, minDone, token, router]);

  const barStyle = useAnimatedStyle(() => ({ transform: [{ translateX: -60 + bar.value * 120 }] }));
  const logoWidth = Math.min(240, Math.max(150, width * 0.58));
  const logoHeight = logoWidth / LOGO_RATIO;

  return (
    <View
      testID="splash-screen"
      style={{
        flex: 1,
        backgroundColor: colors.surfaceInverse,
        alignItems: "center",
        justifyContent: "center",
        gap: spacing["2xl"],
        paddingTop: insets.top + spacing.xl,
        paddingBottom: insets.bottom + spacing.xl,
        paddingHorizontal: spacing.xl,
      }}
    >
      <StatusBar style="light" />
      <Animated.View entering={FadeIn.duration(600)} style={{ alignItems: "center", gap: spacing.lg, maxWidth: "100%" }}>
        <Image source={require("../assets/images/techsmm-logo.png")} style={{ width: logoWidth, height: logoHeight }} contentFit="contain" />
        <Txt variant="label" color={colors.mutedInverse} style={{ textAlign: "center" }}>
          Social media marketing, simplified
        </Txt>
      </Animated.View>
      <View style={{ width: 120, height: 3, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.12)", overflow: "hidden" }}>
        <Animated.View style={[{ width: 60, height: 3, borderRadius: 2, backgroundColor: colors.brand }, barStyle]} />
      </View>
    </View>
  );
}
