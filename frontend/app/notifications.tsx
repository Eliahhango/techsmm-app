import Feather from "@react-native-vector-icons/feather";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useEffect, useMemo } from "react";
import { Pressable, RefreshControl, SectionList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { EmptyState, ErrorState, ScreenHeader, SkeletonList, Txt } from "@/src/components/ui";
import { dayLabel, timeOnly } from "@/src/format";
import { spacing, useTheme } from "@/src/theme";

type Note = { id: string; kind: string; title: string; body: string; ref: { type?: string; id?: number }; read: boolean; created_at: string };
const ICONS: Record<string, string> = { orders: "package", payments: "credit-card", account: "user", announcements: "volume-2", support: "message-circle" };

export default function Notifications() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["notifications"], queryFn: () => api<{ notifications: Note[] }>("/notifications").then((r) => r.notifications) });

  useEffect(() => {
    if (q.data?.some((n) => !n.read)) {
      api("/notifications/read-all", { method: "POST" }).then(() => qc.invalidateQueries({ queryKey: ["dashboard"] })).catch(() => {});
    }
  }, [q.data, qc]);

  const sections = useMemo(() => {
    const map = new Map<string, Note[]>();
    (q.data ?? []).forEach((n) => {
      const k = dayLabel(n.created_at);
      map.set(k, [...(map.get(k) ?? []), n]);
    });
    return Array.from(map, ([title, data]) => ({ title, data }));
  }, [q.data]);

  const open = (n: Note) => {
    if (n.ref?.type === "order") router.push(`/order/${n.ref.id}`);
    else if (n.ref?.type === "deposit") router.push(`/deposit/${n.ref.id}`);
    else if (n.ref?.type === "ticket") router.push(`/support/${n.ref.id}`);
  };

  return (
    <View testID="notifications-screen" style={{ flex: 1, backgroundColor: colors.surface }}>
      <ScreenHeader title="Notifications" />
      {q.isLoading ? (
        <View style={{ padding: spacing.lg }}>
          <SkeletonList />
        </View>
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(n) => n.id}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: insets.bottom + spacing.xl }}
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.onSurface} />}
          renderSectionHeader={({ section }) => (
            <Txt variant="overline" muted style={{ paddingTop: spacing.xl, paddingBottom: spacing.sm }}>
              {section.title}
            </Txt>
          )}
          renderItem={({ item }) => (
            <Pressable testID={`notification-${item.id}`} onPress={() => open(item)} style={({ pressed }) => ({ flexDirection: "row", gap: spacing.md, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.divider, opacity: pressed ? 0.7 : 1 })}>
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: item.read ? colors.surfaceTertiary : colors.brand, alignItems: "center", justifyContent: "center" }}>
                <Feather name={(ICONS[item.kind] ?? "bell") as any} size={18} color={item.read ? colors.onSurface : colors.onBrand} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Txt variant="bodyMedium">{item.title}</Txt>
                {item.body ? (
                  <Txt variant="label" muted numberOfLines={2}>
                    {item.body}
                  </Txt>
                ) : null}
              </View>
              <Txt variant="caption" muted>
                {timeOnly(item.created_at)}
              </Txt>
            </Pressable>
          )}
          ListEmptyComponent={<EmptyState testID="notifications-empty" icon="bell" title="You're all caught up" message="Order, payment and support updates will appear here." />}
        />
      )}
    </View>
  );
}
