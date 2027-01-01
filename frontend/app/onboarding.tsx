import Feather from "@react-native-vector-icons/feather";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { FlatList, Pressable, useWindowDimensions, View } from "react-native";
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

export default function Onboarding() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const gutter = width < 360 ? spacing.lg : spacing.xl;
  const titleSize = Math.min(38, Math.max(28, Math.round(width * 0.105)));
  const logoWidth = Math.min(110, Math.round(width * 0.26));
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const { lang, setLang } = useLang();
  const list = useRef<FlatList>(null);

  const finish = async (path: "/sign-up" | "/sign-in") => {
    await storage.setItem("onboarding_seen", true);
    router.replace(path);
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
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
        renderItem={({ item }) => (
          <View style={{ width, paddingHorizontal: gutter, paddingTop: height < 640 ? spacing.lg : spacing["2xl"], justifyContent: "center", gap: spacing.xl }}>
            <View style={{ width: height < 640 ? 72 : 88, height: height < 640 ? 72 : 88, borderRadius: 28, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" }}>
              <Feather name={item.icon as any} size={height < 640 ? 30 : 38} color={colors.onBrand} />
            </View>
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
            <View key={i} style={{ height: 6, width: i === index ? 24 : 6, borderRadius: 3, backgroundColor: i === index ? colors.onSurface : colors.border }} />
          ))}
        </View>
        <Txt variant="caption" muted>
          Results depend on each platform and are not a guarantee of authentic audience growth. Use services in line with each platform&apos;s rules.
        </Txt>
        <Button
          title={index < SLIDES.length - 1 ? "Continue" : "Get started"}
          testID="onboarding-get-started-button"
          variant="dark"
          onPress={() => {
            if (index < SLIDES.length - 1) {
              list.current?.scrollToIndex({ index: index + 1 });
              setIndex(index + 1);
            } else finish("/sign-up");
          }}
        />
        <Button title="I already have an account" variant="secondary" testID="onboarding-sign-in-button" onPress={() => finish("/sign-in")} />
      </View>
    </View>
  );
}
