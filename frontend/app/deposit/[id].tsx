import Feather from "@react-native-vector-icons/feather";
import { useQuery } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { useLocalSearchParams } from "expo-router";
import { RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { Button, Card, ErrorState, InfoRow, ScreenHeader, Skeleton, StatusBadge, Txt } from "@/src/components/ui";
import { dateTime, tzs } from "@/src/format";
import { useToast } from "@/src/toast";
import { radius, spacing, useTheme } from "@/src/theme";

type Deposit = { id: number; amount_tzs: number; paid_tzs?: number; status: string; method_label: string; phone: string; provider_reference: string | null; created_at: string; approved_at?: string };

export default function DepositDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const q = useQuery({ queryKey: ["deposit", id], queryFn: () => api<{ deposit: Deposit }>(`/deposits/${id}`).then((r) => r.deposit) });
  const d = q.data;
  const masked = d?.phone ? `${d.phone.slice(0, 5)}•••${d.phone.slice(-3)}` : "—";

  return (
    <View testID="deposit-detail-screen" style={{ flex: 1, backgroundColor: colors.surface }}>
      <ScreenHeader title="Transaction details" />
      {q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !d ? (
        <View style={{ padding: spacing.lg }}>
          <Skeleton height={320} style={{ borderRadius: radius.lg }} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.xl, paddingBottom: insets.bottom + spacing.xl }} refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.onSurface} />}>
          <View style={{ alignItems: "center", gap: spacing.sm, paddingVertical: spacing.lg }}>
            <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: colors.brandTertiary, alignItems: "center", justifyContent: "center" }}>
              <Feather name="arrow-down-left" size={24} color={colors.onBrandTertiary} />
            </View>
            <Txt variant="display" numeric testID="deposit-detail-amount" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ maxWidth: "100%", textAlign: "center" }}>
              {tzs(d.amount_tzs, { sign: true })}
            </Txt>
            <StatusBadge status={d.status} testID="deposit-detail-status" />
          </View>
          <Card style={{ paddingVertical: spacing.sm }}>
            <InfoRow
              label="Reference"
              value={
                <Txt
                  variant="label"
                  numeric
                  style={{ textAlign: "right", textDecorationLine: d.provider_reference ? "underline" : "none" }}
                  testID="deposit-detail-reference"
                  onPress={async () => {
                    if (!d.provider_reference) return;
                    await Clipboard.setStringAsync(d.provider_reference);
                    toast("Reference copied", "info");
                  }}
                >
                  {d.provider_reference ?? "—"}
                </Txt>
              }
            />
            <InfoRow label="Payment method" value={d.method_label} />
            <InfoRow label="Phone" value={masked} mono />
            <InfoRow label="Created" value={dateTime(d.created_at)} />
            {d.approved_at ? <InfoRow label="Completed" value={dateTime(d.approved_at)} /> : null}
            {d.paid_tzs && d.paid_tzs !== d.amount_tzs ? <InfoRow label="Amount paid" value={tzs(d.paid_tzs)} mono /> : null}
            <InfoRow label="Description" value="Wallet top-up via Snippe" />
            <InfoRow label="Receipt no." value={`TSMM-D${String(d.id).padStart(6, "0")}`} mono last />
          </Card>
          {d.status === "Pending" ? <Button title="Check payment status" icon="refresh-cw" variant="secondary" onPress={() => q.refetch()} testID="deposit-detail-check-button" /> : null}
          {d.status === "Underpaid" ? (
            <Txt variant="caption" muted>
              The amount received was lower than requested, so it wasn&apos;t credited automatically. Open a support ticket with this reference.
            </Txt>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}
