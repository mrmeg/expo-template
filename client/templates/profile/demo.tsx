import React from "react";
import { notify } from "@mrmeg/expo-ui/state";
import { ProfileScreen, type ProfileAction, type ProfileSection } from "./Screen";

export default function ScreenProfileDemo() {
  const actions: ProfileAction[] = [
    { label: "Edit profile", preset: "default", onPress: () => notify.info("You pressed Edit profile") },
    { label: "Share", preset: "outline", onPress: () => notify.info("You pressed Share") },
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
        { label: "Notifications", onPress: () => notify.info("You pressed Notifications") },
        { label: "Privacy", onPress: () => notify.info("You pressed Privacy") },
        { label: "Help and support", onPress: () => notify.info("You pressed Help and support") },
      ],
    },
  ];

  return (
    <ProfileScreen
      name="Alex Rivera"
      subtitle="Senior product designer"
      badge="Pro member"
      actions={actions}
      sections={sections}
    />
  );
}
