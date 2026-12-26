import React from "react";
import { notify } from "@mrmeg/expo-ui/state";
import { WelcomeScreen } from "./Screen";

export default function ScreenWelcomeDemo() {
  return (
    <WelcomeScreen
      title="Welcome"
      subtitle="Sign in or create an account to continue."
      primaryAction={{
        label: "Create an account",
        onPress: () => notify.info("You pressed Create an account"),
      }}
      secondaryAction={{
        label: "I already have an account",
        onPress: () => notify.info("You pressed I already have an account"),
      }}
      // Text-only: pass each provider's own logo as `mark` when you have it.
      socialProviders={[
        { label: "Continue with Google", onPress: () => notify.info("You pressed Continue with Google") },
        { label: "Continue with GitHub", onPress: () => notify.info("You pressed Continue with GitHub") },
      ]}
      footerText="By continuing, you agree to our terms of service and privacy policy."
    />
  );
}
