import Feather from "@react-native-vector-icons/feather";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { ReactNode, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleProp,
  Text,
  TextInput,
  TextInputProps,
  TextProps,
  TextStyle,
  View,
  ViewStyle,
} from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { statusLabel } from "@/src/format";
import { translate, useLang } from "@/src/i18n";
import { fonts, makeStyles, radius, shadow, spacing, useTheme } from "@/src/theme";

type Variant = "display" | "title" | "h2" | "h3" | "body" | "bodyMedium" | "label" | "caption" | "overline";

const variantStyle: Record<Variant, TextStyle> = {
  display: { fontFamily: fonts.bold, fontSize: 34, letterSpacing: -1, lineHeight: 40 },
  title: { fontFamily: fonts.bold, fontSize: 28, letterSpacing: -0.6, lineHeight: 34 },
  h2: { fontFamily: fonts.semibold, fontSize: 20, letterSpacing: -0.3, lineHeight: 26 },
  h3: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22 },
  bodyMedium: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 22 },
  label: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16 },
  overline: { fontFamily: fonts.semibold, fontSize: 11, letterSpacing: 0.8, textTransform: "uppercase" },
};

export function Txt({
  variant = "body",
  color,
  muted,
  numeric,
  style,
  ...rest
}: TextProps & { variant?: Variant; color?: string; muted?: boolean; numeric?: boolean }) {
  const { colors } = useTheme();
  const { lang } = useLang();
  const children = typeof rest.children === "string" ? translate(rest.children, lang) : rest.children;
  return (
    <Text
      {...rest}
      style={[
        variantStyle[variant],
        { color: color ?? (muted ? colors.muted : colors.onSurface) },
        numeric && { fontVariant: ["tabular-nums"] },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

export function Button({
  title,
  onPress,
  variant = "primary",
  loading,
  disabled,
  icon,
  testID,
  style,
  small,
  accessibilityLabel,
}: {
  title: string;
  onPress?: () => void;
  variant?: "primary" | "dark" | "darkGlass" | "secondary" | "ghost" | "danger";
  loading?: boolean;
  disabled?: boolean;
  icon?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const palette = {
    primary: { bg: colors.brandPrimary, fg: colors.onBrandPrimary, border: colors.brandPrimary },
    dark: { bg: colors.surfaceInverse, fg: colors.onSurfaceInverse, border: colors.surfaceInverse },
    darkGlass: { bg: colors.surfaceInverseSubtle, fg: colors.onSurfaceInverse, border: colors.borderInverse },
    secondary: { bg: colors.surface, fg: colors.onSurface, border: colors.border },
    ghost: { bg: "transparent", fg: colors.onSurface, border: "transparent" },
    danger: { bg: colors.surface, fg: colors.error, border: colors.border },
  }[variant];
  const off = disabled || loading;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      disabled={off}
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        onPress?.();
      }}
      style={({ pressed }) => [
        {
          minHeight: small ? 44 : 54,
          paddingVertical: small ? 9 : 14,
          paddingHorizontal: small ? spacing.lg : spacing.xl,
          borderRadius: radius.pill,
          backgroundColor: disabled ? colors.disabled : palette.bg,
          borderWidth: 1,
          borderColor: disabled ? colors.disabled : palette.border,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: spacing.sm,
          opacity: pressed ? 0.85 : 1,
          transform: [{ scale: pressed ? 0.98 : 1 }],
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={palette.fg} />
      ) : (
        <>
          {icon ? <Feather name={icon as any} size={small ? 16 : 18} color={disabled ? colors.onDisabled : palette.fg} /> : null}
          <Txt variant={small ? "label" : "bodyMedium"} color={disabled ? colors.onDisabled : palette.fg} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontFamily: fonts.semibold, flexShrink: 1, textAlign: "center" }}>
            {title}
          </Txt>
        </>
      )}
    </Pressable>
  );
}

export function IconButton({ icon, onPress, testID, badge, accessibilityLabel }: { icon: string; onPress: () => void; testID?: string; badge?: boolean; accessibilityLabel?: string }) {
  const { colors } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? icon}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: colors.surfaceTertiary,
        alignItems: "center",
        justifyContent: "center",
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Feather name={icon as any} size={20} color={colors.onSurface} />
      {badge ? (
        <View style={{ position: "absolute", top: 10, right: 11, width: 9, height: 9, borderRadius: 5, backgroundColor: colors.error, borderWidth: 1.5, borderColor: colors.surfaceTertiary }} />
      ) : null}
    </Pressable>
  );
}

export function Field({
  label,
  error,
  hint,
  icon,
  secure,
  right,
  testID,
  ...props
}: TextInputProps & { label?: string; error?: string | null; hint?: string; icon?: string; secure?: boolean; right?: ReactNode }) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  const { lang } = useLang();
  return (
    <View style={{ gap: spacing.sm }}>
      {label ? <Txt variant="label">{label}</Txt> : null}
      <View
        style={{
          minHeight: 54,
          borderRadius: radius.card,
          backgroundColor: colors.surfaceTertiary,
          borderWidth: 1.5,
          borderColor: error ? colors.error : focused ? colors.onSurface : "transparent",
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: spacing.lg,
          gap: spacing.md,
        }}
      >
        {icon ? <Feather name={icon as any} size={18} color={colors.muted} /> : null}
        <TextInput
          testID={testID}
          placeholderTextColor={colors.muted}
          secureTextEntry={secure && hidden}
          autoCapitalize="none"
          {...props}
          placeholder={props.placeholder ? translate(props.placeholder, lang) : undefined}
          onFocus={(e) => {
            setFocused(true);
            props.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            props.onBlur?.(e);
          }}
          style={[{ flex: 1, fontFamily: fonts.medium, fontSize: 15, color: colors.onSurface, paddingVertical: spacing.md }, props.style]}
        />
        {secure ? (
          <Pressable testID={testID ? `${testID}-toggle-visibility` : undefined} onPress={() => setHidden(!hidden)} hitSlop={10}>
            <Feather name={hidden ? "eye" : "eye-off"} size={18} color={colors.muted} />
          </Pressable>
        ) : null}
        {right}
      </View>
      {error ? (
        <Txt variant="caption" color={colors.error} testID={testID ? `${testID}-error` : undefined}>
          {error}
        </Txt>
      ) : hint ? (
        <Txt variant="caption" muted>
          {hint}
        </Txt>
      ) : null}
    </View>
  );
}

export function Card({ children, style, onPress, testID }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; testID?: string }) {
  const { colors } = useTheme();
  const base: ViewStyle = { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderSubtle, padding: spacing.lg, ...shadow(colors) };
  if (!onPress) return <View testID={testID} style={[base, style]}>{children}</View>;
  return (
    <Pressable testID={testID} accessibilityRole="button" onPress={onPress} style={({ pressed }) => [base, style, pressed && { transform: [{ scale: 0.985 }], backgroundColor: colors.surfaceSecondary }]}>
      {children}
    </Pressable>
  );
}

function badgePair(status: string, colors: ReturnType<typeof useTheme>["colors"]) {
  switch (status) {
    case "Completed":
    case "Approved":
    case "Answered":
    case "Verified":
    case "Active":
      return { bg: colors.badgeSuccessBg, fg: colors.badgeSuccessFg };
    case "Pending":
    case "Unverified":
      return { bg: colors.badgeWarningBg, fg: colors.badgeWarningFg };
    case "Processing":
    case "In progress":
      return { bg: colors.badgeProgressBg, fg: colors.badgeProgressFg };
    case "Partial":
      return { bg: colors.badgeInfoBg, fg: colors.badgeInfoFg };
    case "Canceled":
    case "Failed":
    case "Rejected":
    case "Underpaid":
    case "Closed":
    case "Inactive":
      return { bg: colors.badgeErrorBg, fg: colors.badgeErrorFg };
    default:
      return { bg: colors.badgeInfoBg, fg: colors.badgeInfoFg };
  }
}

export function StatusBadge({ status, testID }: { status: string; testID?: string }) {
  const { colors } = useTheme();
  const { bg, fg } = badgePair(status, colors);
  return (
    <View testID={testID} style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, height: 26, borderRadius: radius.pill, backgroundColor: bg, alignSelf: "flex-start" }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: fg }} />
      <Txt variant="label" color={fg} style={{ fontSize: 12 }}>
        {statusLabel(status)}
      </Txt>
    </View>
  );
}

export function Chip({ label, active, onPress, testID, count, accessibilityLabel }: { label: string; active: boolean; onPress: () => void; testID?: string; count?: number; accessibilityLabel?: string }) {
  const { colors } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={({ pressed }) => ({
        height: 36,
        flexShrink: 0,
        paddingHorizontal: spacing.lg,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: active ? colors.surfaceInverse : colors.border,
        backgroundColor: active ? colors.surfaceInverse : colors.surface,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        opacity: pressed ? 0.85 : 1,
        transform: [{ scale: pressed ? 0.97 : 1 }],
      })}
    >
      <Txt variant="label" color={active ? colors.onSurfaceInverse : colors.onSurface}>
        {label}
      </Txt>
      {count !== undefined ? (
        <Txt variant="caption" color={active ? colors.brand : colors.muted} numeric>
          {count}
        </Txt>
      ) : null}
    </Pressable>
  );
}

export function Skeleton({ height = 16, width = "100%", style }: { height?: number; width?: number | `${number}%`; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const o = useSharedValue(0.5);
  useEffect(() => {
    o.value = withRepeat(withTiming(1, { duration: 800 }), -1, true);
  }, [o]);
  const anim = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[{ height, width, borderRadius: radius.md, backgroundColor: colors.surfaceTertiary }, anim, style]} />;
}

export function SkeletonList({ rows = 4 }: { rows?: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: spacing.md }} testID="skeleton-list">
      {Array.from({ length: rows }).map((_, i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderSubtle }}>
          <Skeleton height={40} width={40} style={{ borderRadius: 20 }} />
          <View style={{ flex: 1, gap: 6 }}>
            <Skeleton height={14} width="60%" />
            <Skeleton height={12} width="40%" />
          </View>
          <View style={{ alignItems: "flex-end", gap: 6 }}>
            <Skeleton height={14} width={64} />
            <Skeleton height={20} width={56} style={{ borderRadius: radius.pill }} />
          </View>
        </View>
      ))}
    </View>
  );
}

export function EmptyState({ icon, title, message, action, onAction, testID }: { icon: string; title: string; message?: string; action?: string; onAction?: () => void; testID?: string }) {
  const { colors } = useTheme();
  return (
    <View testID={testID} style={{ alignItems: "center", paddingVertical: spacing["3xl"], paddingHorizontal: spacing.xl, gap: spacing.md }}>
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.brandTertiary, alignItems: "center", justifyContent: "center" }}>
        <Feather name={icon as any} size={26} color={colors.onBrandTertiary} />
      </View>
      <Txt variant="h3" style={{ textAlign: "center" }}>
        {title}
      </Txt>
      {message ? (
        <Txt muted style={{ textAlign: "center" }}>
          {message}
        </Txt>
      ) : null}
      {action && onAction ? <Button title={action} onPress={onAction} small variant="dark" style={{ marginTop: spacing.sm }} testID={testID ? `${testID}-action` : undefined} /> : null}
    </View>
  );
}

export function ErrorState({ error, onRetry, testID = "error-state" }: { error: any; onRetry?: () => void; testID?: string }) {
  const offline = error?.status === 0;
  const notConnected = error?.status === 503;
  return (
    <EmptyState
      testID={testID}
      icon={offline ? "wifi-off" : notConnected ? "link-2" : "alert-circle"}
      title={offline ? "You're offline" : notConnected ? "Not connected yet" : "Something went wrong"}
      message={error?.message}
      action={onRetry ? "Try again" : undefined}
      onAction={onRetry}
    />
  );
}

export function Banner({ icon, text, tone = "info", action, onPress, testID }: { icon: string; text: string; tone?: "info" | "warning" | "error" | "brand"; action?: string; onPress?: () => void; testID?: string }) {
  const { colors } = useTheme();
  const c = { info: colors.info, warning: colors.warning, error: colors.error, brand: colors.onBrandTertiary }[tone];
  const bg = tone === "brand" ? colors.brandTertiary : `${c}14`;
  return (
    <Pressable testID={testID} onPress={onPress} disabled={!onPress} style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.lg, borderRadius: radius.card, backgroundColor: bg }}>
      <Feather name={icon as any} size={18} color={c} />
      <Txt variant="label" style={{ flex: 1 }}>
        {text}
      </Txt>
      {action ? (
        <Txt variant="label" style={{ fontFamily: fonts.semibold, textDecorationLine: "underline" }}>
          {action}
        </Txt>
      ) : null}
    </Pressable>
  );
}

export function ScreenHeader({ title, right, testID, onBack }: { title: string; right?: ReactNode; testID?: string; onBack?: () => void }) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { colors } = useTheme();
  return (
    <View testID={testID} style={{ paddingTop: insets.top + spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.md, backgroundColor: colors.surface, flexDirection: "row", alignItems: "center", gap: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.divider }}>
      <IconButton icon="arrow-left" testID="header-back-button" onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace("/(tabs)")))} />
      <Txt variant="h3" style={{ flex: 1 }} numberOfLines={1}>
        {title}
      </Txt>
      {right ?? <View style={{ width: 44 }} />}
    </View>
  );
}

export function InfoRow({ label, value, testID, last, mono }: { label: string; value: ReactNode; testID?: string; last?: boolean; mono?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.divider }}>
      <Txt variant="label" muted>
        {label}
      </Txt>
      {typeof value === "string" || typeof value === "number" ? (
        <Txt testID={testID} variant="label" numeric={mono} style={{ flex: 1, textAlign: "right", fontFamily: mono ? fonts.mono : fonts.semibold }} selectable>
          {value}
        </Txt>
      ) : (
        <View testID={testID} style={{ flex: 1, alignItems: "flex-end" }}>{value}</View>
      )}
    </View>
  );
}

export function ListRow({ icon, label, value, onPress, testID, danger, last, accessibilityLabel }: { icon: string; label: string; value?: string; onPress: () => void; testID?: string; danger?: boolean; last?: boolean; accessibilityLabel?: string }) {
  const { colors } = useTheme();
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} onPress={() => { Haptics.selectionAsync().catch(() => {}); onPress(); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: 14, paddingHorizontal: spacing.lg, backgroundColor: pressed ? colors.surfaceSecondary : colors.surface, borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.divider })}>
      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: danger ? `${colors.error}14` : colors.surfaceTertiary, alignItems: "center", justifyContent: "center" }}>
        <Feather name={icon as any} size={17} color={danger ? colors.error : colors.onSurface} />
      </View>
      <Txt variant="bodyMedium" color={danger ? colors.error : undefined} style={{ flex: 1 }}>
        {label}
      </Txt>
      {value ? (
        <Txt variant="label" muted numberOfLines={1} style={{ maxWidth: "48%", textAlign: "right" }}>
          {value}
        </Txt>
      ) : null}
      {!danger ? <Feather name="chevron-right" size={18} color={colors.muted} /> : null}
    </Pressable>
  );
}

export function Group({ title, children }: { title?: string; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      {title ? (
        <Txt variant="overline" muted style={{ paddingHorizontal: spacing.xs }}>
          {title}
        </Txt>
      ) : null}
      <View style={{ borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, overflow: "hidden", backgroundColor: colors.surface }}>{children}</View>
    </View>
  );
}

export function Sheet({ visible, onClose, children, testID }: { visible: boolean; onClose: () => void; children: ReactNode; testID?: string }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent hardwareAccelerated>
      <Pressable style={{ flex: 1, backgroundColor: colors.overlay }} onPress={onClose} testID={testID ? `${testID}-backdrop` : undefined} />
      <View testID={testID} style={{ backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, width: "100%", maxWidth: 640, alignSelf: "center", maxHeight: "88%" }}>
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingTop: spacing.md, paddingBottom: insets.bottom + spacing.xl, gap: spacing.lg }}>
          <View style={{ alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong }} />
          {children}
        </ScrollView>
      </View>
    </Modal>
  );
}

export function ConfirmSheet({ visible, onClose, title, message, confirm, onConfirm, danger, loading, testID }: { visible: boolean; onClose: () => void; title: string; message: string; confirm: string; onConfirm: () => void; danger?: boolean; loading?: boolean; testID?: string }) {
  return (
    <Sheet visible={visible} onClose={onClose} testID={testID}>
      <Txt variant="h2">{title}</Txt>
      <Txt muted>{message}</Txt>
      <View style={{ gap: spacing.md }}>
        <Button title={confirm} variant={danger ? "dark" : "primary"} onPress={onConfirm} loading={loading} testID={testID ? `${testID}-confirm` : undefined} />
        <Button title="Not now" variant="secondary" onPress={onClose} testID={testID ? `${testID}-cancel` : undefined} />
      </View>
    </Sheet>
  );
}

export function SectionTitle({ title, action, onAction, testID }: { title: string; action?: string; onAction?: () => void; testID?: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      <Txt variant="h2">{title}</Txt>
      {action ? (
        <Pressable onPress={onAction} hitSlop={10} testID={testID}>
          <Txt variant="label" muted>
            {action}
          </Txt>
        </Pressable>
      ) : null}
    </View>
  );
}

export const useScreenStyles = makeStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.surface },
  content: { paddingHorizontal: spacing.lg, gap: spacing.xl },
}));
