/**
 * A block's own page: the block live, the code that puts it in a screen, and
 * the components it is built from.
 *
 * The gallery shows every block at a glance; this is where one is taken. The
 * summary and the "Use it" example are the block's own README
 * (`docs.generated.ts`), so the page cannot say something the folder does not.
 * A block is open code that is copied into an app, so the folder path is here
 * to copy too.
 */

import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Link, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { EmptyState } from "@mrmeg/expo-ui/components/EmptyState";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@mrmeg/expo-ui/components/Item";
import { SansSerifBoldText, SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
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
import { renderBlockStage } from "@/client/showcase/blockStages";
import { CodeSnippet } from "@/client/showcase/CodeSnippet";
import { DocLink } from "@/client/showcase/DocLink";
import { BLOCK_USAGE, COMPONENT_PURPOSE } from "@/client/showcase/docs.generated";
import {
  blockDetailRoute,
  componentDetailRoute,
  neighbours,
  SHOWCASE_ROUTES,
} from "@/client/showcase/filters";
import { DETAIL_COLUMN_MAX_WIDTH } from "@/client/showcase/layout";
import { Pager } from "@/client/showcase/Pager";
import { BLOCKS, COMPONENTS } from "@/client/showcase/registry";
import { Stage } from "@/client/showcase/Stage";

export default function BlockDetailScreen() {
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();

  const entry = BLOCKS.find((block) => block.id === id);

  // An unknown id is reachable by hand-typing a URL on web, so it gets a real
  // state rather than a crash or a blank screen.
  if (!entry) {
    return (
      <>
        <Stack.Screen options={{ title: "Block" }} />
        <View style={styles.missing} testID="block-detail-missing">
          <EmptyState
            icon="search"
            title="No such block"
            description={id ? `"${id}" isn't in the block registry.` : "No block was requested."}
          />
          <Link href={SHOWCASE_ROUTES.blocks as never} asChild>
            <Pressable
              onPressIn={blurActiveElementOnWeb}
              accessibilityRole="link"
              testID="block-detail-back"
              style={linkPressableStyle(styles.cta)}
            >
              <SansSerifText semantic="label" style={styles.ctaText}>
                Back to blocks
              </SansSerifText>
            </Pressable>
          </Link>
        </View>
      </>
    );
  }

  const usage = BLOCK_USAGE[entry.id];
  const stage = renderBlockStage(entry.id);
  const { previous, next } = neighbours(entry.id, BLOCKS);

  return (
    <>
      <Stack.Screen options={{ title: entry.label }} />
      <Seo title={seoForPath(blockDetailRoute(entry.id)).title} description={usage?.summary ?? entry.description} />
      <Screen
        edges={[]}
        padded={false}
        scroll
        scrollComponent={KeyboardAwareScrollView}
        testID="block-detail"
        contentContainerStyle={styles.scrollContent}
        scrollProps={{ showsVerticalScrollIndicator: false, keyboardShouldPersistTaps: "handled" }}
      >
        <View style={styles.column}>
          <View testID="block-detail-purpose">
            <SansSerifBoldText size="xl" style={styles.lede}>{entry.description}</SansSerifBoldText>
            {usage ? <SansSerifText size="base" style={styles.summary}>{usage.summary}</SansSerifText> : null}
          </View>

          {stage ? (
            <View style={styles.section}>
              <Stage layout="bleed" minHeight={0} testID="block-detail-stage">
                {stage}
              </Stage>
            </View>
          ) : null}

          <View style={styles.section}>
            <SansSerifBoldText size="lg" {...headingProps(2)} style={styles.heading}>In your app</SansSerifBoldText>
            {usage ? <CodeSnippet label="Usage" code={usage.code} testID="block-detail-usage" /> : null}
            <View style={usage ? styles.snippetGap : undefined}>
              <CodeSnippet
                label="Folder to copy"
                code={`client/blocks/${entry.id}/`}
                testID="block-detail-folder"
              />
            </View>
            <View style={styles.docLinks}>
              <DocLink label="See the code" path={`client/blocks/${entry.id}`} testID="block-detail-code" />
            </View>
          </View>

          <View style={styles.section} testID="block-detail-recipe">
            <SansSerifBoldText size="lg" {...headingProps(2)} style={styles.rowsHeading}>Built from</SansSerifBoldText>
            <ItemGroup style={styles.rows}>
              {entry.recipe.map((componentId) => {
                const known = COMPONENTS.some((component) => component.id === componentId);
                return (
                  <Item
                    key={componentId}
                    onPress={known ? () => router.push(componentDetailRoute(componentId) as never) : undefined}
                    testID={`block-detail-component-${componentId}`}
                  >
                    <ItemContent>
                      <ItemTitle>{componentId}</ItemTitle>
                      {COMPONENT_PURPOSE[componentId] ? (
                        <ItemDescription>{COMPONENT_PURPOSE[componentId].useFor}</ItemDescription>
                      ) : null}
                    </ItemContent>
                  </Item>
                );
              })}
            </ItemGroup>
          </View>

          <Pager
            testID="block-detail-pager"
            previous={previous ? { label: previous.label, href: blockDetailRoute(previous.id) } : undefined}
            next={next ? { label: next.label, href: blockDetailRoute(next.id) } : undefined}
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

    // More space above a heading than below it.
    section: {
      marginTop: spacing.xl,
    },
    heading: {
      color: theme.colors.foreground,
      marginBottom: spacing.smd,
    },
    docLinks: {
      alignItems: "flex-start",
      marginTop: spacing.sm,
    },
    snippetGap: {
      marginTop: spacing.md,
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
