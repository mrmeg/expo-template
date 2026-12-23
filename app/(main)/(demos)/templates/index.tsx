/**
 * Templates gallery: the complete-screens scale of the showcase.
 *
 * An intro line, category chips with counts, and one plain row per template:
 * its name, what it is, and its registry id (the folder to copy). Rows, not
 * cards: a template has no thumbnail to show, and mounting every complete
 * screen live would cost more than the screens it advertises, so the live
 * screen is one tap away. Every row navigates by the entry's own `route`,
 * never a path built from the id.
 */

import React, { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { EmptyState } from "@mrmeg/expo-ui/components/EmptyState";
import { Icon } from "@mrmeg/expo-ui/components/Icon";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@mrmeg/expo-ui/components/Item";
import { MonoText, SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
import { spacing } from "@mrmeg/expo-ui/constants";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import type { Theme } from "@mrmeg/expo-ui/constants";
import { Screen } from "@mrmeg/expo-ui/components/Screen";
import { NativeHeaderScrollView } from "@/client/lib/navigation/nativeHeaderScroll";

import { blurActiveElementOnWeb } from "@/client/features/navigation/blurActiveElementOnWeb";
import { PageHeading } from "@/client/features/navigation/PageHeading";
import { GalleryChips, buildCategoryChips } from "@/client/showcase/GalleryChips";
import {
  ALL_CATEGORIES,
  TEMPLATE_CATEGORIES,
  TEMPLATE_CATEGORY_LABELS,
  countByCategory,
  filterTemplates,
  type CategoryFilter,
} from "@/client/showcase/filters";
import { SCREEN_TEMPLATES } from "@/client/showcase/registry";
import type { ScreenTemplateCategory } from "@/client/templates/types";
import { routeMetadata } from "@/client/lib/pageSeo";

export const generateMetadata = routeMetadata;

export default function TemplatesGalleryScreen() {
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  const router = useRouter();
  const [category, setCategory] =
    useState<CategoryFilter<ScreenTemplateCategory>>(ALL_CATEGORIES);

  const counts = useMemo(
    () => countByCategory(SCREEN_TEMPLATES, TEMPLATE_CATEGORIES),
    [],
  );
  const chips = useMemo(
    () =>
      buildCategoryChips(
        TEMPLATE_CATEGORIES,
        TEMPLATE_CATEGORY_LABELS,
        counts,
        "All",
        SCREEN_TEMPLATES.length,
      ),
    [counts],
  );
  const templates = useMemo(() => filterTemplates(category), [category]);

  // Rows are `Item`s, which press rather than link: navigate by route.
  const openRoute = (route: string) => {
    blurActiveElementOnWeb();
    router.push(route as never);
  };

  return (
    <>
      {/* No horizontal padding: the rows carry the screen's 16 pt inset, so
          the intro and the chips pad themselves. */}
      <Screen
        edges={[]}
        padded={false}
        scroll
        scrollComponent={NativeHeaderScrollView}
        testID="templates-gallery"
        contentContainerStyle={styles.scrollContent}
        scrollProps={{ showsVerticalScrollIndicator: false }}
      >
        <View style={styles.gutter}>
          <PageHeading screen="(demos)/templates/index" title="Screen templates" style={styles.pageHeading} />
          <SansSerifText size="base" style={styles.intro}>
            {SCREEN_TEMPLATES.length} finished screens with routing, state, and
            theming wired. Copy a folder from{" "}
            <MonoText size="sm" style={styles.mono}>
              client/templates/&lt;id&gt;/
            </MonoText>
            , run <MonoText size="sm" style={styles.mono}>bun run gen:templates</MonoText>
            , and it&apos;s registered.
          </SansSerifText>
        </View>

        <View style={[styles.gutter, styles.chipRow]}>
          <GalleryChips
            chips={chips}
            selected={category}
            onSelect={setCategory}
            label="Filter templates by category"
            testID="templates-chips"
          />
        </View>

        {templates.length === 0 ? (
          <View style={styles.gutter}>
            <EmptyState
              icon="panels-top-left"
              title="No templates here yet"
              description={`Nothing is filed under ${TEMPLATE_CATEGORY_LABELS[category as ScreenTemplateCategory]}.`}
            />
          </View>
        ) : (
          <ItemGroup testID="templates-rows">
            {templates.map((entry) => (
              <Item
                key={entry.id}
                onPress={() => openRoute(entry.route)}
                testID={`template-card-${entry.id}`}
              >
                <ItemContent>
                  <ItemTitle>{entry.label}</ItemTitle>
                  {entry.description ? (
                    <ItemDescription>{entry.description}</ItemDescription>
                  ) : null}
                  <MonoText size="xs" style={styles.id}>{entry.id}</MonoText>
                </ItemContent>
                <ItemActions>
                  <Icon name="chevron-right" size={18} color="mutedForeground" />
                </ItemActions>
              </Item>
            ))}
          </ItemGroup>
        )}
      </Screen>
    </>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // A list of rows, so the reading width, centred on a wide window.
    scrollContent: {
      width: "100%",
      maxWidth: 640,
      alignSelf: "center",
      paddingTop: spacing.md,
      paddingBottom: spacing.xxl,
    },
    gutter: {
      paddingHorizontal: spacing.screenPadding,
    },
    pageHeading: {
      marginBottom: spacing.xs,
    },
    intro: {
      color: theme.colors.mutedForeground,
    },
    mono: {
      color: theme.colors.textDim,
    },
    chipRow: {
      marginTop: spacing.md,
      marginBottom: spacing.sm,
    },
    id: {
      color: theme.colors.mutedForeground,
      marginTop: spacing.xxs,
    },
  });

const themedStyles = createThemedStyles(createStyles);
