import { ReactNode } from "react";
import { useWindowDimensions, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { IconButton, Txt } from "@/src/components/ui";
import { spacing, useTheme } from "@/src/theme";

export function AuthShell({ title, subtitle, children, onBack, testID }: { title: string; subtitle?: string; children: ReactNode; onBack?: () => void; testID?: string }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const gutter = width < 360 ? spacing.lg : spacing.xl;
  return (
    <View testID={testID} style={{ flex: 1, backgroundColor: colors.surface }}>
      <KeyboardAwareScrollView
        bottomOffset={24}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing.xl, paddingHorizontal: gutter, alignItems: "center", flexGrow: 1 }}
      >
        <View style={{ width: "100%", maxWidth: 520, gap: spacing.lg }}>
          {onBack ? <IconButton icon="arrow-left" onPress={onBack} testID="auth-back-button" /> : <View style={{ height: 24 }} />}
          <View style={{ gap: spacing.sm }}>
            <Txt variant="title">{title}</Txt>
            {subtitle ? <Txt muted>{subtitle}</Txt> : null}
          </View>
          {children}
        </View>
      </KeyboardAwareScrollView>
    </View>
  );
}
