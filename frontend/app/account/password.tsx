import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { Banner, Button, Field, ScreenHeader } from "@/src/components/ui";
import { useToast } from "@/src/toast";
import { spacing, useTheme } from "@/src/theme";

export default function ChangePassword() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const { saveToken } = useAuth();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (!current) return setError("Enter your current password");
    if (next.length < 8 || !/[a-z]/.test(next) || !/[A-Z]/.test(next) || !/\d/.test(next)) return setError("New password needs 8+ characters with uppercase, lowercase and a number");
    if (next !== confirm) return setError("Passwords do not match");
    setError(null);
    setLoading(true);
    try {
      const r = await api<{ token: string }>("/account/password", { method: "PUT", body: { current_password: current, password: next, confirm_password: confirm } });
      await saveToken(r.token);
      toast("Password changed");
      router.back();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View testID="change-password-screen" style={{ flex: 1, backgroundColor: colors.surface }}>
      <ScreenHeader title="Change password" />
      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: insets.bottom + spacing.xl }}>
        <Field label="Current password" icon="lock" value={current} onChangeText={setCurrent} secure testID="password-current-input" />
        <Field label="New password" icon="lock" value={next} onChangeText={setNext} secure hint="8+ characters, upper & lowercase, a number" testID="password-new-input" />
        <Field label="Confirm new password" icon="lock" value={confirm} onChangeText={setConfirm} secure testID="password-confirm-input" />
        {error ? <Banner icon="alert-circle" tone="error" text={error} testID="password-error" /> : null}
        <Button title="Update password" variant="dark" onPress={submit} loading={loading} testID="password-submit-button" />
      </KeyboardAwareScrollView>
    </View>
  );
}
