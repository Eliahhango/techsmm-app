import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { useAuth } from "@/src/auth";
import { useLang, useT } from "@/src/i18n";
import { AuthShell } from "@/src/components/AuthShell";
import { Banner, Button, Field, Txt } from "@/src/components/ui";
import { fonts, spacing } from "@/src/theme";

type Errors = Partial<Record<"username" | "email" | "password" | "confirm" | "form", string>>;

export default function SignUp() {
  const router = useRouter();
  const { signUp } = useAuth();
  const { lang } = useLang();
  const t = useT();
  const params = useLocalSearchParams<{ ref?: string }>();
  const [referral, setReferral] = useState(params.ref ?? "");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    const e: Errors = {};
    if (!/^[a-zA-Z0-9_]{3,30}$/.test(username)) e.username = "3-30 letters, numbers or underscores";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) e.email = "Enter a valid email address";
    if (password.length < 8 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) e.password = "At least 8 characters with uppercase, lowercase and a number";
    if (confirm !== password) e.confirm = "Passwords do not match";
    setErrors(e);
    if (Object.keys(e).length) return;
    setLoading(true);
    try {
      const sent = await signUp({ username, email: email.trim(), password, password_confirmation: confirm, referral_code: referral.trim() || undefined, language: lang });
      router.replace({ pathname: "/verify-email", params: { sent: sent ? "1" : "0", from: "signup" } });
    } catch (err: any) {
      setErrors({ form: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell testID="sign-up-screen" title="Create account" subtitle="Start promoting across every platform from one wallet.">
      {errors.form ? <Banner icon="alert-circle" tone="error" text={errors.form} testID="sign-up-error" /> : null}
      <View style={{ gap: spacing.lg }}>
        <Field label="Username" icon="at-sign" value={username} onChangeText={setUsername} placeholder="yourname" error={errors.username} testID="sign-up-username-input" />
        <Field label="Email" icon="mail" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" error={errors.email} testID="sign-up-email-input" />
        <Field label="Password" icon="lock" value={password} onChangeText={setPassword} placeholder="Create a password" secure error={errors.password} hint="8+ characters, upper & lowercase, a number" testID="sign-up-password-input" />
        <Field label="Confirm password" icon="lock" value={confirm} onChangeText={setConfirm} placeholder="Repeat password" secure error={errors.confirm} testID="sign-up-confirm-input" />
        <Field label="Referral code (optional)" icon="gift" value={referral} onChangeText={(v) => setReferral(v.toUpperCase())} placeholder="ABC123" autoCapitalize="characters" testID="sign-up-referral-input" />
      </View>
      <View style={{ gap: spacing.lg }}>
        <Button title="Create account" variant="dark" onPress={submit} loading={loading} testID="sign-up-submit-button" />
        <Txt muted style={{ textAlign: "center" }}>
          {t("Already have an account?")}{" "}
          <Txt style={{ fontFamily: fonts.semibold }} onPress={() => router.replace("/sign-in")} testID="go-to-sign-in-link">
            Sign in
          </Txt>
        </Txt>
      </View>
    </AuthShell>
  );
}
