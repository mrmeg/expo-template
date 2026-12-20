/**
 * Change password while signed in, through the provider's reset flow: a code
 * goes to the account's email, and the reset form collects it with the new
 * password. View-free hook shared by Expo (`ChangePasswordSheet.tsx`), NitroUI,
 * and Web (`ChangePasswordDialog.tsx`).
 */
import { useCallback, useState } from "react";

import { useAuth } from "@/client/features/auth/hooks/useAuth";
import { isAuthError } from "@/client/features/auth/provider";

export type ChangePasswordPhase = "sending" | "code";

export interface ChangePasswordFlow {
  open: boolean;
  phase: ChangePasswordPhase;
  error: string | undefined;
  submitting: boolean;
  /** Send the reset code and open the sheet/dialog. */
  start: () => Promise<void>;
  submit: (params: { code: string; newPassword: string }) => Promise<void>;
  setOpen: (open: boolean) => void;
}

export interface UseChangePasswordOptions {
  /** Called when the provider sends a link or handles reset outside code entry. */
  onEmailCheckRequired?: () => void;
  /** Called when requesting the reset code fails. Receives the resolved error message. */
  onStartError?: (message: string) => void;
  /** Called once the password has been updated successfully. */
  onSuccess?: () => void;
  /** Fallback error messages when the provider does not supply one. */
  messages?: {
    resetCodeFailed?: string;
    passwordUpdateFailed?: string;
  };
}

const DEFAULT_RESET_CODE_FAILED = "We couldn't send a reset code. Try again.";
const DEFAULT_PASSWORD_UPDATE_FAILED = "We couldn't update your password. Check the code and try again.";

function describe(error: unknown, fallback: string): string {
  return isAuthError(error) && error.message ? error.message : fallback;
}

export function useChangePasswordFlow(
  email: string | undefined,
  options: UseChangePasswordOptions = {},
): ChangePasswordFlow {
  const { onEmailCheckRequired, onStartError, onSuccess, messages } = options;
  const resetCodeFailed = messages?.resetCodeFailed ?? DEFAULT_RESET_CODE_FAILED;
  const passwordUpdateFailed = messages?.passwordUpdateFailed ?? DEFAULT_PASSWORD_UPDATE_FAILED;

  const { forgotPassword, resetPassword } = useAuth();
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<ChangePasswordPhase>("sending");
  const [error, setError] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  const start = useCallback(async () => {
    if (!email) return;
    setOpen(true);
    setPhase("sending");
    setError(undefined);
    try {
      const result = await forgotPassword(email);
      if (result.status === "codeSent") {
        setPhase("code");
        return;
      }
      setOpen(false);
      onEmailCheckRequired?.();
    } catch (err) {
      setOpen(false);
      onStartError?.(describe(err, resetCodeFailed));
    }
  }, [email, forgotPassword, onEmailCheckRequired, onStartError, resetCodeFailed]);

  const submit = useCallback(
    async ({ code, newPassword }: { code: string; newPassword: string }) => {
      if (!email) return;
      setSubmitting(true);
      setError(undefined);
      try {
        await resetPassword({ email, code, newPassword });
        onSuccess?.();
        setOpen(false);
      } catch (err) {
        setError(describe(err, passwordUpdateFailed));
      } finally {
        setSubmitting(false);
      }
    },
    [email, resetPassword, onSuccess, passwordUpdateFailed],
  );

  return { open, phase, error, submitting, start, submit, setOpen };
}
