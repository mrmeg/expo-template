import React, { useCallback, useMemo } from "react";
import { FlatList, View, type ListRenderItemInfo } from "react-native";
import { Screen } from "@mrmeg/expo-ui/components/Screen";
import type { MediaLabViewportProps } from "./MediaLabViewport";

// Keep the controls mounted. Loading a distant section creates hundreds of native
// views, even when it is entirely below the controls on a small phone.
export function MediaLabViewport({ controls, sections, contentStyle, stageStyle }: MediaLabViewportProps) {
  const data = useMemo(() => [controls, ...sections], [controls, sections]);
  const keyExtractor = useCallback((item: React.ReactElement) => String(item.key ?? "playground"), []);
  const renderItem = useCallback(
    ({ item, index }: ListRenderItemInfo<React.ReactElement>) =>
      index === 0 ? item : <View style={stageStyle}>{item}</View>,
    [stageStyle],
  );

  return (
    <Screen edges={["bottom"]} padded={false}>
      <FlatList
        data={data}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        contentContainerStyle={contentStyle}
        initialNumToRender={1}
        maxToRenderPerBatch={1}
        windowSize={2}
      />
    </Screen>
  );
}
