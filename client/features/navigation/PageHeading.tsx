import { Platform, type StyleProp, type TextStyle } from "react-native";
import { useIsFocused } from "expo-router";
import { TitleText } from "@mrmeg/expo-ui/components/StyledText";

import { isWebHeaderHidden } from "@/client/features/navigation/mainStackScreens";
import { useNavRailDocks } from "@/client/features/navigation/navRail";
import { headingProps } from "@/client/lib/headingProps";

interface PageHeadingProps {
  /** The screen's name in `MAIN_STACK_SCREENS`. */
  screen: string;
  title: string;
  style?: StyleProp<TextStyle>;
}

/**
 * The page's title, at the top of its column, on web wherever the shell hides
 * the stack header that would show it. Nothing where the header shows (it has
 * the title and the `<h1>`), and nothing on iOS and Android.
 */
export function PageHeading(props: PageHeadingProps) {
  return Platform.OS === "web" ? <WebPageHeading {...props} /> : null;
}

function WebPageHeading({ screen, title, style }: PageHeadingProps) {
  const railDocks = useNavRailDocks();
  // The stack keeps the screens under the top one in the document, so only the
  // top one's title is the page's `<h1>`.
  const focused = useIsFocused();
  if (!isWebHeaderHidden(screen, railDocks)) return null;
  return (
    <TitleText {...(focused ? headingProps(1) : null)} style={style}>
      {title}
    </TitleText>
  );
}
