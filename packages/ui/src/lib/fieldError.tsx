import { useEffect, useRef, type ReactNode } from "react";
import { AccessibilityInfo, Platform, StyleSheet, View } from "react-native";

/**
 * Speaks a field's error on iOS and Android when it appears or changes. The
 * first render is the baseline: an error already showing on mount is read when
 * the user reaches it.
 *
 * Queued, because a failed submit can put an error under several fields at
 * once. On iOS a plain announcement cuts off the one before it, so only the
 * last field's error was heard. Android ignores the option.
 *
 * Nothing on web, where `announceForAccessibility` is an empty function: there
 * `FieldErrorRegion` is what speaks.
 */
export function useFieldErrorAnnouncement(errorText: string | undefined): void {
  const announced = useRef(errorText);
  useEffect(() => {
    if (announced.current === errorText) return;
    announced.current = errorText;
    if (!errorText || Platform.OS === "web") return;
    AccessibilityInfo.announceForAccessibilityWithOptions(errorText, { queue: true });
  }, [errorText]);
}

/**
 * The live region a field's error is drawn in on web. Mount it with the field
 * and pass the error as its only child: a browser announces what changes inside
 * a region it already knows, not a region that arrives with its text. Keep the
 * helper text out of it, or clearing an error reads the helper text aloud.
 *
 * While empty it is out of flow, so a `gap` on the field's wrapper gains no
 * extra row. On native it renders its children alone.
 */
export function FieldErrorRegion({ children }: { children?: ReactNode }) {
  if (Platform.OS !== "web") return <>{children}</>;
  return (
    <View aria-live="polite" style={children ? undefined : styles.empty}>
      {children}
    </View>
  );
}

const styles = /*#__PURE__*/ StyleSheet.create({
  empty: { position: "absolute" },
});
