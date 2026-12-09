import React, { useRef, useState, useCallback, useEffect } from "react";
import {
  View,
  FlatList,
  Animated,
  StyleSheet,
  Platform,
  Pressable,
  type ListViewToken,
  type DimensionValue,
  type ViewProps,
} from "react-native";
import { SansSerifBoldText, SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
import { Button } from "@mrmeg/expo-ui/components/Button";
import { Icon, type IconName } from "@mrmeg/expo-ui/components/Icon";
import { useTheme, useDimensions, useReducedMotion } from "@mrmeg/expo-ui/hooks";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import { spacing } from "@mrmeg/expo-ui/constants";
import type { Theme } from "@mrmeg/expo-ui/constants";
import { ScreenGlow } from "@/client/components/ScreenGlow";

const CONTROL_ZONE_SPACE = 128;
const MAX_CONTROLS_WIDTH = 420;

// FlatList requires `viewabilityConfig` to keep one identity for the list's
// lifetime. Module scope gives it that without reading a ref during render,
// which would make React Compiler skip this component.
const VIEWABILITY_CONFIG = { viewAreaCoveragePercentThreshold: 50 };

// ============================================================================
// Types
// ============================================================================

export interface OnboardingPage {
  /** Stable identifier for list rendering */
  id?: string;
  /** Icon name to display */
  icon: IconName;
  /** Page title */
  title: string;
  /** Page description */
  description: string;
}

// Horizontal list cells size to their content's height, so a page's
// `justifyContent: "center"` would only center within its own content. Letting
// the cell fill the list's height centers each page in the viewport.
function OnboardingCell({ style, ...props }: ViewProps) {
  return <View {...props} style={[style, cellStyles.cell]} />;
}

const cellStyles = StyleSheet.create({
  cell: { flex: 1 },
});

function getOnboardingPageKey(page: OnboardingPage): string {
  return page.id ?? `${page.icon}:${page.title}:${page.description}`;
}

export interface OnboardingFlowProps {
  /** Array of page data */
  pages: OnboardingPage[];
  /** Called when the flow completes (user taps Done on last page) */
  onComplete: () => void;
  /** Called when user taps Skip */
  onSkip?: () => void;
  /** Label for the final button */
  doneLabel?: string;
  /** Label for the next button */
  nextLabel?: string;
  /** Label for the skip button */
  skipLabel?: string;
}

// ============================================================================
// Component
// ============================================================================

/**
 * OnboardingFlow Component
 *
 * A horizontal paging onboarding experience with dot indicators,
 * skip button, and next/done navigation.
 *
 * @example
 * ```tsx
 * <OnboardingFlow
 *   pages={[
 *     { icon: "compass", title: "Find your way around", description: "Browse the app's main sections" },
 *     { icon: "layers", title: "Components", description: "Buttons, forms and lists" },
 *     { icon: "check", title: "You're set", description: "Start with a first task" },
 *   ]}
 *   onComplete={() => router.back()}
 *   onSkip={() => router.back()}
 * />
 * ```
 */
export function OnboardingFlow({
  pages,
  onComplete,
  onSkip,
  doneLabel = "Get started",
  nextLabel = "Next",
  skipLabel = "Skip",
}: OnboardingFlowProps) {
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  // Web pages are sized in CSS (styles.pageWeb, 100vw) so the HTML shell
  // rendered at `expo export` time is laid out correctly at any real viewport
  // — this JS width is a fictional default until a post-mount effect reads
  // the window. It still drives FlatList scroll math on every platform, which
  // is safe because scrolling can't happen before mount syncs it.
  const { width: screenWidth } = useDimensions();

  const flatListRef = useRef<FlatList>(null);
  const [currentIndex, setCurrentIndex] = useState(0);

  // Reduce Motion: the active dot jumps to its width and the pages snap. The
  // viewability callback must keep one identity (FlatList rejects a new one),
  // so it reads the setting through a ref that an effect keeps current.
  const reduceMotion = useReducedMotion();
  const reduceMotionRef = useRef(reduceMotion);
  useEffect(() => {
    reduceMotionRef.current = reduceMotion;
  }, [reduceMotion]);

  // Lazy state keeps the Animated.Value array stable without reading a ref
  // during render, which lets React Compiler optimize this component.
  const [dotWidths] = useState(() =>
    pages.map((_, i) => new Animated.Value(i === 0 ? 24 : 8))
  );

  const isLastPage = currentIndex === pages.length - 1;

  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: ListViewToken[] }) => {
      if (viewableItems.length > 0 && viewableItems[0].index != null) {
        const newIndex = viewableItems[0].index;
        setCurrentIndex(newIndex);

        // Grow the active dot, shrink the rest; set them outright under
        // Reduce Motion.
        dotWidths.forEach((dotWidth, i) => {
          const toValue = i === newIndex ? 24 : 8;
          if (reduceMotionRef.current) {
            dotWidth.setValue(toValue);
            return;
          }
          Animated.timing(dotWidth, {
            toValue,
            duration: 200,
            useNativeDriver: false,
          }).start();
        });
      }
    },
    [dotWidths]
  );

  const handleNext = () => {
    if (isLastPage) {
      onComplete();
    } else {
      flatListRef.current?.scrollToIndex({
        index: currentIndex + 1,
        animated: !reduceMotion,
      });
    }
  };

  const handleSkip = () => {
    if (onSkip) {
      onSkip();
    } else {
      onComplete();
    }
  };

  const handleStepPress = (index: number) => {
    flatListRef.current?.scrollToIndex({ index, animated: !reduceMotion });
  };

  const renderPage = ({ item }: { item: OnboardingPage }) => (
    <View
      testID="onboarding-page"
      style={[styles.page, Platform.OS === "web" ? styles.pageWeb : { width: screenWidth }]}
    >
      <View testID="onboarding-icon" style={styles.iconContainer}>
        <Icon name={item.icon} size={80} color={theme.colors.accent} />
      </View>
      <SansSerifBoldText semantic="title" testID="onboarding-title" style={styles.pageTitle}>{item.title}</SansSerifBoldText>
      <SansSerifText testID="onboarding-description" style={styles.pageDescription}>{item.description}</SansSerifText>
    </View>
  );

  return (
    <View testID="onboarding-flow" style={styles.container}>
      <ScreenGlow />
      {/* Skip button */}
      <View testID="onboarding-skip" style={styles.skipContainer}>
        {!isLastPage && (
          <Button testID="onboarding-skip-button" preset="ghost" onPress={handleSkip}>
            <SansSerifText style={styles.skipText}>{skipLabel}</SansSerifText>
          </Button>
        )}
      </View>

      {/* Pages */}
      <FlatList
        ref={flatListRef}
        style={styles.pages}
        contentContainerStyle={styles.pagesContent}
        data={pages}
        renderItem={renderPage}
        CellRendererComponent={OnboardingCell}
        keyExtractor={getOnboardingPageKey}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        bounces={false}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={VIEWABILITY_CONFIG}
        getItemLayout={(_, index) => ({
          length: screenWidth,
          offset: screenWidth * index,
          index,
        })}
        {...(Platform.OS === "web" && {
          snapToInterval: screenWidth,
          decelerationRate: "fast",
        })}
      />

      {/* Bottom controls */}
      <View testID="onboarding-controls" style={styles.bottomControls}>
        <View style={styles.controlsColumn}>
          {/* Dot indicators */}
          <View testID="onboarding-dots" style={styles.dotsContainer}>
            {pages.map((page, index) => (
              <Pressable
                key={getOnboardingPageKey(page)}
                testID={`onboarding-step-${index}`}
                accessibilityRole="button"
                accessibilityLabel={`Go to step ${index + 1} of ${pages.length}: ${page.title}`}
                accessibilityState={{ selected: index === currentIndex }}
                onPress={() => handleStepPress(index)}
                style={styles.dotButton}
              >
                <Animated.View
                  testID="onboarding-dot"
                  style={[
                    styles.dot,
                    {
                      width: dotWidths[index],
                      backgroundColor:
                        index === currentIndex
                          ? theme.colors.accent
                          : theme.colors.muted,
                    },
                  ]}
                />
              </Pressable>
            ))}
          </View>

          {/* Next / Done button */}
          <Button
            testID="onboarding-next-button"
            preset="default"
            fullWidth
            onPress={handleNext}
            style={styles.nextButton}
            text={isLastPage ? doneLabel : nextLabel}
          />
        </View>
      </View>
    </View>
  );
}

// ============================================================================
// Styles
// ============================================================================

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    pages: {
      flex: 1,
    },
    pagesContent: {
      flexGrow: 1,
    },
    skipContainer: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      zIndex: 1,
      alignItems: "flex-end",
      paddingHorizontal: spacing.md,
      paddingTop: spacing.sm,
      minHeight: 44,
    },
    skipText: {
      color: theme.colors.mutedForeground,
    },
    page: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: spacing.xl,
      paddingVertical: CONTROL_ZONE_SPACE,
    },
    pageWeb: {
      // Viewport units aren't in RN's style types, but react-native-web
      // passes the string through to CSS. Sizing pages off the viewport (not
      // a JS-measured width) is what keeps the export-time HTML shell correct
      // at any window size on first paint.
      width: "100vw" as DimensionValue,
    },
    iconContainer: {
      marginBottom: spacing.xl,
    },
    pageTitle: {
      color: theme.colors.foreground,
      textAlign: "center",
      marginBottom: spacing.sm,
    },
    pageDescription: {
      color: theme.colors.mutedForeground,
      textAlign: "center",
      maxWidth: 300,
    },
    bottomControls: {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 0,
      alignItems: "center",
      paddingHorizontal: spacing.screenPadding,
      paddingBottom: spacing.xxl,
    },
    controlsColumn: {
      width: "100%",
      maxWidth: MAX_CONTROLS_WIDTH,
      gap: spacing.lg,
    },
    dotsContainer: {
      flexDirection: "row",
      justifyContent: "center",
      alignItems: "center",
    },
    dotButton: {
      width: 44,
      height: 44,
      alignItems: "center",
      justifyContent: "center",
    },
    dot: {
      height: 8,
      borderRadius: 4,
    },
    nextButton: {
      // Button already has proper padding from preset
    },
  });

const themedStyles = createThemedStyles(createStyles);
