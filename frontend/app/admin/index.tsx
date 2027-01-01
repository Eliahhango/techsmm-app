import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Redirect, useRouter } from "expo-router";
import { useAuth } from "@/src/auth";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { Button, Card, Chip, ConfirmSheet, EmptyState, ErrorState, ScreenHeader, Skeleton, StatusBadge, Txt } from "@/src/components/ui";
import { dateTime, shortDate, tzs } from "@/src/format";
import { useToast } from "@/src/toast";
import { useT } from "@/src/i18n";
import { fonts, spacing, useTheme } from "@/src/theme";

type Overview = { today_sales: number; today_deposits: number; today_orders: number; users: number; pending_deposits: number; open_tickets: number; daily: { date: string; sales: number; deposits: number }[] };
type Dep = { id: number; amount_tzs: number; status: string; username: string; phone: string; provider_reference: string | null; created_at: string };
type Ticket = { id: number; subject: string; status: string; username: string; updated_at: string; related_order_id: number | null };

export default function Admin() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const qc = useQueryClient();
  const [tab, setTab] = useState<"deposits" | "tickets">("deposits");
  const [busy, setBusy] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [confirmDep, setConfirmDep] = useState<{ id: number; action: "approve" | "reject" } | null>(null);
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const tr = useT();
  const ov = useQuery({ queryKey: ["admin-overview"], enabled: isAdmin, retry: false, queryFn: () => api<Overview>("/admin/overview") });
  const deps = useQuery({ queryKey: ["admin-deposits"], enabled: isAdmin, retry: false, queryFn: () => api<{ deposits: Dep[] }>("/admin/deposits?status=Pending").then((r) => r.deposits) });
  const tickets = useQuery({ queryKey: ["admin-tickets"], enabled: isAdmin, retry: false, queryFn: () => api<{ tickets: Ticket[] }>("/admin/tickets").then((r) => r.tickets) });

  const refresh = () => {
    ov.refetch();
    deps.refetch();
    tickets.refetch();
  };
  const act = async (key: string, path: string, msg: string) => {
    setBusy(key);
    try {
      await api(path, { method: "POST" });
      toast(msg);
      refresh();
      qc.invalidateQueries({ queryKey: ["wallet"] });
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setBusy(null);
    }
  };

  const confirmDeposit = async () => {
    if (!confirmDep) return;
    const { id, action } = confirmDep;
    await act(`${action === "approve" ? "a" : "r"}${id}`, `/admin/deposits/${id}/${action}`, action === "approve" ? "Deposit approved" : "Deposit rejected");
    setConfirmDep(null);
  };

  if (user && !isAdmin) return <Redirect href="/(tabs)" />;
  const o = ov.data;
  const daily = o?.daily ?? [];
  const max = Math.max(1, ...daily.map((d) => d.sales));
  const selected = selectedDay === null ? Math.max(0, daily.length - 1) : selectedDay;
  const selectedEntry = daily[selected];

  return (
    <View testID="admin-screen" style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ScreenHeader title="Owner admin" />
      {ov.isError ? (
        <ErrorState error={ov.error} onRetry={refresh} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.xl, paddingBottom: insets.bottom + spacing.xl }} refreshControl={<RefreshControl refreshing={ov.isRefetching} onRefresh={refresh} tintColor={colors.onSurface} />}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md }}>
            {[
              { label: "Today's sales", value: o ? tzs(o.today_sales) : null, id: "sales" },
              { label: "Today's deposits", value: o ? tzs(o.today_deposits) : null, id: "deposits" },
              { label: "Orders", value: o ? String(o.today_orders) : null, id: "orders" },
              { label: "Users", value: o ? String(o.users) : null, id: "users" },
            ].map((s) => (
              <Card key={s.id} style={{ width: "48%", flexGrow: 1, padding: spacing.lg, gap: 4, ...(s.id === "sales" ? { backgroundColor: colors.surfaceInverse, borderColor: colors.surfaceInverse } : {}) }}>
                {s.value ? (
                  <Txt variant="h2" numeric color={s.id === "sales" ? colors.brand : undefined} testID={`admin-stat-${s.id}`} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65}>
                    {s.value}
                  </Txt>
                ) : (
                  <Skeleton height={24} width={90} />
                )}
                <Txt variant="caption" color={s.id === "sales" ? colors.mutedInverse : colors.muted}>
                  {s.label}
                </Txt>
              </Card>
            ))}
          </View>

          <Card style={{ gap: spacing.md }}>
            <Txt variant="h3">Last 7 days</Txt>
            {selectedEntry ? (
              <View style={{ gap: 2 }}>
                <Txt variant="label" style={{ fontFamily: fonts.mono }}>
                  {new Date(selectedEntry.date).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" })}
                </Txt>
                <Txt variant="caption" muted>
                  {`Sales ${tzs(selectedEntry.sales)} · Deposits ${tzs(selectedEntry.deposits)}`}
                </Txt>
              </View>
            ) : null}
            <View style={{ flexDirection: "row", alignItems: "flex-end", height: 120, gap: spacing.sm }} testID="admin-sales-chart">
              {daily.map((d, i) => (
                <Pressable key={d.date} onPress={() => setSelectedDay(i)} style={{ flex: 1, alignItems: "center", gap: 6 }}>
                  <View style={{ width: "100%", height: Math.max(4, (d.sales / max) * 96), borderRadius: 6, backgroundColor: i === selected ? colors.surfaceInverse : d.sales ? colors.brandSecondary : colors.surfaceTertiary, borderWidth: i === selected ? 1 : 0, borderColor: colors.brand }} />
                  <Txt variant="caption" muted style={{ fontSize: 10, color: i === selected ? colors.onSurface : colors.muted }}>
                    {new Date(d.date).toLocaleDateString("en-GB", { weekday: "short" })}
                  </Txt>
                </Pressable>
              ))}
            </View>
            <Txt variant="caption" muted>
              Net order sales (charges minus refunds) per day. Tap a bar for details.
            </Txt>
          </Card>

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            <Chip label="Pending deposits" count={o?.pending_deposits} active={tab === "deposits"} onPress={() => setTab("deposits")} testID="admin-tab-deposits" />
            <Chip label="Open tickets" count={o?.open_tickets} active={tab === "tickets"} onPress={() => setTab("tickets")} testID="admin-tab-tickets" />
          </View>

          {tab === "deposits" ? (
            deps.data?.length ? (
              deps.data.map((d) => (
                <Card key={d.id} testID={`admin-deposit-${d.id}`} style={{ gap: spacing.md }}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                    <Txt variant="h3" numeric>
                      {tzs(d.amount_tzs)}
                    </Txt>
                    <StatusBadge status={d.status} />
                  </View>
                  <Txt variant="caption" muted>
                    #{d.id} · {d.username} · {d.phone} · {dateTime(d.created_at)}
                  </Txt>
                  <Txt variant="caption" muted>
                    Ref {d.provider_reference ?? "—"}
                  </Txt>
                  <View style={{ flexDirection: "row", gap: spacing.md }}>
                    <Button title="Approve" small variant="primary" style={{ flex: 1 }} loading={busy === `a${d.id}`} onPress={() => setConfirmDep({ id: d.id, action: "approve" })} testID={`admin-approve-${d.id}`} />
                    <Button title="Reject" small variant="danger" style={{ flex: 1 }} loading={busy === `r${d.id}`} onPress={() => setConfirmDep({ id: d.id, action: "reject" })} testID={`admin-reject-${d.id}`} />
                  </View>
                </Card>
              ))
            ) : (
              <EmptyState testID="admin-deposits-empty" icon="check-circle" title="No pending deposits" message="Payments confirmed by Snippe are credited automatically." />
            )
          ) : tickets.data?.length ? (
            tickets.data.map((t) => (
              <Card key={t.id} testID={`admin-ticket-${t.id}`} onPress={() => router.push(`/support/${t.id}`)} style={{ gap: spacing.sm }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Txt variant="label" muted>
                    #{t.id} · {t.username}
                  </Txt>
                  <StatusBadge status={t.status} />
                </View>
                <Txt variant="h3" numberOfLines={1}>
                  {t.subject}
                </Txt>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Txt variant="caption" muted>
                    {tr("Updated")} {shortDate(t.updated_at)}
                  </Txt>
                  {t.status !== "Closed" ? <Button title="Close ticket" small variant="secondary" loading={busy === `c${t.id}`} onPress={() => act(`c${t.id}`, `/admin/tickets/${t.id}/close`, "Ticket closed")} testID={`admin-close-${t.id}`} /> : null}
                </View>
              </Card>
            ))
          ) : (
            <EmptyState testID="admin-tickets-empty" icon="inbox" title="No tickets" message="Customer tickets will appear here." />
          )}
        </ScrollView>
      )}
      <ConfirmSheet
        testID="admin-deposit-confirm"
        visible={!!confirmDep}
        onClose={() => setConfirmDep(null)}
        title={confirmDep?.action === "reject" ? "Reject deposit?" : "Approve deposit?"}
        message={confirmDep?.action === "reject" ? "This deposit will be rejected." : "This deposit will be credited to the user's wallet."}
        confirm={confirmDep?.action === "reject" ? "Reject" : "Approve"}
        danger={confirmDep?.action === "reject"}
        loading={busy !== null}
        onConfirm={confirmDeposit}
      />
    </View>
  );
}
