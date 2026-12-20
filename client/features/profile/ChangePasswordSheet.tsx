import React, { Suspense, useCallback } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { BottomSheet } from "@mrmeg/expo-ui/components/BottomSheet";
import { SansSerifBoldText, SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
import { spacing } from "@mrmeg/expo-ui/constants";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { hapticSuccess } from "@mrmeg/expo-ui/lib";
import { notify } from "@mrmeg/expo-ui/state";
import {
  useChangePasswordFlow,
  type ChangePasswordFlow,
} from "./hooks/useChangePassword";

export type { ChangePasswordFlow };

// The auth forms stay behind their one split point (see the barrel's note):
// this sheet loads the reset form only when a person opens it.
const ResetPasswordForm = React.lazy(async () => ({
  default: (await import("@/client/features/auth/components")).ResetPasswordForm,
}));

/**
 * Change Password while signed in, through the provider's reset flow: a code
 * goes to the account's email, and the auth screen's reset form collects it
 * with the new password. The `AuthGate` only renders the auth screen when
 * signed out, so the form is hosted here instead of routed to.
 */
export function useChangePassword(email: string | undefined): ChangePasswordFlow {
  const onEmailCheckRequired = useCallback(() => {
    notify({ type: "info", messages: ["Check your email to finish changing your password."], duration: 3000 });
  }, []);

  const onStartError = useCallback((message: string) => {
    notify({ type: "error", messages: [message], duration: 3000 });
  }, []);

  const onSuccess = useCallback(() => {
    hapticSuccess();
    notify({ type: "success", messages: ["Password updated"], duration: 2000 });
  }, []);

  return useChangePasswordFlow(email, {
    onEmailCheckRequired,
    onStartError,
    onSuccess,
  });
}

export interface ChangePasswordSheetProps {
  flow: ChangePasswordFlow;
  email: string;
}

export function ChangePasswordSheet({ flow, email }: ChangePasswordSheetProps) {
  const { theme } = useTheme();
  const pending = (
    <View style={styles.pending} testID="change-password-pending">
      <ActivityIndicator color={theme.colors.primary} />
      <SansSerifText size="base" style={{ color: theme.colors.mutedForeground }}>
        Sending a code to {email}…
      </SansSerifText>
    </View>
  );

  return (
    <BottomSheet open={flow.open} onOpenChange={flow.setOpen} snapPoints={["70%", "95%"]}>
      <BottomSheet.Content>
        <BottomSheet.Header>
          <SansSerifBoldText size="lg">Change password</SansSerifBoldText>
        </BottomSheet.Header>
        <BottomSheet.Body>
          {flow.phase === "sending" ? (
            pending
          ) : (
            <Suspense fallback={pending}>
              <ResetPasswordForm
                embedded
                title="Choose a new password"
                description={`Enter the code we sent to ${email}.`}
                onSubmit={flow.submit}
                loading={flow.submitting}
                error={flow.error}
              />
            </Suspense>
          )}
        </BottomSheet.Body>
      </BottomSheet.Content>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  pending: {
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xl,
  },
});
