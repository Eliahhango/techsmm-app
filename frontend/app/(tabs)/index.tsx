import Feather from "@react-native-vector-icons/feather";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useMemo } from "react";
import { Pressable, RefreshControl, ScrollView, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { OrderCard } from "@/src/components/OrderCard";
import { PlatformIcon } from "@/src/components/PlatformIcon";
import { Banner, Card, EmptyState, ErrorState, IconButton, SectionTitle, Skeleton, Txt } from "@/src/components/ui";
import { WalletCard } from "@/src/components/WalletCard";
import { greeting, Order, PLATFORMS, PlatformKey, platformOf, shortDate, tzs, tzsRate } from "@/src/format";
import { useFavorites, useServices } from "@/src/hooks";
import { FavoriteButton } from "@/src/components/FavoriteButton";
import { usesNativeTabs } from "@/src/navigation";
import { fonts, radius, spacing, useTheme } from "@/src/theme";

type Dashboard = {
  user: { username: string; balance_tzs: number; email_verified: boolean };
  total_orders: number;
  active_orders: number;
  completed_orders: number;
  recent_orders: Order[];
  unread_notifications: number;
  updates: { id: number; kind: string; message: string; created_at: string }[];
};

export default function Home() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user, setUser } = useAuth();
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;
  const dash = useQuery({
    queryKey: ["dashboard"],
    queryFn: async () => {
      const d = await api<Dashboard & { user: any }>("/dashboard");
      setUser(d.user);
      return d;
    },
  });
  const services = useServices();
  const favs = useFavorites();
  const favourites = useMemo(() => {
    const ids = favs.data ?? [];
    return (services.data ?? []).filter((s) => ids.includes(s.service)).sort((a, b) => ids.indexOf(b.service) - ids.indexOf(a.service));
  }, [favs.data, services.data]);

  const platforms = useMemo(() => {
    const keys = new Set<PlatformKey>();
    (services.data ?? []).forEach((s) => keys.add(platformOf(`${s.category} ${s.name}`)));
    return PLATFORMS.filter((p) => keys.has(p.key));
  }, [services.data]);

  const picks = useMemo(() => {
    const seen = new Set<string>();
    return (services.data ?? []).filter((s) => {
      const p = platformOf(`${s.category} ${s.name}`);
      if (seen.has(p)) return false;
      seen.add(p);
      return true;
    }).slice(0, 4);
  }, [services.data]);

  const d = dash.data;
  const name = d?.user.username ?? user?.username ?? "";

  return (
    <View testID="home-screen" style={{ flex: 1, backgroundColor: colors.surface }}>
      <View style={{ paddingTop: insets.top + spacing.md, paddingHorizontal: spacing.lg, paddingBottom: spacing.md, flexDirection: "row", alignItems: "center", gap: spacing.md, backgroundColor: colors.surface }}>
        <Pressable testID="home-avatar-button" onPress={() => router.push("/(tabs)/profile")} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surfaceInverse, alignItems: "center", justifyContent: "center" }}>
          <Txt variant="h3" color={colors.brand}>
            {name.slice(0, 1).toUpperCase()}
          </Txt>
        </Pressable>
        <View style={{ flex: 1 }}>
          <Txt variant="caption" muted>
            {greeting()}
          </Txt>
          <Txt variant="h3" numberOfLines={1} testID="home-greeting-name">
            {name}
          </Txt>
        </View>
        <IconButton icon="bell" testID="home-notifications-button" badge={!!d?.unread_notifications} onPress={() => router.push("/notifications")} />
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: bottomChrome + spacing.xl, gap: spacing.xl }}
        refreshControl={<RefreshControl refreshing={dash.isRefetching} onRefresh={() => { dash.refetch(); services.refetch(); }} tintColor={colors.onSurface} />}
        showsVerticalScrollIndicator={false}
      >
        {dash.isError && !d ? (
          <ErrorState error={dash.error} onRetry={() => dash.refetch()} />
        ) : (
          <>
            <Animated.View entering={FadeInDown.duration(400)}>
              {d ? <WalletCard balance={d.user.balance_tzs} subtitle="Tanzanian Shilling · Mobile money top-ups" /> : <Skeleton height={190} style={{ borderRadius: 24 }} />}
            </Animated.View>

            {d && !d.user.email_verified ? (
              <Banner icon="mail" tone="brand" text="Verify your email to secure your account." action="Verify" onPress={() => router.push("/verify-email")} testID="home-verify-banner" />
            ) : null}

            <Animated.View entering={FadeInDown.delay(80).duration(400)} style={{ flexDirection: "row", gap: spacing.md }}>
              {[
                { label: "Total orders", value: d?.total_orders, id: "total" },
                { label: "Active", value: d?.active_orders, id: "active" },
                { label: "Completed", value: d?.completed_orders, id: "completed" },
              ].map((s) => (
                <View key={s.id} style={{ flex: 1, backgroundColor: colors.surfaceSecondary, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.xs }}>
                  {d ? (
                    <Txt variant="h2" numeric testID={`home-stat-${s.id}`}>
                      {s.value}
                    </Txt>
                  ) : (
                    <Skeleton height={24} width={40} />
                  )}
                  <Txt variant="caption" muted numberOfLines={2} style={{ textAlign: "center", fontSize: 11, lineHeight: 14 }}>
                    {s.label}
                  </Txt>
                </View>
              ))}
            </Animated.View>

            {services.isError && (services.error as any)?.status === 503 ? (
              <Banner icon="link-2" tone="warning" text="The service catalogue isn't connected yet. Services will appear once the provider is linked." testID="home-catalogue-banner" />
            ) : null}

            {platforms.length ? (
              <View style={{ gap: spacing.md }}>
                <SectionTitle title="Platforms" action="See all" onAction={() => router.push("/(tabs)/services")} testID="home-platforms-see-all" />
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.lg, paddingRight: spacing.lg }}>
                  {platforms.map((p) => (
                    <Pressable key={p.key} testID={`home-platform-${p.key}`} onPress={() => router.push({ pathname: "/(tabs)/services", params: { platform: p.key } })} style={{ alignItems: "center", gap: spacing.sm, width: 72 }}>
                      <PlatformIcon platform={p.key} size={56} />
                      <Txt variant="caption" numberOfLines={1}>
                        {p.label}
                      </Txt>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            ) : null}

            {favourites.length ? (
              <View style={{ gap: spacing.md }} testID="home-favourites">
                <SectionTitle title="Your favourites" />
                {favourites.slice(0, 6).map((s) => (
                  <Card key={s.service} testID={`home-favourite-${s.service}`} onPress={() => router.push(`/service/${s.service}`)} style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
                    <PlatformIcon platform={platformOf(`${s.category} ${s.name}`)} size={40} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Txt variant="label" numberOfLines={2} style={{ fontFamily: fonts.semibold }}>
                        {s.name}
                      </Txt>
                      <Txt variant="caption" muted numeric>
                        {`${tzsRate(s.rate_tzs)} per 1,000`}
                      </Txt>
                    </View>
                    <FavoriteButton serviceId={s.service} />
                  </Card>
                ))}
              </View>
            ) : null}

            {picks.length ? (
              <View style={{ gap: spacing.md }}>
                <SectionTitle title="Start an order" />
                {picks.map((s) => (
                  <Card key={s.service} testID={`home-service-${s.service}`} onPress={() => router.push(`/service/${s.service}`)} style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
                    <PlatformIcon platform={platformOf(`${s.category} ${s.name}`)} size={40} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Txt variant="label" numberOfLines={2} style={{ fontFamily: fonts.semibold }}>
                        {s.name}
                      </Txt>
                      <Txt variant="caption" muted numeric>
                        {`${tzsRate(s.rate_tzs)} per 1,000`}
                      </Txt>
                    </View>
                    <Feather name="chevron-right" size={18} color={colors.muted} />
                  </Card>
                ))}
              </View>
            ) : null}

            <View style={{ gap: spacing.md }}>
              <SectionTitle title="Recent orders" action={d?.recent_orders.length ? "View all" : undefined} onAction={() => router.push("/(tabs)/orders")} testID="home-orders-view-all" />
              {!d ? (
                <Skeleton height={110} style={{ borderRadius: radius.lg }} />
              ) : d.recent_orders.length ? (
                d.recent_orders.map((o) => <OrderCard key={o.id} order={o} />)
              ) : (
                <Card>
                  <EmptyState testID="home-orders-empty" icon="package" title="No orders yet" message="Your orders will show up here with live status." action="Explore services" onAction={() => router.push("/(tabs)/services")} />
                </Card>
              )}
            </View>

            {d?.updates.length ? (
              <View style={{ gap: spacing.md }}>
                <SectionTitle title="Platform updates" />
                <Card style={{ paddingVertical: spacing.sm }}>
                  {d.updates.map((u, i) => (
                    <View key={u.id} style={{ flexDirection: "row", gap: spacing.md, paddingVertical: spacing.md, borderBottomWidth: i === d.updates.length - 1 ? 0 : 1, borderBottomColor: colors.divider }}>
                      <Feather name={u.kind === "new" ? "plus-circle" : u.kind === "disabled" ? "slash" : u.kind === "decreased" ? "trending-down" : "trending-up"} size={18} color={colors.onSurface} />
                      <View style={{ flex: 1 }}>
                        <Txt variant="label">{u.message}</Txt>
                        <Txt variant="caption" muted>
                          {shortDate(u.created_at)}
                        </Txt>
                      </View>
                    </View>
                  ))}
                </Card>
              </View>
            ) : null}

            <Card onPress={() => router.push("/referrals")} testID="home-referral-card" style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
              <Feather name="gift" size={22} color={colors.onSurface} />
              <View style={{ flex: 1 }}>
                <Txt variant="h3">Invite friends, earn TSH 1,000</Txt>
                <Txt variant="caption" muted>
                  {"Share your code. You get credit when a friend's first top-up completes."}
                </Txt>
              </View>
              <Feather name="arrow-right" size={18} color={colors.onSurface} />
            </Card>

            <Card onPress={() => router.push("/support")} testID="home-support-card" style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, backgroundColor: colors.brandTertiary, borderColor: colors.brandTertiary }}>
              <Feather name="message-circle" size={22} color={colors.onBrandTertiary} />
              <View style={{ flex: 1 }}>
                <Txt variant="h3">Need a hand?</Txt>
                <Txt variant="caption">Our support team answers tickets about orders, refills and payments.</Txt>
              </View>
              <Feather name="arrow-right" size={18} color={colors.onBrandTertiary} />
            </Card>
          </>
        )}
      </ScrollView>
    </View>
  );
}
