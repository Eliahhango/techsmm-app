import Feather from "@react-native-vector-icons/feather";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { KeyboardAwareScrollView, KeyboardStickyView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { useT } from "@/src/i18n";
import { FavoriteButton } from "@/src/components/FavoriteButton";
import { PlatformIcon } from "@/src/components/PlatformIcon";
import { Banner, Button, Card, Chip, ErrorState, Field, InfoRow, ScreenHeader, Skeleton, Txt } from "@/src/components/ui";
import { num, platformLabel, platformOf, priceFor, Service, serviceDescription, serviceIsNew, tzs, tzsRate } from "@/src/format";
import { fonts, radius, spacing, useTheme } from "@/src/theme";

const BAR = 96;

export default function NewOrder() {
  const params = useLocalSearchParams<{ id: string; link?: string; qty?: string }>();
  const id = params.id;
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const qc = useQueryClient();
  const t = useT();
  const { user, refreshUser } = useAuth();
  const svc = useQuery({ queryKey: ["service", id], queryFn: () => api<{ service: Service }>(`/services/${id}`).then((r) => r.service) });
  const [link, setLink] = useState(params.link ?? "");
  const [qty, setQty] = useState("");
  const [agree, setAgree] = useState(false);
  const [errors, setErrors] = useState<{ link?: string; qty?: string; agree?: string; form?: string }>({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    refreshUser().catch(() => {});
  }, [refreshUser]);
  const qtyInitialised = useRef(false);
  useEffect(() => {
    // Fill the default quantity once; after that the customer can clear and retype freely.
    if (svc.data && !qtyInitialised.current) {
      qtyInitialised.current = true;
      const wanted = parseInt(params.qty ?? "", 10);
      setQty(String(wanted >= svc.data.min && wanted <= svc.data.max ? wanted : Math.max(svc.data.min, Math.min(1000, svc.data.max))));
    }
  }, [svc.data, params.qty]);

  const s = svc.data;
  const quantity = parseInt(qty || "0", 10) || 0;
  const total = s ? priceFor(s.rate_tzs, quantity) : 0;
  const balance = user?.balance_tzs ?? 0;
  const short = total > balance;
  const platform = s ? platformOf(`${s.category} ${s.name}`) : "other";
  const presets = s ? Array.from(new Set([s.min, 1000, 5000, 10000, s.max].filter((v) => v >= s.min && v <= s.max))).slice(0, 5) : [];

  const step = (dir: 1 | -1) => {
    if (!s) return;
    const inc = quantity >= 10000 ? 1000 : quantity >= 1000 ? 100 : 10;
    const next = Math.min(s.max, Math.max(s.min, quantity + dir * inc));
    Haptics.selectionAsync().catch(() => {});
    setQty(String(next));
  };

  const submit = async () => {
    if (!s) return;
    const e: typeof errors = {};
    if (!/^https?:\/\/\S+\.\S+/i.test(link.trim())) e.link = "Enter the full public link, starting with https://";
    if (!quantity) e.qty = "Enter a quantity";
    else if (quantity < s.min) e.qty = `Minimum is ${num(s.min)}`;
    else if (quantity > s.max) e.qty = `Maximum is ${num(s.max)}`;
    if (!agree) e.agree = "Please confirm the order conditions";
    if (!e.qty && short) e.form = `Insufficient balance. Add ${tzs(total - balance)} to place this order.`;
    setErrors(e);
    if (Object.keys(e).length) return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    setLoading(true);
    try {
      const r = await api<{ order: { id: number } }>("/order", { method: "POST", body: { service_id: s.service, link: link.trim(), quantity } });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["wallet"] });
      qc.invalidateQueries({ queryKey: ["transactions"] });
      refreshUser().catch(() => {});
      router.replace({ pathname: "/order-success", params: { id: String(r.order.id) } });
    } catch (err: any) {
      setErrors({ form: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <View testID="new-order-screen" style={{ flex: 1, backgroundColor: colors.surface }}>
      <ScreenHeader title="New order" right={s ? <FavoriteButton serviceId={s.service} size={44} /> : undefined} />
      {svc.isError ? (
        <ErrorState error={svc.error} onRetry={() => svc.refetch()} />
      ) : !s ? (
        <View style={{ padding: spacing.lg, gap: spacing.lg }}>
          <Skeleton height={140} style={{ borderRadius: radius.lg }} />
          <Skeleton height={54} />
          <Skeleton height={54} />
        </View>
      ) : (
        <>
          <KeyboardAwareScrollView bottomOffset={BAR + 16} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: spacing.lg, paddingBottom: BAR + insets.bottom + spacing.xl, gap: spacing.xl }}>
            <Card style={{ gap: spacing.md }}>
              <View style={{ flexDirection: "row", gap: spacing.md, alignItems: "center" }}>
                <PlatformIcon platform={platform} size={48} />
                <View style={{ flex: 1 }}>
                  <Txt variant="label" muted>
                    {platformLabel(platform)} · ID {s.service}
                  </Txt>
                  <Txt variant="h3" numberOfLines={3} testID="new-order-service-name">
                    {s.name}
                  </Txt>
                </View>
              </View>
              <Txt variant="label" muted>
                {serviceDescription(s)}
              </Txt>
              <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: spacing.lg, rowGap: 2 }}>
                <Txt variant="caption" numeric style={{ fontFamily: fonts.semibold }}>
                  {`${tzsRate(s.rate_tzs)} per 1,000`}
                </Txt>
                <Txt variant="caption" muted numeric>
                  {`Min ${num(s.min)} · Max ${num(s.max)}`}
                </Txt>
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
                {[serviceIsNew(s) && "NEW", s.refill && "Refill", s.cancel && "Cancel"].filter(Boolean).map((tag) => (
                  <View key={tag as string} style={{ paddingHorizontal: 10, height: 24, borderRadius: radius.pill, backgroundColor: tag === "NEW" ? colors.brandTertiary : colors.surfaceTertiary, justifyContent: "center" }}>
                    <Txt variant="caption" muted={tag !== "NEW"} style={{ fontFamily: fonts.medium }}>
                      {tag as string}
                    </Txt>
                  </View>
                ))}
              </View>
            </Card>

            <Field label="Target link" icon="link" value={link} onChangeText={setLink} placeholder="https://instagram.com/yourpost" keyboardType="url" error={errors.link} hint="Make sure the profile or post is public." testID="new-order-link-input" />

            <View style={{ gap: spacing.sm }}>
              <Field
                label="Quantity"
                value={qty}
                onChangeText={(t) => setQty(t.replace(/\D/g, ""))}
                keyboardType="number-pad"
                error={errors.qty}
                hint={t(`Between ${num(s.min)} and ${num(s.max)}`)}
                testID="new-order-quantity-input"
                right={
                  <View style={{ flexDirection: "row", gap: spacing.sm }}>
                    {[-1, 1].map((d) => (
                      <Pressable key={d} testID={`new-order-quantity-${d > 0 ? "plus" : "minus"}`} onPress={() => step(d as 1 | -1)} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" }}>
                        <Feather name={d > 0 ? "plus" : "minus"} size={16} color={colors.onSurface} />
                      </Pressable>
                    ))}
                  </View>
                }
              />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -spacing.lg }} contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg }}>
                {presets.map((p) => (
                  <Chip key={p} label={num(p)} active={quantity === p} onPress={() => setQty(String(p))} testID={`new-order-preset-${p}`} />
                ))}
              </ScrollView>
            </View>

            <Card style={{ gap: 0, backgroundColor: colors.surfaceSecondary }}>
              <Txt variant="h3" style={{ marginBottom: spacing.sm }}>
                Order summary
              </Txt>
              <InfoRow label="Price per 1,000" value={tzsRate(s.rate_tzs)} mono />
              <InfoRow label="Quantity" value={num(quantity)} mono />
              <InfoRow label="Available balance" value={tzs(balance)} mono testID="new-order-balance" />
              <InfoRow label="Total" value={<Txt variant="h2" numeric testID="new-order-total">{tzs(total)}</Txt>} last />
            </Card>

            {short && total > 0 ? <Banner icon="alert-triangle" tone="warning" text={`You need ${tzs(total - balance)} more to place this order.`} action="Add funds" onPress={() => router.push("/add-funds")} testID="new-order-insufficient-banner" /> : null}
            {errors.form ? <Banner icon="alert-circle" tone="error" text={errors.form} testID="new-order-error" /> : null}

            <Pressable testID="new-order-terms-checkbox" onPress={() => setAgree(!agree)} style={{ flexDirection: "row", gap: spacing.md, alignItems: "flex-start" }}>
              <View style={{ width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, borderColor: errors.agree ? colors.error : agree ? colors.onSurface : colors.borderStrong, backgroundColor: agree ? colors.onSurface : colors.surface, alignItems: "center", justifyContent: "center", marginTop: 2 }}>
                {agree ? <Feather name="check" size={14} color={colors.brand} /> : null}
              </View>
              <Txt variant="caption" muted style={{ flex: 1 }}>
                I confirm the link is correct and public, I won&apos;t place a duplicate order on the same link until this one completes, and I understand delivery speed varies and results are not a guarantee of authentic audience growth.
              </Txt>
            </Pressable>
          </KeyboardAwareScrollView>
          <KeyboardStickyView offset={{ opened: insets.bottom }}>
            <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: insets.bottom + spacing.md, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.divider, flexDirection: "row", alignItems: "center", gap: spacing.lg }}>
              <View>
                <Txt variant="caption" muted>
                  Total
                </Txt>
                <Txt variant="h2" numeric>
                  {tzs(total)}
                </Txt>
              </View>
              <Button title="Confirm order" variant="dark" onPress={submit} loading={loading} testID="new-order-confirm-button" style={{ flex: 1 }} />
            </View>
          </KeyboardStickyView>
        </>
      )}
    </View>
  );
}
