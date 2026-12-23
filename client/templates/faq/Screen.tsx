import React from "react";
import { View, StyleSheet, StyleProp, ViewStyle } from "react-native";
import { spacing } from "@mrmeg/expo-ui/constants";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { BodyText } from "@mrmeg/expo-ui/components/StyledText";
import { SectionHeader } from "@mrmeg/expo-ui/components/SectionHeader";
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "@mrmeg/expo-ui/components/Accordion";
import { Button } from "@mrmeg/expo-ui/components/Button";
import { Screen, type ScreenEdges } from "@mrmeg/expo-ui/components/Screen";
import { NativeHeaderScrollView } from "@/client/lib/navigation/nativeHeaderScroll";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import type { Theme } from "@mrmeg/expo-ui/constants";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface FaqItem {
  question: string;
  answer: string;
}

export interface FaqScreenProps {
  title: string;
  description?: string;
  items: FaqItem[];
  /** "Still need help?" footer copy — omit to hide the footer entirely. */
  footerTitle?: string;
  footerDescription?: string;
  footerActionLabel?: string;
  onFooterAction?: () => void;
  style?: StyleProp<ViewStyle>;
  /** Safe-area edges this screen owns (see `Screen`); default bottom only (under a Stack header). */
  edges?: ScreenEdges;
  testID?: string;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/**
 * FaqScreen
 *
 * `SectionHeader` followed by an `Accordion` of question/answer pairs, with
 * an optional "still need help" footer CTA.
 *
 * @example
 * ```tsx
 * <FaqScreen
 *   title="Frequently asked questions"
 *   items={[
 *     { question: "Is there a free plan?", answer: "Yes. The free plan covers up to 3 projects." },
 *   ]}
 *   footerTitle="Still need help?"
 *   footerActionLabel="Contact support"
 *   onFooterAction={() => {}}
 * />
 * ```
 */
export function FaqScreen({
  title,
  description,
  items,
  footerTitle,
  footerDescription,
  footerActionLabel,
  onFooterAction,
  style: styleOverride,
  edges = ["bottom"],
  testID = "faq-screen",
}: FaqScreenProps) {
  const { theme } = useTheme();
  const styles = themedStyles(theme);

  return (
    <Screen
      edges={edges}
      scroll
      scrollComponent={NativeHeaderScrollView}
      padded={false}
      style={styleOverride}
      contentContainerStyle={styles.scrollContent}
      scrollProps={{ showsVerticalScrollIndicator: false }}
      testID={testID}
    >
        <SectionHeader title={title} description={description} style={styles.header} />

        {/* The list's top hairline lives on this wrapper: Accordion owns its
            own borders, so the frame is composed around it. */}
        <View style={styles.accordion}>
          <Accordion type="single" collapsible>
            {items.map((item, index) => (
              <AccordionItem key={item.question} value={String(index)}>
                <AccordionTrigger>
                  <BodyText style={styles.question}>{item.question}</BodyText>
                </AccordionTrigger>
                <AccordionContent>
                  <BodyText style={styles.answer}>{item.answer}</BodyText>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </View>

        {!!footerTitle && (
          <View style={styles.footer}>
            <SectionHeader align="center" title={footerTitle} description={footerDescription} />
            {!!footerActionLabel && onFooterAction && (
              <Button preset="outline" onPress={onFooterAction} text={footerActionLabel} style={styles.footerButton} />
            )}
          </View>
        )}
    </Screen>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // Wide screens cap and centre the column instead of boxing it.
    scrollContent: {
      width: "100%",
      maxWidth: 640,
      alignSelf: "center",
      paddingHorizontal: spacing.screenPadding,
      paddingTop: spacing.xl,
      paddingBottom: spacing.xxl,
    },
    header: {
      marginBottom: spacing.lg,
    },
    accordion: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.border,
    },
    question: {
      flex: 1,
      color: theme.colors.foreground,
    },
    answer: {
      color: theme.colors.mutedForeground,
    },
    footer: {
      alignItems: "center",
      marginTop: spacing.xxl,
      paddingTop: spacing.xl,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.border,
    },
    // A Button sits at the start of its column unless told otherwise.
    footerButton: {
      alignSelf: "center",
      marginTop: spacing.lg,
    },
  });

const themedStyles = createThemedStyles(createStyles);
