import Feather from "@react-native-vector-icons/feather";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { View } from "react-native";
import Animated, { ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { Button, Card, InfoRow, Skeleton, StatusBadge, Txt } from "@/src/components/ui";
import { num, Order, tzs } from "@/src/format";
import { spacing, useTheme } from "@/src/theme";

export default function OrderSuccess() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const q = useQuery({ queryKey: ["order", id], queryFn: () => api<{ order: Order }>(`/orders/${id}`).then((r) => r.order) });
  const o = q.data;

  return (
    <View testID="order-success-screen" style={{ flex: 1, backgroundColor: colors.surface, paddingTop: insets.top + spacing["2xl"], paddingBottom: insets.bottom + spacing.lg, paddingHorizontal: spacing.lg, gap: spacing.xl }}>
      <View style={{ alignItems: "center", gap: spacing.md }}>
        <Animated.View entering={ZoomIn.springify()} style={{ width: 88, height: 88, borderRadius: 44, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" }}>
          <Feather name="check" size={40} color={colors.onBrand} />
        </Animated.View>
        <Txt variant="title">Order placed</Txt>
        <Txt muted style={{ textAlign: "center" }}>
          Your order was sent to the provider. We&apos;ll update its status automatically.
        </Txt>
      </View>
      <Card style={{ paddingVertical: spacing.sm }}>
        {o ? (
          <>
            <InfoRow label="Order ID" value={`#${o.id}`} testID="order-success-id" mono />
            <InfoRow label="Service" value={o.service_name} />
            <InfoRow label="Quantity" value={num(o.quantity)} mono />
            <InfoRow label="Total charged" value={tzs(o.charge_tzs)} testID="order-success-total" mono />
            <InfoRow label="Target link" value={o.link} />
            <InfoRow label="Status" value={<StatusBadge status={o.status} />} last />
          </>
        ) : (
          <Skeleton height={220} />
        )}
      </Card>
      <View style={{ flex: 1 }} />
      <View style={{ gap: spacing.md }}>
        <Button title="View order" variant="dark" onPress={() => router.replace(`/order/${id}`)} testID="order-success-view-button" />
        <Button title="Back to home" variant="secondary" onPress={() => router.replace("/(tabs)")} testID="order-success-home-button" />
      </View>
    </View>
  );
}
