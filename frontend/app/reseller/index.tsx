import Feather from "@react-native-vector-icons/feather";
import { useQuery } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { useRouter } from "expo-router";
import { useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api, API_V2_URL } from "@/src/api";
import { Button, Card, ConfirmSheet, EmptyState, InfoRow, ScreenHeader, Sheet, StatusBadge, Txt } from "@/src/components/ui";
import { shortDate, tzs } from "@/src/format";
import { useToast } from "@/src/toast";
import { fonts, radius, spacing, useTheme } from "@/src/theme";

type Overview = { has_api_key: boolean; masked_key: string | null; api_orders: number; child_panels: number; multiplier: number };
type Panel = { id: number; username: string; email: string; domain: string | null; currency: string; price_multiplier: number; balance_tzs: number; status: string; created_at: string };

const DOCS = [
  { action: "services", params: "key, action", desc: "List services with TSH prices" },
  { action: "add", params: "key, action, service, link, quantity", desc: "Place an order, returns order id" },
  { action: "status", params: "key, action, order | orders", desc: "Status, start count, remains" },
  { action: "balance", params: "key, action", desc: "Wallet balance in TZS" },
];

export default function Reseller() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const overview = useQuery({ queryKey: ["reseller"], queryFn: () => api<Overview>("/reseller/overview") });
  const panels = useQuery({ queryKey: ["child-panels"], queryFn: () => api<{ panels: Panel[] }>("/child-panels").then((r) => r.panels) });
  const [newKey, setNewKey] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"generate" | "revoke" | null>(null);
  const [busy, setBusy] = useState(false);
  const o = overview.data;

  const act = async () => {
    setBusy(true);
    try {
      if (confirm === "generate") {
        const r = await api<{ api_key: string }>("/account/api-key", { method: "POST" });
        setConfirm(null);
        // Let the confirm sheet finish closing before the key sheet opens.
        setTimeout(() => setNewKey(r.api_key), 400);
      } else {
        await api("/account/api-key", { method: "DELETE" });
        toast("API key revoked");
      }
      overview.refetch();
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };

  const copy = async (v: string, label: string) => {
    await Clipboard.setStringAsync(v);
    toast(`${label} copied`, "info");
  };

  return (
    <View testID="reseller-screen" style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ScreenHeader title="Reseller & API" />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.xl, paddingBottom: insets.bottom + spacing.xl }} refreshControl={<RefreshControl refreshing={overview.isRefetching} onRefresh={() => { overview.refetch(); panels.refetch(); }} tintColor={colors.onSurface} />}>
        <View style={{ flexDirection: "row", gap: spacing.md }}>
          {[
            { label: "API orders", value: o?.api_orders ?? "—", id: "api-orders" },
            { label: "Child panels", value: o?.child_panels ?? "—", id: "child-panels" },
            { label: "Price level", value: o ? `×${o.multiplier}` : "—", id: "multiplier" },
          ].map((s) => (
            <Card key={s.id} style={{ flex: 1, padding: spacing.md, gap: 4 }}>
              <Txt variant="h2" numeric testID={`reseller-stat-${s.id}`} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65}>
                {String(s.value)}
              </Txt>
              <Txt variant="caption" muted>
                {s.label}
              </Txt>
            </Card>
          ))}
        </View>

        <Card style={{ gap: spacing.lg, backgroundColor: colors.surfaceInverse, borderColor: colors.surfaceInverse }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <Feather name="key" size={20} color={colors.brand} />
            <Txt variant="h3" color={colors.onSurfaceInverse} style={{ flex: 1 }}>
              API key
            </Txt>
          </View>
          <Txt variant="label" color={colors.mutedInverse} numeric testID="reseller-masked-key" style={{ fontFamily: fonts.mono }}>
            {o?.has_api_key ? o.masked_key : "No API key yet. Generate one to connect your own panel or tools."}
          </Txt>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md }}>
            <Button title={o?.has_api_key ? "Regenerate" : "Generate key"} small variant="primary" onPress={() => setConfirm("generate")} testID="reseller-generate-key-button" style={{ flexGrow: 1, flexBasis: 130 }} />
            {o?.has_api_key ? <Button title="Revoke" small variant="darkGlass" onPress={() => setConfirm("revoke")} testID="reseller-revoke-key-button" style={{ flexGrow: 1, flexBasis: 100 }} /> : null}
          </View>
          <Txt variant="caption" color={colors.mutedInverse}>
            Keys are shown once. Keep yours private — anyone with it can spend your balance.
          </Txt>
        </Card>

        <View style={{ gap: spacing.md }}>
          <Txt variant="h2">API documentation</Txt>
          <Card style={{ paddingVertical: spacing.sm }}>
            <InfoRow label="Endpoint" value={<Txt variant="label" style={{ textAlign: "right", textDecorationLine: "underline", fontFamily: fonts.mono }} onPress={() => copy(API_V2_URL, "Endpoint")} testID="reseller-endpoint">{API_V2_URL}</Txt>} />
            <InfoRow label="Method" value="POST (form or JSON)" />
            <InfoRow label="Currency" value="TZS" last />
          </Card>
          {DOCS.map((d) => (
            <View key={d.action} style={{ backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.lg, gap: 4 }}>
              <Card style={{ gap: spacing.xs }}>
              <Txt variant="label" style={{ fontFamily: fonts.mono }}>
                action={d.action}
              </Txt>
              <Txt variant="caption" muted>
                {d.desc}
              </Txt>
              <Txt variant="caption" style={{ fontFamily: fonts.mono }}>Params: {d.params}</Txt>
            </Card>
            </View>
          ))}
        </View>

        <View style={{ gap: spacing.md }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Txt variant="h2">Child panels</Txt>
            <Button title="Create" icon="plus" small variant="dark" onPress={() => router.push("/reseller/new-panel")} testID="reseller-create-panel-button" />
          </View>
          <Txt variant="caption" muted>
            Child panels are reseller accounts you create. Their prices use your multiplier on top of retail rates.
          </Txt>
          {panels.data?.length ? (
            panels.data.map((p) => (
              <Card key={p.id} testID={`child-panel-${p.id}`} style={{ gap: spacing.sm }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Txt variant="h3">{p.username}</Txt>
                  <StatusBadge status={p.status === "active" ? "Active" : "Inactive"} />
                </View>
                <Txt variant="caption" muted>
                  {p.email}
                  {p.domain ? ` · ${p.domain}` : ""}
                </Txt>
                <Txt variant="caption" numeric>
                  Balance {tzs(p.balance_tzs)} · ×{p.price_multiplier} · since {shortDate(p.created_at)}
                </Txt>
              </Card>
            ))
          ) : (
            <Card>
              <EmptyState testID="child-panels-empty" icon="layers" title="No child panels" message="Create one to resell services under your own brand." />
            </Card>
          )}
        </View>
      </ScrollView>

      <ConfirmSheet
        testID="api-key-confirm-sheet"
        visible={!!confirm}
        onClose={() => setConfirm(null)}
        title={confirm === "revoke" ? "Revoke API key?" : o?.has_api_key ? "Regenerate API key?" : "Generate API key?"}
        message={confirm === "revoke" ? "Any tool using this key will stop working immediately." : "Your new key is shown once. Any previous key stops working."}
        confirm={confirm === "revoke" ? "Revoke key" : "Generate"}
        danger={confirm === "revoke"}
        loading={busy}
        onConfirm={act}
      />
      <Sheet visible={!!newKey} onClose={() => setNewKey(null)} testID="new-key-sheet">
        <Txt variant="h2">Your new API key</Txt>
        <Txt muted>Copy it now — for your security it won&apos;t be shown again.</Txt>
        <View style={{ backgroundColor: colors.surfaceTertiary, borderRadius: radius.card, padding: spacing.lg }}>
          <Txt variant="label" selectable testID="new-key-value" style={{ fontFamily: fonts.mono }}>
            {newKey}
          </Txt>
        </View>
        <Button title="Copy key" icon="copy" variant="dark" onPress={() => newKey && copy(newKey, "API key")} testID="new-key-copy-button" />
        <Button title="Done" variant="secondary" onPress={() => setNewKey(null)} testID="new-key-done-button" />
      </Sheet>
    </View>
  );
}
