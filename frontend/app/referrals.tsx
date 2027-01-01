import Feather from "@react-native-vector-icons/feather";
import { useQuery } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import * as Linking from "expo-linking";
import { RefreshControl, ScrollView, Share, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { LinearGradient } from "expo-linear-gradient";
import { Button, Card, ErrorState, ScreenHeader, Skeleton, Txt } from "@/src/components/ui";
import { tzs } from "@/src/format";
import { useLang } from "@/src/i18n";
import { useToast } from "@/src/toast";
import { fonts, radius, spacing, useTheme } from "@/src/theme";

type Ref = { code: string; invited: number; rewarded: number; earned_tzs: number; reward_tzs: number };

export default function Referrals() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { lang } = useLang();
  const q = useQuery({ queryKey: ["referrals"], queryFn: () => api<Ref>("/referrals") });
  const r = q.data;
  const link = r ? Linking.createURL("/sign-up", { queryParams: { ref: r.code } }) : "";

  const share = async () => {
    if (!r) return;
    const message =
      lang === "sw"
        ? `Jiunge na TechSMM kwa msimbo wangu ${r.code} na uanze kutangaza kwenye mitandao yote: ${link}`
        : `Join TechSMM with my code ${r.code} and start promoting across every platform: ${link}`;
    await Share.share({ message });
  };

  return (
    <View testID="referrals-screen" style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ScreenHeader title="Invite friends" />
      {q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.xl, paddingBottom: insets.bottom + spacing.xl }} refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.onSurface} />}>
          <LinearGradient colors={["#1A1D21", "#0C0D0E"]} style={{ borderRadius: radius.lg, borderWidth: 1, borderColor: "rgba(255,255,255,0.08)", padding: spacing.lg, gap: spacing.lg }}>
            <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" }}>
              <Feather name="gift" size={24} color={colors.onBrand} />
            </View>
            <Txt variant="title" color={colors.onSurfaceInverse}>
              {`Invite friends, earn ${tzs(r?.reward_tzs ?? 1000)}`}
            </Txt>
            <Txt color={colors.mutedInverse}>{"Share your code. You get credit when a friend's first top-up completes."}</Txt>
            <View style={{ backgroundColor: "rgba(255,255,255,0.08)", borderRadius: radius.card, padding: spacing.lg, gap: 4 }}>
              <Txt variant="caption" color={colors.mutedInverse}>
                Your referral code
              </Txt>
              {r ? (
                <Txt variant="title" color={colors.brand} style={{ letterSpacing: 4, fontFamily: fonts.bold }} testID="referral-code">
                  {r.code}
                </Txt>
              ) : (
                <Skeleton height={32} width={140} />
              )}
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md }}>
              <Button title="Share invite" icon="share-2" variant="primary" small onPress={share} testID="referral-share-button" style={{ flexGrow: 1, flexBasis: 140 }} />
              <Button
                title="Copy code"
                icon="copy"
                variant="darkGlass"
                small
                testID="referral-copy-button"
                style={{ flexGrow: 1, flexBasis: 140 }}
                onPress={async () => {
                  if (!r) return;
                  await Clipboard.setStringAsync(r.code);
                  toast(lang === "sw" ? "Msimbo umenakiliwa" : "Code copied", "info");
                }}
              />
            </View>
          </LinearGradient>
          <View style={{ flexDirection: "row", gap: spacing.md }}>
            {[
              { label: "Invited", value: r ? String(r.invited) : "—", id: "invited" },
              { label: "Rewarded", value: r ? String(r.rewarded) : "—", id: "rewarded" },
              { label: "Earned", value: r ? tzs(r.earned_tzs) : "—", id: "earned" },
            ].map((s) => (
              <Card key={s.id} style={{ flex: 1, padding: spacing.md, gap: 4 }}>
                <Txt variant="h3" numeric testID={`referral-stat-${s.id}`} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65}>
                  {s.value}
                </Txt>
                <Txt variant="caption" muted>
                  {s.label}
                </Txt>
              </Card>
            ))}
          </View>
          <Card style={{ gap: spacing.md }}>
            <Txt variant="h3">How it works</Txt>
            {(lang === "sw"
              ? ["Shiriki msimbo au kiungo chako na rafiki.", "Rafiki anaweka msimbo wakati wa kufungua akaunti.", "Malipo yake ya kwanza yakikamilika, unapata TSH 1,000 kwenye pochi."]
              : ["Share your code or link with a friend.", "They enter it when creating their account.", `When their first top-up completes, ${tzs(r?.reward_tzs ?? 1000)} lands in your wallet.`]
            ).map((t, i) => (
              <View key={t} style={{ flexDirection: "row", gap: spacing.md }}>
                <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: colors.surfaceInverse, alignItems: "center", justifyContent: "center" }}>
                  <Txt variant="caption" color={colors.brand} style={{ fontFamily: fonts.bold }}>
                    {String(i + 1)}
                  </Txt>
                </View>
                <Txt variant="label" style={{ flex: 1 }}>
                  {t}
                </Txt>
              </View>
            ))}
          </Card>
        </ScrollView>
      )}
    </View>
  );
}
