import Feather from "@react-native-vector-icons/feather";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { Button, Txt } from "@/src/components/ui";
import { tzs } from "@/src/format";
import { fonts, radius, shadow, spacing, useTheme } from "@/src/theme";

export function WalletCard({ balance, subtitle, testID = "wallet-card", showOrderAction = false }: { balance: number; subtitle?: string; testID?: string; showOrderAction?: boolean }) {
  const { colors } = useTheme();
  const router = useRouter();
  const [hidden, setHidden] = useState(false);

  return (
    <LinearGradient colors={["#1A1D21", "#0C0D0E"]} style={[styles.card, { borderColor: "rgba(255,255,255,0.08)" }, shadow(colors)]}>
      <View testID={testID} style={styles.inner}>
        <View style={styles.headerRow}>
          <View style={styles.labelRow}>
            <View style={[styles.dot, { backgroundColor: colors.brand }]} />
            <Txt variant="label" color={colors.mutedInverse}>
              Available balance
            </Txt>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={hidden ? "Show balance" : "Hide balance"} onPress={() => setHidden((v) => !v)} hitSlop={8} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
            <Feather name={hidden ? "eye-off" : "eye"} size={18} color={colors.mutedInverse} />
          </Pressable>
        </View>
        <Txt variant="display" color={colors.onSurfaceInverse} numeric testID={`${testID}-balance`} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.55} style={{ fontFamily: fonts.mono }}>
          {hidden ? "TSH ••••••" : tzs(balance)}
        </Txt>
        {subtitle ? (
          <Txt variant="caption" color={colors.mutedInverse}>
            {subtitle}
          </Txt>
        ) : null}
        <View style={styles.actions}>
          <Button title="Add funds" icon="plus" variant="primary" small testID={`${testID}-add-funds-button`} onPress={() => router.push("/add-funds")} style={styles.actionButton} />
          {showOrderAction ? (
            <Button title="New order" icon="grid" variant="darkGlass" small testID={`${testID}-new-order-button`} onPress={() => router.push("/(tabs)/services")} style={styles.actionButton} />
          ) : null}
        </View>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.lg,
  },
  inner: {
    gap: spacing.lg,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  labelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  actions: {
    flexDirection: "row",
    gap: spacing.md,
  },
  actionButton: {
    flex: 1,
  },
});
