import React, { useState } from "react";
import { Button } from "@mrmeg/expo-ui/components/Button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@mrmeg/expo-ui/components/Dialog";
import { notify } from "@mrmeg/expo-ui/state";
import { SettingsScreen, type SettingsSection } from "./Screen";

export default function ScreenSettingsDemo() {
  const [notifications, setNotifications] = useState(true);
  const [biometrics, setBiometrics] = useState(false);
  const [autoUpdate, setAutoUpdate] = useState(true);
  const [quality, setQuality] = useState("high");
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const sections: SettingsSection[] = [
    {
      title: "Account",
      items: [
        { type: "navigate", label: "Edit profile", onPress: () => notify.info("You pressed Edit profile") },
        { type: "navigate", label: "Change password", onPress: () => notify.info("You pressed Change password") },
        { type: "navigate", label: "Privacy", value: "Public", onPress: () => notify.info("You pressed Privacy") },
      ],
    },
    {
      title: "Preferences",
      items: [
        { type: "appearance", label: "Theme" },
        { type: "toggle", label: "Notifications", value: notifications, onValueChange: setNotifications },
        { type: "toggle", label: "Biometric login", value: biometrics, onValueChange: setBiometrics },
        { type: "toggle", label: "Auto-update", value: autoUpdate, onValueChange: setAutoUpdate },
      ],
      footer: "Receive push notifications for important updates.",
    },
    {
      title: "Streaming quality",
      items: [
        {
          type: "select",
         
          label: "Quality",
          options: [
            { value: "low", label: "Low (360p)" },
            { value: "medium", label: "Medium (720p)" },
            { value: "high", label: "High (1080p)" },
          ],
          selectedValue: quality,
          onSelect: setQuality,
        },
      ],
    },
    {
      title: "About",
      items: [
        { type: "info", label: "Version", value: "2.1.0" },
        { type: "info", label: "Build", value: "2025.03.14" },
      ],
    },
    {
      title: "Danger zone",
      items: [
        { type: "destructive", label: "Delete account", onPress: () => setConfirmingDelete(true) },
      ],
    },
  ];

  return (
    <>
      <SettingsScreen sections={sections} />
      <AlertDialog open={confirmingDelete} onOpenChange={setConfirmingDelete}>
        <AlertDialogContent>
          <AlertDialog.Header>
            <AlertDialogTitle>Delete account?</AlertDialogTitle>
            <AlertDialogDescription>This is a sample. Nothing will be deleted.</AlertDialogDescription>
          </AlertDialog.Header>
          <AlertDialog.Footer>
            <AlertDialogCancel asChild>
              <Button preset="ghost" size="sm" text="Cancel" />
            </AlertDialogCancel>
            <AlertDialogAction asChild>
              <Button
                preset="destructive"
                size="sm"
                text="Delete"
                onPress={() => notify.info("You pressed Delete", { messages: ["Nothing was deleted."] })}
              />
            </AlertDialogAction>
          </AlertDialog.Footer>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
