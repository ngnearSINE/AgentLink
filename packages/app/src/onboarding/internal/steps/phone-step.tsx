import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import Smartphone from "lucide-react-native/icons/smartphone";
import { StyleSheet } from "react-native-unistyles";
import { Button } from "@/components/ui/button";
import { WaysToConnect } from "@/devices";
import { openExternalUrl } from "@/utils/open-external-url";
import { RELEASES_URL } from "@/utils/releases-url";

/** Get the app, then connect it the same ways the host's Devices settings offer. */
export function PhoneStep({ serverId }: { serverId: string }) {
  const { t } = useTranslation();
  const openReleases = useCallback(() => {
    void openExternalUrl(RELEASES_URL).catch(console.error);
  }, []);

  return (
    <View style={styles.container}>
      <View style={styles.downloads}>
        <Button variant="outline" leftIcon={Smartphone} onPress={openReleases}>
          {t("onboarding.setup.steps.phone.androidApp")}
        </Button>
      </View>
      <WaysToConnect serverId={serverId} />
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {
    gap: theme.spacing[6],
  },
  downloads: {
    flexDirection: "row",
  },
}));
