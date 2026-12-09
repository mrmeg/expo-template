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
      socialProviders={[
        { label: "Continue with Google", icon: "globe", onPress: () => showAlert("Google") },
        { label: "Continue with GitHub", icon: "code", onPress: () => showAlert("GitHub") },
      ]}
      footerText="By continuing, you agree to our Terms of Service and Privacy Policy."
    />
  );
}
