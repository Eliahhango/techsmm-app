import Feather from "@react-native-vector-icons/feather";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { api } from "@/src/api";
import { AuthShell } from "@/src/components/AuthShell";
import { Banner, Button, Field, Txt } from "@/src/components/ui";
import { spacing, useTheme } from "@/src/theme";

type Errors = Partial<Record<"email" | "code" | "password" | "confirm" | "form", string>>;

export default function ResetPassword() {
  const router = useRouter();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(params.email ?? "");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async () => {
    const e: Errors = {};
    if (!email.trim()) e.email = "Enter your email";
    if (!/^\d{6}$/.test(code.trim())) e.code = "Enter the 6-digit code from your email";
    if (password.length < 8 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) e.password = "At least 8 characters with uppercase, lowercase and a number";
    if (confirm !== password) e.confirm = "Passwords do not match";
    setErrors(e);
    if (Object.keys(e).length) return;
    setLoading(true);
    try {
      await api("/auth/reset-password", { method: "POST", body: { email: email.trim(), code: code.trim(), password, password_confirmation: confirm } });
      setDone(true);
    } catch (err: any) {
      setErrors({ form: err.message });
    } finally {
      setLoading(false);
    }
  };

  if (done) {
    return (
      <AuthShell testID="reset-success-screen" title="Password updated" subtitle="You can now sign in with your new password.">
        <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" }}>
          <Feather name="check" size={32} color={colors.onBrand} />
        </View>
        <View style={{ flex: 1 }} />
        <Button title="Back to sign in" variant="dark" onPress={() => router.replace("/sign-in")} testID="reset-success-sign-in-button" />
      </AuthShell>
    );
  }

  return (
    <AuthShell testID="reset-password-screen" title="Reset password" subtitle="Enter the code we emailed you and choose a new password." onBack={() => router.back()}>
      {errors.form ? <Banner icon="alert-circle" tone="error" text={errors.form} testID="reset-error" /> : null}
      <View style={{ gap: spacing.lg }}>
        <Field label="Email" icon="mail" value={email} onChangeText={setEmail} keyboardType="email-address" error={errors.email} testID="reset-email-input" />
        <Field label="6-digit code" icon="hash" value={code} onChangeText={(t) => setCode(t.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" placeholder="000000" error={errors.code} testID="reset-code-input" />
        <Field label="New password" icon="lock" value={password} onChangeText={setPassword} secure error={errors.password} testID="reset-password-input" />
        <Field label="Confirm new password" icon="lock" value={confirm} onChangeText={setConfirm} secure error={errors.confirm} testID="reset-confirm-input" />
      </View>
      <Txt variant="label" muted onPress={() => router.replace("/forgot-password")} testID="reset-resend-link">
        Didn&apos;t get a code? Send again
      </Txt>
      <Button title="Update password" variant="dark" onPress={submit} loading={loading} testID="reset-submit-button" />
    </AuthShell>
  );
}
