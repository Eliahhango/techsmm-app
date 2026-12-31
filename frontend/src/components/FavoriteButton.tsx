import Feather from "@react-native-vector-icons/feather";
import { useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { Pressable } from "react-native";

import { api } from "@/src/api";
import { useFavorites } from "@/src/hooks";
import { useToast } from "@/src/toast";
import { useTheme } from "@/src/theme";

export function FavoriteButton({ serviceId, size = 36 }: { serviceId: number; size?: number }) {
  const { colors } = useTheme();
  const qc = useQueryClient();
  const toast = useToast();
  const favs = useFavorites();
  const on = !!favs.data?.includes(serviceId);

  const toggle = async () => {
    Haptics.selectionAsync().catch(() => {});
    // Optimistic update so the star responds instantly.
    qc.setQueryData<number[]>(["favorites"], (prev = []) => (on ? prev.filter((x) => x !== serviceId) : [...prev, serviceId]));
    try {
      await api(`/favorites/${serviceId}`, { method: "POST" });
    } catch (e: any) {
      toast(e.message, "error");
    } finally {
      qc.invalidateQueries({ queryKey: ["favorites"] });
    }
  };

  return (
    <Pressable
      testID={`favorite-toggle-${serviceId}`}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={toggle}
      hitSlop={8}
      style={({ pressed }) => ({ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", backgroundColor: on ? colors.brand : colors.surfaceTertiary, opacity: pressed ? 0.7 : 1 })}
    >
      <Feather name="star" size={size * 0.45} color={on ? colors.onBrand : colors.muted} />
    </Pressable>
  );
}
