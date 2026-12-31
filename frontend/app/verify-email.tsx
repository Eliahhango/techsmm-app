import Feather from "@react-native-vector-icons/feather";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { AuthShell } from "@/src/components/AuthShell";
import { Banner, Button, Field, Txt } from "@/src/components/ui";
import { useToast } from "@/src/toast";
import { fonts, spacing, useTheme } from "@/src/theme";

export default function VerifyEmail() {
  const router = useRouter();
  const toast = useToast();
  const { colors } = useTheme();
  const { user, refreshUser } = useAuth();
  const params = useLocalSearchParams<{ sent?: string; from?: string }>();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(params.sent === "0" ? 0 : 60);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const leave = () => (params.from === "signup" ? router.replace("/(tabs)") : router.back());

  const verify = async () => {
    if (!/^\d{6}$/.test(code)) return setError("Enter the 6-digit code");
    setError(null);
    setLoading(true);
    try {
      await api("/auth/verify-email", { method: "POST", body: { code } });
      await refreshUser();
      toast("Email verified");
      leave();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    try {
      await api("/auth/resend-verification", { method: "POST" });
      setCooldown(60);
      toast("A new code is on its way");
    } catch (e: any) {
      toast(e.message, "error");
    }
  };

  return (
    <AuthShell testID="verify-email-screen" title="Verify your email" subtitle={`We sent a 6-digit code to ${user?.email ?? "your email"}.`} onBack={params.from === "signup" ? undefined : () => router.back()}>
      <View style={{ width: 64, height: 64, borderRadius: 20, backgroundColor: colors.brandTertiary, alignItems: "center", justifyContent: "center" }}>
        <Feather name="mail" size={28} color={colors.onBrandTertiary} />
      </View>
      {params.sent === "0" ? <Banner icon="alert-triangle" tone="warning" text="We couldn't send the code just now. Tap resend to try again." /> : null}
      <Field
        value={code}
        onChangeText={(t) => setCode(t.replace(/\D/g, "").slice(0, 6))}
        keyboardType="number-pad"
        placeholder="••••••"
        error={error}
        testID="verify-code-input"
        style={{ fontSize: 26, letterSpacing: 12, fontFamily: fonts.semibold, textAlign: "center" }}
        onSubmitEditing={verify}
      />
      <Txt variant="label" muted={cooldown > 0} style={{ fontFamily: fonts.semibold }} onPress={cooldown > 0 ? undefined : resend} testID="verify-resend-button">
        {cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code"}
      </Txt>
      <View style={{ flex: 1 }} />
      <View style={{ gap: spacing.md }}>
        <Button title="Verify email" variant="dark" onPress={verify} loading={loading} testID="verify-submit-button" />
        <Button title="Do this later" variant="ghost" onPress={leave} testID="verify-skip-button" />
      </View>
    </AuthShell>
  );
}
