import Feather from "@react-native-vector-icons/feather";
import { Redirect, Tabs } from "expo-router";
import { NativeTabs } from "expo-router/unstable-native-tabs";
import { Platform, View } from "react-native";

import { useAuth } from "@/src/auth";
import { useT } from "@/src/i18n";
import { usesNativeTabs } from "@/src/navigation";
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

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.onSurface,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 11 },
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border, ...(Platform.OS === "web" ? { height: 64 } : {}) },
        tabBarItemStyle: { alignSelf: "center" },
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
              <View style={{ width: 44, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: focused ? colors.brand : "transparent" }}>
                <Feather name={t.icon as any} size={20} color={focused ? colors.onBrand : color} />
              </View>
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
