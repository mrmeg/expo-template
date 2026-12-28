import React, { useRef, useState, useCallback, useEffect } from "react";
import {
  View,
  FlatList,
  ScrollView,
  Animated,
  StyleSheet,
  Platform,
  Pressable,
  type ListViewToken,
  type LayoutChangeEvent,
  type ViewProps,
  type ViewStyle,
} from "react-native";
import { SansSerifBoldText, SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
import { Button } from "@mrmeg/expo-ui/components/Button";
import { useTheme, useDimensions, useReducedMotion } from "@mrmeg/expo-ui/hooks";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import { spacing } from "@mrmeg/expo-ui/constants";
import type { Theme } from "@mrmeg/expo-ui/constants";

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
  /**
   * One real piece of the product: a row it lists, a photo, a working control.
   * A page with only an icon and a sentence is worth skipping, so leave the
   * page out until there is something to show.
   */
  visual: React.ReactNode;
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
  return page.id ?? `${page.title}:${page.description}`;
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
 *     { visual: <LanesToday />, title: "Free lanes, hour by hour", description: "Pick a session to book a lane." },
 *     { visual: <PoolPrices />, title: "Pay at the desk", description: "Booking is free." },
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
  // Web pages are sized in CSS (webStyles.page), so the server's HTML is laid
  // out correctly at any window size and nothing moves when a measured width
  // arrives. The JS width only drives FlatList's scroll math. On web that is
  // the flow's own measured width: beside a docked sidebar the flow is
  // narrower than the window.
  const { width: windowWidth } = useDimensions();
  const [measuredWidth, setMeasuredWidth] = useState<number | null>(null);
  const pageWidth = measuredWidth ?? windowWidth;
  const measureOnWeb =
    Platform.OS === "web"
      ? { onLayout: (event: LayoutChangeEvent) => setMeasuredWidth(event.nativeEvent.layout.width) }
      : null;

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

  // Each page scrolls on its own between the Skip row and the controls: it
  // centres when it fits and scrolls when it does not (a large text size),
  // so its text never runs under the dots or the button.
  const renderPage = ({ item }: { item: OnboardingPage }) => (
    <View
      testID="onboarding-page"
      style={[styles.page, Platform.OS === "web" ? webStyles.page : { width: pageWidth }]}
    >
      <ScrollView
        style={styles.pageScroll}
        contentContainerStyle={styles.pageContent}
        showsVerticalScrollIndicator={false}
      >
        <View testID="onboarding-visual" style={styles.visual}>
          {item.visual}
        </View>
        <SansSerifBoldText semantic="title" testID="onboarding-title" style={styles.pageTitle}>{item.title}</SansSerifBoldText>
        <SansSerifText testID="onboarding-description" style={styles.pageDescription}>{item.description}</SansSerifText>
      </ScrollView>
    </View>
  );

  return (
    <View
      testID="onboarding-flow"
      style={[styles.container, Platform.OS === "web" && webStyles.container]}
      {...measureOnWeb}
    >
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
        testID="onboarding-pages"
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
          length: pageWidth,
          offset: pageWidth * index,
          index,
        })}
        {...(Platform.OS === "web" && {
          snapToInterval: pageWidth,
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
                          : theme.colors.input,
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

// Each page is as wide as the flow, whatever sits beside it: the flow is a CSS
// size container and a page is 100% of it (`cqw`). A percentage would not do:
// react-native-web wraps each page of a paging list in a box of its own.
// Neither is in RN's style types; react-native-web passes both through to CSS.
const webStyles = {
  container: { containerType: "inline-size" } as ViewStyle,
  page: { width: "100cqw" } as unknown as ViewStyle,
};

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // No background: the host's `Screen` paints the page and the glow, and a
    // fill here would cut that glow off at the bottom of the status bar.
    container: {
      flex: 1,
    },
    pages: {
      flex: 1,
    },
    pagesContent: {
      flexGrow: 1,
    },
    // The Skip row, the pages and the controls stack: a page that does not
    // fit scrolls between the two instead of drawing under either.
    // A row, so the button sits at the trailing edge: a kit Button aligns
    // itself to the start of a column. The inset leaves out the button's own
    // 12 pt, so the word "Skip" ends on the screen's gutter.
    skipContainer: {
      flexDirection: "row",
      justifyContent: "flex-end",
      paddingEnd: spacing.screenPadding - spacing.smd,
      paddingTop: spacing.sm,
      minHeight: 44,
    },
    skipText: {
      color: theme.colors.mutedForeground,
    },
    page: {
      flex: 1,
    },
    pageScroll: {
      flex: 1,
    },
    pageContent: {
      flexGrow: 1,
      justifyContent: "center",
      width: "100%",
      maxWidth: MAX_CONTROLS_WIDTH + spacing.screenPadding * 2,
      alignSelf: "center",
      paddingHorizontal: spacing.screenPadding,
      paddingVertical: spacing.lg,
    },
    visual: {
      marginBottom: spacing.xl,
    },
    pageTitle: {
      color: theme.colors.foreground,
      marginBottom: spacing.xs,
    },
    pageDescription: {
      color: theme.colors.mutedForeground,
    },
    bottomControls: {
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
