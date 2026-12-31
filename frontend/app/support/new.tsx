import { useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { Banner, Button, Chip, Field, ScreenHeader, Txt } from "@/src/components/ui";
import { useToast } from "@/src/toast";
import { spacing, useTheme } from "@/src/theme";

const CATEGORIES = ["Order", "Refill", "Cancel", "Payment", "API", "Other"];

export default function NewTicket() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const qc = useQueryClient();
  const params = useLocalSearchParams<{ order?: string }>();
  const [category, setCategory] = useState(params.order ? "Order" : "Other");
  const [subject, setSubject] = useState(params.order ? `Question about order #${params.order}` : "");
  const [orderId, setOrderId] = useState(params.order ?? "");
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<{ subject?: string; message?: string; order?: string; form?: string }>({});
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    const e: typeof errors = {};
    if (subject.trim().length < 3) e.subject = "Subject must be at least 3 characters";
    if (message.trim().length < 3) e.message = "Describe the issue in a few words";
    if (orderId && !/^\d+$/.test(orderId)) e.order = "Order ID must be a number";
    setErrors(e);
    if (Object.keys(e).length) return;
    setLoading(true);
    try {
      const r = await api<{ ticket_id: number }>("/tickets", { method: "POST", body: { subject: subject.trim(), message: message.trim(), category, related_order_id: orderId ? Number(orderId) : null } });
      qc.invalidateQueries({ queryKey: ["tickets"] });
      toast("Ticket sent — we'll reply here");
      router.replace(`/support/${r.ticket_id}`);
    } catch (err: any) {
      setErrors({ form: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <View testID="new-ticket-screen" style={{ flex: 1, backgroundColor: colors.surface }}>
      <ScreenHeader title="New ticket" />
      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: spacing.lg, gap: spacing.xl, paddingBottom: insets.bottom + spacing.xl }}>
        <View style={{ gap: spacing.sm }}>
          <Txt variant="label">Topic</Txt>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -spacing.lg }} contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg }}>
            {CATEGORIES.map((c) => (
              <Chip key={c} label={`cat:${c}`} active={category === c} onPress={() => setCategory(c)} testID={`ticket-category-${c.toLowerCase()}`} />
            ))}
          </ScrollView>
        </View>
        <Field label="Subject" value={subject} onChangeText={setSubject} placeholder="Short summary" error={errors.subject} testID="ticket-subject-input" autoCapitalize="sentences" />
        <Field label="Related order ID (optional)" icon="hash" value={orderId} onChangeText={(t) => setOrderId(t.replace(/\D/g, ""))} keyboardType="number-pad" placeholder="e.g. 128" error={errors.order} testID="ticket-order-input" />
        <Field label="Message" value={message} onChangeText={setMessage} placeholder="Tell us what happened…" multiline error={errors.message} testID="ticket-message-input" autoCapitalize="sentences" style={{ minHeight: 140, textAlignVertical: "top" }} />
        {errors.form ? <Banner icon="alert-circle" tone="error" text={errors.form} testID="ticket-error" /> : null}
        <Button title="Send ticket" variant="dark" onPress={submit} loading={loading} testID="ticket-submit-button" />
      </KeyboardAwareScrollView>
    </View>
  );
}
