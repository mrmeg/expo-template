/**
 * An open menu goes with the screen that opened it. It is drawn in the portal
 * host above the navigator, and the stack keeps that screen mounted under the
 * next one, so nothing but the route change closes it. Real router, real
 * primitives; only the portal's wait for a measured trigger is stubbed.
 */
import React from "react";
import { Pressable, Text, View } from "react-native";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { router, Stack } from "expo-router";
import { renderRouter } from "expo-router/testing-library";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@mrmeg/expo-ui/components/DropdownMenu";
import { Popover, PopoverContent, PopoverTrigger } from "@mrmeg/expo-ui/components/Popover";
import { Select, SelectContent, SelectTrigger } from "@mrmeg/expo-ui/components/Select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@mrmeg/expo-ui/components/Tooltip";
import { RouteIdentityObserver } from "@/client/features/app/RouteIdentityObserver";

jest.mock("expo-router", () => jest.requireActual("expo-router"));
// `expo-router/testing-library` swaps in its own Reanimated mock, which has no
// `View`. Without a transition the exit ends on its fallback timer.
jest.mock("@/packages/ui/src/lib/MotionView", () => ({
  MotionView: jest.requireActual("react-native").View,
}));
// The test renderer never reports a measured trigger, which each primitive's
// own Portal waits for.
const mockPortal = ({ children }: { children: React.ReactNode }) => <>{children}</>;
jest.mock("@rn-primitives/dropdown-menu", () => ({ ...jest.requireActual("@rn-primitives/dropdown-menu"), Portal: (p: any) => mockPortal(p) }));
jest.mock("@rn-primitives/popover", () => ({ ...jest.requireActual("@rn-primitives/popover"), Portal: (p: any) => mockPortal(p) }));
jest.mock("@rn-primitives/select", () => ({ ...jest.requireActual("@rn-primitives/select"), Portal: (p: any) => mockPortal(p) }));
jest.mock("@rn-primitives/tooltip", () => ({ ...jest.requireActual("@rn-primitives/tooltip"), Portal: (p: any) => mockPortal(p) }));

const OVERLAYS = {
  DropdownMenu: [DropdownMenu, DropdownMenuTrigger, DropdownMenuContent],
  Popover: [Popover, PopoverTrigger, PopoverContent],
  Select: [Select, SelectTrigger, SelectContent],
  Tooltip: [Tooltip, TooltipTrigger, TooltipContent],
} as unknown as Record<string, [React.ElementType, React.ElementType, React.ElementType]>;

async function openOn(name: string, onOpenChange: (open: boolean) => void) {
  const [Root, Trigger, Content] = OVERLAYS[name];
  await renderRouter(
    {
      _layout: () => (
        <View>
          <RouteIdentityObserver />
          <Stack />
        </View>
      ),
      index: () => (
        <Root onOpenChange={onOpenChange}>
          <Trigger testID="trigger" accessibilityLabel="More">
            <Text>More</Text>
          </Trigger>
          <Content>
            <Text>Inside the overlay</Text>
          </Content>
        </Root>
      ),
      other: () => <Text>Other screen</Text>,
    },
    { initialUrl: "/" },
  );
  await fireEvent.press(screen.getByTestId("trigger"));
}
const inside = () => screen.queryByText("Inside the overlay", { includeHiddenElements: true });

describe.each(Object.keys(OVERLAYS))("%s", (name) => {
  it("closes when a link opens another screen", async () => {
    const onOpenChange = jest.fn();
    await openOn(name, onOpenChange);
    expect(inside()).not.toBeNull();

    await act(async () => router.push("/other"));

    expect(screen.getByText("Other screen")).toBeTruthy();
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    // The exit's fallback timer; `renderRouter` turns fake timers on.
    await act(async () => jest.advanceTimersByTime(1000));
    expect(inside()).toBeNull();
  });

  it("stays open when only the query changes", async () => {
    await openOn(name, jest.fn());
    await act(async () => router.setParams({ sort: "name" }));
    expect(inside()).not.toBeNull();
  });
});

it.each(["outside", "inside"])("closes a tooltip that shares its button with a popover, the tooltip %s", async (place) => {
  const onOpenChange = jest.fn();
  const button = (
    <Pressable testID="shared" accessibilityLabel="More">
      <Text>More</Text>
    </Pressable>
  );
  await renderRouter(
    {
      _layout: () => (
        <View>
          <RouteIdentityObserver />
          <Stack />
        </View>
      ),
      index: () => (
        <Popover>
          <Tooltip onOpenChange={onOpenChange}>
            {place === "outside" ? (
              <TooltipTrigger asChild>
                <PopoverTrigger asChild>{button}</PopoverTrigger>
              </TooltipTrigger>
            ) : (
              <PopoverTrigger asChild>
                <TooltipTrigger asChild>{button}</TooltipTrigger>
              </PopoverTrigger>
            )}
            <TooltipContent>
              <Text>Inside the overlay</Text>
            </TooltipContent>
          </Tooltip>
        </Popover>
      ),
      other: () => <Text>Other screen</Text>,
    },
    { initialUrl: "/" },
  );
  await fireEvent.press(screen.getByTestId("shared"));
  expect(onOpenChange).toHaveBeenLastCalledWith(true);

  await act(async () => router.push("/other"));
  expect(onOpenChange).toHaveBeenLastCalledWith(false);
});
