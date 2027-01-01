import Feather from "@react-native-vector-icons/feather";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ComponentRef, useEffect, useRef, useState } from "react";
import { Pressable, TextInput, useWindowDimensions, View } from "react-native";

import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { AuthShell } from "@/src/components/AuthShell";
import { Banner, Button, Txt } from "@/src/components/ui";
import { useToast } from "@/src/toast";
import { fonts, radius, spacing, useTheme } from "@/src/theme";

const LENGTH = 6;

export default function VerifyEmail() {
  const router = useRouter();
  const toast = useToast();
  const { colors } = useTheme();
  const { user, refreshUser } = useAuth();
  const params = useLocalSearchParams<{ sent?: string; from?: string }>();
  const { width } = useWindowDimensions();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [code, setCode] = useState("");
  const [focused, setFocused] = useState(false);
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
      setCode("");
      setError(null);
      toast("A new code is on its way");
    } catch (e: any) {
      toast(e.message, "error");
    }
  };

  // Keep six boxes inside the form column on every screen width.
  const column = Math.min(width, 520) - 48;
  const boxWidth = Math.max(40, Math.min(52, Math.floor((column - 5 * spacing.sm) / LENGTH)));
  const boxHeight = boxWidth + 10;
  const activeIndex = Math.min(code.length, LENGTH - 1);

  return (
    <AuthShell testID="verify-email-screen" title="Verify your email" subtitle="Enter the 6-digit code we sent to your email." onBack={params.from === "signup" ? undefined : () => router.back()}>
      <View style={{ alignItems: "center", gap: spacing.md, paddingTop: spacing.sm }}>
        <View style={{ width: 72, height: 72, borderRadius: 24, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" }}>
          <Feather name="mail" size={30} color={colors.onBrand} />
        </View>
        <View style={{ alignItems: "center", gap: 4 }}>
          <Txt variant="caption" muted>
            Code sent to
          </Txt>
          <Txt variant="bodyMedium" style={{ fontFamily: fonts.semibold }} numberOfLines={1} testID="verify-email-address">
            {user?.email ?? "your email"}
          </Txt>
          <Pressable onPress={() => router.push("/account/email")} hitSlop={8} testID="verify-change-email-link" style={{ paddingVertical: 4 }}>
            <Txt variant="label" style={{ fontFamily: fonts.semibold, textDecorationLine: "underline" }}>
              Wrong email? Change it
            </Txt>
          </Pressable>
        </View>
      </View>

      {params.sent === "0" ? <Banner icon="alert-triangle" tone="warning" text="We couldn't send the code just now. Tap resend to try again." /> : null}

      <View style={{ gap: spacing.sm }}>
        <Pressable
          onPress={() => input.current?.focus()}
          accessibilityLabel="6-digit verification code"
          style={{ flexDirection: "row", justifyContent: "center", gap: spacing.sm }}
        >
          {Array.from({ length: LENGTH }).map((_, i) => {
            const digit = code[i] ?? "";
            const isActive = focused && i === activeIndex;
            const borderColor = error ? colors.error : isActive ? colors.onSurface : digit ? colors.borderStrong : colors.border;
            return (
              <View
                key={i}
                style={{
                  width: boxWidth,
                  height: boxHeight,
                  borderRadius: radius.card,
                  borderWidth: isActive ? 2 : 1,
                  borderColor,
                  backgroundColor: digit ? colors.surface : colors.surfaceSecondary,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Txt variant="h2" numeric style={{ fontFamily: fonts.semibold, fontSize: 24, lineHeight: 30 }} color={digit ? colors.onSurface : colors.muted}>
                  {digit || "–"}
                </Txt>
              </View>
            );
          })}
          <TextInput
            ref={input}
            testID="verify-code-input"
            value={code}
            onChangeText={(t) => {
              setCode(t.replace(/\D/g, "").slice(0, LENGTH));
              if (error) setError(null);
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            keyboardType="number-pad"
            maxLength={LENGTH}
            caretHidden
            autoFocus
            onSubmitEditing={verify}
            style={{ position: "absolute", width: 1, height: 1, opacity: 0 }}
          />
        </Pressable>
        {error ? (
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}>
            <Feather name="alert-circle" size={14} color={colors.error} />
            <Txt variant="caption" color={colors.error} style={{ flexShrink: 1 }} testID="verify-code-error">
              {error}
            </Txt>
          </View>
        ) : null}
      </View>

      <View style={{ alignItems: "center", gap: 6 }}>
        <Txt variant="caption" muted style={{ textAlign: "center" }}>
          Check your spam or promotions folder if you don&apos;t see the email.
        </Txt>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
          <Txt variant="label" muted>
            Didn&apos;t get it?
          </Txt>
          <Pressable onPress={cooldown > 0 ? undefined : resend} disabled={cooldown > 0} hitSlop={8} testID="verify-resend-button" style={{ paddingVertical: 4, opacity: cooldown > 0 ? 0.45 : 1 }}>
            <Txt variant="label" style={{ fontFamily: fonts.semibold }}>
              {cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code"}
            </Txt>
          </Pressable>
        </View>
      </View>

      <View style={{ flex: 1, minHeight: spacing.lg }} />
      <View style={{ gap: spacing.md }}>
        <Button title="Verify email" variant="dark" onPress={verify} loading={loading} testID="verify-submit-button" />
        <Button title="Do this later" variant="ghost" onPress={leave} testID="verify-skip-button" />
      </View>
    </AuthShell>
  );
}
