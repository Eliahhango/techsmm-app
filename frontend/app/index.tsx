import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";

import { useAuth } from "@/src/auth";
import { Txt } from "@/src/components/ui";
import { storage } from "@/src/utils/storage";
import { spacing, useTheme } from "@/src/theme";

export default function Splash() {
  const { colors } = useTheme();
  const { ready, token } = useAuth();
  const router = useRouter();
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

  return (
    <View testID="splash-screen" style={{ flex: 1, backgroundColor: colors.surfaceInverse, alignItems: "center", justifyContent: "center", gap: spacing["2xl"] }}>
      <Animated.View entering={FadeIn.duration(600)} style={{ alignItems: "center", gap: spacing.lg }}>
        <Image source={require("../assets/images/techsmm-logo.png")} style={{ width: 220, height: 46 }} contentFit="contain" />
        <Txt variant="label" color={colors.mutedInverse}>
          Social media marketing, simplified
        </Txt>
      </Animated.View>
      <View style={{ width: 120, height: 3, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.12)", overflow: "hidden" }}>
        <Animated.View style={[{ width: 60, height: 3, borderRadius: 2, backgroundColor: colors.brand }, barStyle]} />
      </View>
    </View>
  );
}
