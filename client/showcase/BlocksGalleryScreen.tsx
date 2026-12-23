/**
 * Blocks gallery: every block, live at its shipped defaults, in one column.
 *
 * A block is a section of a screen, so the gallery shows each one the way it
 * will sit in a screen: a heading, then the block itself on a stage, then the
 * components it is built from. The stage is the only box. The heading opens
 * the block's own page (code, folder, the components with what each is for);
 * the component names link to their pages, which is what makes a block teach
 * its own composition rather than just demo it.
 *
 * Each stage is a whole page section rendered live, so — exactly as in the
 * components gallery — client-side navigations mount them in per-frame batches
 * (`useProgressivePreviewCount`) behind a `Skeleton`. A direct load mounts all
 * of them in one pass, so nothing streams into a tree that has to match the
 * prerendered HTML shell.
 */

import React, { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Link } from "expo-router";
import { EmptyState } from "@mrmeg/expo-ui/components/EmptyState";
import { Icon } from "@mrmeg/expo-ui/components/Icon";
import { Skeleton } from "@mrmeg/expo-ui/components/Skeleton";
import { SansSerifBoldText, SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
import { spacing } from "@mrmeg/expo-ui/constants";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import type { Theme } from "@mrmeg/expo-ui/constants";
import { Screen } from "@mrmeg/expo-ui/components/Screen";
import { KeyboardAwareScrollView } from "@/client/features/keyboard/platform";

import { blurActiveElementOnWeb } from "@/client/features/navigation/blurActiveElementOnWeb";
import { linkPressableStyle } from "@/client/features/navigation/linkPressableStyle";
import { PageHeading } from "@/client/features/navigation/PageHeading";
import { headingProps } from "@/client/lib/headingProps";
import { renderBlockStage } from "@/client/showcase/blockStages";
import { GalleryChips, buildCategoryChips } from "@/client/showcase/GalleryChips";
import {
  ALL_CATEGORIES,
  BLOCK_CATEGORIES,
  BLOCK_CATEGORY_LABELS,
  blockDetailRoute,
  componentDetailRoute,
  countByCategory,
  filterBlocks,
  type CategoryFilter,
} from "@/client/showcase/filters";
import { DETAIL_COLUMN_MAX_WIDTH } from "@/client/showcase/layout";
import {
  BLOCKS,
  COMPONENTS,
  type BlockCategory,
  type BlockEntry,
} from "@/client/showcase/registry";
import { Stage } from "@/client/showcase/Stage";
import {
  BLOCK_STAGE_SCHEDULE,
  useProgressivePreviewCount,
} from "@/client/showcase/useProgressivePreviewCount";

export default function BlocksGalleryScreen() {
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  const [category, setCategory] = useState<CategoryFilter<BlockCategory>>(ALL_CATEGORIES);

  const counts = useMemo(() => countByCategory(BLOCKS, BLOCK_CATEGORIES), []);
  const chips = useMemo(
    () =>
      buildCategoryChips(
        BLOCK_CATEGORIES,
        BLOCK_CATEGORY_LABELS,
        counts,
        "All",
        BLOCKS.length,
      ),
    [counts],
  );
  const blocks = useMemo(() => filterBlocks(category), [category]);
  const liveStages = useProgressivePreviewCount(blocks.length, BLOCK_STAGE_SCHEDULE);

  return (
    <>
      <Screen
        edges={[]}
        padded={false}
        scroll
        scrollComponent={KeyboardAwareScrollView}
        testID="blocks-gallery"
        contentContainerStyle={styles.scrollContent}
        scrollProps={{ showsVerticalScrollIndicator: false, keyboardShouldPersistTaps: "handled" }}
      >
        <View style={styles.column}>
          <PageHeading screen="(demos)/blocks/index" title="Blocks" style={styles.pageHeading} />
          <SansSerifText size="base" style={styles.intro}>
            Sections you drop into a screen, each built from the kit&apos;s components. Open one for its code.
          </SansSerifText>

          <View style={styles.chipRow}>
            <GalleryChips
              chips={chips}
              selected={category}
              onSelect={setCategory}
              label="Filter blocks by category"
              testID="blocks-chips"
            />
          </View>

          {blocks.length === 0 ? (
            <EmptyState
              icon="layers"
              title="No blocks here yet"
              description={`Nothing is filed under ${BLOCK_CATEGORY_LABELS[category as BlockCategory]}.`}
            />
          ) : (
            blocks.map((entry, index) => (
              <BlockSection key={entry.id} entry={entry} styles={styles} live={index < liveStages} />
            ))
          )}
        </View>
      </Screen>
    </>
  );
}

// ---------------------------------------------------------------------------
// One block
// ---------------------------------------------------------------------------

type BlocksStyles = ReturnType<typeof createStyles>;

/**
 * One block: heading, stage, recipe. The heading and the recipe always render
 * — a block whose stage hasn't been scheduled yet still names itself and links
 * its page and its components, so the gallery is navigable before the last
 * stage mounts.
 */
function BlockSection({
  entry,
  styles,
  live,
}: {
  entry: BlockEntry;
  styles: BlocksStyles;
  /** Whether this stage's turn in the mount schedule has come up yet. */
  live: boolean;
}) {
  // Memoized so an already-mounted stage keeps its element identity across the
  // re-render each streamed batch causes; otherwise frame N re-renders every
  // stage from frames 1..N-1 and the per-frame budget stops meaning anything.
  const stage = useMemo(() => (live ? renderBlockStage(entry.id) : null), [live, entry.id]);

  return (
    <View style={styles.block} testID={`block-card-${entry.id}`}>
      <Link href={blockDetailRoute(entry.id) as never} asChild>
        <Pressable
          onPressIn={blurActiveElementOnWeb}
          accessibilityRole="link"
          accessibilityLabel={`${entry.label}. ${entry.description}`}
          testID={`block-open-${entry.id}`}
          style={linkPressableStyle(styles.blockHead)}
        >
          <View style={styles.blockHeadText}>
            <SansSerifBoldText size="lg" {...headingProps(2)} style={styles.blockLabel}>{entry.label}</SansSerifBoldText>
            <SansSerifText size="sm" style={styles.blockDescription}>
              {BLOCK_CATEGORY_LABELS[entry.category]} · {entry.description}
            </SansSerifText>
          </View>
          <Icon name="chevron-right" size={spacing.iconSm} color="mutedForeground" decorative />
        </Pressable>
      </Link>

      <Stage layout="bleed" minHeight={0}>
        {live ? (
          stage ?? (
            <SansSerifText style={styles.stageMissing}>
              {entry.description}
            </SansSerifText>
          )
        ) : (
          // testID on the wrapper: `Skeleton` renders only its documented props.
          <View style={styles.stageSkeleton} testID={`block-card-skeleton-${entry.id}`}>
            <Skeleton width="100%" height={140} />
          </View>
        )}
      </Stage>

      <View style={styles.recipe}>
        <SansSerifText size="sm" style={styles.recipeLabel}>Built from</SansSerifText>
        {entry.recipe.map((componentId) => (
          <RecipeLink key={componentId} componentId={componentId} styles={styles} />
        ))}
      </View>
    </View>
  );
}

/**
 * One component in a block's recipe. Links to the component's page when the id
 * is in `COMPONENTS`; renders as plain text otherwise, so a recipe naming
 * something outside the showcase registry still shows up instead of linking
 * into a dead route.
 */
export function RecipeLink({
  componentId,
  styles,
}: {
  componentId: string;
  styles: Pick<BlocksStyles, "recipeTarget" | "recipeChip" | "recipeChipText" | "recipeChipLink">;
}) {
  const known = COMPONENTS.some((component) => component.id === componentId);

  if (!known) {
    return (
      <View style={styles.recipeTarget}>
        <View style={styles.recipeChip}>
          <SansSerifText size="sm" style={styles.recipeChipText}>{componentId}</SansSerifText>
        </View>
      </View>
    );
  }

  return (
    <Link href={componentDetailRoute(componentId) as never} asChild>
      <Pressable
        onPressIn={blurActiveElementOnWeb}
        accessibilityRole="link"
        accessibilityLabel={`${componentId} component`}
        testID={`recipe-chip-${componentId}`}
        style={linkPressableStyle(styles.recipeTarget)}
      >
        <View style={styles.recipeChip}>
          <SansSerifText size="sm" style={styles.recipeChipLink}>{componentId}</SansSerifText>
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
      maxWidth: DETAIL_COLUMN_MAX_WIDTH,
    },

    pageHeading: {
      marginBottom: spacing.xs,
    },
    intro: {
      color: theme.colors.mutedForeground,
    },
    chipRow: {
      marginTop: spacing.sm,
    },

    block: {
      marginTop: spacing.lg,
    },
    // The heading is the link to the block's page: the whole row, 44 pt tall.
    blockHead: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      minHeight: spacing.touchTarget,
      paddingBottom: spacing.sm,
    },
    blockHeadText: {
      flex: 1,
      minWidth: 0,
      gap: spacing.xxs,
    },
    blockLabel: {
      color: theme.colors.foreground,
    },
    blockDescription: {
      color: theme.colors.mutedForeground,
    },
    stageMissing: {
      padding: spacing.lg,
      textAlign: "center",
      color: theme.colors.mutedForeground,
    },
    // Placeholder for a stage that hasn't been scheduled yet. Roughly the height
    // a real stage occupies, so the scroll position doesn't lurch as they land.
    stageSkeleton: {
      padding: spacing.lg,
    },

    recipe: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      columnGap: spacing.sm,
    },
    recipeLabel: {
      color: theme.colors.mutedForeground,
    },
    // The touch target: 44 pt tall, the drawn chip centred in it.
    recipeTarget: {
      minHeight: spacing.touchTarget,
      justifyContent: "center",
    },
    recipeChip: {
      paddingVertical: spacing.xs,
      paddingHorizontal: spacing.sm,
      borderRadius: spacing.radiusSm,
      backgroundColor: theme.colors.muted,
    },
    recipeChipText: {
      color: theme.colors.mutedForeground,
    },
    recipeChipLink: {
      color: theme.colors.link,
    },
  });

const themedStyles = createThemedStyles(createStyles);
