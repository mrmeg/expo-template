/**
 * The notifications template formats day labels and relative times from the
 * clock, the time zone and the locale, which the server does not share with
 * the browser. Until hydration it must render what the server rendered (the
 * skeleton), or React throws hydration error #418 on the web build.
 */


import React from "react";
import { Platform } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";

let mockHydrated = true;
jest.mock("@mrmeg/expo-ui/hooks", () => ({
  ...jest.requireActual("@mrmeg/expo-ui/hooks"),
  useHydrated: () => mockHydrated,
}));

const mockNotify = jest.fn();
jest.mock("@mrmeg/expo-ui/state", () => ({
  ...jest.requireActual("@mrmeg/expo-ui/state"),
  notify: (...args: unknown[]) => mockNotify(...args),
}));

import { NotificationListScreen, type NotificationItem } from "../Screen";

const ITEM: NotificationItem = {
  id: "n1",
  icon: "bell",
  title: "Export ready",
  body: "Your CSV export is ready.",
  timestamp: new Date(Date.now() - 5 * 60 * 1000),
  read: false,
};

afterEach(() => {
  mockHydrated = true;
  mockNotify.mockClear();
});

describe("NotificationListScreen hydration", () => {
  it("renders the skeleton, and no clock-derived text, before hydration", async () => {
    mockHydrated = false;
    await render(<NotificationListScreen notifications={[ITEM]} />);

    expect(screen.getByTestId("notifications-skeleton")).toBeTruthy();
    expect(screen.queryByText("Today")).toBeNull();
    expect(screen.queryByText("5m ago")).toBeNull();
    expect(screen.queryByText("Export ready")).toBeNull();
  });

  it("renders the grouped list once hydrated", async () => {
    await render(<NotificationListScreen notifications={[ITEM]} />);

    expect(screen.queryByTestId("notifications-skeleton")).toBeNull();
    expect(screen.getByText("Today")).toBeTruthy();
    expect(screen.getByText("5m ago")).toBeTruthy();
    expect(screen.getByText("Export ready")).toBeTruthy();
  });
});

describe("NotificationListScreen archive", () => {
  it("archives from a visible button and offers Undo in a toast", async () => {
    const onArchive = jest.fn();
    const onRestore = jest.fn();
    await render(
      <NotificationListScreen notifications={[ITEM]} onArchive={onArchive} onRestore={onRestore} />,
    );

    await fireEvent.press(screen.getByLabelText("Archive Export ready"));
    expect(onArchive).toHaveBeenCalledWith(ITEM);
    expect(mockNotify).toHaveBeenCalledTimes(1);

    const toast = mockNotify.mock.calls[0][0] as { title: string; action?: { label: string; onPress: () => void } };
    expect(toast.title).toBe("Notification archived");
    expect(toast.action?.label).toBe("Undo");
    toast.action?.onPress();
    expect(onRestore).toHaveBeenCalledWith(ITEM);
  });

  it("gives a pressable row an Archive action for screen readers", async () => {
    const onArchive = jest.fn();
    await render(
      <NotificationListScreen notifications={[ITEM]} onArchive={onArchive} onNotificationPress={jest.fn()} />,
    );

    const row = screen.getByTestId("notification-n1");
    expect(row.props.accessibilityActions).toEqual([{ name: "archive", label: "Archive" }]);
    await fireEvent(row, "accessibilityAction", { nativeEvent: { actionName: "archive" } });
    expect(onArchive).toHaveBeenCalledWith(ITEM);
  });

  it("shows no archive control without onArchive", async () => {
    await render(<NotificationListScreen notifications={[ITEM]} />);
    expect(screen.queryByLabelText("Archive Export ready")).toBeNull();
  });
});

it("makes each day an h2 on web, under the page's own title", async () => {
  const realOS = Platform.OS;
  Platform.OS = "web";
  try {
    await render(<NotificationListScreen notifications={[ITEM]} />);
    expect(screen.getByRole("header", { name: "Today" }).props["aria-level"]).toBe(2);
  } finally {
    Platform.OS = realOS;
  }
});
