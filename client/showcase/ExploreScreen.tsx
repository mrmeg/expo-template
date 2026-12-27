/**
 * Explore — the three-scale home.
 *
 * Structure follows mockups/01-home.html and mockups/05-mobile.html frame 1: a
 * search field over the registries and the looks, then one section per scale
 * (component rail → block spotlight → template rows → look rail), each with its
 * count and a link to its gallery. The component and look rails show live
 * previews and palettes, so they stay cards; templates have no thumbnail, so
 * they are plain `Item` rows. "Demos & tools" stays at the bottom as a plain
 * `ItemGroup`: it's app plumbing, not part of the library story.
 *
 * The search field is plain client-side filtering over the registries, not a
 * command palette: typing shows hits *instead of* the scale sections, and
 * clearing the field restores them.
 */

import { useMemo, useRef, useState, type ComponentRef } from "react";
import {
  Platform,
  View,
  StyleSheet,
  Pressable,
  ScrollView,
  useWindowDimensions,
  type DimensionValue,
} from "react-native";
import { KeyboardAwareScrollView } from "@/client/features/keyboard/platform";
import { Link, useRouter } from "expo-router";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { spacing } from "@mrmeg/expo-ui/constants";
import { SansSerifText, SansSerifBoldText, MonoText } from "@mrmeg/expo-ui/components/StyledText";
import { Button, ButtonIcon, ButtonText } from "@mrmeg/expo-ui/components/Button";
import { EmptyState } from "@mrmeg/expo-ui/components/EmptyState";
import { Icon } from "@mrmeg/expo-ui/components/Icon";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@mrmeg/expo-ui/components/Item";
import { TextInput } from "@mrmeg/expo-ui/components/TextInput";
import { Screen } from "@mrmeg/expo-ui/components/Screen";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import { blurActiveElementOnWeb } from "@/client/features/navigation/blurActiveElementOnWeb";
import { useExploreSearchRequest } from "@/client/features/navigation/exploreSearch";
import { linkPressableStyle } from "@/client/features/navigation/linkPressableStyle";
import { PageHeading } from "@/client/features/navigation/PageHeading";
import { headingProps } from "@/client/lib/headingProps";
import {
  EXPLORE_BLOCK_SPOTLIGHT_HEIGHT,
  EXPLORE_BLOCK_SPOTLIGHT_ID,
  EXPLORE_RAIL_IDS,
  EXPLORE_TEMPLATE_PREVIEW_COUNT,
  SHOWCASE_ROUTES,
  blockDetailRoute,
  componentDetailRoute,
  lookRoute,
  pickComponents,
  pickSpotlightBlock,
  searchRegistries,
  type SearchHit,
} from "@/client/showcase/filters";
import { decorativePreviewProps } from "@/client/showcase/decorativePreview";
import { GALLERY_COLUMN_MAX_WIDTH } from "@/client/showcase/layout";
import { LazyExplorePreview, LazyExploreSpotlight } from "@/client/showcase/lazyGallery";
import { LookSwatchStrip } from "@/client/showcase/LookSwatches";
import { DEMO_LOOKS, type DemoLook } from "@/client/showcase/looks";
import {
  BLOCKS,
  COMPONENTS,
  DEMOS,
  SCREEN_TEMPLATES,
  type ComponentEntry,
} from "@/client/showcase/registry";
import type { Theme } from "@mrmeg/expo-ui/constants";
import { useTabHeaderTitle, useTabScrollProps } from "@/client/features/navigation/tabTitle";

interface ExploreScreenProps {
  /**
   * The screen's name in `MAIN_STACK_SCREENS`: "(tabs)" as the first tab, or
   * the stack page an app with its own tabs keeps the gallery on.
   */
  screen?: string;
}

export default function ExploreScreen({ screen = "(tabs)" }: ExploreScreenProps) {
  // On a stack page the page's own header has the title.
  const tab = screen === "(tabs)" ? "index" : null;
  useTabHeaderTitle(tab);
  const tabScrollProps = useTabScrollProps(tab);
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  const router = useRouter();
  const [query, setQuery] = useState("");
  const searchField = useRef<ComponentRef<typeof TextInput>>(null);
  useExploreSearchRequest(searchField);
  const railContent = [styles.railContent, { paddingHorizontal: useRailInset() }];

  // Blank query → `[]`, which is how "not searching" is expressed: the scale
  // sections render instead of results.
  const hits = useMemo(() => searchRegistries(query), [query]);
  const searching = query.trim().length > 0;

  const rail = useMemo(() => pickComponents(EXPLORE_RAIL_IDS), []);
  const spotlight = useMemo(() => pickSpotlightBlock(EXPLORE_BLOCK_SPOTLIGHT_ID), []);
  const templates = useMemo(
    () => SCREEN_TEMPLATES.slice(0, EXPLORE_TEMPLATE_PREVIEW_COUNT),
    [],
  );

  // Rows are `Item`s, which press rather than link: navigate by route.
  const openRoute = (route: string) => {
    blurActiveElementOnWeb();
    router.push(route as never);
  };

  return (
    <>
      {/* The ScrollView must be the screen's first native child: the native tab
          bar (and stack header) locate it by walking first subviews, and that
          hookup drives minimizeBehavior + scroll edge effects on iOS 26.
          `Screen scroll` renders its scroll component as its root, and
          KeyboardAwareScrollView keeps it first — its wrapper's first subview
          is the scroll view — and pads the content by the keyboard, so search
          results stay reachable above it now that the app root no longer
          avoids the keyboard. On web the document scrolls instead (Screen's
          document-scroll page), so the browser's toolbar collapses. */}
      <Screen
        edges={[]}
        padded={false}
        scroll
        scrollComponent={KeyboardAwareScrollView}
        scrollProps={{ showsVerticalScrollIndicator: false, keyboardShouldPersistTaps: "handled", ...tabScrollProps }}
        testID="explore-screen"
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.column}>
          <PageHeading screen={screen} title="Explore" style={styles.pageHeading} />
          {/* Search — mockup 05 frame 1 `.m-search` */}
          <View style={styles.searchWrapper}>
            <TextInput
              ref={searchField}
              testID="explore-search"
              value={query}
              onChangeText={setQuery}
              placeholder="Search the library…"
              variant="outline"
              size="md"
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
              accessibilityLabel="Search components, blocks, templates, and looks"
              leftElement={
                <Icon name="search" size={18} color={theme.colors.mutedForeground} />
              }
            />
          </View>
        </View>

        {searching ? (
          <SearchResults hits={hits} query={query} styles={styles} onOpen={openRoute} />
        ) : (
          <>
            {/* ── Scale 01 · Components ───────────────────────────── */}
            <View style={styles.section}>
              <SectionHead
                title="Components"
                count={COMPONENTS.length}
                href={SHOWCASE_ROUTES.components}
                styles={styles}
                testID="explore-components-link"
              />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={railContent}
                testID="explore-component-rail"
              >
                {rail.map((entry) => (
                  <RailCard key={entry.id} entry={entry} styles={styles} />
                ))}
              </ScrollView>
            </View>

            {/* ── Scale 02 · Blocks ───────────────────────────────── */}
            {spotlight && (
              <View style={[styles.section, styles.column]}>
                <SectionHead
                  title="Blocks"
                  count={BLOCKS.length}
                  href={SHOWCASE_ROUTES.blocks}
                  styles={styles}
                  testID="explore-blocks-link"
                />
                <Link href={blockDetailRoute(spotlight.id) as never} asChild>
                  <Pressable
                    onPressIn={blurActiveElementOnWeb}
                    accessibilityRole="link"
                    accessibilityLabel={`${spotlight.label} block, ${spotlight.description}`}
                    testID={`explore-block-${spotlight.id}`}
                    style={linkPressableStyle(styles.spotlight)}
                  >
                    {/* The block owns its own screen-section padding; the
                        spotlight card supplies its own, so override it. */}
                    <View style={[styles.passThrough, styles.spotlightWell]} {...decorativePreviewProps()}>
                      <LazyExploreSpotlight
                        style={styles.spotlightStage}
                        fallback={<View style={styles.spotlightStage} />}
                      />
                    </View>
                    {/* `.recipe` — the block doubles as a recipe. */}
                    <MonoText size="xs" style={styles.spotlightRecipe}>
                      {spotlight.recipe.join(" + ")}
                    </MonoText>
                  </Pressable>
                </Link>
              </View>
            )}

            {/* ── Scale 03 · Templates ────────────────────────────── */}
            <View style={[styles.section, styles.column]}>
              <SectionHead
                title="Templates"
                count={SCREEN_TEMPLATES.length}
                href={SHOWCASE_ROUTES.templates}
                styles={styles}
                testID="explore-templates-link"
              />
              {/* Plain rows: a template has no thumbnail to show, so a card
                  per template would be an icon-and-text grid. */}
              <ItemGroup testID="explore-template-rows">
                {templates.map((item) => (
                  <Item
                    key={item.id}
                    onPress={() => openRoute(item.route)}
                    testID={`explore-template-${item.id}`}
                  >
                    <ItemContent>
                      <ItemTitle>{item.label}</ItemTitle>
                      {item.description ? (
                        <ItemDescription>{item.description}</ItemDescription>
                      ) : null}
                    </ItemContent>
                    <ItemActions>
                      <Icon name="chevron-right" size={18} color="mutedForeground" />
                    </ItemActions>
                  </Item>
                ))}
              </ItemGroup>
            </View>

            {/* ── Looks — style references for the base design system ── */}
            <View style={styles.section}>
              <SectionHead
                title="Looks"
                count={DEMO_LOOKS.length}
                href={SHOWCASE_ROUTES.looks}
                styles={styles}
                testID="explore-looks-link"
              />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={railContent}
                testID="explore-look-rail"
              >
                {DEMO_LOOKS.map((demo) => (
                  <LookRailCard key={demo.look.id} demo={demo} styles={styles} />
                ))}
              </ScrollView>
            </View>

            {/* ── Demos & tools — flat rows ─────────────────────────── */}
            <ItemGroup title="Demos & tools" style={[styles.section, styles.column]}>
              {DEMOS.map((item) => (
                <Item
                  key={item.id}
                  onPress={() => openRoute(item.route)}
                  testID={`explore-demo-${item.id}`}
                >
                  <ItemContent>
                    <ItemTitle>{item.label}</ItemTitle>
                  </ItemContent>
                  <ItemActions>
                    <Icon name="chevron-right" size={18} color="mutedForeground" />
                  </ItemActions>
                </Item>
              ))}
            </ItemGroup>
          </>
        )}
      </Screen>
    </>
  );
}

// ---------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------

type ExploreStyles = ReturnType<typeof createStyles>;

/**
 * Section title on the left, "All <count> →" link to the full gallery on the
 * right. The link is the kit's `link` Button, so it gets the `link` color, a
 * real 44 pt target (`minTouchTarget`), a focus ring and a pressed state.
 */
function SectionHead({
  title,
  count,
  href,
  styles,
  testID,
}: {
  title: string;
  count: number;
  href: string;
  styles: ExploreStyles;
  testID: string;
}) {
  return (
    <View style={[styles.sectionHead, styles.column]}>
      <SansSerifBoldText size="lg" {...headingProps(2)} {...SECTION_TITLE_FIT} style={styles.sectionTitle}>
        {title}
      </SansSerifBoldText>
      <Link href={href as never} asChild>
        <Button
          preset="link"
          minTouchTarget
          onPressIn={blurActiveElementOnWeb}
          accessibilityRole="link"
          accessibilityLabel={`All ${count} ${title.toLowerCase()}`}
          testID={testID}
        >
          <ButtonText>{`All ${count}`}</ButtonText>
          <ButtonIcon name="arrow-right" size={13} style={styles.sectionLinkIcon} />
        </Button>
      </Link>
    </View>
  );
}

/**
 * At a large text size a one-word title shrinks to stay on one line instead of
 * breaking mid-word. Web cannot shrink text to fit, so there it wraps.
 */
const SECTION_TITLE_FIT = Platform.select({
  web: {},
  default: { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.6 },
});

/**
 * Side padding that starts a rail's first card on the column's edge while the
 * rail itself scrolls the full width of the page. In CSS on web, where the
 * page is the window less the sidebar.
 */
function useRailInset(): DimensionValue {
  const { width } = useWindowDimensions();
  if (Platform.OS === "web") {
    return `max(${spacing.screenPadding}px, calc((100% - ${GALLERY_COLUMN_MAX_WIDTH}px) / 2 + ${spacing.screenPadding}px))` as DimensionValue;
  }
  return Math.max(0, (width - GALLERY_COLUMN_MAX_WIDTH) / 2) + spacing.screenPadding;
}

const RAIL_CARD_WIDTH = 124;
/** A rail well's inner width at the default text size: the card less its border and side padding. */
const RAIL_WELL_WIDTH = RAIL_CARD_WIDTH - 2 - spacing.sm * 2;
/**
 * Previews wider than the well. Each is laid out at the width it needs and
 * scaled down to fit, so the thumbnail shows the whole component instead of
 * a crop of it.
 */
const RAIL_PREVIEW_WIDTH: Partial<Record<string, number>> = {
  Badge: 150,
  // Continue and Cancel side by side (140 on web), with room for native's wider text.
  Button: 160,
  InputOTP: 212,
  Skeleton: 136,
  Tabs: 248,
};
const LOOK_CARD_WIDTH = 148;
/** How far a rail card widens with the system text size. */
const MAX_RAIL_CARD_GROWTH = 2;

/**
 * A rail card's width at the current text size. The label grows with the
 * system text size, so the card grows with it (up to 2x, where a one-word
 * name still fits on a line) instead of breaking the name mid-word. The
 * preview well keeps its height: it is a thumbnail.
 */
function useRailCardWidth(base: number): number {
  const { fontScale } = useWindowDimensions();
  return Math.round(base * Math.min(Math.max(fontScale, 1), MAX_RAIL_CARD_GROWTH));
}

/**
 * One card in the component rail. The preview is a live instance behind
 * `pointerEvents: "none"` (as a style) — a tap should open the component's detail screen, not
 * half-operate the preview inside it (same rule as the gallery cards).
 */
function RailCard({ entry, styles }: { entry: ComponentEntry; styles: ExploreStyles }) {
  const width = useRailCardWidth(RAIL_CARD_WIDTH);
  // The preview is a picture of the component, not text to read (the name
  // under it grows): it is drawn at the default text size's scale, so it
  // stays inside its well at an accessibility size.
  const { fontScale } = useWindowDimensions();
  const textScale = Math.max(fontScale, 1);
  const needs = RAIL_PREVIEW_WIDTH[entry.id];
  const previewWidth = needs ? needs * textScale : undefined;
  const previewScale = needs ? RAIL_WELL_WIDTH / (needs * textScale) : 1 / textScale;
  return (
    <Link href={componentDetailRoute(entry.id) as never} asChild>
      <Pressable
        onPressIn={blurActiveElementOnWeb}
        accessibilityRole="link"
        accessibilityLabel={entry.id}
        testID={`explore-rail-${entry.id}`}
        style={linkPressableStyle(styles.railCard, { width })}
      >
        <View style={[styles.railPreview, styles.passThrough]} {...decorativePreviewProps()}>
          {/* The well has a fixed height, so the client-only preview costs no layout. */}
          <View
            style={[
              styles.railPreviewInner,
              previewWidth ? { alignSelf: "center", width: previewWidth } : undefined,
              previewScale === 1 ? undefined : { transform: [{ scale: previewScale }] },
            ]}
          >
            <LazyExplorePreview
              id={entry.id}
              missing={<Icon name="box" size={20} color="mutedForeground" decorative />}
            />
          </View>
        </View>
        <SansSerifText size="sm" fontWeight="medium" style={styles.railName}>
          {entry.id}
        </SansSerifText>
      </Pressable>
    </Link>
  );
}

/**
 * One tile in the look rail: the look's light and dark palette strips and its
 * name, drawn from the look's own colors (no look is applied on this screen).
 * Plain Views, so it renders on native too.
 */
function LookRailCard({ demo, styles }: { demo: DemoLook; styles: ExploreStyles }) {
  const { look } = demo;
  const width = useRailCardWidth(LOOK_CARD_WIDTH);
  return (
    <Link href={lookRoute(look.id) as never} asChild>
      <Pressable
        onPressIn={blurActiveElementOnWeb}
        accessibilityRole="link"
        accessibilityLabel={`${look.name} look`}
        testID={`explore-look-${look.id}`}
        style={linkPressableStyle(styles.lookCard, { width })}
      >
        <View style={styles.lookSwatches}>
          <LookSwatchStrip look={look} scheme="light" height={22} />
          <LookSwatchStrip look={look} scheme="dark" height={22} />
        </View>
        <SansSerifText size="sm" fontWeight="medium" style={styles.railName}>
          {look.name}
        </SansSerifText>
      </Pressable>
    </Link>
  );
}

const HIT_KIND_LABELS: Record<SearchHit["kind"], string> = {
  component: "Component",
  block: "Block",
  template: "Template",
  look: "Look",
  tool: "Tool",
};

/**
 * Search results across the registries and the looks. Each row carries the tier it came
 * from, because "Hero" exists as both a block and a template and the kind is
 * what disambiguates them.
 */
function SearchResults({
  hits,
  query,
  styles,
  onOpen,
}: {
  hits: SearchHit[];
  query: string;
  styles: ExploreStyles;
  onOpen: (route: string) => void;
}) {
  if (hits.length === 0) {
    return (
      <View testID="explore-search-empty" style={[styles.insetSection, styles.column]}>
        <EmptyState
          icon="search"
          title="No matches"
          description={`Nothing in the component, block, template, or look lists matches "${query.trim()}".`}
        />
      </View>
    );
  }

  return (
    <ItemGroup
      title={`${hits.length} ${hits.length === 1 ? "result" : "results"}`}
      style={[styles.section, styles.column]}
      testID="explore-search-results"
    >
      {hits.map((hit) => (
        <Item
          key={`${hit.kind}:${hit.id}`}
          onPress={() => onOpen(hit.route)}
          testID={`explore-hit-${hit.kind}-${hit.id}`}
        >
          <ItemContent>
            <ItemTitle>{hit.label}</ItemTitle>
            {hit.description && (
              <ItemDescription numberOfLines={2}>{hit.description}</ItemDescription>
            )}
          </ItemContent>
          <ItemActions>
            <ItemDescription>{HIT_KIND_LABELS[hit.kind]}</ItemDescription>
            <Icon name="chevron-right" size={18} color="mutedForeground" />
          </ItemActions>
        </Item>
      ))}
    </ItemGroup>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // No horizontal padding: the `ItemGroup` rows carry the screen's 16 pt
    // inset themselves, so the free-form sections below pad themselves.
    scrollContent: {
      paddingTop: spacing.md,
      paddingBottom: spacing.xxl,
    },

    // Everything but the rails keeps to the gallery column on a wide window.
    column: {
      width: "100%",
      maxWidth: GALLERY_COLUMN_MAX_WIDTH,
      alignSelf: "center",
    },
    pageHeading: {
      marginHorizontal: spacing.screenPadding,
      marginBottom: spacing.md,
    },

    // ── Search ─────────────────────────────────────────────
    // Mockup 01's search field (`.kbd`) is a card surface with a 1px border.
    // The `outline` variant owns the border and the radius; the fill lives here
    // on the wrapper because a transparent `outline` field over `background`
    // would read as bare placeholder text in light mode, where `card` *is*
    // `background`. No `overflow: "hidden"`: on web the field's focus ring is a
    // `boxShadow` on the view inside this one, which clipping would swallow.
    searchWrapper: {
      marginHorizontal: spacing.screenPadding,
      marginBottom: spacing.xs,
      backgroundColor: theme.colors.card,
      borderRadius: spacing.radiusMd,
    },

    // ── Section scaffolding ────────────────────────────────
    section: {
      marginTop: spacing.lg,
    },
    insetSection: {
      marginTop: spacing.lg,
      paddingHorizontal: spacing.screenPadding,
    },
    // Centred, not baseline: the link Button reserves a 44 pt box around its
    // text, which already supplies the space under the title. It wraps: at a
    // large text size the link drops under a title that fills the line.
    sectionHead: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      columnGap: spacing.sm,
      paddingHorizontal: spacing.screenPadding,
      marginBottom: spacing.xxs,
    },
    sectionTitle: {
      flexShrink: 1,
      letterSpacing: -0.3,
      color: theme.colors.foreground,
    },
    sectionLinkIcon: {
      marginLeft: spacing.xs,
    },

    // ── Component rail (mockup 05 `.hscroll` / `.mini-card`) ─
    railContent: {
      flexDirection: "row",
      gap: spacing.sm + 2,
      paddingVertical: spacing.xxs,
    },
    railCard: {
      backgroundColor: theme.colors.card,
      borderRadius: spacing.radiusMd,
      borderWidth: 1,
      borderColor: theme.colors.border,
      overflow: "hidden",
    },
    // Previews are decorative: taps go to the card/link around them. A style,
    // not the deprecated `pointerEvents` prop (react-native-web warns, and its
    // lazy warning module overflowed the first SSR render of this route).
    passThrough: { pointerEvents: "none" },
    railPreview: {
      height: 68,
      overflow: "hidden",
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: spacing.sm,
      backgroundColor: theme.colors.surfaceSunken,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
    },
    // The well's own width and centering, so a preview that stretches (a
    // Progress bar) lays out as it would directly in the well.
    railPreviewInner: {
      alignSelf: "stretch",
      alignItems: "center",
    },
    railName: {
      color: theme.colors.foreground,
      paddingVertical: spacing.xs + 1,
      paddingHorizontal: spacing.sm,
    },

    // ── Look rail ──────────────────────────────────────────
    lookCard: {
      backgroundColor: theme.colors.card,
      borderRadius: spacing.radiusMd,
      borderWidth: 1,
      borderColor: theme.colors.border,
      overflow: "hidden",
    },
    lookSwatches: {
      gap: spacing.xs,
      padding: spacing.sm,
      backgroundColor: theme.colors.surfaceSunken,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
    },

    // ── Block spotlight (mockup 05 `.m-block`) ──────────────
    spotlight: {
      marginHorizontal: spacing.screenPadding,
      backgroundColor: theme.colors.card,
      borderRadius: spacing.radiusLg,
      borderWidth: 1,
      borderColor: theme.colors.border,
      overflow: "hidden",
      paddingBottom: spacing.sm + 2,
    },
    // Holds the block's height while it loads, so the page below stays put.
    spotlightWell: {
      minHeight: EXPLORE_BLOCK_SPOTLIGHT_HEIGHT,
    },
    // Overrides the block's own screen-section padding: inside a card it needs
    // card padding, and its `background` fill would fight the card surface.
    spotlightStage: {
      backgroundColor: "transparent",
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md,
    },
    spotlightRecipe: {
      color: theme.colors.mutedForeground,
      marginHorizontal: spacing.md,
    },
  });

const themedStyles = createThemedStyles(createStyles);
