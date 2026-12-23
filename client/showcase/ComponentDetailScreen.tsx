/**
 * A component's own page: what it is for, the thing itself to try, and the
 * code to take away.
 *
 * Top to bottom:
 *
 * 1. What it is for and what it replaces, from the kit docs
 *    (`docs.generated.ts`), so every component has it, not only the ones with
 *    hand-written content.
 * 2. A playground (`playgrounds/`): the live component, a row per prop that
 *    changes it, and the code for exactly what is showing. A component with no
 *    playground shows its gallery preview on the stage instead, live.
 * 3. Examples (`details.tsx`): named variants side by side on one stage per
 *    group, for comparing presets and states at a glance.
 * 4. The import line and a usage example, each with a copy button, then links
 *    to the component's guide and the install steps.
 * 5. The blocks that use it, and previous / next through the gallery's order.
 *
 * The header already carries the component's name, so the page does not repeat
 * it as a title.
 */

import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Link, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { EmptyState } from "@mrmeg/expo-ui/components/EmptyState";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@mrmeg/expo-ui/components/Item";
import { CaptionText, SansSerifBoldText, SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
import { spacing } from "@mrmeg/expo-ui/constants";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import type { Theme } from "@mrmeg/expo-ui/constants";
import { Screen } from "@mrmeg/expo-ui/components/Screen";
import { KeyboardAwareScrollView } from "@/client/features/keyboard/platform";

import { Seo } from "@/client/components/Seo";
import { headingProps } from "@/client/lib/headingProps";
import { seoForPath } from "@/client/lib/pageSeo";
import { blurActiveElementOnWeb } from "@/client/features/navigation/blurActiveElementOnWeb";
import { linkPressableStyle } from "@/client/features/navigation/linkPressableStyle";
import { CodeSnippet } from "@/client/showcase/CodeSnippet";
import {
  getComponentDetail,
  importSnippet,
  type ComponentVariant,
} from "@/client/showcase/details";
import { COMPONENT_PURPOSE } from "@/client/showcase/docs.generated";
import { DocLink } from "@/client/showcase/DocLink";
import {
  blockDetailRoute,
  blocksUsingComponent,
  componentDetailRoute,
  componentsInGalleryOrder,
  neighbours,
  SHOWCASE_ROUTES,
} from "@/client/showcase/filters";
import { DETAIL_COLUMN_MAX_WIDTH } from "@/client/showcase/layout";
import { Pager } from "@/client/showcase/Pager";
import { Playground } from "@/client/showcase/playground";
import { getPlayground } from "@/client/showcase/playgrounds";
import { hasSampleSet, renderPreview } from "@/client/showcase/previews";
import { COMPONENTS } from "@/client/showcase/registry";
import { Stage } from "@/client/showcase/Stage";
import { COMPONENT_USAGE } from "@/client/showcase/usage";

/** Group name for the fixtures kept for device checks; always shown last. */
const CHECKS_GROUP = "Checks";

/**
 * Variants under their group headings, in first-appearance order, with
 * ungrouped ones first and "Checks" last.
 */
export function groupVariants(variants: ComponentVariant[]): { group: string | null; variants: ComponentVariant[] }[] {
  const groups: { group: string | null; variants: ComponentVariant[] }[] = [];
  for (const variant of variants) {
    const name = variant.group ?? null;
    const existing = groups.find((entry) => entry.group === name);
    if (existing) existing.variants.push(variant);
    else groups.push({ group: name, variants: [variant] });
  }
  const rank = (group: string | null) => (group === null ? 0 : group === CHECKS_GROUP ? 2 : 1);
  return groups.sort((a, b) => rank(a.group) - rank(b.group));
}

export default function ComponentDetailScreen() {
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();

  const entry = COMPONENTS.find((component) => component.id === id);

  // An unknown id is reachable by hand-typing a URL on web, so it gets a real
  // state rather than a crash or a blank screen.
  if (!entry) {
    return (
      <>
        <Stack.Screen options={{ title: "Component" }} />
        <View style={styles.missing} testID="component-detail-missing">
          <EmptyState
            icon="search"
            title="No such component"
            description={
              id
                ? `"${id}" isn't in the component registry.`
                : "No component was requested."
            }
          />
          <Link href={SHOWCASE_ROUTES.components as never} asChild>
            <Pressable
              onPressIn={blurActiveElementOnWeb}
              accessibilityRole="link"
              testID="component-detail-back"
              style={linkPressableStyle(styles.cta)}
            >
              <SansSerifText semantic="label" style={styles.ctaText}>
                Back to components
              </SansSerifText>
            </Pressable>
          </Link>
        </View>
      </>
    );
  }

  const detail = getComponentDetail(entry.id);
  const playground = getPlayground(entry.id);
  const purpose = COMPONENT_PURPOSE[entry.id];
  const usage = detail?.usage ?? COMPONENT_USAGE[entry.id];
  // With no playground and no examples, the page's one live thing is the
  // preview. A component whose preview is a set of samples (Image's fits, the
  // players' variants) shows the set as its examples beside a playground.
  const preview = playground || detail ? null : renderPreview(entry.id);
  const samples = playground && !detail && hasSampleSet(entry.id) ? renderPreview(entry.id) : null;
  const usedIn = blocksUsingComponent(entry.id);
  const { previous, next } = neighbours(entry.id, componentsInGalleryOrder());

  return (
    <>
      <Stack.Screen options={{ title: entry.id }} />
      <Seo
        title={seoForPath(componentDetailRoute(entry.id)).title}
        description={
          detail?.summary ??
          purpose?.useFor ??
          `${entry.id} from @mrmeg/expo-ui: live preview, variants, and a copyable import.`
        }
      />
      <Screen
        edges={[]}
        padded={false}
        scroll
        scrollComponent={KeyboardAwareScrollView}
        testID="component-detail"
        contentContainerStyle={styles.scrollContent}
        scrollProps={{ showsVerticalScrollIndicator: false, keyboardShouldPersistTaps: "handled" }}
      >
        <View style={styles.column}>
          <View testID="component-detail-purpose">
            <SansSerifBoldText size="xl" style={styles.lede}>
              {purpose?.useFor ?? entry.id}
            </SansSerifBoldText>
            {detail?.summary ? (
              <SansSerifText size="base" style={styles.summary}>{detail.summary}</SansSerifText>
            ) : null}
            {purpose?.insteadOf ? (
              <SansSerifText size="base" style={styles.replaces}>
                <SansSerifText size="base" style={styles.replacesLabel}>Use it instead of: </SansSerifText>
                {purpose.insteadOf}
              </SansSerifText>
            ) : null}
          </View>

          {playground ? (
            <View style={styles.section}>
              <Playground spec={playground} name={entry.id} testID="component-detail-playground" />
            </View>
          ) : preview ? (
            <View style={styles.section}>
              <Stage testID="component-detail-preview">{preview}</Stage>
            </View>
          ) : null}

          {detail ? (
            <View style={styles.section} testID="component-detail-variants">
              <SansSerifBoldText size="lg" {...headingProps(2)} style={styles.heading}>Examples</SansSerifBoldText>
              {groupVariants(detail.variants).map(({ group, variants }) => (
                <View key={group ?? "examples"} style={styles.group}>
                  {group ? (
                    <SansSerifText size="sm" fontWeight="medium" style={styles.groupLabel}>{group}</SansSerifText>
                  ) : null}
                  <Stage layout="start" minHeight={0}>
                    <View style={styles.specimens}>
                      {variants.map((variant) => (
                        <View key={variant.label} style={styles.specimen}>
                          {variant.render()}
                          <SansSerifText size="xs" style={styles.specimenLabel}>
                            {variant.label}
                          </SansSerifText>
                        </View>
                      ))}
                    </View>
                  </Stage>
                </View>
              ))}
              {detail.variantsNote ? (
                <CaptionText selectable={false} style={styles.variantsNote}>
                  {detail.variantsNote}
                </CaptionText>
              ) : null}
            </View>
          ) : null}

          {samples ? (
            <View style={styles.section} testID="component-detail-samples">
              <SansSerifBoldText size="lg" {...headingProps(2)} style={styles.heading}>Examples</SansSerifBoldText>
              <Stage minHeight={0}>{samples}</Stage>
            </View>
          ) : null}

          <View style={styles.section}>
            <SansSerifBoldText size="lg" {...headingProps(2)} style={styles.heading}>In your app</SansSerifBoldText>
            <CodeSnippet
              label="Import"
              code={importSnippet(entry.id, entry.importPath)}
              testID="component-detail-import"
            />
            {usage ? (
              <View style={styles.snippetGap}>
                <CodeSnippet label="Usage" code={usage} testID="component-detail-usage" />
              </View>
            ) : null}
            <View style={styles.docLinks}>
              {purpose ? (
                <DocLink
                  label={`${entry.id} guide: rules and edge cases`}
                  path={purpose.doc}
                  testID="component-detail-doc"
                />
              ) : null}
              <DocLink
                label="Install the kit in your app"
                path="packages/ui/README.md#install"
                testID="component-detail-install"
              />
            </View>
          </View>

          {usedIn.length > 0 ? (
            <View style={styles.section} testID="component-detail-used-in">
              <SansSerifBoldText size="lg" {...headingProps(2)} style={styles.rowsHeading}>Used in</SansSerifBoldText>
              <ItemGroup style={styles.rows}>
                {usedIn.map((block) => (
                  <Item
                    key={block.id}
                    onPress={() => router.push(blockDetailRoute(block.id) as never)}
                    testID={`component-detail-block-${block.id}`}
                  >
                    <ItemContent>
                      <ItemTitle>{block.label}</ItemTitle>
                      <ItemDescription>{block.description}</ItemDescription>
                    </ItemContent>
                  </Item>
                ))}
              </ItemGroup>
            </View>
          ) : null}

          <Pager
            testID="component-detail-pager"
            previous={previous ? { label: previous.id, href: componentDetailRoute(previous.id) } : undefined}
            next={next ? { label: next.id, href: componentDetailRoute(next.id) } : undefined}
          />
        </View>
      </Screen>
    </>
  );
}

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
    missing: {
      flex: 1,
      justifyContent: "center",
      gap: spacing.lg,
      padding: spacing.screenPadding,
      backgroundColor: theme.colors.background,
    },

    lede: {
      color: theme.colors.foreground,
    },
    summary: {
      color: theme.colors.textDim,
      marginTop: spacing.xs,
    },
    replaces: {
      color: theme.colors.textDim,
      marginTop: spacing.xs,
    },
    replacesLabel: {
      color: theme.colors.mutedForeground,
    },

    // More space above a heading than below it.
    section: {
      marginTop: spacing.xl,
    },
    heading: {
      color: theme.colors.foreground,
      marginBottom: spacing.smd,
    },

    // A list's rows carry the screen inset themselves, so the group runs to
    // the column's edges and its text lines up with everything above it.
    rowsHeading: {
      color: theme.colors.foreground,
      marginBottom: spacing.xs,
    },
    rows: {
      marginHorizontal: -spacing.screenPadding,
    },

    group: {
      marginBottom: spacing.md,
    },
    groupLabel: {
      color: theme.colors.mutedForeground,
      marginBottom: spacing.xs,
    },
    // Named variants side by side on one stage. They wrap, and each keeps to
    // the stage's width, so a variant that is itself a row wraps inside its
    // own cell instead of running off the screen.
    specimens: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "flex-end",
      columnGap: spacing.lg,
      rowGap: spacing.lg,
    },
    specimen: {
      maxWidth: "100%",
      gap: spacing.sm,
    },
    specimenLabel: {
      color: theme.colors.mutedForeground,
    },
    variantsNote: {
      color: theme.colors.mutedForeground,
    },

    snippetGap: {
      marginTop: spacing.md,
    },
    docLinks: {
      alignItems: "flex-start",
      marginTop: spacing.sm,
    },

    cta: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: spacing.xs,
      marginTop: spacing.xl,
      paddingVertical: spacing.sm + 4,
      borderRadius: spacing.radiusMd,
      backgroundColor: theme.colors.primary,
    },
    ctaText: {
      color: theme.colors.primaryForeground,
    },
  });

const themedStyles = createThemedStyles(createStyles);
