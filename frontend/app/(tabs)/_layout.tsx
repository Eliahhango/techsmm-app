import Feather from "@react-native-vector-icons/feather";
import { Redirect, Tabs } from "expo-router";
import { NativeTabs } from "expo-router/unstable-native-tabs";
import { Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/src/auth";
import { useT } from "@/src/i18n";
import { TAB_TRANSITION_MS, usesNativeTabs } from "@/src/navigation";
import { fonts, useTheme } from "@/src/theme";

const TABS = [
  { name: "index", label: "Home", icon: "home", sf: "house" },
  { name: "services", label: "Services", icon: "grid", sf: "square.grid.2x2" },
  { name: "orders", label: "Orders", icon: "package", sf: "shippingbox" },
  { name: "wallet", label: "Wallet", icon: "credit-card", sf: "wallet.pass" },
  { name: "profile", label: "Profile", icon: "user", sf: "person" },
] as const;

export default function TabsLayout() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { token, ready } = useAuth();
  const tr = useT();
  if (ready && !token) return <Redirect href="/sign-in" />;

  if (usesNativeTabs) {
    return (
      <NativeTabs tintColor={colors.onSurface}>
        {TABS.map((t) => (
          <NativeTabs.Trigger key={t.name} name={t.name}>
            <NativeTabs.Trigger.Icon sf={t.sf as any} />
            <NativeTabs.Trigger.Label>{tr(t.label)}</NativeTabs.Trigger.Label>
          </NativeTabs.Trigger>
        ))}
      </NativeTabs>
    );
  }

  const bottom = Math.max(insets.bottom, Platform.OS === "web" ? 8 : 8);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.canvas },
        animation: "fade",
        transitionSpec: { animation: "timing", config: { duration: TAB_TRANSITION_MS, useNativeDriver: true } },
        tabBarActiveTintColor: colors.onSurface,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 11, lineHeight: 14, marginTop: 2 },
        tabBarIconStyle: { marginTop: 4 },
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.borderSubtle,
          borderTopWidth: 1,
          height: 62 + bottom,
          paddingTop: 6,
          paddingBottom: bottom,
        },
        tabBarItemStyle: { paddingVertical: 2 },
      }}
    >
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: tr(t.label),
            tabBarButtonTestID: `tab-${t.name === "index" ? "home" : t.name}`,
            tabBarIcon: ({ focused, color }) => (
              <View style={{ alignItems: "center", justifyContent: "center", gap: 4 }}>
                {focused ? <View style={{ width: 20, height: 2.5, borderRadius: 2, backgroundColor: colors.onSurface }} /> : <View style={{ width: 20, height: 2.5, borderRadius: 2, backgroundColor: "transparent" }} />}
                <Feather name={t.icon as any} size={20} color={focused ? colors.onSurface : color} />
              </View>
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
