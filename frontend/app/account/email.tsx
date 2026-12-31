import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { Banner, Button, Field, ScreenHeader, Txt } from "@/src/components/ui";
import { useToast } from "@/src/toast";
import { spacing, useTheme } from "@/src/theme";

export default function ChangeEmail() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const { user, setUser } = useAuth();
  const [email, setEmail] = useState(user?.email ?? "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError("Enter a valid email address");
    if (!password) return setError("Enter your current password to confirm");
    setError(null);
    setLoading(true);
    try {
      const r = await api<{ user: any; verification_sent: boolean }>("/account/email", { method: "PUT", body: { email: email.trim(), password } });
      setUser(r.user);
      toast("Email updated");
      router.replace({ pathname: "/verify-email", params: { sent: r.verification_sent ? "1" : "0" } });
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View testID="edit-profile-screen" style={{ flex: 1, backgroundColor: colors.surface }}>
      <ScreenHeader title="Edit profile" />
      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: insets.bottom + spacing.xl }}>
        <Field label="Username" value={user?.username} editable={false} hint="Usernames can't be changed." testID="edit-username-input" />
        <Field label="Email address" icon="mail" value={email} onChangeText={setEmail} keyboardType="email-address" testID="edit-email-input" />
        <Field label="Current password" icon="lock" value={password} onChangeText={setPassword} secure testID="edit-password-input" />
        <Txt variant="caption" muted>
          Changing your email requires verifying the new address.
        </Txt>
        {error ? <Banner icon="alert-circle" tone="error" text={error} testID="edit-email-error" /> : null}
        <Button title="Save changes" variant="dark" onPress={submit} loading={loading} testID="edit-email-submit-button" />
      </KeyboardAwareScrollView>
    </View>
  );
}
