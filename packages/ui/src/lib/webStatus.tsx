import type { ReactNode } from "react";
import { Platform, StyleSheet, Text, View, type TextStyle, type ViewStyle } from "react-native";

/**
 * A line only a screen reader gets, spoken when it changes. Web only: there
 * react-native-web's `AccessibilityInfo.announceForAccessibility` is an empty
 * function, so what a component announces on iOS and Android needs this too.
 *
 * Mount it with the component and leave it empty until there is something to
 * say; a browser does not announce a region that arrives with its text. It goes
 * inside the component, not at the end of `<body>`, because everything outside
 * an open `<dialog>` is inert.
 */
export function WebStatus({ children }: { children?: ReactNode }) {
  if (Platform.OS !== "web") return null;
  return (
    <View aria-live="polite" style={styles.hidden}>
      <Text style={styles.text}>{children}</Text>
    </View>
  );
}

const styles = /*#__PURE__*/ StyleSheet.create({
  // Clipped, not `display: "none"`, which would take it from screen readers too.
  hidden: {
    position: "absolute",
    width: 1,
    height: 1,
    overflow: "hidden",
    clipPath: "inset(50%)",
  } as ViewStyle,
  // Unwrapped: in a 1 px box every word would be a line, read without spaces.
  text: { whiteSpace: "nowrap" } as TextStyle,
});
