import { useRouter } from "expo-router";
import { View } from "react-native";

import { PlatformIcon } from "@/src/components/PlatformIcon";
import { Button, Card, StatusBadge, Txt } from "@/src/components/ui";
import { num, Order, platformLabel, platformOf, shortDate, tzs } from "@/src/format";
import { fonts, spacing, useTheme } from "@/src/theme";

export function reorderParams(order: Order) {
  return { pathname: "/service/[id]" as const, params: { id: String(order.service_id), link: order.link, qty: String(order.quantity) } };
}

export function OrderCard({ order }: { order: Order }) {
  const router = useRouter();
  const { colors } = useTheme();
  const platform = platformOf(`${order.category} ${order.service_name}`);
  return (
    <Card testID={`order-card-${order.id}`} onPress={() => router.push(`/order/${order.id}`)} style={{ gap: spacing.md }}>
      <View style={{ flexDirection: "row", gap: spacing.md, alignItems: "center" }}>
        <PlatformIcon platform={platform} size={40} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt variant="label" muted numeric style={{ fontFamily: fonts.mono }}>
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
          <Txt variant="h3" numeric style={{ fontFamily: fonts.mono }}>
            {tzs(order.charge_tzs)}
          </Txt>
          <Txt variant="caption" muted numeric>
            {`${num(order.quantity)} units · ${shortDate(order.created_at)}`}
          </Txt>
        </View>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: colors.divider, paddingTop: spacing.md }}>
        <Txt variant="caption" muted numberOfLines={1} style={{ flex: 1, marginRight: spacing.md }}>
          {order.link}
        </Txt>
        <Button title="Reorder" icon="repeat" small variant="secondary" onPress={() => router.push(reorderParams(order))} testID={`order-reorder-${order.id}`} />
      </View>
    </Card>
  );
}
