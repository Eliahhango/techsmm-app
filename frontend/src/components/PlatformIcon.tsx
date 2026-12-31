import Feather from "@react-native-vector-icons/feather";
import FontAwesome6 from "@react-native-vector-icons/fontawesome6";
import { View } from "react-native";

import { PLATFORMS, PlatformKey } from "@/src/format";
import { useTheme } from "@/src/theme";

export function PlatformIcon({ platform, size = 40, testID }: { platform: PlatformKey; size?: number; testID?: string }) {
  const { colors } = useTheme();
  const meta = PLATFORMS.find((p) => p.key === platform);
  return (
    <View
      testID={testID}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: colors.surfaceTertiary,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {meta ? (
        <FontAwesome6 name={meta.icon as any} iconStyle="brand" size={size * 0.45} color={meta.color} />
      ) : (
        <Feather name="globe" size={size * 0.45} color={colors.onSurface} />
      )}
    </View>
  );
}
