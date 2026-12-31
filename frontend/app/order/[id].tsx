import Feather from "@react-native-vector-icons/feather";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { reorderParams } from "@/src/components/OrderCard";
import { PlatformIcon } from "@/src/components/PlatformIcon";
import { Button, Card, ConfirmSheet, ErrorState, InfoRow, ScreenHeader, Skeleton, StatusBadge, Txt } from "@/src/components/ui";
import { dateTime, num, Order, platformOf, statusColor, tzs } from "@/src/format";
import { useToast } from "@/src/toast";
import { radius, spacing, useTheme } from "@/src/theme";

export default function OrderDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const qc = useQueryClient();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [busy, setBusy] = useState<"cancel" | "refill" | null>(null);
  const q = useQuery({ queryKey: ["order", id], queryFn: () => api<{ order: Order }>(`/orders/${id}`).then((r) => r.order) });
  const o = q.data;

  const invalidate = () => ["order", "orders", "dashboard", "wallet", "transactions"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));

  const cancel = async () => {
    setBusy("cancel");
    try {
      const r = await api<{ refunded_tzs: number }>(`/order/${id}/cancel`, { method: "POST" });
      toast(r.refunded_tzs ? `Order cancelled · ${tzs(r.refunded_tzs)} refunded` : "Order cancelled");
      invalidate();
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setBusy(null);
      setConfirmCancel(false);
    }
  };

  const refill = async () => {
    setBusy("refill");
    try {
      await api(`/order/${id}/refill`, { method: "POST" });
      toast("Refill requested");
      invalidate();
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setBusy(null);
    }
  };

  const quantity = o?.quantity ?? 0;
  const remains = o?.remains != null ? parseInt(o.remains, 10) || 0 : null;
  const delivered = o ? (o.status === "Completed" ? quantity : remains != null && o.status !== "Pending" ? Math.max(0, quantity - remains) : 0) : 0;
  const pct = quantity ? Math.min(100, Math.round((delivered / quantity) * 100)) : 0;

  return (
    <View testID="order-detail-screen" style={{ flex: 1, backgroundColor: colors.surface }}>
      <ScreenHeader title={o ? `Order #${o.id}` : "Order"} />
      {q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !o ? (
        <View style={{ padding: spacing.lg, gap: spacing.lg }}>
          <Skeleton height={160} style={{ borderRadius: radius.lg }} />
          <Skeleton height={260} style={{ borderRadius: radius.lg }} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: insets.bottom + spacing.xl, gap: spacing.xl }} refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.onSurface} />}>
          <Card style={{ gap: spacing.lg }}>
            <View style={{ flexDirection: "row", gap: spacing.md, alignItems: "center" }}>
              <PlatformIcon platform={platformOf(`${o.category} ${o.service_name}`)} size={48} />
              <View style={{ flex: 1, gap: 4 }}>
                <Txt variant="h3">{o.service_name}</Txt>
                <StatusBadge status={o.status} testID="order-detail-status" />
              </View>
            </View>
            <View style={{ gap: spacing.sm }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Txt variant="label" muted>
                  Progress
                </Txt>
                <Txt variant="label" numeric testID="order-detail-progress">
                  {num(delivered)} / {num(quantity)} · {pct}%
                </Txt>
              </View>
              <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.surfaceTertiary, overflow: "hidden" }}>
                <View style={{ height: 8, width: `${pct}%`, borderRadius: 4, backgroundColor: o.status === "Canceled" ? colors.error : colors.brandSecondary }} />
              </View>
              {o.status === "Pending" ? (
                <Txt variant="caption" muted>
                  Progress appears once the provider starts delivering.
                </Txt>
              ) : null}
            </View>
          </Card>

          <Card style={{ paddingVertical: spacing.sm }}>
            <InfoRow label="Order ID" value={`#${o.id}`} mono />
            <InfoRow label="Provider ref" value={o.techsmm_order_id} mono />
            <InfoRow
              label="Target link"
              value={
                <Txt
                  variant="label"
                  numberOfLines={2}
                  style={{ textAlign: "right", textDecorationLine: "underline" }}
                  onPress={async () => {
                    await Clipboard.setStringAsync(o.link);
                    toast("Link copied", "info");
                  }}
                  testID="order-detail-link"
                >
                  {o.link}
                </Txt>
              }
            />
            <InfoRow label="Quantity" value={num(o.quantity)} mono />
            <InfoRow label="Charge" value={tzs(o.charge_tzs)} mono testID="order-detail-charge" />
            {o.start_count != null ? <InfoRow label="Start count" value={num(o.start_count)} mono /> : null}
            {o.remains != null ? <InfoRow label="Remains" value={num(o.remains)} mono /> : null}
            {o.refunded ? <InfoRow label="Refunded" value={tzs(o.refund_tzs)} mono testID="order-detail-refund" /> : null}
            <InfoRow label="Refill" value={o.refill_requested_at ? `Requested ${dateTime(o.refill_requested_at)}` : o.refill_supported ? "Available after delivery" : "Not supported"} />
            <InfoRow label="Cancellation" value={o.can_cancel ? "Available" : o.cancel_supported ? "Not available now" : "Not supported"} />
            <InfoRow label="Created" value={dateTime(o.created_at)} last />
          </Card>

          <View style={{ gap: spacing.md }}>
            <Txt variant="h2">Status timeline</Txt>
            <Card>
              {(o.history ?? [{ status: o.status, at: o.created_at }]).map((h, i, arr) => (
                <View key={`${h.status}-${h.at}`} style={{ flexDirection: "row", gap: spacing.md }}>
                  <View style={{ alignItems: "center" }}>
                    <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: statusColor(h.status, colors), marginTop: 4 }} />
                    {i < arr.length - 1 ? <View style={{ width: 2, flex: 1, backgroundColor: colors.divider }} /> : null}
                  </View>
                  <View style={{ paddingBottom: i < arr.length - 1 ? spacing.lg : 0, flex: 1 }}>
                    <Txt variant="bodyMedium">{h.status}</Txt>
                    <Txt variant="caption" muted>
                      {dateTime(h.at)}
                    </Txt>
                  </View>
                </View>
              ))}
            </Card>
          </View>

          <View style={{ gap: spacing.md }}>
            <Button title="Order again" icon="repeat" variant="dark" onPress={() => router.push(reorderParams(o))} testID="order-detail-reorder-button" />
            {o.can_refill ? <Button title="Request refill" icon="rotate-ccw" variant="primary" onPress={refill} loading={busy === "refill"} testID="order-detail-refill-button" /> : null}
            {o.can_cancel ? <Button title="Cancel order" icon="x-circle" variant="danger" onPress={() => setConfirmCancel(true)} testID="order-detail-cancel-button" /> : null}
            <Button title="Get help with this order" icon="message-circle" variant="secondary" onPress={() => router.push({ pathname: "/support/new", params: { order: String(o.id) } })} testID="order-detail-support-button" />
          </View>
          <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "center" }}>
            <Feather name="info" size={14} color={colors.muted} />
            <Txt variant="caption" muted style={{ flex: 1 }}>
              Cancelled and partial orders are refunded to your wallet automatically for undelivered units.
            </Txt>
          </View>
        </ScrollView>
      )}
      <ConfirmSheet testID="cancel-order-sheet" visible={confirmCancel} onClose={() => setConfirmCancel(false)} title="Cancel this order?" message="We'll ask the provider to stop delivery. If accepted, the full charge returns to your wallet." confirm="Yes, cancel order" danger loading={busy === "cancel"} onConfirm={cancel} />
    </View>
  );
}
