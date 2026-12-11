import React from "react";
import { View, StyleProp, ViewStyle, TextStyle } from "react-native";
import { TitleText, BodyText, type TextProps } from "./StyledText";
import { useTheme } from "../hooks/useTheme";
import { spacing } from "../constants/spacing";

type TextPassthroughProps = Omit<TextProps, "style" | "children"> & {
  style?: StyleProp<TextStyle>;
};

export interface SectionHeaderProps {
  /** Section title. */
  title: string;
  /** Supporting copy rendered below the title. */
  description?: string;
  /** Text alignment for the whole block. @default "leading" */
  align?: "leading" | "center";
  /** Custom style override for the container. */
  style?: StyleProp<ViewStyle>;
  /** Passthrough props for the title text. */
  titleProps?: TextPassthroughProps;
  /** Passthrough props for the description text. */
  descriptionProps?: TextPassthroughProps;
  /** Test ID on the root `View`. */
  testID?: string;
}

/**
 * SectionHeader
 *
 * Title -> description block that introduces a section of an app screen.
 * Leading-aligned by default; `center` is for the rare single-message screen,
 * and centered descriptions are width-constrained so long copy doesn't stretch
 * edge to edge. It has no label slot above the title: a small label belongs on
 * the data it names (`StatCard`'s `label`, `ItemGroup`'s `title`, a form
 * `Label`), not above a heading.
 *
 * @example
 * ```tsx
 * <SectionHeader
 *   title="Recent orders"
 *   description="Orders from the last 30 days."
 * />
 * ```
 */
export function SectionHeader({
  title,
  description,
  align = "leading",
  style,
  titleProps,
  descriptionProps,
  testID,
}: SectionHeaderProps) {
  const { theme } = useTheme();
  const isCentered = align === "center";
  const textAlign = isCentered ? "center" : "left";

  return (
    <View testID={testID} style={[{ alignItems: isCentered ? "center" : "flex-start" }, style]}>
      <TitleText
        {...titleProps}
        style={[
          { textAlign },
          !!description && { marginBottom: spacing.sm },
          titleProps?.style,
        ]}
      >
        {title}
      </TitleText>

      {!!description && (
        <BodyText
          {...descriptionProps}
          style={[
            { color: theme.colors.textDim, textAlign },
            isCentered && { maxWidth: 560 },
            descriptionProps?.style,
          ]}
        >
          {description}
        </BodyText>
      )}
    </View>
  );
}
