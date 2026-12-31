import { useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button, ScreenHeader, Txt } from "@/src/components/ui";
import { spacing, useTheme } from "@/src/theme";

const DOCS = {
  terms: {
    title: "Terms & conditions",
    url: "https://techsmm.vercel.app/terms",
    points: [
      "Services are for promoting content you own or are authorised to promote. Follow each social platform's rules.",
      "Make sure links are correct and accounts or posts are public before ordering. Orders to private or wrong links may not be refunded.",
      "Delivery speed, start time and retention depend on the provider and platform. Results are not a guarantee of authentic audience growth.",
      "Do not place multiple orders for the same link at the same time; wait for the first order to finish.",
      "Undelivered units on cancelled or partial orders are credited back to your wallet. Wallet funds are used for orders on this panel.",
      "Refill and cancellation are only available for services that support them.",
    ],
  },
  privacy: {
    title: "Privacy policy",
    url: "https://techsmm.vercel.app/terms",
    points: [
      "We store your username, email, orders, wallet transactions and support messages to run your account.",
      "Payments are processed by Snippe. We keep the payment reference, amount and phone number used for your top-up.",
      "Order links are shared with our fulfilment provider only to deliver your order.",
      "Passwords are stored hashed. API keys are shown once and can be revoked at any time.",
      "Contact support to request access to or deletion of your data.",
    ],
  },
};

export default function Legal() {
  const { doc } = useLocalSearchParams<{ doc?: "terms" | "privacy" }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const d = DOCS[doc === "privacy" ? "privacy" : "terms"];
  return (
    <View testID="legal-screen" style={{ flex: 1, backgroundColor: colors.surface }}>
      <ScreenHeader title={d.title} />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: insets.bottom + spacing.xl }}>
        <Txt muted>Key points — read the full document on the TechSMM website.</Txt>
        {d.points.map((p, i) => (
          <View key={i} style={{ flexDirection: "row", gap: spacing.md }}>
            <Txt variant="label" style={{ width: 20 }}>
              {i + 1}.
            </Txt>
            <Txt style={{ flex: 1 }}>{p}</Txt>
          </View>
        ))}
        <Button title="Read full document" icon="external-link" variant="secondary" onPress={() => WebBrowser.openBrowserAsync(d.url)} testID="legal-open-full-button" />
      </ScrollView>
    </View>
  );
}
