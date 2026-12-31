import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { Banner, Button, Field, ScreenHeader } from "@/src/components/ui";
import { useToast } from "@/src/toast";
import { spacing, useTheme } from "@/src/theme";

export default function NewPanel() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const qc = useQueryClient();
  const [f, setF] = useState({ username: "", email: "", password: "", password_confirmation: "", domain: "", price_multiplier: "1.5" });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });

  const submit = async () => {
    const mult = parseFloat(f.price_multiplier);
    if (!f.username || !f.email || !f.password) return setError("Username, email and password are required");
    if (!(mult >= 1 && mult <= 20)) return setError("Price multiplier must be between 1 and 20");
    setError(null);
    setLoading(true);
    try {
      await api("/child-panels", { method: "POST", body: { ...f, price_multiplier: mult, domain: f.domain || null } });
      qc.invalidateQueries({ queryKey: ["child-panels"] });
      qc.invalidateQueries({ queryKey: ["reseller"] });
      toast("Child panel created");
      router.back();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View testID="new-panel-screen" style={{ flex: 1, backgroundColor: colors.surface }}>
      <ScreenHeader title="Create child panel" />
      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: insets.bottom + spacing.xl }}>
        <Field label="Username" value={f.username} onChangeText={set("username")} testID="panel-username-input" />
        <Field label="Email" value={f.email} onChangeText={set("email")} keyboardType="email-address" testID="panel-email-input" />
        <Field label="Password" value={f.password} onChangeText={set("password")} secure hint="8+ characters, upper & lowercase, a number" testID="panel-password-input" />
        <Field label="Confirm password" value={f.password_confirmation} onChangeText={set("password_confirmation")} secure testID="panel-confirm-input" />
        <Field label="Panel domain (optional)" value={f.domain} onChangeText={set("domain")} placeholder="panel.example.com" keyboardType="url" testID="panel-domain-input" />
        <Field label="Price multiplier" value={f.price_multiplier} onChangeText={set("price_multiplier")} keyboardType="decimal-pad" hint="Applied on top of retail prices (1–20)" testID="panel-multiplier-input" />
        {error ? <Banner icon="alert-circle" tone="error" text={error} testID="panel-error" /> : null}
        <Button title="Create panel" variant="dark" onPress={submit} loading={loading} testID="panel-submit-button" />
      </KeyboardAwareScrollView>
    </View>
  );
}
