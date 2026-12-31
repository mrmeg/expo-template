import { useEffect, useState } from "react";
import { Dimensions, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import { BottomSheet } from "@mrmeg/expo-ui/components/BottomSheet";
import { Dialog } from "@mrmeg/expo-ui/components/Dialog";
import { IconButton } from "@mrmeg/expo-ui/components/IconButton";
import { spacing } from "@mrmeg/expo-ui/constants";
import { useAuthStore } from "../stores/authStore";
import { closeSignIn, useSignInPrompt } from "../signInPrompt";
import { SignInLockup } from "../signInFace";
import { AuthScreen } from "./AuthScreen";

/** From here a web window has room for the page around a dialog. */
const DIALOG_FROM = 768;

/**
 * The sign-in forms over the page that asked (`openSignIn`): a dialog on a wide
 * web window, a sheet on a phone, a tablet and a narrow window.
 *
 * Which one is decided once per opening. A window dragged across the line would
 * otherwise start the forms over with a code already on its way. The width is the
 * window's own: on web the first one `useDimensions` gives is the server's guess.
 */
export function SignInPrompt() {
  const { t } = useTranslation();
  const open = useSignInPrompt((state) => state.open);
  const title = useSignInPrompt((state) => state.title);
  const [asDialog] = useState(
    () => Platform.OS === "web" && Dimensions.get("window").width >= DIALOG_FROM,
  );

  // A provider's page or another tab can finish the sign-in without this form, and
  // the session can finish loading between the tap and this chunk's arrival.
  useEffect(() => {
    const closeIfIn = ({ state }: { state: string }) => {
      if (state === "authenticated") closeSignIn();
    };
    closeIfIn(useAuthStore.getState());
    return useAuthStore.subscribe(closeIfIn);
  }, []);

  const setOpen = (next: boolean) => {
    if (!next) closeSignIn();
  };
  const forms = <AuthScreen inline titleLevel={2} signInTitle={title} onAuthenticated={closeSignIn} />;

  if (!asDialog) {
    return (
      <BottomSheet open={open} onOpenChange={setOpen} snapPoints={["92%"]} closeLabel={t("auth.closeSignIn")}>
        <BottomSheet.Content testID="sign-in-sheet">
          <BottomSheet.Header>
            <SignInLockup />
          </BottomSheet.Header>
          {/* The forms bring the gutter. */}
          <BottomSheet.Body contentContainerStyle={styles.sheetForms}>{forms}</BottomSheet.Body>
        </BottomSheet.Content>
      </BottomSheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Dialog.Content testID="sign-in-dialog" aria-describedby={undefined} style={styles.dialog}>
        <Dialog.Title style={styles.unseen}>{t("auth.signIn")}</Dialog.Title>
        <View style={styles.dialogBar}>
          <SignInLockup />
          <IconButton
            icon="x"
            preset="ghost"
            shape="circle"
            accessibilityLabel={t("auth.closeSignIn")}
            onPress={closeSignIn}
          />
        </View>
        <ScrollView
          style={styles.dialogScroll}
          contentContainerStyle={styles.dialogForms}
          keyboardShouldPersistTaps="always"
        >
          {forms}
        </ScrollView>
      </Dialog.Content>
    </Dialog>
  );
}

const styles = StyleSheet.create({
  sheetForms: {
    paddingHorizontal: 0,
  },
  dialog: {
    padding: 0,
    gap: 0,
    overflow: "hidden",
  },
  // Screen readers get the dialog's name from here; the form shows its own title.
  unseen: {
    position: "absolute",
    width: 1,
    height: 1,
    overflow: "hidden",
  },
  dialogBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: spacing.md,
    paddingLeft: spacing.lg,
    paddingRight: spacing.md,
  },
  dialogScroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  dialogForms: {
    // The forms add 16: 24 in all, the dialog's own padding.
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
  },
});
