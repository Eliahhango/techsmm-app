import Feather from "@react-native-vector-icons/feather";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { Banner, Card, Chip, EmptyState, ErrorState, Skeleton, SkeletonList, StatusBadge, Txt } from "@/src/components/ui";
import { WalletCard } from "@/src/components/WalletCard";
import { shortDate, tzs } from "@/src/format";
import { usesNativeTabs } from "@/src/navigation";
import { radius, spacing, useTheme } from "@/src/theme";

export type Txn = { key: string; type: "deposit" | "order" | "refund"; id: number; amount_tzs: number; status: string; title: string; subtitle: string; reference?: string; created_at: string };
type WalletSummary = { balance_tzs: number; total_deposits: number; total_spent: number; pending_deposits: number; payments_enabled: boolean };

const FILTERS = ["All", "Deposits", "Spending", "Pending", "Failed"] as const;

export function TxnRow({ t }: { t: Txn }) {
  const { colors } = useTheme();
  const router = useRouter();
  const credit = t.amount_tzs > 0;
  const icon = t.type === "deposit" ? "arrow-down-left" : t.type === "refund" ? "rotate-ccw" : "arrow-up-right";
  return (
    <Pressable testID={`txn-row-${t.key}`} onPress={() => router.push(t.type === "deposit" ? `/deposit/${t.id}` : `/order/${t.id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: credit ? colors.brandTertiary : colors.surfaceTertiary, alignItems: "center", justifyContent: "center" }}>
        <Feather name={icon} size={18} color={colors.onSurface} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt variant="bodyMedium" numberOfLines={1}>
          {t.title}
        </Txt>
        <Txt variant="caption" muted numberOfLines={1}>
          {t.subtitle} · {shortDate(t.created_at)}
        </Txt>
      </View>
      <View style={{ alignItems: "flex-end", gap: 4 }}>
        <Txt variant="bodyMedium" numeric color={t.type === "deposit" && t.status !== "Approved" ? colors.muted : credit ? colors.success : colors.onSurface}>
          {tzs(t.amount_tzs, { sign: true })}
        </Txt>
        {t.type === "deposit" && t.status !== "Approved" ? <StatusBadge status={t.status} /> : null}
      </View>
    </Pressable>
  );
}

export default function Wallet() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;
  const summary = useQuery({ queryKey: ["wallet"], queryFn: () => api<WalletSummary>("/wallet") });
  const txns = useQuery({ queryKey: ["transactions"], queryFn: () => api<{ transactions: Txn[] }>("/transactions").then((r) => r.transactions) });

  const list = useMemo(() => {
    const all = txns.data ?? [];
    switch (filter) {
      case "Deposits":
        return all.filter((t) => t.type === "deposit" || t.type === "refund");
      case "Spending":
        return all.filter((t) => t.type === "order");
      case "Pending":
        return all.filter((t) => t.status === "Pending");
      case "Failed":
        return all.filter((t) => ["Failed", "Underpaid", "Rejected"].includes(t.status));
      default:
        return all;
    }
  }, [txns.data, filter]);

  const refresh = () => {
    summary.refetch();
    txns.refetch();
  };
  const s = summary.data;

  const header = (
    <View style={{ gap: spacing.xl, paddingBottom: spacing.md }}>
      {s ? <WalletCard balance={s.balance_tzs} subtitle="Currency · Tanzanian Shilling (TSH)" /> : <Skeleton height={190} style={{ borderRadius: radius.lg }} />}
      {s && !s.payments_enabled ? <Banner icon="alert-triangle" tone="warning" text="Mobile money top-ups are not connected yet." testID="wallet-payments-disabled" /> : null}
      {s?.pending_deposits ? <Banner icon="clock" tone="info" text={`${s.pending_deposits} payment${s.pending_deposits > 1 ? "s" : ""} awaiting confirmation`} testID="wallet-pending-banner" /> : null}
      <View style={{ flexDirection: "row", gap: spacing.md }}>
        {[
          { label: "Total deposits", value: s?.total_deposits, icon: "arrow-down-left", id: "deposits" },
          { label: "Total spending", value: s?.total_spent, icon: "arrow-up-right", id: "spent" },
        ].map((x) => (
          <Card key={x.id} style={{ flex: 1, padding: spacing.md, gap: spacing.sm }}>
            <Feather name={x.icon as any} size={18} color={colors.onSurface} />
            {s ? (
              <Txt variant="h3" numeric testID={`wallet-${x.id}`} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65}>
                {tzs(x.value)}
              </Txt>
            ) : (
              <Skeleton height={20} width={80} />
            )}
            <Txt variant="caption" muted>
              {x.label}
            </Txt>
          </Card>
        ))}
      </View>
      <View style={{ gap: spacing.md }}>
        <Txt variant="h2">Transactions</Txt>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ height: 56, flexGrow: 0, marginHorizontal: -spacing.lg }} contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg, alignItems: "center" }}>
          {FILTERS.map((f) => (
            <Chip key={f} label={f} active={filter === f} onPress={() => setFilter(f)} testID={`wallet-filter-${f.toLowerCase()}`} />
          ))}
        </ScrollView>
      </View>
    </View>
  );

  return (
    <View testID="wallet-screen" style={{ flex: 1, backgroundColor: colors.surface }}>
      <View style={{ paddingTop: insets.top + spacing.md, paddingHorizontal: spacing.lg, paddingBottom: spacing.md, backgroundColor: colors.surface }}>
        <Txt variant="title">Wallet</Txt>
      </View>
      {summary.isError && !s ? (
        <ErrorState error={summary.error} onRetry={refresh} />
      ) : (
        <FlatList
          data={txns.isLoading ? [] : list}
          keyExtractor={(t) => t.key}
          renderItem={({ item }) => <TxnRow t={item} />}
          ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: colors.divider }} />}
          ListHeaderComponent={header}
          contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: bottomChrome + spacing.xl }}
          refreshControl={<RefreshControl refreshing={summary.isRefetching} onRefresh={refresh} tintColor={colors.onSurface} />}
          ListEmptyComponent={txns.isLoading ? <SkeletonList rows={3} /> : <EmptyState testID="wallet-empty" icon="file-text" title="No transactions yet" message="Top-ups, order charges and refunds will appear here." />}
        />
      )}
    </View>
  );
}
