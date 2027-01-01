import Feather from "@react-native-vector-icons/feather";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { FlatList, RefreshControl, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { OrderCard } from "@/src/components/OrderCard";
import { Chip, EmptyState, ErrorState, IconButton, SkeletonList, Txt } from "@/src/components/ui";
import { Order, ORDER_STATUSES } from "@/src/format";
import { usesNativeTabs } from "@/src/navigation";
import { useT } from "@/src/i18n";
import { useToast } from "@/src/toast";
import { fonts, radius, spacing, useTheme } from "@/src/theme";

export default function Orders() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const t = useT();
  const [status, setStatus] = useState<string>("All");
  const [query, setQuery] = useState("");
  const [syncing, setSyncing] = useState(false);
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;

  const orders = useQuery({
    queryKey: ["orders", status, query],
    queryFn: () => {
      const p = new URLSearchParams();
      if (status !== "All") p.set("status", status);
      if (query.trim()) p.set("q", query.trim());
      return api<{ orders: Order[]; counts: Record<string, number> }>(`/orders?${p.toString()}`);
    },
    placeholderData: (prev) => prev,
  });

  const sync = async () => {
    setSyncing(true);
    try {
      const r = await api<{ updated: number }>("/orders/refresh", { method: "POST" });
      toast(r.updated ? `${r.updated} order${r.updated > 1 ? "s" : ""} updated` : "All orders are up to date", "info");
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setSyncing(false);
      orders.refetch();
    }
  };

  const counts = orders.data?.counts ?? {};
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <View testID="orders-screen" style={{ flex: 1, backgroundColor: colors.surface }}>
      <View style={{ paddingTop: insets.top + spacing.md, backgroundColor: colors.surface, gap: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.divider }}>
        <View style={{ paddingHorizontal: spacing.lg, gap: spacing.md }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Txt variant="title">My orders</Txt>
            <IconButton icon={syncing ? "loader" : "refresh-cw"} onPress={sync} testID="orders-sync-button" />
          </View>
          <View style={{ height: 48, borderRadius: radius.pill, backgroundColor: colors.surfaceTertiary, flexDirection: "row", alignItems: "center", paddingHorizontal: spacing.lg, gap: spacing.sm }}>
            <Feather name="search" size={18} color={colors.muted} />
            <TextInput testID="orders-search-input" value={query} onChangeText={setQuery} placeholder={t("Search by order ID, service or link")} placeholderTextColor={colors.muted} style={{ flex: 1, fontFamily: fonts.medium, fontSize: 15, color: colors.onSurface }} autoCapitalize="none" />
            {query ? <Feather name="x" size={18} color={colors.muted} onPress={() => setQuery("")} /> : null}
          </View>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ height: 56, flexGrow: 0 }} contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg, alignItems: "center" }}>
          {["All", ...ORDER_STATUSES].map((s) => (
            <Chip key={s} label={s} active={status === s} count={s === "All" ? total : counts[s] ?? 0} onPress={() => setStatus(s)} testID={`orders-filter-${s.toLowerCase().replace(" ", "-")}`} />
          ))}
        </ScrollView>
      </View>
      {orders.isLoading ? (
        <View style={{ padding: spacing.lg }}>
          <SkeletonList />
        </View>
      ) : orders.isError ? (
        <ErrorState error={orders.error} onRetry={() => orders.refetch()} />
      ) : (
        <FlatList
          data={orders.data?.orders ?? []}
          keyExtractor={(o) => String(o.id)}
          renderItem={({ item }) => <OrderCard order={item} />}
          contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: bottomChrome + spacing.xl }}
          refreshControl={<RefreshControl refreshing={orders.isRefetching && !syncing} onRefresh={sync} tintColor={colors.onSurface} />}
          keyboardDismissMode="on-drag"
          ListEmptyComponent={
            <EmptyState
              testID="orders-empty"
              icon="clipboard"
              title={status === "All" && !query ? "No orders yet" : "Nothing here"}
              message={status === "All" && !query ? "Place your first order and track it here." : "No orders match this filter."}
              action={status === "All" && !query ? "New order" : undefined}
              onAction={() => router.navigate("/(tabs)/services")}
            />
          }
        />
      )}
    </View>
  );
}
