import React from "react";
import { Alert, Platform } from "react-native";
import { WelcomeScreen } from "./Screen";

function showAlert(msg: string) {
  if (Platform.OS === "web") {
    window.alert(msg);
  } else {
    Alert.alert(msg);
  }
}

export default function ScreenWelcomeDemo() {
  return (
    <WelcomeScreen
      title="Welcome"
      subtitle="Sign in or create an account to continue."
      primaryAction={{
        label: "Create an account",
        onPress: () => showAlert("Sign up"),
      }}
      secondaryAction={{
        label: "I already have an account",
        onPress: () => showAlert("Sign in"),
      }}
      // Text-only: pass each provider's own logo as `mark` when you have it.
      socialProviders={[
        { label: "Continue with Google", onPress: () => showAlert("Google") },
        { label: "Continue with GitHub", onPress: () => showAlert("GitHub") },
      ]}
      footerText="By continuing, you agree to our Terms of Service and Privacy Policy."
    />
  );
}
