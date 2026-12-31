// Design tokens for TechSMM. Light theme only (brand: lime #d5f74c + near-black #0C0D0E).
// Keys match the "color" block of /app/design_guidelines.json.
import { useMemo } from "react";
import { Appearance, StyleSheet, useColorScheme } from "react-native";

export type ColorScheme = "light" | "dark";

const light = {
  surface: "#FFFFFF",
  onSurface: "#0C0D0E",
  surfaceSecondary: "#F8F9FA",
  onSurfaceSecondary: "#0C0D0E",
  surfaceTertiary: "#F1F2F6",
  onSurfaceTertiary: "#0C0D0E",
  surfaceInverse: "#0C0D0E",
  onSurfaceInverse: "#FFFFFF",
  muted: "#6B7280",
  mutedInverse: "#A1A5AB",

  brand: "#D5F74C",
  onBrand: "#0C0D0E",
  brandPrimary: "#D5F74C",
  onBrandPrimary: "#0C0D0E",
  brandSecondary: "#B6D83F",
  onBrandSecondary: "#0C0D0E",
  brandTertiary: "#EDFBC8",
  onBrandTertiary: "#0C0D0E",

  success: "#01B713",
  onSuccess: "#FFFFFF",
  warning: "#FFB400",
  onWarning: "#FFFFFF",
  error: "#DC3545",
  onError: "#FFFFFF",
  info: "#4A629C",
  onInfo: "#FFFFFF",

  statusPending: "#FFB400",
  onStatusPending: "#FFFFFF",
  statusInProgress: "#FF5C00",
  onStatusInProgress: "#FFFFFF",
  statusCompleted: "#01B713",
  onStatusCompleted: "#FFFFFF",
  statusPartial: "#4A629C",
  onStatusPartial: "#FFFFFF",
  statusCanceled: "#DC3545",
  onStatusCanceled: "#FFFFFF",
  statusProcessing: "#AC4006",
  onStatusProcessing: "#FFFFFF",

  disabled: "#E5E7EB",
  onDisabled: "#9CA3AF",
  overlay: "rgba(12,13,14,0.45)",
  shadow: "#0C0D0E",

  border: "#E5E7EB",
  borderStrong: "#D1D5DB",
  divider: "#F3F4F6",
};

export type ThemeColors = typeof light;

export const fonts = {
  regular: "Geist-Regular",
  medium: "Geist-Medium",
  semibold: "Geist-SemiBold",
  bold: "Geist-Bold",
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, "2xl": 32, "3xl": 48 };
export const radius = { sm: 6, md: 12, card: 16, lg: 20, pill: 999 };

export const defaultScheme = "light" satisfies ColorScheme;
export const themes: { light: ThemeColors; dark?: ThemeColors } = { light };
export const colors = light;

export function setColorScheme(scheme: ColorScheme | null) {
  Appearance.setColorScheme?.(scheme ?? "unspecified");
}
setColorScheme?.(themes.dark ? null : defaultScheme);

export function useTheme(): { scheme: ColorScheme; colors: ThemeColors } {
  const system = useColorScheme();
  const scheme: ColorScheme = (system === "light" || system === "dark") && themes[system] ? system : defaultScheme;
  return { scheme, colors: themes[scheme] ?? themes.light };
}

export function makeStyles<T extends StyleSheet.NamedStyles<T> | StyleSheet.NamedStyles<any>>(
  factory: (colors: ThemeColors) => T & StyleSheet.NamedStyles<any>,
): () => T {
  return function useStyles(): T {
    const { colors } = useTheme();
    return useMemo(() => StyleSheet.create(factory(colors)), [colors]);
  };
}

export function shadow(c: ThemeColors) {
  return { shadowColor: c.shadow, shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2 };
}
