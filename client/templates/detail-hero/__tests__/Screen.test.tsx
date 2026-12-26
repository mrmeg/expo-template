/**
 * The hero template has two layouts: the native parallax over a ScrollView, and
 * on web a page the browser scrolls. These hold what tells them apart and what
 * a screen reader finds in each.
 */

import React from "react";
import { Platform } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

import { DetailHeroScreen } from "../Screen";

const realOS = Platform.OS;
const realObserver = globalThis.IntersectionObserver;

type Entry = { boundingClientRect: { top: number }; intersectionRatio: number };
let report: ((entries: Entry[]) => void) | null = null;

beforeEach(() => {
  report = null;
  globalThis.IntersectionObserver = class {
    constructor(callback: (entries: Entry[]) => void) {
      report = callback;
    }
    observe() {}
    disconnect() {}
  } as unknown as typeof IntersectionObserver;
});

afterEach(() => {
  Platform.OS = realOS;
  globalThis.IntersectionObserver = realObserver;
});

const hero = (props: Partial<React.ComponentProps<typeof DetailHeroScreen>> = {}) => (
  <DetailHeroScreen
    title="Lake cabin"
    sections={[{ title: "About", content: null }]}
    onBack={jest.fn()}
    {...props}
  />
);

const headings = () =>
  screen.getAllByRole("header").map((node) => [node.props.children, node.props["aria-level"]]);

describe("on web", () => {
  beforeEach(() => {
    Platform.OS = "web";
  });

  it("is a page, with the title as its h1 and the sections under it", async () => {
    await render(hero());
    expect(screen.getByTestId("detail-hero-page")).toBeTruthy();
    expect(headings()).toEqual([["Lake cabin", 1], ["About", 2]]);
  });

  it("gives up the h1 while another screen covers it", async () => {
    await render(hero({ focused: false }));
    expect(headings()).toEqual([["About", 2]]);
  });

  it("shows the title bar, with a way back, only once most of the hero has scrolled off", async () => {
    const onBack = jest.fn();
    await render(hero({ onBack }));
    expect(screen.queryByTestId("detail-hero-bar")).toBeNull();

    await act(async () => report?.([{ boundingClientRect: { top: -200 }, intersectionRatio: 0.2 }]));
    expect(screen.getByTestId("detail-hero-bar")).toBeTruthy();
    await fireEvent.press(screen.getAllByLabelText("Go back")[0]);
    expect(onBack).toHaveBeenCalledTimes(1);

    await act(async () => report?.([{ boundingClientRect: { top: 0 }, intersectionRatio: 1 }]));
    expect(screen.queryByTestId("detail-hero-bar")).toBeNull();

    // Hidden under another screen it measures nothing, which is not "scrolled past".
    await act(async () => report?.([{ boundingClientRect: { top: 0 }, intersectionRatio: 0 }]));
    expect(screen.queryByTestId("detail-hero-bar")).toBeNull();
  });
});

it("keeps the parallax layout on iOS and Android, where headings have no levels", async () => {
  await render(hero());
  expect(screen.queryByTestId("detail-hero-page")).toBeNull();
  expect(headings()).toEqual([["About", undefined]]);
  expect(report).toBeNull();
});
