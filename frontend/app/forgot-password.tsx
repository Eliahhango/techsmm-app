import { useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { api } from "@/src/api";
import { AuthShell } from "@/src/components/AuthShell";
import { Banner, Button, Field } from "@/src/components/ui";
import { spacing } from "@/src/theme";

export default function ForgotPassword() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError("Enter the email linked to your account");
    setError(null);
    setLoading(true);
    try {
      await api("/auth/forgot-password", { method: "POST", body: { email: email.trim() } });
      router.replace({ pathname: "/reset-password", params: { email: email.trim() } });
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell testID="forgot-password-screen" title="Forgot password?" subtitle="Enter your email and we'll send a 6-digit code to reset your password." onBack={() => router.back()}>
      <Field label="Email" icon="mail" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" error={error} testID="forgot-email-input" onSubmitEditing={submit} />
      <Banner icon="shield" tone="brand" text="For your security we never confirm whether an email is registered." />
      <View style={{ flex: 1 }} />
      <Button title="Send reset code" variant="dark" onPress={submit} loading={loading} testID="forgot-submit-button" style={{ marginTop: spacing.md }} />
    </AuthShell>
  );
}
