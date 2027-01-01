import Feather from "@react-native-vector-icons/feather";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { FlatList, Pressable, useWindowDimensions, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button, Txt } from "@/src/components/ui";
import { storage } from "@/src/utils/storage";
import { useLang } from "@/src/i18n";
import { radius, spacing, useTheme } from "@/src/theme";

const SLIDES = [
  { icon: "grid", title: "Every platform,\none panel", body: "Browse promotion services for Instagram, TikTok, YouTube, Telegram, Spotify and more — priced in TSH." },
  { icon: "activity", title: "Order in seconds,\ntrack every step", body: "Paste a link, choose a quantity and follow your order from pending to completed with live status." },
  { icon: "smartphone", title: "Top up with\nmobile money", body: "Add funds with M-Pesa, Airtel Money, Mixx by Yas or Halotel. Unused amounts on partial or cancelled orders return to your wallet." },
];

function OnboardingDot({ activeIndex, index, activeColor, inactiveColor }: { activeIndex: any; index: number; activeColor: string; inactiveColor: string }) {
  const style = useAnimatedStyle(() => ({
    width: withTiming(activeIndex.value === index ? 24 : 6, { duration: 220 }),
    backgroundColor: activeIndex.value === index ? activeColor : inactiveColor,
  }));
  return <Animated.View style={[{ height: 6, borderRadius: 3 }, style]} />;
}

export default function Onboarding() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const gutter = width < 360 ? spacing.lg : spacing.xl;
  const titleSize = Math.min(38, Math.max(28, Math.round(width * 0.105)));
  const logoWidth = Math.min(110, Math.round(width * 0.26));
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const activeIndex = useSharedValue(0);
  const { lang, setLang } = useLang();
  const list = useRef<FlatList>(null);

  const finish = async (path: "/sign-up" | "/sign-in") => {
    await storage.setItem("onboarding_seen", true);
    router.replace(path);
  };

  const goTo = (i: number) => {
    list.current?.scrollToIndex({ index: i });
    setIndex(i);
    activeIndex.value = withTiming(i, { duration: 220 });
  };

  return (
    <View testID="onboarding-screen" style={{ flex: 1, backgroundColor: colors.surface, paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing.lg }}>
      <View style={{ paddingHorizontal: gutter, flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing.sm }}>
        <View style={{ backgroundColor: colors.surfaceInverse, borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.sm }}>
          <Image source={require("../assets/images/techsmm-logo.png")} style={{ width: logoWidth, height: logoWidth / (864 / 182) }} contentFit="contain" />
        </View>
        <View style={{ flexDirection: "row", gap: spacing.xs, alignItems: "center" }}>
          <Pressable onPress={() => setLang(lang === "sw" ? "en" : "sw")} testID="onboarding-language-toggle" style={{ minHeight: 44, paddingHorizontal: spacing.sm, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Feather name="globe" size={14} color={colors.onSurface} />
            <Txt variant="label">{lang === "sw" ? "English" : "Kiswahili"}</Txt>
          </Pressable>
          <Pressable onPress={() => finish("/sign-in")} testID="onboarding-skip-button" style={{ minHeight: 44, minWidth: 44, paddingHorizontal: spacing.sm, alignItems: "center", justifyContent: "center" }}>
            <Txt variant="label" muted>
              Skip
            </Txt>
          </Pressable>
        </View>
      </View>
      <FlatList
        ref={list}
        data={SLIDES}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(s) => s.title}
        onMomentumScrollEnd={(e) => {
          const i = Math.round(e.nativeEvent.contentOffset.x / width);
          setIndex(i);
          activeIndex.value = withTiming(i, { duration: 220 });
        }}
        renderItem={({ item, index: slideIndex }) => (
          <View style={{ width, paddingHorizontal: gutter, paddingTop: height < 640 ? spacing.lg : spacing["2xl"], justifyContent: "center", gap: spacing.xl }}>
            {slideIndex === 0 ? (
              <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderSubtle, padding: spacing.lg, gap: spacing.sm }}>
                <Txt variant="label" muted>Platforms</Txt>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
                  {[
                    { name: "Instagram", tag: "TSH 1,200", color: "#E4405F" },
                    { name: "TikTok", tag: "TSH 900", color: "#0C0D0E" },
                    { name: "YouTube", tag: "TSH 1,500", color: "#FF0000" },
                    { name: "Telegram", tag: "TSH 800", color: "#24A1DE" },
                  ].map((p) => (
                    <View key={p.name} style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.pill, backgroundColor: colors.surfaceSecondary, borderWidth: 1, borderColor: colors.borderSubtle }}>
                      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: p.color }} />
                      <Txt variant="caption">{p.name}</Txt>
                      <Txt variant="caption" muted>{p.tag}</Txt>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}
            {slideIndex === 1 ? (
              <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderSubtle, padding: spacing.lg, gap: spacing.md }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Txt variant="label">Order #1042</Txt>
                  <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: colors.badgeProgressBg }}>
                    <Txt variant="caption" color={colors.badgeProgressFg}>In progress</Txt>
                  </View>
                </View>
                <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.surfaceTertiary, overflow: "hidden" }}>
                  <View style={{ width: "78%", height: 8, borderRadius: 4, backgroundColor: colors.onSurface }} />
                </View>
                <Txt variant="caption" muted>78% complete</Txt>
              </View>
            ) : null}
            {slideIndex === 2 ? (
              <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderSubtle, padding: spacing.lg, gap: spacing.md }}>
                <Txt variant="label" muted>Top up</Txt>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
                  {["M-Pesa", "Airtel Money", "Yas", "Halotel"].map((m) => (
                    <View key={m} style={{ paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.pill, backgroundColor: colors.surfaceSecondary, borderWidth: 1, borderColor: colors.borderSubtle }}>
                      <Txt variant="caption">{m}</Txt>
                    </View>
                  ))}
                </View>
                <Txt variant="h2">TSH 25,000</Txt>
              </View>
            ) : null}
            <Txt variant="display" style={{ fontSize: titleSize, lineHeight: Math.round(titleSize * 1.16) }}>
              {item.title}
            </Txt>
            <Txt muted style={{ fontSize: 16, lineHeight: 24 }}>
              {item.body}
            </Txt>
          </View>
        )}
      />
      <View style={{ paddingHorizontal: gutter, gap: spacing.lg }}>
        <View style={{ flexDirection: "row", gap: 6 }}>
          {SLIDES.map((_, i) => (
            <OnboardingDot key={i} activeIndex={activeIndex} index={i} activeColor={colors.onSurface} inactiveColor={colors.border} />
          ))}
        </View>
        <Txt variant="caption" muted style={{ textAlign: "center", fontSize: 11 }}>
          Results depend on each platform and are not a guarantee of authentic audience growth. Use services in line with each platform&apos;s rules.
        </Txt>
        <Button
          title={index < SLIDES.length - 1 ? "Continue" : "Get started"}
          testID="onboarding-get-started-button"
          variant="dark"
          onPress={() => {
            if (index < SLIDES.length - 1) {
              goTo(index + 1);
            } else finish("/sign-up");
          }}
        />
        <Button title="I already have an account" variant="secondary" testID="onboarding-sign-in-button" onPress={() => finish("/sign-in")} />
      </View>
    </View>
  );
}
