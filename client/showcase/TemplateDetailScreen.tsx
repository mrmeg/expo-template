/**
 * A screen template's own page: what it is, a button to the live screen, and
 * how to get its code.
 *
 * The live screen is a route of its own (`entry.route`) and shows only the
 * template, as an app would, so this is where the folder, the usage example
 * (from the template's README, through `docs.generated.ts`) and the commands
 * are. No live stage: a complete screen inside another page's scroll is not
 * how it is seen.
 */

import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Link, Stack, useLocalSearchParams, useRouter } from "expo-router";
import { Button } from "@mrmeg/expo-ui/components/Button";
import { EmptyState } from "@mrmeg/expo-ui/components/EmptyState";
import { MonoText, SansSerifBoldText, SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
import { spacing } from "@mrmeg/expo-ui/constants";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import type { Theme } from "@mrmeg/expo-ui/constants";
import { Screen } from "@mrmeg/expo-ui/components/Screen";
import { NativeHeaderScrollView } from "@/client/lib/navigation/nativeHeaderScroll";

import { Seo } from "@/client/components/Seo";
import { headingProps } from "@/client/lib/headingProps";
import { seoForPath } from "@/client/lib/pageSeo";
import { blurActiveElementOnWeb } from "@/client/features/navigation/blurActiveElementOnWeb";
import { linkPressableStyle } from "@/client/features/navigation/linkPressableStyle";
import { CodeSnippet } from "@/client/showcase/CodeSnippet";
import { DocLink } from "@/client/showcase/DocLink";
import { TEMPLATE_USAGE } from "@/client/showcase/docs.generated";
import { neighbours, SHOWCASE_ROUTES, templateDetailRoute } from "@/client/showcase/filters";
import { DETAIL_COLUMN_MAX_WIDTH } from "@/client/showcase/layout";
import { Pager } from "@/client/showcase/Pager";
import { SCREEN_TEMPLATES } from "@/client/showcase/registry";

export default function TemplateDetailScreen() {
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();

  const entry = SCREEN_TEMPLATES.find((template) => template.id === id);

  // An unknown id is reachable by hand-typing a URL on web, so it gets a real
  // state rather than a crash or a blank screen.
  if (!entry) {
    return (
      <>
        <Stack.Screen options={{ title: "Screen template" }} />
        <View style={styles.missing} testID="template-detail-missing">
          <EmptyState
            icon="search"
            title="No such template"
            description={id ? `"${id}" isn't in the template registry.` : "No template was requested."}
          />
          <Link href={SHOWCASE_ROUTES.templates as never} asChild>
            <Pressable
              onPressIn={blurActiveElementOnWeb}
              accessibilityRole="link"
              testID="template-detail-back"
              style={linkPressableStyle(styles.cta)}
            >
              <SansSerifText semantic="label" style={styles.ctaText}>
                Back to screen templates
              </SansSerifText>
            </Pressable>
          </Link>
        </View>
      </>
    );
  }

  const usage = TEMPLATE_USAGE[entry.id];
  const seo = seoForPath(templateDetailRoute(entry.id));
  const { previous, next } = neighbours(entry.id, SCREEN_TEMPLATES);

  const openLive = () => {
    blurActiveElementOnWeb();
    router.push(entry.route as never);
  };

  return (
    <>
      <Stack.Screen options={{ title: entry.label }} />
      <Seo title={seo.title} description={seo.description} />
      <Screen
        edges={[]}
        padded={false}
        scroll
        scrollComponent={NativeHeaderScrollView}
        testID="template-detail"
        contentContainerStyle={styles.scrollContent}
        scrollProps={{ showsVerticalScrollIndicator: false }}
      >
        <View style={styles.column}>
          <SansSerifBoldText size="xl" style={styles.lede}>{entry.description}</SansSerifBoldText>
          <Button text="Open the screen" onPress={openLive} testID="template-detail-open" style={styles.open} />

          <View style={styles.section}>
            <SansSerifBoldText size="lg" {...headingProps(2)} style={styles.heading}>In your app</SansSerifBoldText>
            <CodeSnippet
              label="Folder to copy"
              code={`client/templates/${entry.id}/`}
              testID="template-detail-folder"
            />
            <SansSerifText size="sm" style={styles.note}>
              <MonoText size="sm" style={styles.mono}>Screen.tsx</MonoText> is the screen.{" "}
              <MonoText size="sm" style={styles.mono}>demo.tsx</MonoText> fills it with sample data, and shows what to
              pass it.
            </SansSerifText>
            {usage ? (
              <View style={styles.snippetGap}>
                <CodeSnippet label="Usage" code={usage} testID="template-detail-usage" />
              </View>
            ) : null}
            <View style={styles.docLinks}>
              <DocLink label="See the code" path={`client/templates/${entry.id}`} testID="template-detail-code" />
            </View>
          </View>

          <View style={styles.section}>
            <SansSerifBoldText size="lg" {...headingProps(2)} style={styles.heading}>Commands</SansSerifBoldText>
            <CodeSnippet
              label="New project, only this template"
              code={`bun run init --templates ${entry.id}`}
              testID="template-detail-init"
            />
            <SansSerifText size="sm" style={styles.note}>
              For a fresh clone of the repo. It removes the other templates, except any the app itself uses.
            </SansSerifText>
            <View style={styles.snippetGap}>
              <CodeSnippet
                label="Blank screen, same files"
                code="bun run generate screen MyScreen"
                testID="template-detail-generate"
              />
            </View>
            <View style={styles.snippetGap}>
              <CodeSnippet
                label="After adding or removing a folder"
                code="bun run gen"
                testID="template-detail-gen"
              />
            </View>
          </View>

          <Pager
            testID="template-detail-pager"
            previous={previous ? { label: previous.label, href: templateDetailRoute(previous.id) } : undefined}
            next={next ? { label: next.label, href: templateDetailRoute(next.id) } : undefined}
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
    open: {
      marginTop: spacing.md,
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
    note: {
      color: theme.colors.mutedForeground,
      marginTop: spacing.sm,
    },
    mono: {
      color: theme.colors.textDim,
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
