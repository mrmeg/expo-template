/** A sample in the gallery does what it says when pressed, or says that the press arrived. */
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import * as Clipboard from "expo-clipboard";
import { globalUIStore } from "@mrmeg/expo-ui/state";

import { importSnippet } from "../details";
import { getPlayground } from "../playgrounds";
import { initialValues } from "../playground";
import { CopyLinkButton, ErrorBoundarySample, MediaControlSample, NotifyPromiseButton } from "../samples";

jest.mock("expo-linking", () => ({ createURL: (path: string) => `sample:/${path}` }));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn().mockResolvedValue(true) }));

const toast = () => globalUIStore.getState().alert;

const playground = (id: string, values: Record<string, unknown> = {}) => {
  const spec = getPlayground(id)!;
  return <>{spec.render({ ...initialValues(spec.controls), ...values } as never)}</>;
};

beforeEach(() => globalUIStore.getState().hide());

it.each([
  ["Button", {}, "Save changes"],
  ["EmptyState", {}, "Clear search"],
  ["Card", { pressable: true }, "Weekly report"],
  ["Item", { pressable: true }, "Notifications"],
])("%s says it was pressed", async (id, values, label) => {
  await render(playground(id, values));
  await fireEvent.press(screen.getByText(label));
  expect(toast()?.title).toBe(`You pressed "${label}"`);
});

it("the notification playground shows what its controls and code say", async () => {
  const values = { type: "error", title: "Upload failed", detail: true, position: "bottom", stays: true };
  await render(playground("Notification", values));
  await fireEvent.press(screen.getByText("Show notification"));
  expect(toast()).toMatchObject({ type: "error", title: "Upload failed", position: "bottom", duration: 0 });
  expect(toast()?.messages).toHaveLength(1);

  const code = getPlayground("Notification")!.code(values as never);
  expect(code).toContain("notify.error(\"Upload failed\", {");
  expect(code).toContain("position: \"bottom\",");
  expect(code).toContain("duration: 0,");
  // An app imports `notify`; the component is the root provider's.
  expect(importSnippet("Notification", "unused")).toBe("import { notify } from \"@mrmeg/expo-ui/state\";");
});

it("the promise sample ends its loading notification", async () => {
  jest.useFakeTimers();
  try {
    await render(<NotifyPromiseButton />);
    await fireEvent.press(screen.getByText("Save profile"));
    expect(toast()).toMatchObject({ title: "Saving…", loading: true });
    await React.act(async () => {
      await jest.advanceTimersByTimeAsync(2000);
    });
    expect(toast()).toMatchObject({ title: "Profile saved", type: "success" });
  } finally {
    jest.useRealTimers();
  }
});

it("copy link copies an address", async () => {
  await render(<CopyLinkButton />);
  await fireEvent.press(screen.getByText("Copy link"));
  expect(Clipboard.setStringAsync).toHaveBeenCalledWith("sample://components/Tooltip");
  expect(await screen.findByText("Link copied")).toBeTruthy();
});

it.each([
  [false, "Try again"],
  [true, "Load them again"],
])("a broken section (own fallback: %s) comes back whole", async (custom, retry) => {
  const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
  await render(<ErrorBoundarySample custom={custom} />);
  await fireEvent.press(screen.getByText("Break it"));
  expect(screen.queryByText("Break it")).toBeNull();
  await fireEvent.press(screen.getByText(retry));
  expect(screen.getByText("Break it")).toBeTruthy();
  consoleError.mockRestore();
});

it("a media control turns to its other state", async () => {
  await render(<MediaControlSample control="play" />);
  await fireEvent.press(screen.getByLabelText("Play"));
  expect(screen.getByLabelText("Pause")).toBeTruthy();
});
