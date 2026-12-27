/**
 * Components gallery: every component in the kit, live, findable and one tap
 * from its own page.
 *
 * The page is a filter field, a category chip row and a grid. Each card is a
 * live instance of the real component (`client/showcase/previews.tsx`) over
 * its name and what it is for, so a card answers "what is this" without
 * opening it. A gallery of screenshots would go stale; a live one shows a
 * regression the moment it lands. Counts and purposes come from the registry
 * and the kit docs, so they cannot drift from what ships.
 *
 * The grid is rows of equal cells (`packGalleryRows`): two across on a phone,
 * three on a desktop. Cards in a row are the same height and the preview well
 * takes up the difference, so names line up along the bottom of each row. A
 * component that is a full-width row or field by nature takes a whole row on a
 * phone, and the cards around it are packed so no row is left half empty.
 *
 * Those live instances are most of `@mrmeg/expo-ui`, so on a client-side
 * navigation they are mounted in per-frame batches
 * (`useProgressivePreviewCount`) with a `Skeleton` standing in until a card's
 * turn comes; mounting them all at once blanked the content pane for seconds.
 * A direct URL load still renders every preview in one pass.
 */

import React, { useMemo, useState } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { Link, useLocalSearchParams, useRouter } from "expo-router";
import { EmptyState } from "@mrmeg/expo-ui/components/EmptyState";
import { Icon } from "@mrmeg/expo-ui/components/Icon";
import { IconButton } from "@mrmeg/expo-ui/components/IconButton";
import { Skeleton } from "@mrmeg/expo-ui/components/Skeleton";
import { SansSerifBoldText, SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
import { TextInput } from "@mrmeg/expo-ui/components/TextInput";
import { spacing } from "@mrmeg/expo-ui/constants";
import { useDimensions, useLitSurface, useTheme } from "@mrmeg/expo-ui/hooks";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import type { Theme } from "@mrmeg/expo-ui/constants";
import { Screen } from "@mrmeg/expo-ui/components/Screen";
import { KeyboardAwareScrollView } from "@/client/features/keyboard/platform";

import { blurActiveElementOnWeb } from "@/client/features/navigation/blurActiveElementOnWeb";
import { linkPressableStyle } from "@/client/features/navigation/linkPressableStyle";
import { PageHeading } from "@/client/features/navigation/PageHeading";
import { headingProps } from "@/client/lib/headingProps";
import { decorativePreviewProps } from "@/client/showcase/decorativePreview";
import { COMPONENT_PURPOSE } from "@/client/showcase/docs.generated";
import { GalleryChips, buildCategoryChips } from "@/client/showcase/GalleryChips";
import {
  ALL_CATEGORIES,
  COMPONENT_CATEGORIES,
  COMPONENT_CATEGORY_DESCRIPTIONS,
  COMPONENT_CATEGORY_LABELS,
  componentDetailRoute,
  countByCategory,
  filterComponents,
  groupComponentsByCategory,
  packGalleryRows,
  type CategoryFilter,
  type GalleryRow,
} from "@/client/showcase/filters";
import { GALLERY_COLUMN_MAX_WIDTH, LARGE_TEXT_SCALE } from "@/client/showcase/layout";
import { renderCardPreview } from "@/client/showcase/previews";
import { COMPONENTS, type ComponentCategory, type ComponentEntry } from "@/client/showcase/registry";
import {
  COMPONENT_PREVIEW_SCHEDULE,
  useProgressivePreviewCount,
} from "@/client/showcase/useProgressivePreviewCount";

/** Narrows an arbitrary `?category=` value to a chip the gallery can select. */
function parseCategoryParam(value: unknown): CategoryFilter<ComponentCategory> | null {
  if (typeof value !== "string") return null;
  if (value === ALL_CATEGORIES) return ALL_CATEGORIES;
  return (COMPONENT_CATEGORIES as readonly string[]).includes(value)
    ? (value as ComponentCategory)
    : null;
}

/**
 * Components whose name, category or purpose contains the query. The purpose
 * is searched too, so "toast", "modal" or "avatar" find the component a reader
 * does not know the name of.
 */
export function matchComponents(entries: ComponentEntry[], query: string): ComponentEntry[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return entries;
  return entries.filter((entry) => {
    const purpose = COMPONENT_PURPOSE[entry.id];
    return [entry.id, COMPONENT_CATEGORY_LABELS[entry.category], purpose?.useFor, purpose?.insteadOf].some(
      (field) => field?.toLowerCase().includes(needle),
    );
  });
}

/** Below this window width a card is too narrow for a field or a player. */
const PHONE_MAX_WIDTH = 600;
/** From this window width the grid is three across. */
const THREE_COLUMN_MIN_WIDTH = 1200;

/**
 * Components that are a full-width row or field by nature. In half a phone's
 * width their preview is cut or wraps letter by letter, so on a phone their
 * card takes the whole row.
 */
const FULL_ROW_ON_PHONE = new Set([
  "AudioPlayer",
  "Image",
  "InputOTP",
  "Item",
  "Label",
  "MediaScrubber",
  "SegmentedControl",
  "Tabs",
  "TextInput",
  "ThemeSelector",
  "UploadQueue",
]);

interface GallerySection {
  category: ComponentCategory;
  rows: GalleryRow<ComponentEntry>[];
  count: number;
}

export default function ComponentsGalleryScreen() {
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  const { width } = useDimensions();
  const router = useRouter();

  // The selected chip is mirrored to the `category` search param so the
  // drawer shell's contextual "Categories" section can both drive it (its
  // items navigate with the param) and highlight the active one. The param
  // seeds the initial state — identically on the server and the first client
  // render — and the effect below follows later drawer navigations. Chip taps
  // stay the in-page source of truth and write the param back via setParams.
  const params = useLocalSearchParams<{ category?: string }>();
  const paramCategory = parseCategoryParam(params.category);
  const [category, setCategory] = useState<CategoryFilter<ComponentCategory>>(
    paramCategory ?? ALL_CATEGORIES,
  );
  const [query, setQuery] = useState("");

  // Follow later drawer navigations (param changes) with the render-time
  // previous-value pattern rather than an effect — no post-commit re-render
  // cascade, and the first render after a param change already shows the
  // right sections.
  const [prevParamCategory, setPrevParamCategory] = useState(paramCategory);
  if (paramCategory !== prevParamCategory) {
    setPrevParamCategory(paramCategory);
    if (paramCategory) setCategory(paramCategory);
  }

  const selectCategory = (next: CategoryFilter<ComponentCategory>) => {
    setCategory(next);
    router.setParams({ category: next });
  };

  const counts = useMemo(
    () => countByCategory(COMPONENTS, COMPONENT_CATEGORIES),
    [],
  );
  const chips = useMemo(
    () =>
      buildCategoryChips(
        COMPONENT_CATEGORIES,
        COMPONENT_CATEGORY_LABELS,
        counts,
        "All",
        COMPONENTS.length,
      ),
    [counts],
  );

  const phone = width < PHONE_MAX_WIDTH;
  // At the largest text sizes half a phone's width cannot hold a component's
  // name on one line, so the cards go one to a row. (Always 1 on web.)
  const largeText = useWindowDimensions().fontScale > LARGE_TEXT_SCALE;
  const columns = width >= THREE_COLUMN_MIN_WIDTH ? 3 : phone && largeText ? 1 : 2;

  // One section per category, whether the chip is "All" or a single category,
  // so a filtered page keeps its heading and description.
  const sections = useMemo<GallerySection[]>(() => {
    const matched = matchComponents(filterComponents(category), query);
    return groupComponentsByCategory(matched).map((group) => ({
      category: group.category,
      count: group.entries.length,
      rows: packGalleryRows(group.entries, columns, (entry) => phone && FULL_ROW_ON_PHONE.has(entry.id)),
    }));
  }, [category, query, columns, phone]);

  // The mount budget is a per-SCREEN allowance, so the cards need one running
  // index across the category sections — a per-section index would let every
  // section mount its own first N and put all the previews back on the first
  // frame. `cardOffsets[i]` is how many cards precede section `i`; written as a
  // prefix sum rather than a `let` accumulator because the React Compiler
  // (correctly) rejects reassigning a captured variable during render.
  const cardOffsets = useMemo(
    () => sections.map((_, index) => sections.slice(0, index).reduce((total, section) => total + section.count, 0)),
    [sections],
  );
  const cardTotal = useMemo(() => sections.reduce((total, section) => total + section.count, 0), [sections]);

  const livePreviews = useProgressivePreviewCount(cardTotal, COMPONENT_PREVIEW_SCHEDULE);

  return (
    <>
      {/* The ScrollView `Screen scroll` renders as its root stays the screen's
          first native child so the stack header's scroll-edge effect finds it
          (see ExploreScreen.tsx). */}
      <Screen
        edges={[]}
        padded={false}
        scroll
        scrollComponent={KeyboardAwareScrollView}
        testID="components-gallery"
        contentContainerStyle={styles.scrollContent}
        scrollProps={{ showsVerticalScrollIndicator: false, keyboardShouldPersistTaps: "handled" }}
      >
        <View style={styles.column}>
          <PageHeading screen="(demos)/components/index" title="Components" style={styles.pageHeading} />
          <TextInput
            testID="components-search"
            value={query}
            onChangeText={setQuery}
            placeholder="Filter components"
            variant="outline"
            size="md"
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            accessibilityLabel="Filter components by name or purpose"
            leftElement={<Icon name="search" size={18} color={theme.colors.mutedForeground} decorative />}
            rightElement={
              query ? (
                <IconButton
                  icon="x"
                  size="sm"
                  accessibilityLabel="Clear filter"
                  testID="components-search-clear"
                  onPress={() => setQuery("")}
                />
              ) : undefined
            }
          />

          <View style={styles.chips}>
            <GalleryChips
              chips={chips}
              selected={category}
              onSelect={selectCategory}
              label="Filter components by category"
              testID="components-chips"
            />
          </View>

          {sections.length === 0 ? (
            <View style={styles.empty} testID="components-empty">
              <EmptyState
                icon="search"
                title="No components match"
                description={
                  category === ALL_CATEGORIES
                    ? `Nothing matches "${query.trim()}".`
                    : `Nothing in ${COMPONENT_CATEGORY_LABELS[category]} matches "${query.trim()}".`
                }
              />
            </View>
          ) : (
            sections.map((section, sectionIndex) => (
              <View key={section.category} style={styles.section}>
                <View style={styles.sectionHead}>
                  <SansSerifBoldText size="lg" {...headingProps(2)} style={styles.sectionTitle}>
                    {COMPONENT_CATEGORY_LABELS[section.category]}
                  </SansSerifBoldText>
                  <SansSerifText size="sm" style={styles.sectionCount}>
                    {section.count}
                  </SansSerifText>
                </View>
                <SansSerifText size="sm" style={styles.sectionDesc}>
                  {COMPONENT_CATEGORY_DESCRIPTIONS[section.category]}
                </SansSerifText>
                <View style={styles.grid}>
                  {section.rows.map((row, rowIndex) => {
                    const before = section.rows
                      .slice(0, rowIndex)
                      .reduce((total, earlier) => total + earlier.entries.length, 0);
                    return (
                      <View key={row.entries[0].id} style={styles.row}>
                        {row.entries.map((entry, cellIndex) => (
                          <ComponentCard
                            key={entry.id}
                            entry={entry}
                            styles={styles}
                            live={cardOffsets[sectionIndex] + before + cellIndex < livePreviews}
                          />
                        ))}
                        {/* A short last row keeps its cells at column width. */}
                        {!row.wide &&
                          Array.from({ length: columns - row.entries.length }, (_, index) => (
                            <View key={`spacer-${index}`} style={[styles.cell, styles.spacer]} />
                          ))}
                      </View>
                    );
                  })}
                </View>
              </View>
            ))
          )}
        </View>
      </Screen>
    </>
  );
}

// ---------------------------------------------------------------------------
// Card
// ---------------------------------------------------------------------------

type GalleryStyles = ReturnType<typeof createStyles>;

/**
 * One preview card. The preview is rendered inside a `pointerEvents: "none"` (style)
 * wrapper on purpose: several previews are real interactive components (a
 * `Switch`, a `Dialog` trigger), and a tap on the card should open the detail
 * screen rather than half-operate the preview. The detail screen is where the
 * instances are live.
 *
 * Card chrome — link, name, purpose — renders whether or not the preview does,
 * so a deferred card is a complete, tappable card with a placeholder in the
 * preview well rather than a hole in the grid.
 */
function ComponentCard({
  entry,
  styles,
  live,
}: {
  entry: ComponentEntry;
  styles: GalleryStyles;
  /** Whether this card's turn in the mount schedule has come up yet. */
  live: boolean;
}) {
  // Memoized so the element reference survives the re-render that each streamed
  // batch triggers: React bails out of a child whose element is identical, so an
  // already-live preview costs nothing on later frames. Without this, frame N
  // re-renders every preview mounted in frames 1..N-1 — the per-frame budget
  // this whole path exists to bound.
  const preview = useMemo(() => (live ? renderCardPreview(entry.id) : null), [live, entry.id]);
  const purpose = COMPONENT_PURPOSE[entry.id]?.useFor;
  // Lumen lit: the preview well, the card's top, catches the accent light.
  const lit = useLitSurface("card");

  return (
    <Link href={componentDetailRoute(entry.id) as never} asChild>
      <Pressable
        onPressIn={blurActiveElementOnWeb}
        accessibilityRole="link"
        accessibilityLabel={purpose ? `${entry.id}. ${purpose}` : entry.id}
        testID={`component-card-${entry.id}`}
        style={linkPressableStyle(styles.cell, styles.card)}
      >
        <View style={[styles.cardPreview, lit]} {...decorativePreviewProps()}>
          {live ? (
            preview ?? <Icon name="box" size={22} color="mutedForeground" decorative />
          ) : (
            // The testID lives on the wrapper because `Skeleton` renders only
            // its documented props; the wrapper is also what centers the bar in
            // the preview well the way a real preview centers itself.
            <View
              style={styles.cardPreviewSkeleton}
              testID={`component-card-skeleton-${entry.id}`}
            >
              <Skeleton width="70%" height={40} />
            </View>
          )}
        </View>
        <View style={styles.cardMeta}>
          <SansSerifText size="base" fontWeight="medium" style={styles.cardName}>
            {entry.id}
          </SansSerifText>
          {purpose ? (
            <SansSerifText size="sm" style={styles.cardPurpose} numberOfLines={2}>
              {purpose}
            </SansSerifText>
          ) : null}
        </View>
      </Pressable>
    </Link>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    scrollContent: {
      paddingHorizontal: spacing.screenPadding,
      paddingTop: spacing.md,
      paddingBottom: spacing.xxl,
    },
    column: {
      width: "100%",
      maxWidth: GALLERY_COLUMN_MAX_WIDTH,
    },
    pageHeading: {
      marginBottom: spacing.md,
    },
    chips: {
      marginTop: spacing.sm,
    },
    empty: {
      marginTop: spacing.xl,
    },

    section: {
      marginTop: spacing.lg,
    },
    sectionHead: {
      flexDirection: "row",
      alignItems: "baseline",
      gap: spacing.sm,
    },
    sectionTitle: {
      color: theme.colors.foreground,
    },
    sectionCount: {
      color: theme.colors.mutedForeground,
    },
    sectionDesc: {
      color: theme.colors.mutedForeground,
      marginTop: spacing.xxs,
      marginBottom: spacing.smd,
    },

    // Rows of equal cells. A row's cards stretch to its tallest, and each
    // card's preview well takes the slack (`flexGrow`), so the names sit on
    // one line along the bottom of the row.
    grid: {
      gap: spacing.smd,
    },
    row: {
      flexDirection: "row",
      alignItems: "stretch",
      gap: spacing.smd,
    },
    cell: {
      flex: 1,
      minWidth: 0,
    },
    // An empty cell carries the card's border width too: a flex item's border
    // is added on top of its share of the row, so a borderless spacer would
    // come out 2 px narrower than the cards and push them off the columns.
    spacer: {
      borderWidth: 1,
      borderColor: "transparent",
    },
    card: {
      backgroundColor: theme.colors.card,
      borderRadius: spacing.radiusLg,
      borderWidth: 1,
      borderColor: theme.colors.border,
      overflow: "hidden",
    },
    // The preview well sits on the sunken surface so the card's own
    // components (which use `card`) stay legible against it.
    cardPreview: {
      // Decorative preview: the card around it takes the tap (style, not the
      // deprecated `pointerEvents` prop).
      pointerEvents: "none",
      flexGrow: 1,
      minHeight: 112,
      alignItems: "center",
      justifyContent: "center",
      padding: spacing.md,
      backgroundColor: theme.colors.surfaceSunken,
    },
    // Placeholder well for a card whose preview hasn't been scheduled yet. Same
    // box the preview would occupy, so nothing reflows when it arrives.
    cardPreviewSkeleton: {
      width: "100%",
      alignItems: "center",
      justifyContent: "center",
    },
    cardMeta: {
      gap: spacing.xxs,
      paddingVertical: spacing.smd,
      paddingHorizontal: spacing.smd,
    },
    cardName: {
      color: theme.colors.foreground,
    },
    cardPurpose: {
      color: theme.colors.mutedForeground,
    },
  });

const themedStyles = createThemedStyles(createStyles);
