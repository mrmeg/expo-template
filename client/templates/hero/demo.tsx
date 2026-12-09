import React from "react";
import { Alert, Platform, StyleSheet, View } from "react-native";
import { EyebrowText } from "@mrmeg/expo-ui/components/StyledText";
import { spacing } from "@mrmeg/expo-ui/constants";
import { Screen } from "@mrmeg/expo-ui/components/Screen";
import { NativeHeaderScrollView } from "@/client/lib/navigation/nativeHeaderScroll";
import { HeroScreen } from "./Screen";

function showAlert(msg: string) {
  if (Platform.OS === "web") {
    window.alert(msg);
  } else {
    Alert.alert(msg);
  }
}

export default function ScreenHeroDemo() {
  return (
    <Screen
      edges={[]}
      padded={false}
      scroll
      scrollComponent={NativeHeaderScrollView}
      style={styles.container}
      scrollProps={{ showsVerticalScrollIndicator: false }}
    >
      <View style={styles.label}>
        <EyebrowText>Centered</EyebrowText>
      </View>
      <View style={styles.centeredWrapper}>
        <HeroScreen
          layout="centered"
          title="A starting point for your app"
          description="Sign-in, billing and media uploads are wired up, and a library of components covers the rest of the screens."
          primaryAction={{ label: "Get started", onPress: () => showAlert("Get started") }}
          secondaryAction={{ label: "Read the docs", onPress: () => showAlert("Read the docs") }}
          style={styles.centeredScreen}
        />
      </View>

      <View style={styles.label}>
        <EyebrowText>Full-bleed</EyebrowText>
      </View>
      <View style={styles.fullBleedWrapper}>
        <HeroScreen
          layout="fullBleed"
          title="Hero with an image"
          description="The image fills the screen behind a flat scrim, so the text stays readable. Pass your own image."
          image={require("@/assets/images/splash-icon.png")}
          primaryAction={{ label: "Get started", onPress: () => showAlert("Get started") }}
          secondaryAction={{ label: "Read the docs", onPress: () => showAlert("Read the docs") }}
          style={styles.fullBleedScreen}
        />
      </View>
    </Screen>
  );
}

const HERO_PREVIEW_HEIGHT = 420;

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  label: {
    paddingHorizontal: spacing.screenPadding,
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
  },
  centeredWrapper: {
    height: HERO_PREVIEW_HEIGHT,
  },
  centeredScreen: {
    flex: 1,
  },
  fullBleedWrapper: {
    height: HERO_PREVIEW_HEIGHT,
    marginBottom: spacing.sectionSpacing,
  },
  fullBleedScreen: {
    flex: 1,
  },
});
