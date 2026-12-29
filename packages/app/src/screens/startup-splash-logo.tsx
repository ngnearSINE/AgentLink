import { Platform, View } from "react-native";
import { AgentLinkLogo } from "@/components/icons/agentlink-logo";

const DESKTOP_SPLASH_LOGO_SIZE = 96;
// On iOS/Android this screen sits under the launch splash and takes over when it fades, so its logo
// matches the launch logo: a mark 128dp tall, which the glyph reaches at this SVG size.
const MOBILE_SPLASH_LOGO_SIZE = 170;

const SIZE =
  Platform.OS === "ios" || Platform.OS === "android"
    ? MOBILE_SPLASH_LOGO_SIZE
    : DESKTOP_SPLASH_LOGO_SIZE;

export function StartupSplashLogo({ color }: { color: string }) {
  return (
    <View testID="startup-splash-logo">
      <AgentLinkLogo size={SIZE} color={color} />
    </View>
  );
}
