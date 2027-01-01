import Feather from "@react-native-vector-icons/feather";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { ActivityIndicator, FlatList, Platform, Pressable, TextInput, View } from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { ErrorState, ScreenHeader, SkeletonList, StatusBadge, Txt } from "@/src/components/ui";
import { dateTime } from "@/src/format";
import { useToast } from "@/src/toast";
import { useT } from "@/src/i18n";
import { fonts, radius, spacing, useTheme } from "@/src/theme";

type Msg = { id: string; message: string; is_admin: boolean; author_user_id: number; author_username: string; created_at: string };
type Ticket = { id: number; subject: string; status: string; category: string; related_order_id: number | null };

export default function TicketThread() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const tr = useT();
  const { user } = useAuth();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const list = useRef<FlatList>(null);
  const q = useQuery({ queryKey: ["ticket", id], queryFn: () => api<{ ticket: Ticket; messages: Msg[] }>(`/tickets/${id}`), refetchInterval: 30000 });

  const send = async () => {
    if (!text.trim()) return;
    setSending(true);
    try {
      await api(`/tickets/${id}/messages`, { method: "POST", body: { message: text.trim() } });
      setText("");
      await q.refetch();
      setTimeout(() => list.current?.scrollToEnd({ animated: true }), 100);
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      setSending(false);
    }
  };

  const t = q.data?.ticket;
  return (
    <View testID="ticket-thread-screen" style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ScreenHeader title={t ? `Ticket #${t.id}` : "Ticket"} right={t ? <StatusBadge status={t.status} testID="ticket-status" /> : undefined} />
      {q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !q.data ? (
        <View style={{ padding: spacing.lg }}>
          <SkeletonList rows={3} />
        </View>
      ) : (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "translate-with-padding"}>
          <FlatList
            ref={list}
            data={q.data.messages}
            keyExtractor={(m) => m.id}
            onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
            contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
            ListHeaderComponent={
              <View style={{ gap: 4, paddingBottom: spacing.md }}>
                <Txt variant="h3">{t?.subject}</Txt>
                <Txt variant="caption" muted>
                  {tr(`cat:${t?.category ?? "Other"}`)}
                  {t?.related_order_id ? ` · ${tr(`Order #${t.related_order_id}`)}` : ""}
                </Txt>
              </View>
            }
            renderItem={({ item }) => {
              const mine = item.author_user_id === user?.id;
              return (
                <View style={{ alignSelf: mine ? "flex-end" : "flex-start", maxWidth: "82%", gap: 4 }}>
                  <View style={{ backgroundColor: mine ? colors.surfaceInverse : colors.surfaceTertiary, borderRadius: radius.lg, borderBottomRightRadius: mine ? 6 : radius.lg, borderBottomLeftRadius: mine ? radius.lg : 6, padding: spacing.md }}>
                    <Txt color={mine ? colors.onSurfaceInverse : colors.onSurface}>{item.message}</Txt>
                  </View>
                  <Txt variant="caption" muted style={{ alignSelf: mine ? "flex-end" : "flex-start" }}>
                    {mine ? tr("You") : item.is_admin ? tr("TechSMM Support") : item.author_username} · {dateTime(item.created_at)}
                  </Txt>
                </View>
              );
            }}
          />
          {t?.status === "Closed" ? (
            <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: insets.bottom + spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSubtle, backgroundColor: colors.surface }}>
              <Txt variant="caption" muted style={{ textAlign: "center" }}>
                This ticket is closed. Reopen it or create a new ticket if you need more help.
              </Txt>
            </View>
          ) : (
            <View style={{ flexDirection: "row", alignItems: "flex-end", gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: insets.bottom + spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSubtle, backgroundColor: colors.surface }}>
              <TextInput
                testID="ticket-reply-input"
                value={text}
                onChangeText={setText}
                placeholder={tr("Write a reply…")}
                placeholderTextColor={colors.muted}
                multiline
                style={{ flex: 1, maxHeight: 120, minHeight: 44, borderRadius: 22, backgroundColor: colors.surfaceTertiary, paddingHorizontal: spacing.lg, paddingTop: 12, paddingBottom: 12, fontFamily: fonts.regular, fontSize: 15, color: colors.onSurface }}
              />
              <Pressable testID="ticket-send-button" onPress={send} disabled={sending || !text.trim()} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: text.trim() ? colors.brand : colors.disabled, alignItems: "center", justifyContent: "center" }}>
                {sending ? <ActivityIndicator color={colors.onBrand} /> : <Feather name="send" size={18} color={text.trim() ? colors.onBrand : colors.onDisabled} />}
              </Pressable>
            </View>
          )}
        </KeyboardAvoidingView>
      )}
    </View>
  );
}
