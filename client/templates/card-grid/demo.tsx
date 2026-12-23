import React, { useState, useCallback } from "react";
import { View, StyleSheet } from "react-native";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { spacing } from "@mrmeg/expo-ui/constants";
import { SansSerifText, SansSerifBoldText } from "@mrmeg/expo-ui/components/StyledText";
import { Icon } from "@mrmeg/expo-ui/components/Icon";
import { Card } from "@mrmeg/expo-ui/components/Card";
import { createThemedStyles } from "@mrmeg/expo-ui/lib";
import { notify } from "@mrmeg/expo-ui/state";
import { CardGridScreen, type CardGridCategory } from "./Screen";
import type { Theme } from "@mrmeg/expo-ui/constants";

interface Product {
  id: string;
  title: string;
  price: string;
  category: string;
}

const ALL_PRODUCTS: Product[] = [
  { id: "1", title: "Wireless headphones", price: "$79.99", category: "electronics" },
  { id: "2", title: "Cotton T-shirt", price: "$24.99", category: "clothing" },
  { id: "3", title: "Ceramic vase", price: "$34.99", category: "home" },
  { id: "4", title: "Bluetooth speaker", price: "$49.99", category: "electronics" },
  { id: "5", title: "Linen pants", price: "$59.99", category: "clothing" },
  { id: "6", title: "Desk lamp", price: "$42.99", category: "home" },
  { id: "7", title: "USB-C hub", price: "$29.99", category: "electronics" },
  { id: "8", title: "Wool sweater", price: "$89.99", category: "clothing" },
];

const CATEGORIES: CardGridCategory[] = [
  { key: "all", label: "All" },
  { key: "electronics", label: "Electronics" },
  { key: "clothing", label: "Clothing" },
  { key: "home", label: "Home" },
];

export default function ScreenCardGridDemo() {
  const { theme } = useTheme();
  const styles = themedStyles(theme);
  const [selectedCategory, setSelectedCategory] = useState("all");

  const filteredProducts =
    selectedCategory === "all"
      ? ALL_PRODUCTS
      : ALL_PRODUCTS.filter((p) => p.category === selectedCategory);

  const handleCategoryChange = useCallback((key: string) => {
    setSelectedCategory(key);
  }, []);

  const renderCard = (item: Product) => (
    <Card style={styles.card}>
      <View style={styles.cardImage}>
        <Icon name="package" size={28} color={theme.colors.mutedForeground} />
      </View>
      <View style={styles.cardBody}>
        <SansSerifText size="base" style={styles.cardTitle} numberOfLines={2}>
          {item.title}
        </SansSerifText>
        <SansSerifBoldText size="body" style={styles.cardPrice}>
          {item.price}
        </SansSerifBoldText>
      </View>
    </Card>
  );

  return (
    <CardGridScreen
      data={filteredProducts}
      renderCard={renderCard}
      keyExtractor={(item) => item.id}
      onCardPress={(item) => notify.info(`You pressed ${item.title}`)}
      cardAccessibilityLabel={(item) => `${item.title}, ${item.price}`}
      categories={CATEGORIES}
      selectedCategory={selectedCategory}
      onCategoryChange={handleCategoryChange}
      columns={2}
      emptyIcon="package"
      emptyTitle="No products"
      emptyDescription="No products found in this category."
    />
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // Clips the image placeholder to Card's rounded corners.
    card: {
      overflow: "hidden",
    },
    // Sized from the tile width, so the image scales with the column instead
    // of sitting at a fixed height.
    cardImage: {
      aspectRatio: 4 / 3,
      backgroundColor: theme.colors.muted,
      alignItems: "center",
      justifyContent: "center",
    },
    cardBody: {
      padding: spacing.sm,
      gap: spacing.xxs,
    },
    cardTitle: {
      color: theme.colors.foreground,
    },
    cardPrice: {
      color: theme.colors.foreground,
    },
  });

const themedStyles = createThemedStyles(createStyles);
