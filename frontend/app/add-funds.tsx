import Feather from "@react-native-vector-icons/feather";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import Animated, { ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { Banner, Button, Card, Chip, Field, InfoRow, ScreenHeader, Txt } from "@/src/components/ui";
import { num, tzs } from "@/src/format";
import { fonts, radius, spacing, useTheme } from "@/src/theme";

type Methods = { enabled: boolean; min_tzs: number; max_tzs: number; methods: { id: string; label: string; providers: string[] }[] };
type Deposit = { id: number; amount_tzs: number; status: string; provider_reference: string | null; phone: string };

const NETWORK_LOGOS: Record<string, number> = {
  "M-Pesa": require("../assets/images/networks/mpesa.svg"),
  "Airtel Money": require("../assets/images/networks/airtel.svg"),
  "Mixx by Yas": require("../assets/images/networks/yas.svg"),
  Halotel: require("../assets/images/networks/halotel.png"),
};

const QUICK = [5000, 10000, 25000, 50000, 100000];

export default function AddFunds() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const qc = useQueryClient();
  const { refreshUser } = useAuth();
  const methods = useQuery({ queryKey: ["payment-methods"], queryFn: () => api<Methods>("/payment-methods") });
  const [amount, setAmount] = useState("");
  const [phone, setPhone] = useState("");
  const [errors, setErrors] = useState<{ amount?: string; phone?: string; form?: string }>({});
  const [loading, setLoading] = useState(false);
  const [deposit, setDeposit] = useState<Deposit | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const m = methods.data;
  const value = parseInt(amount || "0", 10) || 0;

  useEffect(() => {
    if (!deposit || deposit.status !== "Pending") return;
    timer.current = setInterval(async () => {
      setElapsed((e) => e + 4);
      try {
        const r = await api<{ deposit: Deposit }>(`/deposits/${deposit.id}`);
        if (r.deposit.status !== "Pending") {
          setDeposit(r.deposit);
          ["wallet", "transactions", "dashboard"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
          refreshUser().catch(() => {});
        }
      } catch {}
    }, 4000);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [deposit, qc, refreshUser]);

  const submit = async () => {
    if (!m) return;
    const e: typeof errors = {};
    if (value < m.min_tzs || value > m.max_tzs) e.amount = `Enter an amount between ${tzs(m.min_tzs)} and ${tzs(m.max_tzs)}`;
    const digits = phone.replace(/\D/g, "");
    if (!/^(0\d{9}|255\d{9}|[67]\d{8})$/.test(digits)) e.phone = "Enter a Tanzanian mobile number, e.g. 0712 345 678";
    setErrors(e);
    if (Object.keys(e).length) return;
    setLoading(true);
    try {
      const r = await api<{ deposit: Deposit }>("/deposit", { method: "POST", body: { amount: value, phone: digits } });
      setElapsed(0);
      setDeposit(r.deposit);
    } catch (err: any) {
      setErrors({ form: err.message });
    } finally {
      setLoading(false);
    }
  };

  if (deposit) {
    const pending = deposit.status === "Pending";
    const ok = deposit.status === "Approved";
    return (
      <View testID="deposit-status-screen" style={{ flex: 1, backgroundColor: colors.surface }}>
        <ScreenHeader title="Payment" />
        <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.xl, paddingBottom: insets.bottom + spacing.xl }}>
          <View style={{ alignItems: "center", gap: spacing.md, paddingVertical: spacing.xl }}>
            <Animated.View entering={ZoomIn} style={{ width: 88, height: 88, borderRadius: 44, backgroundColor: ok ? colors.brand : pending ? colors.surfaceTertiary : `${colors.error}1A`, alignItems: "center", justifyContent: "center" }}>
              {pending ? <ActivityIndicator size="large" color={colors.onSurface} /> : <Feather name={ok ? "check" : "x"} size={38} color={ok ? colors.onBrand : colors.error} />}
            </Animated.View>
            <Txt variant="title" testID="deposit-status-title">
              {pending ? "Approve on your phone" : ok ? "Funds added" : "Payment not completed"}
            </Txt>
            <Txt muted style={{ textAlign: "center" }}>
              {pending
                ? `A payment prompt was sent to ${deposit.phone}. Enter your mobile money PIN to confirm ${tzs(deposit.amount_tzs)}.`
                : ok
                  ? `${tzs(deposit.amount_tzs)} is now in your wallet.`
                  : "The payment was declined, cancelled or expired. No money was added to your wallet."}
            </Txt>
          </View>
          <Card style={{ paddingVertical: spacing.sm }}>
            <InfoRow label="Amount" value={tzs(deposit.amount_tzs)} mono />
            <InfoRow label="Method" value="Mobile money · Snippe" />
            <InfoRow label="Phone" value={deposit.phone} mono />
            <InfoRow label="Reference" value={deposit.provider_reference ?? "—"} mono testID="deposit-status-reference" />
            <InfoRow label="Deposit ID" value={`#${deposit.id}`} mono last />
          </Card>
          {pending && elapsed > 90 ? <Banner icon="clock" tone="info" text="Still waiting. If you didn't get a prompt, dial your provider's menu to check pending approvals, or try again." /> : null}
          <View style={{ gap: spacing.md }}>
            {ok ? <Button title="Back to wallet" variant="dark" onPress={() => router.replace("/(tabs)/wallet")} testID="deposit-done-button" /> : null}
            {!pending && !ok ? <Button title="Try again" variant="dark" onPress={() => setDeposit(null)} testID="deposit-retry-button" /> : null}
            <Button title="View receipt" variant="secondary" onPress={() => router.replace(`/deposit/${deposit.id}`)} testID="deposit-receipt-button" />
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <View testID="add-funds-screen" style={{ flex: 1, backgroundColor: colors.surface }}>
      <ScreenHeader title="Add funds" />
      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: spacing.lg, gap: spacing.xl, paddingBottom: insets.bottom + spacing.xl }}>
        {m && !m.enabled ? <Banner icon="alert-triangle" tone="warning" text="Mobile money payments are not connected yet. Please check back soon." testID="add-funds-disabled-banner" /> : null}
        <View style={{ gap: spacing.md }}>
          <Field
            label="Amount (TSH)"
            value={amount ? num(value) : ""}
            onChangeText={(t) => setAmount(t.replace(/\D/g, "").slice(0, 9))}
            keyboardType="number-pad"
            placeholder="0"
            error={errors.amount}
            hint={m ? `Minimum ${tzs(m.min_tzs)}` : undefined}
            testID="add-funds-amount-input"
            style={{ fontSize: 28, fontFamily: fonts.bold }}
          />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -spacing.lg }} contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg }}>
            {QUICK.map((q) => (
              <Chip key={q} label={num(q)} active={value === q} onPress={() => setAmount(String(q))} testID={`add-funds-quick-${q}`} />
            ))}
          </ScrollView>
        </View>

        <View style={{ gap: spacing.md }}>
          <Txt variant="label">Payment method</Txt>
          <Card testID="add-funds-method-snippe" style={{ gap: spacing.md, borderColor: colors.onSurface, borderWidth: 1.5 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" }}>
                <Feather name="smartphone" size={18} color={colors.onBrand} />
              </View>
              <View style={{ flex: 1 }}>
                <Txt variant="h3">Mobile money</Txt>
                <Txt variant="caption" muted>
                  Secured by Snippe · instant prompt
                </Txt>
              </View>
              <Feather name="check-circle" size={20} color={colors.onSurface} />
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              {(m?.methods[0]?.providers ?? ["M-Pesa", "Airtel Money", "Mixx by Yas", "Halotel"]).map((p) => (
                <View key={p} testID={`network-${p.toLowerCase().replace(/\s+/g, "-")}`} style={{ width: "47%", flexGrow: 1, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 8, height: 52, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface }}>
                  {NETWORK_LOGOS[p] ? <Image source={NETWORK_LOGOS[p]} style={{ width: 34, height: 22 }} contentFit="contain" accessibilityLabel={`${p} logo`} /> : null}
                  <Txt variant="caption" style={{ fontFamily: fonts.medium, flex: 1, fontSize: 11, lineHeight: 14 }} numberOfLines={2}>
                    {p}
                  </Txt>
                </View>
              ))}
            </View>
          </Card>
        </View>

        <Field label="Mobile money number" icon="phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="0712 345 678" error={errors.phone} testID="add-funds-phone-input" />

        <Card style={{ gap: spacing.md, backgroundColor: colors.surfaceSecondary }}>
          <Txt variant="h3">How it works</Txt>
          {["Enter the amount and your mobile money number.", "You'll get a payment prompt on your phone.", "Enter your PIN to approve — your wallet updates automatically."].map((t, i) => (
            <View key={t} style={{ flexDirection: "row", gap: spacing.md }}>
              <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: colors.surfaceInverse, alignItems: "center", justifyContent: "center" }}>
                <Txt variant="caption" color={colors.brand} style={{ fontFamily: fonts.bold }}>
                  {i + 1}
                </Txt>
              </View>
              <Txt variant="label" style={{ flex: 1 }}>
                {t}
              </Txt>
            </View>
          ))}
        </Card>

        {errors.form ? <Banner icon="alert-circle" tone="error" text={errors.form} testID="add-funds-error" /> : null}
        <Button title={value ? `Pay ${tzs(value)}` : "Continue"} variant="dark" onPress={submit} loading={loading} disabled={!m?.enabled} testID="add-funds-submit-button" />
      </KeyboardAwareScrollView>
    </View>
  );
}
