import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { useAuth } from "@/src/auth";
import { useT } from "@/src/i18n";
import { AuthShell } from "@/src/components/AuthShell";
import { Banner, Button, Field, Txt } from "@/src/components/ui";
import { fonts, spacing } from "@/src/theme";

export default function SignIn() {
  const router = useRouter();
  const { signIn } = useAuth();
  const t = useT();
  const [identity, setIdentity] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ identity?: string; password?: string; form?: string }>({});
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    const e: typeof errors = {};
    if (!identity.trim()) e.identity = "Enter your email or username";
    if (!password) e.password = "Enter your password";
    setErrors(e);
    if (Object.keys(e).length) return;
    setLoading(true);
    try {
      await signIn(identity.trim(), password);
      router.replace("/(tabs)");
    } catch (err: any) {
      setErrors({ form: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell testID="sign-in-screen" title="Welcome back" subtitle="Sign in to manage your orders and wallet.">
      {errors.form ? <Banner icon="alert-circle" tone="error" text={errors.form} testID="sign-in-error" /> : null}
      <View style={{ gap: spacing.lg }}>
        <Field label="Email or username" icon="user" value={identity} onChangeText={setIdentity} placeholder="you@example.com" keyboardType="email-address" error={errors.identity} testID="sign-in-identity-input" />
        <Field label="Password" icon="lock" value={password} onChangeText={setPassword} placeholder="Your password" secure error={errors.password} testID="sign-in-password-input" onSubmitEditing={submit} />
        <Txt variant="label" style={{ alignSelf: "flex-end", fontFamily: fonts.semibold }} onPress={() => router.push("/forgot-password")} testID="forgot-password-link">
          Forgot password?
        </Txt>
      </View>
      <View style={{ height: spacing.xl }} />
      <View style={{ gap: spacing.lg }}>
        <Button title="Sign in" variant="dark" onPress={submit} loading={loading} testID="sign-in-submit-button" />
        <Txt muted style={{ textAlign: "center" }}>
          {t("New to TechSMM?")}{" "}
          <Txt style={{ fontFamily: fonts.semibold }} onPress={() => router.replace("/sign-up")} testID="go-to-sign-up-link">
            Create an account
          </Txt>
        </Txt>
      </View>
    </AuthShell>
  );
}
