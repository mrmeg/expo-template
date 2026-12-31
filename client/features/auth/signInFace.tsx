/**
 * The app's own face on sign-in: the one file to change for a new app. Every
 * place that shows the forms reads it (`AuthGate`, the auth demo, the dialog and
 * the sheet `openSignIn` opens), so nothing else has to follow.
 *
 * - `SignInLockup`: the logo or the name, over the form on iOS and Android and in
 *   the bar of the dialog and the sheet. On a web page the shell already has it.
 * - `SignInPanel`: what an account is for, beside the form where both fit and
 *   under it on a phone. A real piece of the product, or lines that are true
 *   today; `null` shows the form alone.
 *
 * The template's own mark and lines are for the template only: an app with a name
 * (`EXPO_PUBLIC_APP_NAME`) starts with its name and no panel. To give it one:
 *
 *   export const SignInPanel: ComponentType | null = LanesToday;
 *
 * or, with words, `() => <AccountKeeps title="Your account keeps" lines={[...]} />`.
 *
 * Only the components beside this file may import it: it ships in their chunk.
 */
import type { ComponentType } from "react";
import { StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import { SansSerifBoldText } from "@mrmeg/expo-ui/components/StyledText";
import { spacing } from "@mrmeg/expo-ui/constants";

import { getAppName, isNamedApp } from "@/client/lib/identity";
import { AccountKeeps } from "./components/AccountKeeps";
import { BrandFrame } from "./components/BrandFrame";

export function SignInLockup() {
  return (
    <View style={styles.lockup}>
      {isNamedApp() ? null : <BrandFrame size="mark" />}
      {/* A logo: at the largest text size it stays beside its mark, under the title. */}
      <SansSerifBoldText size="base" maxFontSizeMultiplier={1.4} style={styles.name}>{getAppName()}</SansSerifBoldText>
    </View>
  );
}

function TemplatePanel() {
  const { t } = useTranslation();
  return (
    <BrandFrame size="panel">
      <AccountKeeps
        title={t("signInFace.title")}
        lines={[
          { title: t("signInFace.tasks"), detail: t("signInFace.tasksDetail") },
          { title: t("signInFace.files"), detail: t("signInFace.filesDetail") },
        ]}
      />
    </BrandFrame>
  );
}

export const SignInPanel: ComponentType | null = isNamedApp() ? null : TemplatePanel;

const styles = StyleSheet.create({
  lockup: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    flexShrink: 1,
  },
  name: {
    flexShrink: 1,
  },
});
