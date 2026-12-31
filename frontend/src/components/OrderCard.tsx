import { useRouter } from "expo-router";
import { View } from "react-native";

import { PlatformIcon } from "@/src/components/PlatformIcon";
import { Card, StatusBadge, Txt } from "@/src/components/ui";
import { num, Order, platformLabel, platformOf, shortDate, tzs } from "@/src/format";
import { spacing } from "@/src/theme";

export function OrderCard({ order }: { order: Order }) {
  const router = useRouter();
  const platform = platformOf(`${order.category} ${order.service_name}`);
  return (
    <Card testID={`order-card-${order.id}`} onPress={() => router.push(`/order/${order.id}`)} style={{ gap: spacing.md }}>
      <View style={{ flexDirection: "row", gap: spacing.md, alignItems: "center" }}>
        <PlatformIcon platform={platform} size={40} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt variant="label" muted numeric>
            #{order.id} · {platformLabel(platform)}
          </Txt>
          <Txt variant="h3" numberOfLines={1}>
            {order.service_name}
          </Txt>
        </View>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <StatusBadge status={order.status} testID={`order-status-${order.id}`} />
        <View style={{ alignItems: "flex-end" }}>
          <Txt variant="h3" numeric>
            {tzs(order.charge_tzs)}
          </Txt>
          <Txt variant="caption" muted numeric>
            {num(order.quantity)} units · {shortDate(order.created_at)}
          </Txt>
        </View>
      </View>
    </Card>
  );
}
