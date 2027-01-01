import Feather from "@react-native-vector-icons/feather";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { FlatList, RefreshControl, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FavoriteButton } from "@/src/components/FavoriteButton";
import { PlatformIcon } from "@/src/components/PlatformIcon";
import { Button, Card, Chip, EmptyState, ErrorState, SkeletonList, Txt } from "@/src/components/ui";
import { num, PLATFORMS, PlatformKey, platformOf, Service, serviceDescription, serviceIsNew, tzsRate } from "@/src/format";
import { useServices } from "@/src/hooks";
import { useT } from "@/src/i18n";
import { usesNativeTabs } from "@/src/navigation";
import { fonts, radius, spacing, useTheme } from "@/src/theme";

function ServiceCard({ s }: { s: Service }) {
  const router = useRouter();
  const { colors } = useTheme();
  const platform = platformOf(`${s.category} ${s.name}`);
  const isNew = serviceIsNew(s);
  const tags = [isNew && "NEW", s.refill && "Refill", s.cancel && "Cancel", s.type !== "Default" && s.type].filter(Boolean) as string[];
  return (
    <Card testID={`service-card-${s.service}`} onPress={() => router.push(`/service/${s.service}`)} style={{ gap: spacing.md }}>
      <View style={{ flexDirection: "row", gap: spacing.md }}>
        <PlatformIcon platform={platform} size={44} />
        <View style={{ flex: 1, gap: 4 }}>
          <Txt variant="h3" numberOfLines={2}>
            {s.name}
          </Txt>
          <Txt variant="caption" muted numberOfLines={2}>
            {serviceDescription(s)}
          </Txt>
        </View>
        <FavoriteButton serviceId={s.service} />
      </View>
      {tags.length ? (
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          {tags.map((t) => (
            <View key={t} style={{ paddingHorizontal: 10, height: 24, borderRadius: radius.pill, backgroundColor: t === "NEW" ? colors.brandTertiary : colors.surfaceTertiary, justifyContent: "center" }}>
              <Txt variant="caption" muted={t !== "NEW"} style={{ fontFamily: fonts.medium }}>
                {t}
              </Txt>
            </View>
          ))}
        </View>
      ) : null}
      <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: spacing.md }}>
        <View style={{ gap: 2, flex: 1 }}>
          <Txt variant="h2" numeric testID={`service-price-${s.service}`}>
            {tzsRate(s.rate_tzs)}
          </Txt>
          <Txt variant="caption" muted>
            per 1,000
          </Txt>
          <Txt variant="caption" muted numeric>
            {`Min ${num(s.min)} · Max ${num(s.max)}`}
          </Txt>
        </View>
        <Button title="Order" small variant="dark" testID={`service-order-button-${s.service}`} onPress={() => router.push(`/service/${s.service}`)} />
      </View>
    </Card>
  );
}

export default function Services() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ platform?: string }>();
  const t = useT();
  const { data, isLoading, isError, error, refetch, isRefetching } = useServices();
  const [query, setQuery] = useState("");
  const [platform, setPlatform] = useState<PlatformKey | "all">("all");
  const bottomChrome = usesNativeTabs ? insets.bottom : 0;

  useEffect(() => {
    if (params.platform) setPlatform(params.platform as PlatformKey);
  }, [params.platform]);

  const enriched = useMemo(() => (data ?? []).map((s) => ({ s, p: platformOf(`${s.category} ${s.name}`) })), [data]);
  const available = useMemo(() => {
    const keys = new Set(enriched.map((e) => e.p));
    const list = PLATFORMS.filter((p) => keys.has(p.key)).map((p) => ({ key: p.key as PlatformKey | "all", label: p.label }));
    if (keys.has("other")) list.push({ key: "other", label: "Other" });
    return [{ key: "all" as const, label: "All" }, ...list];
  }, [enriched]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enriched
      .filter((e) => platform === "all" || e.p === platform)
      .filter((e) => !q || e.s.name.toLowerCase().includes(q) || e.s.category.toLowerCase().includes(q) || String(e.s.service) === q)
      .map((e) => e.s);
  }, [enriched, platform, query]);

  return (
    <View testID="services-screen" style={{ flex: 1, backgroundColor: colors.surface }}>
      <View style={{ paddingTop: insets.top + spacing.md, backgroundColor: colors.surface, gap: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.divider }}>
        <View style={{ paddingHorizontal: spacing.lg, gap: spacing.md }}>
          <Txt variant="title">Services</Txt>
          <View style={{ height: 48, borderRadius: radius.pill, backgroundColor: colors.surfaceTertiary, flexDirection: "row", alignItems: "center", paddingHorizontal: spacing.lg, gap: spacing.sm }}>
            <Feather name="search" size={18} color={colors.muted} />
            <TextInput testID="services-search-input" value={query} onChangeText={setQuery} placeholder={t("Search followers, likes, views…")} placeholderTextColor={colors.muted} style={{ flex: 1, fontFamily: fonts.medium, fontSize: 15, color: colors.onSurface }} autoCapitalize="none" returnKeyType="search" />
            {query ? <Feather name="x" size={18} color={colors.muted} onPress={() => setQuery("")} testID="services-search-clear" /> : null}
          </View>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ height: 56, flexGrow: 0 }} contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg, alignItems: "center" }}>
          {available.map((p) => (
            <Chip key={p.key} label={p.label} active={platform === p.key} onPress={() => setPlatform(p.key)} testID={`services-filter-${p.key}`} />
          ))}
        </ScrollView>
      </View>
      {isLoading ? (
        <View style={{ padding: spacing.lg }}>
          <SkeletonList rows={5} />
        </View>
      ) : isError ? (
        <ErrorState error={error} onRetry={() => refetch()} testID="services-error" />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(s) => String(s.service)}
          renderItem={({ item }) => <ServiceCard s={item} />}
          contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: bottomChrome + spacing.xl }}
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => { refetch(); }} tintColor={colors.onSurface} />}
          keyboardDismissMode="on-drag"
          initialNumToRender={8}
          ListHeaderComponent={
            <Txt variant="caption" muted testID="services-count">
              {`${num(filtered.length)} services · prices in TSH per 1,000`}
            </Txt>
          }
          ListEmptyComponent={<EmptyState testID="services-empty" icon="search" title="No services found" message="Try another keyword or platform." action="Clear filters" onAction={() => { setQuery(""); setPlatform("all"); }} />}
        />
      )}
    </View>
  );
}
