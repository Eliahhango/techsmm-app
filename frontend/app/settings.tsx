import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Switch, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { ConfirmSheet, Group, ListRow, ScreenHeader, Sheet, Txt } from "@/src/components/ui";
import { useToast } from "@/src/toast";
import { useLang } from "@/src/i18n";
import { spacing, useTheme } from "@/src/theme";

const LANGS: Record<string, string> = { en: "English", sw: "Kiswahili" };
const PREFS = [
  { key: "orders", label: "Order updates" },
  { key: "payments", label: "Payments & refunds" },
  { key: "account", label: "Account & security" },
  { key: "announcements", label: "Platform announcements" },
  { key: "support", label: "Support replies" },
  { key: "receipts", label: "Email receipts" },
];

export default function Settings() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const { user, setUser, signOut } = useAuth();
  const { setLang } = useLang();
  const [langOpen, setLangOpen] = useState(false);
  const [logout, setLogout] = useState(false);
  const prefs = user?.notification_prefs ?? {};

  const save = async (body: object) => {
    try {
      const r = await api<{ user: any }>("/account/preferences", { method: "PUT", body });
      setUser(r.user);
    } catch (e: any) {
      toast(e.message, "error");
    }
  };

  return (
    <View testID="settings-screen" style={{ flex: 1, backgroundColor: colors.surfaceSecondary }}>
      <ScreenHeader title="Settings" />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.xl, paddingBottom: insets.bottom + spacing.xl }}>
        <Group title="Account">
          <ListRow icon="mail" label="Email address" value={user?.email} onPress={() => router.push("/account/email")} testID="settings-email" last />
        </Group>
        <Group title="Security">
          <ListRow icon="lock" label="Change password" onPress={() => router.push("/account/password")} testID="settings-password" />
          <ListRow icon="check-circle" label="Email verification" value={user?.email_verified ? "Verified" : "Not verified"} onPress={() => (user?.email_verified ? toast("Your email is already verified", "info") : router.push("/verify-email"))} testID="settings-verification" last />
        </Group>
        <Group title="Notifications">
          {PREFS.map((p, i) => (
            <View key={p.key} style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: i === PREFS.length - 1 ? 0 : 1, borderBottomColor: colors.divider, backgroundColor: colors.surface }}>
              <Txt variant="bodyMedium" style={{ flex: 1 }}>
                {p.label}
              </Txt>
              <Switch
                testID={`settings-pref-${p.key}`}
                value={prefs[p.key] !== false}
                onValueChange={(v) => save({ notification_prefs: { ...prefs, [p.key]: v } })}
                trackColor={{ true: colors.onSurface, false: colors.borderStrong }}
                thumbColor={colors.surface}
              />
            </View>
          ))}
        </Group>
        <Group title="Preferences">
          <ListRow icon="globe" label="Language" value={LANGS[user?.language ?? "en"]} onPress={() => setLangOpen(true)} testID="settings-language" />
          <ListRow icon="sun" label="Theme" value="Light" onPress={() => toast("TechSMM currently uses the light theme", "info")} testID="settings-theme" last />
        </Group>
        <Group title="Privacy">
          <ListRow icon="shield" label="Privacy policy" onPress={() => router.push({ pathname: "/legal", params: { doc: "privacy" } })} testID="settings-privacy" />
          <ListRow icon="file-text" label="Terms & conditions" onPress={() => router.push({ pathname: "/legal", params: { doc: "terms" } })} testID="settings-terms" last />
        </Group>
        <Group>
          <ListRow icon="log-out" label="Log out" danger onPress={() => setLogout(true)} testID="settings-logout" last />
        </Group>
      </ScrollView>
      <Sheet visible={langOpen} onClose={() => setLangOpen(false)} testID="language-sheet">
        <Txt variant="h2">Language</Txt>
        <Txt variant="caption" muted>
          Saved to your account preferences.
        </Txt>
        <View>
          {Object.entries(LANGS).map(([k, v]) => (
            <Pressable
              key={k}
              testID={`language-option-${k}`}
              onPress={() => {
                save({ language: k });
                setLang(k === "sw" ? "sw" : "en");
                if ((user?.language ?? "") !== k) toast(k === "sw" ? "Lugha imehifadhiwa" : "Language saved", "info");
                setLangOpen(false);
              }}
              style={{ paddingVertical: 14, flexDirection: "row", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: colors.divider }}
            >
              <Txt variant="bodyMedium">{v}</Txt>
              {user?.language === k ? <Txt variant="label">✓</Txt> : null}
            </Pressable>
          ))}
        </View>
      </Sheet>
      <ConfirmSheet
        testID="settings-logout-sheet"
        visible={logout}
        onClose={() => setLogout(false)}
        title="Log out?"
        message="You'll need your email and password to sign back in."
        confirm="Log out"
        danger
        onConfirm={async () => {
          setLogout(false);
          await signOut();
          router.replace("/sign-in");
        }}
      />
    </View>
  );
}
