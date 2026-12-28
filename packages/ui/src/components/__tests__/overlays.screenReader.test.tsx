/**
 * What is inside an open dialog or popover can be reached with VoiceOver.
 *
 * iOS reads an accessible view as one element and hides everything in it, so a
 * backdrop or card that is one hides the buttons (one app's own dialog did).
 * Real primitives, whose props decide this.
 */
import "@/test/mockTheme";

import React from "react";
import { Pressable, Text } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { AlertDialog, AlertDialogContent, AlertDialogTrigger, Dialog, DialogContent, DialogTrigger } from "../Dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "../DropdownMenu";
import { Popover, PopoverContent, PopoverTrigger } from "../Popover";
import { Select, SelectContent, SelectTrigger } from "../Select";

jest.mock("../../hooks/useReduceMotion", () => ({ useReducedMotion: () => true }));
jest.mock("react-native-screens", () => ({
  FullWindowOverlay: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
// The test renderer never reports a measured trigger, which these Portals wait for.
const mockPortal = ({ children }: { children: React.ReactNode }) => <>{children}</>;
jest.mock("@rn-primitives/popover", () => ({ ...jest.requireActual("@rn-primitives/popover"), Portal: (p: any) => mockPortal(p) }));
jest.mock("@rn-primitives/dropdown-menu", () => ({ ...jest.requireActual("@rn-primitives/dropdown-menu"), Portal: (p: any) => mockPortal(p) }));
jest.mock("@rn-primitives/select", () => ({ ...jest.requireActual("@rn-primitives/select"), Portal: (p: any) => mockPortal(p) }));

const OVERLAYS = {
  Dialog: [Dialog, DialogTrigger, DialogContent],
  AlertDialog: [AlertDialog, AlertDialogTrigger, AlertDialogContent],
  Popover: [Popover, PopoverTrigger, PopoverContent],
  DropdownMenu: [DropdownMenu, DropdownMenuTrigger, DropdownMenuContent],
  Select: [Select, SelectTrigger, SelectContent],
} as unknown as Record<string, [React.ElementType, React.ElementType, React.ElementType]>;

it.each(Object.keys(OVERLAYS))("%s: nothing around its buttons is an accessibility element", async (name) => {
  const [Root, Trigger, Content] = OVERLAYS[name];
  await render(
    <Root>
      <Trigger testID="trigger" accessibilityLabel="Open">
        <Text>Open</Text>
      </Trigger>
      <Content>
        <Pressable accessibilityRole="button" testID="inside">
          <Text>Save</Text>
        </Pressable>
      </Content>
    </Root>,
  );
  await fireEvent.press(screen.getByTestId("trigger"));

  const around: unknown[] = [];
  for (let node = screen.getByTestId("inside").parent; node; node = node.parent) around.push(node.props.accessible);
  expect(around.length).toBeGreaterThan(1);
  expect(around).not.toContain(true);
  // The modal container that hides the screen behind is around the button too.
  expect(screen.getByRole("button", { name: "Save" })).toBeTruthy();
});
