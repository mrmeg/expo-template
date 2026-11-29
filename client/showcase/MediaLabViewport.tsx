import React from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { Screen } from "@mrmeg/expo-ui/components/Screen";

export interface MediaLabViewportProps {
  controls: React.ReactElement;
  sections: React.ReactElement[];
  contentStyle: StyleProp<ViewStyle>;
  stageStyle: StyleProp<ViewStyle>;
}

export function MediaLabViewport({ controls, sections, contentStyle, stageStyle }: MediaLabViewportProps) {
  return (
    <Screen edges={["bottom"]} scroll padded={false} contentContainerStyle={contentStyle}>
      {controls}
      <View style={stageStyle} testID="media-lab-stage">{sections}</View>
    </Screen>
  );
}
