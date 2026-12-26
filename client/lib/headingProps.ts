import { Platform } from "react-native";

/**
 * Makes a text a heading: an `<h1>` to `<h3>` on web, the header role on iOS
 * and Android, which have no levels. On web always pass a level:
 * react-native-web renders `accessibilityRole="header"` alone as an `<h1>`,
 * and a page has one of those, its title (the stack header renders it where it
 * shows, `PageHeading` where it does not).
 */
export function headingProps(level: 1 | 2 | 3) {
  return {
    accessibilityRole: "header" as const,
    ...(Platform.OS === "web" ? { "aria-level": level } : null),
  };
}
