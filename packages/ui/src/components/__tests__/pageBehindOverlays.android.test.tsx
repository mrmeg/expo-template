/**
 * Android: what TalkBack can reach while an overlay is open. The real provider,
 * portal host and primitives, whose order of mounting and leaving decides it.
 */
import "@/test/mockTheme";

import React, { useState } from "react";
import { AccessibilityInfo, BackHandler, Platform, Pressable, Text, View } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { PortalHost } from "@rn-primitives/portal";
import { AlertDialog, AlertDialogContent, AlertDialogTrigger, Dialog, DialogContent, DialogTrigger } from "../Dialog";
import { Drawer } from "../Drawer";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "../DropdownMenu";
import { Popover, PopoverContent, PopoverTrigger } from "../Popover";
import { Select, SelectContent, SelectTrigger } from "../Select";
import { Tooltip, TooltipContent, TooltipTrigger } from "../Tooltip";
import { UIProvider } from "../UIProvider";
import { globalUIStore } from "../../state/globalUIStore";

jest.mock("../../hooks/useReduceMotion", () => ({ useReducedMotion: () => false }));
jest.mock("../StatusBar", () => ({ StatusBar: () => null }));

// What the code asks the focus for: a handle per view, in the order they were asked.
let mockHandleOf: (view: unknown) => number = () => 1;
jest.mock("react-native/Libraries/ReactNative/RendererProxy", () => ({
  ...jest.requireActual("react-native/Libraries/ReactNative/RendererProxy"),
  findNodeHandle: (view: unknown) => mockHandleOf(view),
}));

const originalOS = Platform.OS;
beforeEach(() => {
  Platform.OS = "android";
  jest.useFakeTimers();
});
afterEach(async () => {
  await act(() => jest.runOnlyPendingTimers());
  jest.useRealTimers();
  Platform.OS = originalOS;
});

/** Whether TalkBack reaches the text: shown, and nothing around it hides its descendants. */
function reachable(text: string): boolean {
  let node = screen.queryByText(text, { includeHiddenElements: true });
  if (!node) return false;
  for (; node; node = node.parent) {
    if (node.props.importantForAccessibility === "no-hide-descendants") return false;
  }
  return true;
}

const settle = () => act(() => jest.advanceTimersByTime(1000));

type Parts = [React.ElementType, React.ElementType, React.ElementType];
const MODAL = {
  Drawer: [Drawer, Drawer.Trigger, Drawer.Content],
  Dialog: [Dialog, DialogTrigger, DialogContent],
  AlertDialog: [AlertDialog, AlertDialogTrigger, AlertDialogContent],
  Popover: [Popover, PopoverTrigger, PopoverContent],
  DropdownMenu: [DropdownMenu, DropdownMenuTrigger, DropdownMenuContent],
  Select: [Select, SelectTrigger, SelectContent],
} as unknown as Record<string, Parts>;
const names = Object.keys(MODAL);

/** React Native's test views never answer `measure`, and a menu draws nothing until its trigger does. */
function answerMeasure(node: any) {
  if (node) node.measure = (done: (...box: number[]) => void) => done(0, 0, 100, 40, 20, 20);
}

function Overlay({ name, id = name, host, children, ...root }: any) {
  const [Root, Trigger, Content] = MODAL[name];
  return (
    <Root {...root}>
      <Trigger {...(name === "Drawer" ? { asChild: true } : { ref: answerMeasure, testID: `open ${id}`, accessibilityLabel: "Trigger" })}>
        {name === "Drawer" ? <Pressable testID={`open ${id}`}><Text>Trigger</Text></Pressable> : <Text>Trigger</Text>}
      </Trigger>
      <Content {...(host ? { portalHost: host } : null)}>
        <Text>{`Inside ${id}`}</Text>
        {children}
      </Content>
    </Root>
  );
}
const openOverlay = async (id: string) => {
  await fireEvent.press(screen.getByTestId(`open ${id}`, { includeHiddenElements: true }));
  await settle();
};

const Page = ({ children, ...provider }: any) => (
  <UIProvider keyboardAvoiding={false} {...provider}>
    <Text>Page</Text>
    {children}
  </UIProvider>
);

let setOpen: (id: string, open: boolean) => Promise<void>;
let setShown: (id: string, shown: boolean) => Promise<void>;

/** Overlays next to each other in the page, opened by their trigger and closed by the app. */
function Several({ overlays }: { overlays: readonly { id: string; name: string }[] }) {
  const [open, updateOpen] = useState<Record<string, boolean>>({});
  const [gone, updateGone] = useState<Record<string, boolean>>({});
  const change = (id: string, next: boolean) => updateOpen((now) => ({ ...now, [id]: next }));
  const nameOf = (id: string) => overlays.find((overlay) => overlay.id === id)!.name;
  // The native Popover, DropdownMenu and Select take no `open`: their trigger toggles them.
  setOpen = async (id, next) =>
    ["Popover", "DropdownMenu", "Select"].includes(nameOf(id))
      ? void (await fireEvent.press(screen.getByTestId(`open ${id}`, { includeHiddenElements: true })))
      : act(() => change(id, next));
  setShown = async (id, next) => act(() => updateGone((now) => ({ ...now, [id]: !next })));
  return overlays.map(({ id, name }) =>
    gone[id] ? null : (
      <Overlay key={id} id={id} name={name} open={!!open[id]} onOpenChange={(next: boolean) => change(id, next)} />
    ),
  );
}

/** Android's Back: the handler added last answers first. */
function useBack() {
  const handlers: Parameters<typeof BackHandler.addEventListener>[1][] = [];
  jest.spyOn(BackHandler, "addEventListener").mockImplementation((_event, handler) => {
    handlers.push(handler);
    return { remove: () => void handlers.splice(handlers.indexOf(handler), 1) };
  });
  return () => act(() => void [...handlers].reverse().some((handler) => handler({} as never)));
}

describe("one overlay", () => {
  it.each(names)("%s: hides the page, and Back gives it back at once", async (name) => {
    const back = useBack();
    await render(<Page><Overlay name={name} /></Page>);
    expect(reachable("Page")).toBe(true);

    await openOverlay(name);
    expect(reachable("Page")).toBe(false);
    expect(reachable(`Inside ${name}`)).toBe(true);

    await back();
    // Still animating out: the focus goes back to the trigger during that.
    expect(reachable("Page")).toBe(true);
    expect(reachable(`Inside ${name}`)).toBe(false);
    await settle();
    expect(reachable("Page")).toBe(true);
  });

  it.each(names)("%s: gives the page back when it unmounts while it is open", async (name) => {
    await render(<Page><Several overlays={[{ id: "a", name }]} /></Page>);
    await openOverlay("a");
    expect(reachable("Page")).toBe(false);

    await setShown("a", false);
    await settle();
    expect(reachable("Page")).toBe(true);
  });
});

describe("two overlays", () => {
  const pairs = names.flatMap((lower) => names.map((upper) => [lower, upper] as const));

  it.each(pairs)("%s under %s: only the upper one is reachable, closed in either order", async (lower, upper) => {
    await render(<Page><Several overlays={[{ id: "a", name: lower }, { id: "b", name: upper }]} /></Page>);

    for (const first of ["b", "a"]) {
      const second = first === "a" ? "b" : "a";
      await openOverlay("a");
      await openOverlay("b");
      expect([reachable("Page"), reachable("Inside a"), reachable("Inside b")]).toEqual([false, false, true]);

      await setOpen(first, false);
      for (const wait of [async () => {}, settle]) {
        await wait();
        expect([reachable("Page"), reachable(`Inside ${first}`), reachable(`Inside ${second}`)]).toEqual([false, false, true]);
      }

      await setOpen(second, false);
      expect(reachable("Page")).toBe(true);
      await settle();
      expect(reachable("Page")).toBe(true);
    }
  });

  it.each(names)("%s: reopened while it animates out under another, it stays under it", async (name) => {
    await render(<Page><Several overlays={[{ id: "a", name }, { id: "b", name: "Dialog" }]} /></Page>);
    await openOverlay("a");
    await openOverlay("b");
    await setOpen("a", false);
    await setOpen("a", true);
    await settle();
    expect([reachable("Inside a"), reachable("Inside b")]).toEqual([false, true]);
  });

  // A Drawer's portal child has a key and the others' have none, so what React
  // remounts when the lowest leaves depends on which kinds are mixed.
  const triples = names.flatMap((a) => names.flatMap((b) => names.map((c) => [a, b, c] as const)));

  it.each(triples)("%s, %s, %s: the lowest unmounts and the order of the rest holds", async (a, b, c) => {
    await render(
      <Page><Several overlays={[{ id: "a", name: a }, { id: "b", name: b }, { id: "c", name: c }]} /></Page>,
    );
    for (const id of ["a", "b", "c"]) await openOverlay(id);
    await setShown("a", false);
    await settle();
    expect([reachable("Page"), reachable("Inside b"), reachable("Inside c")]).toEqual([false, false, true]);
    await setOpen("c", false);
    await settle();
    expect([reachable("Page"), reachable("Inside b")]).toEqual([false, true]);
    await setOpen("b", false);
    await settle();
    expect(reachable("Page")).toBe(true);
  });
});

describe("a portal host inside the page", () => {
  it.each(names.filter((name) => name !== "Drawer"))("%s with a host of its own is not hidden with the page", async (name) => {
    await render(<Page><Overlay name={name} host="mine" /><PortalHost name="mine" /></Page>);
    await openOverlay(name);
    expect(reachable(`Inside ${name}`)).toBe(true);
  });

  it.each(names)("%s is not hidden where the app mounts the default host itself", async (name) => {
    await render(<Page portalHost={false}><Overlay name={name} /><PortalHost /></Page>);
    await openOverlay(name);
    expect(reachable(`Inside ${name}`)).toBe(true);
  });
});

it("an overlay moved to the default host while it is open is the upper one there", async () => {
  const tree = (host?: string) => (
    <Page>
      <Overlay name="Dialog" id="a" host={host} open onOpenChange={jest.fn()} />
      <Overlay name="AlertDialog" id="b" open onOpenChange={jest.fn()} />
      <PortalHost name="mine" />
    </Page>
  );
  const { rerender } = await render(tree("mine"));
  await settle();
  expect(reachable("Inside b")).toBe(true);
  await rerender(tree());
  await settle();
  expect([reachable("Page"), reachable("Inside a"), reachable("Inside b")]).toEqual([false, true, false]);
});

describe("what is not modal hides nothing", () => {
  it("Tooltip", async () => {
    await render(
      <Page>
        <Tooltip>
          <TooltipTrigger ref={answerMeasure} testID="open tip"><Text>Trigger</Text></TooltipTrigger>
          <TooltipContent><Text>Inside tip</Text></TooltipContent>
        </Tooltip>
      </Page>,
    );
    await openOverlay("tip");
    expect([reachable("Inside tip"), reachable("Page")]).toEqual([true, true]);
  });

  it("a rail Drawer", async () => {
    await render(
      <Page><Drawer variant="rail" defaultOpen><Drawer.Content><Text>Inside rail</Text></Drawer.Content></Drawer></Page>,
    );
    expect([reachable("Inside rail"), reachable("Page")]).toEqual([true, true]);
  });

  it("a toast, which stays reachable over an open overlay", async () => {
    await render(<Page><Overlay name="Dialog" /></Page>);
    await act(() => globalUIStore.getState().show({ type: "info", title: "Saved", duration: 60_000 }));
    expect([reachable("Saved"), reachable("Page")]).toEqual([true, true]);
    await openOverlay("Dialog");
    expect([reachable("Saved"), reachable("Page")]).toEqual([true, false]);
  });
});

it("keeps the page mounted, in the same view, as overlays come and go", async () => {
  const mounted = jest.fn();
  const Field = () => {
    React.useEffect(mounted, []);
    return <View testID="field" />;
  };
  await render(<Page><Field /><Overlay name="Drawer" /></Page>);
  const field = screen.getByTestId("field");
  await openOverlay("Drawer");
  expect(screen.getByTestId("field", { includeHiddenElements: true })).toBe(field);
  expect(field.parent?.props.collapsable).toBe(false);
  expect(mounted).toHaveBeenCalledTimes(1);
});

it("closes a Drawer whose trigger exposes an object that is not a view", async () => {
  const asked = jest.fn();
  mockHandleOf = (view: any) => {
    if (!view?.notAView) return 1;
    asked();
    throw new Error("Argument appears to not be a ReactComponent");
  };
  const Own = ({ ref, ...props }: any) => {
    React.useImperativeHandle(ref, () => ({ notAView: true }));
    return <Pressable {...props} testID="open own" />;
  };
  const back = useBack();
  await render(
    <Page>
      <Drawer>
        <Drawer.Trigger asChild><Own /></Drawer.Trigger>
        <Drawer.Content><Text>Inside own</Text></Drawer.Content>
      </Drawer>
    </Page>,
  );
  await openOverlay("own");
  await back();
  await settle();
  expect(asked).toHaveBeenCalledTimes(1);
  expect(reachable("Page")).toBe(true);
});

describe.each(["android", "ios"] as const)("%s: a screen reader's focus and a Drawer", (os) => {
  it("goes into the panel as it opens, and back to the trigger as it closes", async () => {
    Platform.OS = os;
    const views: any[] = [null];
    mockHandleOf = (view) => views.push(view) - 1;
    const focused: any[] = [];
    jest.spyOn(AccessibilityInfo, "setAccessibilityFocus").mockImplementation((handle) => {
      focused.push(views[handle].props);
    });
    await render(<Page><Several overlays={[{ id: "a", name: "Drawer" }]} /></Page>);
    await settle();
    expect(focused).toEqual([]);

    await openOverlay("a");
    expect(focused).toEqual([expect.objectContaining({ accessibilityViewIsModal: true })]);
    // Without the role TalkBack put its focus on the backdrop's button.
    if (os === "android") expect(focused[0].role).toBe("dialog");

    await setOpen("a", false);
    await settle();
    expect(focused).toHaveLength(2);
    expect(focused[1].testID).toBe("open a");
  });
});

describe.each(["android", "ios"] as const)("%s: an overlay the app opens from a button of its own", (os) => {
  it.each([
    ["Dialog", "closes"],
    ["Dialog", "goes with the screen"],
    ["AlertDialog", "closes"],
    ["AlertDialog", "goes with the screen"],
    ["Drawer", "closes"],
    ["Drawer", "goes with the screen"],
  ])("%s: gives the focus to `returnFocusRef` when it %s, once", async (name, how) => {
    Platform.OS = os;
    const views: any[] = [null];
    mockHandleOf = (view) => (view ? views.push(view) - 1 : 0);
    const focused: string[] = [];
    jest.spyOn(AccessibilityInfo, "setAccessibilityFocus").mockImplementation((handle) => {
      if (views[handle]) focused.push(views[handle].props.testID);
    });
    const [Root, , Content] = MODAL[name];
    const ref = React.createRef<any>();
    const screenWith = (open: boolean, shown = true) => (
      <Page>
        <Pressable ref={ref} testID="opener"><Text>Delete</Text></Pressable>
        {shown && <Root open={open} returnFocusRef={ref}><Content><Text>Inside</Text></Content></Root>}
      </Page>
    );
    const { rerender } = await render(screenWith(false));
    await settle();
    expect(focused).not.toContain("opener");
    await rerender(screenWith(true));
    await settle();
    expect(focused).not.toContain("opener");

    await rerender(how === "closes" ? screenWith(false) : screenWith(true, false));
    await settle();
    expect(focused.filter((id) => id === "opener")).toHaveLength(1);
    expect(focused.at(-1)).toBe("opener");
  });

  it("leaves the focus in a dialog that opened as the first one closed", async () => {
    Platform.OS = os;
    const views: any[] = [null];
    mockHandleOf = (view) => (view ? views.push(view) - 1 : 0);
    const focused: string[] = [];
    jest.spyOn(AccessibilityInfo, "setAccessibilityFocus").mockImplementation((handle) => {
      if (views[handle]) focused.push(views[handle].props.testID);
    });
    const [Root, , Content] = MODAL.Dialog;
    const ref = React.createRef<any>();
    const screenWith = (open: "a" | "b" | null) => (
      <Page>
        <Pressable ref={ref} testID="opener"><Text>Edit</Text></Pressable>
        {["a", "b"].map((name) => (
          <Root key={name} open={open === name} returnFocusRef={ref}><Content><Text>{name}</Text></Content></Root>
        ))}
      </Page>
    );
    const { rerender } = await render(screenWith("a"));
    await settle();
    await rerender(screenWith("b"));
    await settle();
    expect(focused).not.toContain("opener");
    await rerender(screenWith(null));
    await settle();
    expect(focused.at(-1)).toBe("opener");
  });
});
