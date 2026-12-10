import React, { useState } from "react";
import {
  View,
  StyleSheet,
  StyleProp,
  ViewStyle,
  Platform,
} from "react-native";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { useScreenChrome, useScreenScrollHandler } from "@mrmeg/expo-ui/state";
import { NativeHeaderScrollView } from "@/client/lib/navigation/nativeHeaderScroll";
import { spacing } from "@mrmeg/expo-ui/constants";
import { SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
import { SectionHeader } from "@mrmeg/expo-ui/components/SectionHeader";
import { Button } from "@mrmeg/expo-ui/components/Button";
import { Icon } from "@mrmeg/expo-ui/components/Icon";
import { KeyboardAvoidingView } from "@mrmeg/expo-ui/components/KeyboardAvoidingView";
import { Screen, type ScreenEdges } from "@mrmeg/expo-ui/components/Screen";
import { dismissKeyboard } from "@mrmeg/expo-ui/components/keyboardDismiss";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import type { Theme } from "@mrmeg/expo-ui/constants";
import type { UseFormReturn } from "react-hook-form";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface FormStep {
  title: string;
  description?: string;
  /** Field names for per-step validation with trigger() */
  fields: string[];
  content: (form: UseFormReturn<any>) => React.ReactNode;
}

export interface FormScreenProps {
  steps: FormStep[];
  form: UseFormReturn<any>;
  onSubmit: (data: any) => void | Promise<void>;
  showReview?: boolean;
  renderReview?: (data: any) => React.ReactNode;
  /**
   * The last button's label. Required: name what submitting does ("Create
   * account", "Send request"), not "Submit".
   */
  submitLabel: string;
  header?: React.ReactNode;
  /**
   * Safe-area edges this screen owns (see `Screen`); default bottom only, under
   * a Stack header. The Back / Next bar sits on the bottom inset, and the
   * keyboard pushes it up from there.
   */
  edges?: ScreenEdges;
  style?: StyleProp<ViewStyle>;
}

// ---------------------------------------------------------------------------
// Step Indicator
// ---------------------------------------------------------------------------

function StepIndicator({
  steps,
  currentStep,
  theme,
}: {
  steps: FormStep[];
  currentStep: number;
  theme: Theme;
}) {
  const styles = themedStyles(theme);

  return (
    <View
      style={styles.stepRow}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Step ${Math.min(currentStep + 1, steps.length)} of ${steps.length}`}
      accessibilityValue={{ min: 1, max: steps.length, now: Math.min(currentStep + 1, steps.length) }}
    >
      {steps.map((step, index) => {
        const isCompleted = index < currentStep;
        const isCurrent = index === currentStep;

        return (
          <React.Fragment key={index}>
            {/* Connector line (before each step except the first) */}
            {index > 0 && (
              <View
                style={[
                  styles.connector,
                  isCompleted && styles.connectorCompleted,
                ]}
              />
            )}

            {/* Step circle */}
            <View
              style={[
                styles.stepCircle,
                isCurrent && styles.stepCircleCurrent,
                isCompleted && styles.stepCircleCompleted,
              ]}
            >
              {isCompleted ? (
                <Icon name="check" size={14} color={theme.colors.foreground} decorative />
              ) : (
                // The number sits in a fixed 32 pt circle, so it stops growing
                // at the largest standard text size; the indicator's
                // accessibility label carries the step for a screen reader.
                <SansSerifText
                  size="sm"
                  fontWeight="medium"
                  maxFontSizeMultiplier={STEP_NUMBER_MAX_SCALE}
                  style={[
                    styles.stepNumber,
                    isCurrent && styles.stepNumberCurrent,
                  ]}
                >
                  {String(index + 1)}
                </SansSerifText>
              )}
            </View>
          </React.Fragment>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function FormScreen({
  steps,
  form,
  onSubmit,
  showReview = false,
  renderReview,
  submitLabel,
  header,
  edges = ["bottom"],
  style: styleOverride,
}: FormScreenProps) {
  const { theme } = useTheme();
  const { headerInset } = useScreenChrome();
  const handleScroll = useScreenScrollHandler();
  const styles = themedStyles(theme);

  const [currentStep, setCurrentStep] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const totalSteps = steps.length;
  const isReviewStep = showReview && currentStep === totalSteps;
  const isLastFormStep = currentStep === totalSteps - 1;
  const isLastStep = isReviewStep || (!showReview && isLastFormStep);
  const step = isReviewStep ? null : steps[currentStep];

  const handleNext = async () => {
    // Buttons keep the keyboard open (see keyboardDismiss.ts); advancing hides it.
    dismissKeyboard();
    if (isReviewStep) {
      // Final submit from review step
      setIsSubmitting(true);
      try {
        await onSubmit(form.getValues());
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (!step) return;

    // Validate current step fields
    const valid = await form.trigger(step.fields as any);
    if (!valid) return;

    if (isLastFormStep && !showReview) {
      // Final submit without review
      setIsSubmitting(true);
      try {
        await onSubmit(form.getValues());
      } finally {
        setIsSubmitting(false);
      }
    } else {
      setCurrentStep((prev) => prev + 1);
    }
  };

  const handleBack = () => {
    if (currentStep > 0) {
      setCurrentStep((prev) => prev - 1);
    }
  };

  // Determine the next/submit button label
  const nextButtonLabel = isLastStep ? submitLabel : "Next";

  // Screen owns the safe-area edges and the backdrop; the scroll view pads its
  // own top for the transparent header (`headerInset="none"`) so the fields
  // scroll under it. The keyboard-avoiding view sits inside the bottom inset
  // and holds both the fields and the Back / Next bar: with the keyboard up the
  // scroll area shrinks to the space above it, and the bar rides on top of it.
  return (
    <Screen edges={edges} padded={false} headerInset="none" style={styleOverride}>
      <KeyboardAvoidingView style={styles.keyboardAvoider}>
      <NativeHeaderScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          headerInset > 0 ? { paddingTop: spacing.md + headerInset } : null,
        ]}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "none"}
        onScrollBeginDrag={Platform.OS === "android" ? dismissKeyboard : undefined}
      >
        {header}

        {/* Step indicator */}
        <StepIndicator steps={steps} currentStep={currentStep} theme={theme} />

        {/* Step title + description */}
        <View style={styles.titleContainer}>
          <SectionHeader
            title={isReviewStep ? "Review" : step?.title ?? ""}
            description={!isReviewStep ? step?.description : undefined}
          />
        </View>

        {/* Step content */}
        <View style={styles.contentContainer}>
          {isReviewStep && renderReview
            ? renderReview(form.getValues())
            : step?.content(form)}
        </View>
      </NativeHeaderScrollView>

      {/* Bottom navigation */}
      <View style={styles.nav}>
        {currentStep > 0 ? (
          <Button
            preset="outline"
            onPress={handleBack}
            disabled={isSubmitting}
            text="Back"
          />
        ) : (
          <View style={styles.navButton} />
        )}

        <Button
          preset="default"
          onPress={handleNext}
          loading={isSubmitting}
          disabled={isSubmitting}
          text={nextButtonLabel}
        />
      </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const STEP_CIRCLE_SIZE = 32;
/** iOS's largest standard text size: a 13 pt number still fits the 32 pt circle. */
const STEP_NUMBER_MAX_SCALE = 1.35;

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    keyboardAvoider: {
      flex: 1,
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      paddingHorizontal: spacing.screenPadding,
      paddingTop: spacing.md,
      paddingBottom: spacing.xl,
    },

    // Step indicator
    stepRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      marginBottom: spacing.sectionSpacing,
    },
    stepCircle: {
      width: STEP_CIRCLE_SIZE,
      height: STEP_CIRCLE_SIZE,
      borderRadius: STEP_CIRCLE_SIZE / 2,
      backgroundColor: theme.colors.muted,
      alignItems: "center",
      justifyContent: "center",
    },
    stepCircleCurrent: {
      backgroundColor: theme.colors.primary,
    },
    // Done steps step back to the muted ground with a check; the current step
    // is the one filled circle.
    stepCircleCompleted: {
      backgroundColor: theme.colors.muted,
    },
    stepNumber: {
      color: theme.colors.mutedForeground,
    },
    stepNumberCurrent: {
      color: theme.colors.primaryForeground,
    },
    connector: {
      height: 2,
      flex: 1,
      maxWidth: 48,
      backgroundColor: theme.colors.muted,
      marginHorizontal: spacing.xs,
    },
    connectorCompleted: {
      backgroundColor: theme.colors.primary,
    },

    // Title + description
    titleContainer: {
      marginBottom: spacing.lg,
    },

    // Content
    contentContainer: {
      flex: 1,
    },

    // Navigation
    nav: {
      flexDirection: "row",
      justifyContent: "space-between",
      paddingHorizontal: spacing.screenPadding,
      paddingVertical: spacing.sm,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.border,
      gap: spacing.sm,
    },
    // Holds the Back slot on the first step. The buttons themselves take no
    // `flex`: a Button's `style` lands on its surface, where `flex: 1` pins
    // the height and cuts the label off at a large text size.
    navButton: {
      flex: 1,
    },
  });

const themedStyles = createThemedStyles(createStyles);
