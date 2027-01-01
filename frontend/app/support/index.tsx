import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { FlatList, RefreshControl, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { Button, Card, EmptyState, ErrorState, ScreenHeader, SkeletonList, StatusBadge, Txt } from "@/src/components/ui";
import { shortDate } from "@/src/format";
import { useT } from "@/src/i18n";
import { spacing, useTheme } from "@/src/theme";

type Ticket = { id: number; subject: string; category: string; status: string; related_order_id: number | null; updated_at: string };

export default function Tickets() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const t = useT();
  const q = useQuery({ queryKey: ["tickets"], queryFn: () => api<{ tickets: Ticket[] }>("/tickets").then((r) => r.tickets) });

  return (
    <View testID="support-screen" style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ScreenHeader title="Support" />
      {q.isLoading ? (
        <View style={{ padding: spacing.lg }}>
          <SkeletonList rows={3} />
        </View>
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : (
        <FlatList
          data={q.data}
          keyExtractor={(t) => String(t.id)}
          contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: insets.bottom + 100 }}
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.onSurface} />}
          ListHeaderComponent={
            <Txt muted style={{ marginBottom: spacing.sm }}>
              Questions about an order, refill or payment? Open a ticket and our team will reply here.
            </Txt>
          }
          renderItem={({ item }) => (
            <Card testID={`ticket-card-${item.id}`} onPress={() => router.push(`/support/${item.id}`)} style={{ gap: spacing.sm }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Txt variant="label" muted numeric>
                  #{item.id} · {t(`cat:${item.category}`)}
                </Txt>
                <StatusBadge status={item.status} />
              </View>
              <Txt variant="h3" numberOfLines={1}>
                {item.subject}
              </Txt>
              <Txt variant="caption" muted>
                {item.related_order_id ? `${t(`Order #${item.related_order_id}`)} · ` : ""}{t("Updated")} {shortDate(item.updated_at)}
              </Txt>
            </Card>
          )}
          ListEmptyComponent={<EmptyState testID="support-empty" icon="message-circle" title="No tickets yet" message="When you contact support, your conversations will appear here." />}
        />
      )}
      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: insets.bottom + spacing.lg, borderTopWidth: 1, borderTopColor: colors.borderSubtle, backgroundColor: colors.surface }}>
        <Button title="New ticket" icon="plus" variant="dark" onPress={() => router.push("/support/new")} testID="support-new-ticket-button" />
      </View>
    </View>
  );
}
