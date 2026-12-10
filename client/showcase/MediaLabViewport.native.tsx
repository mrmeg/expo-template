import React, { useCallback, useMemo } from "react";
import { StyleSheet, View, type ListRenderItemInfo, type ViewStyle } from "react-native";
import { Screen } from "@mrmeg/expo-ui/components/Screen";
import { useWindowInsets } from "@mrmeg/expo-ui/hooks";
import { useScreenChrome, useScreenScrollHandler } from "@mrmeg/expo-ui/state";
import { NativeHeaderFlatList } from "@/client/lib/navigation/nativeHeaderScroll";
import type { MediaLabViewportProps } from "./MediaLabViewport";

// Keep the controls mounted. Loading a distant section creates hundreds of native
// views, even when it is entirely below the controls on a small phone.
export function MediaLabViewport({ controls, sections, contentStyle, stageStyle }: MediaLabViewportProps) {
  const { headerInset } = useScreenChrome();
  // The list owns the scroll, so the home-indicator inset goes on its content
  // and sections scroll under the indicator; on the frame it would cut the
  // list off above it.
  const insets = useWindowInsets();
  const own = StyleSheet.flatten(contentStyle) as ViewStyle | undefined;
  const ownBottom = own?.paddingBottom ?? own?.paddingVertical ?? own?.padding;
  const paddingBottom = (typeof ownBottom === "number" ? ownBottom : 0) + insets.bottom;
  const handleScroll = useScreenScrollHandler();
  const data = useMemo(() => [controls, ...sections], [controls, sections]);
  const keyExtractor = useCallback((item: React.ReactElement) => String(item.key ?? "playground"), []);
  const renderItem = useCallback(
    ({ item, index }: ListRenderItemInfo<React.ReactElement>) =>
      index === 0 ? item : <View style={stageStyle}>{item}</View>,
    [stageStyle],
  );

  return (
    <Screen edges={[]} padded={false} headerInset="none" testID="media-lab-screen">
      <NativeHeaderFlatList
        testID="media-lab-list"
        data={data}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        contentContainerStyle={[
          contentStyle,
          headerInset > 0 ? { paddingTop: headerInset } : null,
          { paddingBottom },
        ]}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        initialNumToRender={1}
        maxToRenderPerBatch={1}
        windowSize={2}
      />
    </Screen>
  );
}
