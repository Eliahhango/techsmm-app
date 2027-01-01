import Feather from "@react-native-vector-icons/feather";
import { useRouter } from "expo-router";
import { Pressable, View } from "react-native";

import { Txt } from "@/src/components/ui";
import { tzs } from "@/src/format";
import { fonts, radius, shadow, spacing, useTheme } from "@/src/theme";

export function WalletCard({ balance, subtitle, testID = "wallet-card" }: { balance: number; subtitle?: string; testID?: string }) {
  const { colors } = useTheme();
  const router = useRouter();
  return (
    <View
      testID={testID}
      style={{
        backgroundColor: colors.surfaceInverse,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: colors.surfaceInverse,
        padding: spacing.lg,
        gap: spacing.lg,
        ...shadow(colors),
      }}
    >
      <View style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.brand }} />
          <Txt variant="label" color={colors.mutedInverse}>
            Available balance
          </Txt>
        </View>
        <Txt variant="display" color={colors.onSurfaceInverse} numeric testID={`${testID}-balance`} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.55}>
          {tzs(balance)}
        </Txt>
        {subtitle ? (
          <Txt variant="caption" color={colors.mutedInverse}>
            {subtitle}
          </Txt>
        ) : null}
      </View>
      <Pressable
        testID={`${testID}-add-funds-button`}
        onPress={() => router.push("/add-funds")}
        style={({ pressed }) => ({ alignSelf: "flex-start", height: 44, paddingHorizontal: spacing.lg, borderRadius: radius.pill, backgroundColor: colors.brand, flexDirection: "row", alignItems: "center", gap: spacing.sm, opacity: pressed ? 0.85 : 1 })}
      >
        <Feather name="plus" size={18} color={colors.onBrand} />
        <Txt variant="label" color={colors.onBrand} style={{ fontFamily: fonts.semibold }}>
          Add funds
        </Txt>
      </Pressable>
    </View>
  );
}
