import * as React from "react";
import { StyleSheet, type View, type ViewProps } from "react-native";
import { FooterLayout } from "../internal/dialog/FooterLayout";

export interface ButtonRowProps extends ViewProps {
  ref?: React.Ref<React.ComponentRef<typeof View>>;
}

/**
 * ButtonRow
 *
 * Buttons beside each other, or one under the other at full width when they do
 * not fit, as at a large text size. They keep the order they are written in.
 * `Dialog.Footer` and `AlertDialog.Footer` do this by themselves.
 *
 * ```tsx
 * <ButtonRow>
 *   <Button text="Save" onPress={save} />
 *   <Button preset="ghost" text="Cancel" onPress={cancel} />
 * </ButtonRow>
 * ```
 */
export function ButtonRow({ style, ...props }: ButtonRowProps) {
  return <FooterLayout {...props} style={[styles.row, style]} />;
}

const styles = /*#__PURE__*/ StyleSheet.create({
  row: { justifyContent: "flex-start" },
});
