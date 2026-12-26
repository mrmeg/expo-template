import React, { useState, useCallback } from "react";
import { Pressable, StyleSheet } from "react-native";
import { spacing } from "@mrmeg/expo-ui/constants";
import { Badge } from "@mrmeg/expo-ui/components/Badge";
import { Card } from "@mrmeg/expo-ui/components/Card";
import { SansSerifText } from "@mrmeg/expo-ui/components/StyledText";
import { Item, ItemMedia, ItemContent, ItemTitle, ItemDescription, ItemActions } from "@mrmeg/expo-ui/components/Item";
import { notify } from "@mrmeg/expo-ui/state";
import {
  SearchResultsScreen,
  type SearchFilter,
  type SearchSortOption,
} from "./Screen";

interface SearchItem {
  id: string;
  title: string;
  description: string;
  type: "article" | "product";
  tag: string;
}

const ALL_ITEMS: SearchItem[] = [
  { id: "1", title: "Getting started with React Native", description: "A beginner-friendly guide covering setup, components, and navigation.", type: "article", tag: "Guide" },
  { id: "2", title: "Wireless earbuds Pro", description: "Noise-cancelling earbuds with 8-hour battery life.", type: "product", tag: "$129.99" },
  { id: "3", title: "State management patterns", description: "Comparing Zustand, Redux, and Jotai for React Native apps.", type: "article", tag: "Tutorial" },
  { id: "4", title: "Ergonomic keyboard", description: "Split mechanical keyboard with programmable keys.", type: "product", tag: "$179.99" },
  { id: "5", title: "Building accessible apps", description: "Best practices for screen readers, color contrast, and touch targets.", type: "article", tag: "Guide" },
  { id: "6", title: "USB-C monitor stand", description: "Aluminum stand with built-in hub and 100W charging.", type: "product", tag: "$89.99" },
  { id: "7", title: "Expo Router deep dive", description: "File-based routing, layouts, and typed routes explained.", type: "article", tag: "Tutorial" },
  { id: "8", title: "Minimalist desk mat", description: "Felt desk mat in charcoal gray, 900 x 400 mm.", type: "product", tag: "$34.99" },
  { id: "9", title: "Animation performance tips", description: "How to keep animations smooth with React Native Animated.", type: "article", tag: "Guide" },
  { id: "10", title: "Portable charger 20K", description: "Compact power bank with dual USB-C ports.", type: "product", tag: "$49.99" },
];

const INITIAL_FILTERS: SearchFilter[] = [
  { key: "all", label: "All", active: true },
  { key: "article", label: "Articles", active: false },
  { key: "product", label: "Products", active: false },
];

const SORT_OPTIONS: SearchSortOption[] = [
  { key: "relevance", label: "Relevance" },
  { key: "title", label: "Title, A to Z" },
];

const styles = StyleSheet.create({
  row: {
    paddingHorizontal: spacing.screenPadding,
  },
  // The press target fills the grid cell, so tiles in a row keep one height.
  tilePressable: {
    flex: 1,
  },
  tile: {
    flex: 1,
    padding: spacing.cardPadding,
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
});

const openItem = (item: SearchItem) => notify.info(`You pressed ${item.title}`);

export default function ScreenSearchDemo() {
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [sort, setSort] = useState("relevance");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");

  const activeFilterKey = filters.find((f) => f.active)?.key ?? "all";

  const filteredItems = ALL_ITEMS.filter((item) => {
    const matchesQuery =
      !query ||
      item.title.toLowerCase().includes(query.toLowerCase()) ||
      item.description.toLowerCase().includes(query.toLowerCase());
    const matchesFilter =
      activeFilterKey === "all" || item.type === activeFilterKey;
    return matchesQuery && matchesFilter;
  });
  const sortedItems =
    sort === "title"
      ? [...filteredItems].sort((a, b) => a.title.localeCompare(b.title))
      : filteredItems;

  const handleSearch = useCallback((text: string) => {
    setQuery(text);
  }, []);

  const handleFilterPress = useCallback((pressed: SearchFilter) => {
    setFilters((prev) =>
      prev.map((f) => ({ ...f, active: f.key === pressed.key }))
    );
  }, []);

  const renderItem = (item: SearchItem) => (
    <Item style={styles.row} separator onPress={() => openItem(item)}>
      <ItemMedia icon={item.type === "article" ? "file-text" : "package"} iconColor="foreground" />
      <ItemContent>
        <ItemTitle>{item.title}</ItemTitle>
        <ItemDescription numberOfLines={2}>{item.description}</ItemDescription>
      </ItemContent>
      <ItemActions>
        <Badge variant={item.type === "article" ? "secondary" : "outline"}>
          {item.tag}
        </Badge>
      </ItemActions>
    </Item>
  );

  const renderGridItem = (item: SearchItem) => (
    <Pressable style={styles.tilePressable} onPress={() => openItem(item)} accessibilityRole="button">
      <Card style={styles.tile}>
        <SansSerifText size="base" fontWeight="semibold">{item.title}</SansSerifText>
        <Badge variant={item.type === "article" ? "secondary" : "outline"}>{item.tag}</Badge>
      </Card>
    </Pressable>
  );

  return (
    <SearchResultsScreen
      data={sortedItems}
      renderItem={renderItem}
      renderGridItem={renderGridItem}
      keyExtractor={(item) => item.id}
      searchPlaceholder="Search articles and products"
      onSearch={handleSearch}
      filters={filters}
      onFilterPress={handleFilterPress}
      sortOptions={SORT_OPTIONS}
      selectedSort={sort}
      onSortChange={setSort}
      viewMode={viewMode}
      onViewModeChange={setViewMode}
      resultCount={filteredItems.length}
      resultLabel="results"
      emptyIcon="search"
      emptyTitle="No results found"
      emptyDescription="Try a different search term or adjust your filters."
      emptySuggestions={["React Native", "Keyboard", "Charger"]}
    />
  );
}
