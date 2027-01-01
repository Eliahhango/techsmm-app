import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { Card, ConfirmSheet, Group, ListRow, StatusBadge, Txt } from "@/src/components/ui";
import { shortDate, tzs } from "@/src/format";
import { usesNativeTabs } from "@/src/navigation";
import { radius, spacing, useTheme } from "@/src/theme";

export default function Profile() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user, signOut } = useAuth();
  const [confirmLogout, setConfirmLogout] = useState(false);
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;
  const wallet = useQuery({ queryKey: ["wallet"], queryFn: () => api<{ balance_tzs: number; total_spent: number }>("/wallet") });

  return (
    <View testID="profile-screen" style={{ flex: 1, backgroundColor: colors.surface }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + spacing.md, paddingHorizontal: spacing.lg, paddingBottom: bottomChrome + spacing.xl, gap: spacing.xl }}>
        <Txt variant="title">Profile</Txt>
        <Card style={{ gap: spacing.lg }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.lg }}>
            <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.surfaceInverse, alignItems: "center", justifyContent: "center" }}>
              <Txt variant="title" color={colors.brand}>
                {user?.username.slice(0, 1).toUpperCase()}
              </Txt>
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Txt variant="h2" numberOfLines={1} testID="profile-username">
                {user?.username}
              </Txt>
              <Txt variant="label" muted numberOfLines={1} testID="profile-email">
                {user?.email}
              </Txt>
              <StatusBadge status={user?.email_verified ? "Verified" : "Unverified"} testID="profile-verification-badge" />
            </View>
          </View>
          <View style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: colors.divider, paddingTop: spacing.lg }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt variant="caption" muted>
                Balance
              </Txt>
              <Txt variant="h3" numeric testID="profile-balance" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65}>
                {tzs(wallet.data?.balance_tzs ?? user?.balance_tzs)}
              </Txt>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt variant="caption" muted>
                Spent
              </Txt>
              <Txt variant="h3" numeric numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65}>
                {tzs(wallet.data?.total_spent)}
              </Txt>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt variant="caption" muted>
                Member since
              </Txt>
              <Txt variant="label" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
                {shortDate(user?.created_at)}
              </Txt>
            </View>
          </View>
        </Card>

        <Group title="Account">
          {!user?.email_verified ? <ListRow icon="mail" label="Verify email" onPress={() => router.push("/verify-email")} testID="profile-verify-email" /> : null}
          <ListRow icon="edit-2" label="Edit profile" value="Email" onPress={() => router.push("/account/email")} testID="profile-edit-profile" />
          <ListRow icon="lock" label="Change password" onPress={() => router.push("/account/password")} testID="profile-change-password" />
          <ListRow icon="bell" label="Notifications" onPress={() => router.push("/notifications")} testID="profile-notifications" last />
        </Group>

        <Group title="Business">
          {user?.role === "admin" ? <ListRow icon="bar-chart-2" label="Owner admin" onPress={() => router.push("/admin")} testID="profile-admin" /> : null}
          <ListRow icon="gift" label="Invite friends" onPress={() => router.push("/referrals")} testID="profile-referrals" />
          <ListRow icon="code" label="Reseller & API" onPress={() => router.push("/reseller")} testID="profile-reseller" />
          <ListRow icon="credit-card" label="Add funds" onPress={() => router.push("/add-funds")} testID="profile-add-funds" last />
        </Group>

        <Group title="Help">
          <ListRow icon="life-buoy" label="Help & support" onPress={() => router.push("/support")} testID="profile-support" />
          <ListRow icon="settings" label="Settings & preferences" onPress={() => router.push("/settings")} testID="profile-settings" />
          <ListRow icon="shield" label="Privacy policy" onPress={() => router.push({ pathname: "/legal", params: { doc: "privacy" } })} testID="profile-privacy" />
          <ListRow icon="file-text" label="Terms & conditions" onPress={() => router.push({ pathname: "/legal", params: { doc: "terms" } })} testID="profile-terms" last />
        </Group>

        <Group>
          <ListRow icon="log-out" label="Log out" danger onPress={() => setConfirmLogout(true)} testID="profile-logout-button" last />
        </Group>
      </ScrollView>
      <ConfirmSheet
        testID="logout-sheet"
        visible={confirmLogout}
        onClose={() => setConfirmLogout(false)}
        title="Log out?"
        message="You'll need your email and password to sign back in."
        confirm="Log out"
        danger
        onConfirm={async () => {
          setConfirmLogout(false);
          await signOut();
          router.replace("/sign-in");
        }}
      />
    </View>
  );
}
