import { useContext, useImperativeHandle, useRef, useState, type Ref } from "react";
import { useTranslation } from "react-i18next";
import { InputOTP } from "@mrmeg/expo-ui/components/InputOTP";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { AuthStepMovedContext } from "./AuthFormCard";
import type { AuthTextFieldHandle } from "./AuthTextField";
import { authFormStyles } from "./authFormStyles";

export type AuthCodeFieldHandle = Pick<AuthTextFieldHandle, "getValue" | "validate">;

export interface AuthCodeFieldProps {
  length: number;
  label: string;
  /** Every box is filled, typed or pasted. */
  onComplete?: () => void;
  onSubmitEditing?: () => void;
  returnKeyType?: "go" | "next";
  disabled?: boolean;
  testID?: string;
  ref?: Ref<AuthCodeFieldHandle>;
}

/**
 * The boxes a code from an email goes in, as wide as the form. It holds the digits
 * itself, so typing one draws the boxes again and not the form around them
 * (`authRenderChurn.test.tsx`).
 */
export function AuthCodeField({
  length,
  label,
  onComplete,
  onSubmitEditing,
  returnKeyType,
  disabled,
  testID,
  ref,
}: AuthCodeFieldProps) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const autoFocus = useContext(AuthStepMovedContext);
  const codeRef = useRef("");
  const [code, setCode] = useState("");
  const [errorText, setErrorText] = useState("");

  useImperativeHandle(
    ref,
    () => ({
      getValue: () => codeRef.current,
      validate: () => {
        const complete = codeRef.current.length === length;
        setErrorText(complete ? "" : t("auth.enterAllDigits", { count: length }));
        return complete;
      },
    }),
    [length, t],
  );

  return (
    <InputOTP
      fullWidth
      autoFocus={autoFocus}
      cellStyle={authFormStyles(theme).codeCell}
      testID={testID}
      label={label}
      length={length}
      value={code}
      onChangeText={(next) => {
        codeRef.current = next;
        setCode(next);
        if (errorText) setErrorText("");
      }}
      onComplete={onComplete}
      onSubmitEditing={onSubmitEditing}
      returnKeyType={returnKeyType}
      disabled={disabled}
      errorText={errorText || undefined}
    />
  );
}
