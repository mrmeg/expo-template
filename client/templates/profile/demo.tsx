import React from "react";
import { Alert, Platform } from "react-native";
import { ProfileScreen, type ProfileAction, type ProfileSection } from "./Screen";

function showAlert(msg: string) {
  if (Platform.OS === "web") {
    window.alert(msg);
  } else {
    Alert.alert(msg);
  }
}

export default function ScreenProfileDemo() {
  const actions: ProfileAction[] = [
    { label: "Edit profile", preset: "default", onPress: () => showAlert("Edit profile") },
    { label: "Share", preset: "outline", onPress: () => showAlert("Share") },
  ];

  const sections: ProfileSection[] = [
    {
      title: "Contact",
      items: [
        { label: "Email", value: "alex@example.com" },
        { label: "Phone", value: "+1 (555) 123-4567" },
        { label: "Location", value: "San Francisco, CA" },
      ],
    },
    {
      title: "Settings",
      items: [
        { label: "Notifications", onPress: () => showAlert("Notifications") },
        { label: "Privacy", onPress: () => showAlert("Privacy") },
        { label: "Help and support", onPress: () => showAlert("Help") },
      ],
    },
  ];

  return (
    <ProfileScreen
      name="Alex Rivera"
      subtitle="Senior Product Designer"
      badge="Pro member"
      actions={actions}
      sections={sections}
    />
  );
}
