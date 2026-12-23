import React, { ReactNode, useEffect, useRef, useState, type ComponentRef } from "react";
import {
  View,
  Animated,
  Platform,
  StyleSheet,
  StyleProp,
  ViewStyle,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { SansSerifText, SansSerifBoldText } from "@mrmeg/expo-ui/components/StyledText";
import { SectionHeader } from "@mrmeg/expo-ui/components/SectionHeader";
import { Screen } from "@mrmeg/expo-ui/components/Screen";
import { StatusBar } from "@mrmeg/expo-ui/components/StatusBar";
import { Button } from "@mrmeg/expo-ui/components/Button";
import { IconButton } from "@mrmeg/expo-ui/components/IconButton";
import { Icon, type IconName } from "@mrmeg/expo-ui/components/Icon";
import { Item, ItemContent, ItemGroup, ItemTitle } from "@mrmeg/expo-ui/components/Item";
import { useDimensions, useReducedMotion, useTheme, useWindowInsets } from "@mrmeg/expo-ui/hooks";
import { createThemedStyles, shouldUseNativeDriver, stateSurfaceProps } from "@mrmeg/expo-ui/lib";
import { spacing } from "@mrmeg/expo-ui/constants";
import type { Theme } from "@mrmeg/expo-ui/constants";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** A real fact about the subject (a count, a size, a date). Never a rating or a download count you made up. */
export interface DetailHeroStat {
  value: string;
  label: string;
}

export interface DetailHeroSection {
  title: string;
  content: ReactNode;
}

export interface DetailHeroAction {
  label: string;
  onPress: () => void;
}

export interface DetailHeroScreenProps {
  title: string;
  subtitle?: string;
  heroIcon?: IconName;
  /**
   * Replaces the hero's icon and title, for an image or illustration. On web
   * the hero's title is the page's `<h1>`, so give your own title that role.
   */
  heroContent?: ReactNode;
  /** The hero's height; it grows past it when its content needs more room (a large text size). @default 250 */
  heroHeight?: number;
  /** Hero fill. Defaults to `accent`. */
  heroBackgroundColor?: string;
  /**
   * Text and icon color on the hero. Defaults to the page's text color or the
   * page's background, whichever has more contrast on the fill.
   */
  heroForegroundColor?: string;
  stats?: DetailHeroStat[];
  sections?: DetailHeroSection[];
  /** Plain list rows under `listTitle`. */
  listItems?: string[];
  /** Heading above `listItems`. */
  listTitle?: string;
  primaryAction?: DetailHeroAction;
  /** A second action, only when the screen has two real choices. */
  secondaryAction?: DetailHeroAction;
  onBack?: () => void;
  /**
   * Whether this screen is the one on top. The hero sets the status bar ink
   * that reads on its fill, and a screen pushed over this one would inherit
   * that ink: pass the navigator's focus state (`useIsFocused()` from
   * expo-router) and the ink is released while the hero is covered. On web a
   * covered screen stays in the document, and its title stops being an `<h1>`.
   * @default true
   */
  focused?: boolean;
  style?: StyleProp<ViewStyle>;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

const OVERLAP = 30;
const STICKY_BAR_HEIGHT = 48;
/** The floating back button's box (an `lg` IconButton) plus the gap under it. */
const BACK_BUTTON_ZONE = spacing.xs + 48 + spacing.sm;
/** On web the title bar shows once this share of the hero, or less, is still in view. */
const HERO_LEFT_WHEN_BAR_SHOWS = 0.35;
/** `sticky` is web only, so React Native's style types do not list it. */
const WEB_STICKY = { position: "sticky" } as unknown as ViewStyle;

/** On web the hero's title is the page's `<h1>` and each section's an `<h2>`; iOS and Android have no levels. */
function webHeading(level: 1 | 2) {
  return Platform.OS === "web" ? { accessibilityRole: "header" as const, "aria-level": level } : null;
}

export function DetailHeroScreen({
  title,
  subtitle,
  heroIcon,
  heroContent,
  heroHeight: minHeroHeight = 250,
  heroBackgroundColor,
  heroForegroundColor,
  stats,
  sections,
  listItems,
  listTitle,
  primaryAction,
  secondaryAction,
  onBack,
  focused = true,
  style: styleOverride,
}: DetailHeroScreenProps) {
  // Headerless and full-bleed: the hero runs under the status bar, so this
  // screen reads the insets itself instead of letting `Screen` pad them.
  const insets = useWindowInsets();
  const { theme, getTextColorForBackground, getContrastingColor } = useTheme();
  const { height: windowHeight } = useDimensions();
  const reduceMotion = useReducedMotion();
  const styles = themedStyles(theme);
  const heroBg = heroBackgroundColor ?? theme.colors.accent;
  // `accentForeground` is white in light, 2.5:1 on the teal fill, so the ink
  // is picked by contrast instead of taken from the token pair.
  const heroFg =
    heroForegroundColor ??
    getContrastingColor(heroBg, theme.colors.foreground, theme.colors.background);
  // The hero runs under the status bar, so the clock and icons match the
  // hero's own ink while it is in view: dark where that ink is dark.
  const heroBarStyle = getTextColorForBackground(heroFg) === "light" ? "dark-content" : "light-content";

  // The hero is `heroHeight` tall unless its content needs more (a large text
  // size): then it grows to hold the content below the back button and above
  // the sheet's overlap, instead of drawing the title out of the hero and
  // under the button.
  const [heroContentHeight, setHeroContentHeight] = useState(0);
  const heroRoom = minHeroHeight - insets.top - OVERLAP;
  const heroGrown = heroContentHeight > heroRoom;
  const heroTopClearance = insets.top + (heroGrown && onBack ? BACK_BUTTON_ZONE : 0);
  const heroHeight = heroGrown
    ? heroTopClearance + heroContentHeight + OVERLAP + spacing.lg
    : minHeroHeight;

  // Lazy ref init: allocate the Animated.Value once, not on every render.
  const scrollYRef = useRef<Animated.Value | null>(null);
  if (scrollYRef.current === null) scrollYRef.current = new Animated.Value(0);
  const scrollY = scrollYRef.current;

  // Which back button is live: the floating one over the hero, or the one in
  // the sticky bar once the hero has scrolled away. Only the visible one takes
  // touches and is read by a screen reader.
  const barThreshold = heroHeight * 0.65;
  const [pastHero, setPastHero] = useState(false);
  const handleScrollJS = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = event.nativeEvent.contentOffset.y > barThreshold;
    if (next !== pastHero) setPastHero(next);
  };

  const heroInner = (
    <View
      style={styles.heroContentInner}
      onLayout={(event) => setHeroContentHeight(Math.ceil(event.nativeEvent.layout.height))}
    >
      {heroContent || (
        <>
          {heroIcon && <Icon name={heroIcon} size={48} color={heroFg} decorative />}
          <SectionHeader
            align="center"
            title={title}
            description={subtitle}
            style={styles.heroSectionHeader}
            titleProps={{ style: { color: heroFg }, ...(focused ? webHeading(1) : null) }}
            descriptionProps={{ style: { color: heroFg, opacity: 0.85 } }}
          />
        </>
      )}
    </View>
  );

  const content = (
    <View style={styles.column}>
      {/* Facts: flat label and value pairs, no icons */}
      {stats && stats.length > 0 && (
        <View style={styles.statsRow}>
          {stats.map((stat) => (
            <View key={stat.label} style={styles.statItem} accessible accessibilityLabel={`${stat.value} ${stat.label}`}>
              <SansSerifBoldText size="xl" style={styles.statValue}>{stat.value}</SansSerifBoldText>
              <SansSerifText size="sm" style={styles.statLabel}>{stat.label}</SansSerifText>
            </View>
          ))}
        </View>
      )}

      {/* Sections */}
      {sections?.map((section) => (
        <View key={section.title} style={styles.section}>
          <SansSerifBoldText size="lg" style={styles.sectionTitle} accessibilityRole="header" {...webHeading(2)}>
            {section.title}
          </SansSerifBoldText>
          {section.content}
        </View>
      ))}

      {/* Plain list: rows carry their own 16 pt inset */}
      {listItems && listItems.length > 0 && (
        <ItemGroup title={listTitle} style={styles.list}>
          {listItems.map((entry) => (
            <Item key={entry}>
              <ItemContent>
                <ItemTitle>{entry}</ItemTitle>
              </ItemContent>
            </Item>
          ))}
        </ItemGroup>
      )}

      {/* Action */}
      {(primaryAction || secondaryAction) && (
        <View style={styles.actions}>
          {primaryAction && (
            <Button preset="default" size="lg" fullWidth onPress={primaryAction.onPress} text={primaryAction.label} />
          )}
          {secondaryAction && (
            <Button preset="outline" size="lg" fullWidth onPress={secondaryAction.onPress} text={secondaryAction.label} />
          )}
        </View>
      )}
    </View>
  );

  if (Platform.OS === "web") {
    return (
      <WebDetailHeroPage
        title={title}
        onBack={onBack}
        heroHeight={heroHeight}
        heroStyle={{ height: heroHeight, backgroundColor: heroBg }}
        hero={
          <View
            style={[
              styles.heroContent,
              { paddingTop: heroTopClearance },
              heroGrown && { paddingBottom: OVERLAP + spacing.lg },
            ]}
          >
            {heroInner}
          </View>
        }
        style={styleOverride}
      >
        {content}
      </WebDetailHeroPage>
    );
  }

  // Reduce Motion: no parallax and no cross-fades. The hero scrolls with the
  // page and the sticky bar appears at once when the hero has gone.
  const heroTranslateY = reduceMotion
    ? 0
    : scrollY.interpolate({
      inputRange: [0, heroHeight],
      outputRange: [0, -heroHeight / 2],
      extrapolate: "clamp",
    });
  const heroOpacity = reduceMotion
    ? 1
    : scrollY.interpolate({
      inputRange: [0, heroHeight * 0.6],
      outputRange: [1, 0],
      extrapolate: "clamp",
    });
  const navBarOpacity = reduceMotion
    ? (pastHero ? 1 : 0)
    : scrollY.interpolate({
      inputRange: [heroHeight * 0.5, heroHeight * 0.8],
      outputRange: [0, 1],
      extrapolate: "clamp",
    });
  const backButtonOpacity = reduceMotion
    ? (pastHero ? 0 : 1)
    : scrollY.interpolate({
      inputRange: [0, heroHeight * 0.5],
      outputRange: [1, 0],
      extrapolate: "clamp",
    });

  return (
    <View style={[styles.container, styleOverride]}>
      {/* Unmounting hands the status bar back to the app: once the hero has
          scrolled away, when another screen covers this one (`focused`), and
          when the screen closes. */}
      {focused && !pastHero && <StatusBar barStyle={heroBarStyle} />}
      {/* Hero */}
      <Animated.View
        style={[
          styles.hero,
          {
            height: heroHeight,
            backgroundColor: heroBg,
            transform: [{ translateY: reduceMotion ? Animated.multiply(scrollY, -1) : heroTranslateY }],
            opacity: heroOpacity,
          },
        ]}
      >
        <View
          style={[
            styles.heroContent,
            { paddingTop: heroTopClearance },
            heroGrown && { paddingBottom: OVERLAP + spacing.lg },
          ]}
        >
          {heroInner}
        </View>
      </Animated.View>

      {/* Scrollable content */}
      <Animated.ScrollView
        style={StyleSheet.absoluteFill}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: spacing.xxl + insets.bottom }]}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { y: scrollY } } }],
          { useNativeDriver: shouldUseNativeDriver, listener: handleScrollJS }
        )}
      >
        <View style={{ height: heroHeight - OVERLAP }} />

        <View style={[styles.contentSheet, { minHeight: windowHeight }]}>
          {content}
        </View>
      </Animated.ScrollView>

      {/* Sticky bar: appears once the hero has scrolled away */}
      <Animated.View
        {...stateSurfaceProps()}
        style={[
          styles.stickyHeader,
          { paddingTop: insets.top, opacity: navBarOpacity, pointerEvents: pastHero ? "box-none" : "none" },
        ]}
        accessibilityElementsHidden={!pastHero}
        importantForAccessibility={pastHero ? "auto" : "no-hide-descendants"}
      >
        <View style={styles.stickyHeaderInner}>
          {onBack ? (
            <IconButton
              icon="arrow-left"
              size="lg"
              accessibilityLabel="Go back"
              onPress={onBack}
              disabled={!pastHero}
            />
          ) : (
            <View style={styles.barSpacer} />
          )}
          <SansSerifBoldText size="base" style={styles.stickyTitle} numberOfLines={1}>{title}</SansSerifBoldText>
          <View style={styles.barSpacer} />
        </View>
      </Animated.View>

      {/* Floating back button over the hero */}
      {onBack && (
        <Animated.View
          {...stateSurfaceProps()}
          style={[
            styles.backButtonContainer,
            {
              top: insets.top + spacing.xs,
              opacity: backButtonOpacity,
              pointerEvents: pastHero ? "none" : "box-none",
            },
          ]}
          accessibilityElementsHidden={pastHero}
          importantForAccessibility={pastHero ? "no-hide-descendants" : "auto"}
        >
          <IconButton
            icon="arrow-left"
            preset="secondary"
            shape="circle"
            size="lg"
            accessibilityLabel="Go back"
            onPress={onBack}
            disabled={pastHero}
          />
        </Animated.View>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Web
// ---------------------------------------------------------------------------

interface WebDetailHeroPageProps {
  title: string;
  onBack?: () => void;
  heroHeight: number;
  heroStyle: ViewStyle;
  hero: ReactNode;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/**
 * The screen on web, where the browser scrolls the page (`Screen scroll`) so a
 * phone's toolbars can collapse. The hero is the top of the page and scrolls
 * away with it, back button and all: no parallax, which needs a scroll view of
 * its own. The title bar sticks to the top once most of the hero has gone.
 */
function WebDetailHeroPage({ title, onBack, heroHeight, heroStyle, hero, style, children }: WebDetailHeroPageProps) {
  const { theme } = useTheme();
  const insets = useWindowInsets();
  const styles = themedStyles(theme);
  const heroRef = useRef<ComponentRef<typeof View>>(null);
  const [pastHero, setPastHero] = useState(false);

  // Watching the hero instead of the scroll offset works whether the page or a
  // scroll view around it scrolls.
  useEffect(() => {
    const node = heroRef.current as unknown as Element | null;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        // Above the window's top edge, not below it or hidden.
        setPastHero(entry.boundingClientRect.top < 0 && entry.intersectionRatio < HERO_LEFT_WHEN_BAR_SHOWS);
      },
      { threshold: [0, HERO_LEFT_WHEN_BAR_SHOWS] },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [heroHeight]);

  return (
    <Screen
      edges={["bottom"]}
      padded={false}
      scroll
      backdrop={null}
      style={style}
      contentContainerStyle={styles.webContent}
      testID="detail-hero-page"
    >
      {/* No height of its own, so the hero starts at the top of the page. */}
      <View style={[styles.webStickyBar, WEB_STICKY]}>
        {pastHero && (
          <View style={[styles.stickyHeader, { paddingTop: insets.top }]} testID="detail-hero-bar">
            <View style={styles.stickyHeaderInner}>
              {onBack ? (
                <IconButton icon="arrow-left" size="lg" accessibilityLabel="Go back" onPress={onBack} />
              ) : (
                <View style={styles.barSpacer} />
              )}
              <SansSerifBoldText size="base" style={styles.stickyTitle} numberOfLines={1}>{title}</SansSerifBoldText>
              <View style={styles.barSpacer} />
            </View>
          </View>
        )}
      </View>

      <View ref={heroRef} style={heroStyle} testID="detail-hero-hero">
        {hero}
        {onBack && (
          <View style={[styles.backButtonContainer, { top: insets.top + spacing.xs }]}>
            <IconButton
              icon="arrow-left"
              preset="secondary"
              shape="circle"
              size="lg"
              accessibilityLabel="Go back"
              onPress={onBack}
            />
          </View>
        )}
      </View>

      <View style={[styles.contentSheet, styles.webContentSheet]}>{children}</View>
    </Screen>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    hero: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      zIndex: 0,
    },
    heroContent: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
    },
    // Its natural height is what the hero measures to decide whether to grow.
    heroContentInner: {
      alignSelf: "stretch",
      alignItems: "center",
    },
    heroSectionHeader: {
      paddingHorizontal: spacing.screenPadding,
      marginTop: spacing.sm,
    },
    scrollContent: {
      paddingBottom: spacing.xxl,
    },
    // The sheet the page scrolls up over the hero. It owns no horizontal
    // padding: text blocks pad themselves, list rows carry their own inset.
    contentSheet: {
      backgroundColor: theme.colors.background,
      borderTopLeftRadius: spacing.radius2xl,
      borderTopRightRadius: spacing.radius2xl,
      paddingTop: spacing.lg,
    },
    webContent: {
      paddingBottom: spacing.xxl,
    },
    webStickyBar: {
      top: 0,
      height: 0,
      zIndex: 10,
    },
    // In the page's flow: pulled up over the hero, and painted above it.
    webContentSheet: {
      position: "relative",
      marginTop: -OVERLAP,
      zIndex: 1,
    },
    // The hero and the sheet run the full width; on a wide screen what is on
    // the sheet keeps to a centred column.
    column: {
      width: "100%",
      maxWidth: 640,
      alignSelf: "center",
      gap: spacing.sectionSpacing,
    },
    statsRow: {
      flexDirection: "row",
      justifyContent: "space-around",
      paddingHorizontal: spacing.screenPadding,
    },
    statItem: {
      alignItems: "center",
      gap: spacing.xxs,
    },
    statValue: {
      color: theme.colors.foreground,
    },
    statLabel: {
      color: theme.colors.mutedForeground,
    },
    section: {
      paddingHorizontal: spacing.screenPadding,
    },
    sectionTitle: {
      color: theme.colors.foreground,
      marginBottom: spacing.sm,
    },
    list: {
      marginTop: -spacing.sm,
    },
    actions: {
      gap: spacing.sm,
      paddingHorizontal: spacing.screenPadding,
    },
    stickyHeader: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      backgroundColor: theme.colors.background,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.border,
      zIndex: 10,
    },
    stickyHeaderInner: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: spacing.xs,
      minHeight: STICKY_BAR_HEIGHT,
      gap: spacing.sm,
    },
    stickyTitle: {
      flex: 1,
      textAlign: "center",
      color: theme.colors.foreground,
    },
    barSpacer: {
      width: 40,
    },
    backButtonContainer: {
      position: "absolute",
      left: spacing.sm,
      zIndex: 10,
    },
  });

const themedStyles = createThemedStyles(createStyles);
