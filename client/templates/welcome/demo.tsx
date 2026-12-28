import React from "react";
import { notify } from "@mrmeg/expo-ui/state";
import { LanesToday } from "@/client/showcase/samplePool";
import { WelcomeScreen } from "./Screen";

export default function ScreenWelcomeDemo() {
  return (
    <WelcomeScreen
      // Put a real piece of your own product here.
      visual={<LanesToday />}
      title="Swim at Harbour Baths"
      subtitle="See which lanes are free, and book one before you leave home."
      primaryAction={{
        label: "Create an account",
        onPress: () => notify.info("You pressed Create an account"),
      }}
      secondaryAction={{
        label: "I already have an account",
        onPress: () => notify.info("You pressed I already have an account"),
      }}
    />
  );
}
