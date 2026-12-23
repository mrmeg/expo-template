/**
 * What the kit's controls tell a screen reader on web, read from the real DOM:
 * jsdom, `react-dom/client`, `react-native-web` and the web builds of the
 * primitives. A suite on the React Native renderer sees props only, and these
 * faults were props that react-native-web drops (`accessibilityState`), or
 * turns into more than was asked for (`aria-disabled` on an input).
 */
import React from "react";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><head></head><body></body></html>", { url: "https://kit.test/" });
const globals = globalThis as unknown as Record<string, unknown>;
globals.window = dom.window;
globals.document = dom.window.document;
globals.navigator = dom.window.navigator;
for (const name of [
  "Element",
  "HTMLElement",
  "HTMLButtonElement",
  "HTMLInputElement",
  "HTMLFormElement",
  "Node",
  "NodeFilter",
  "Event",
  "CustomEvent",
  "KeyboardEvent",
  "FocusEvent",
  "MutationObserver",
  "ShadowRoot",
  "CSSStyleSheet",
]) {
  globals[name] = (dom.window as unknown as Record<string, unknown>)[name];
}
globals.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
globals.localStorage = dom.window.localStorage;
globals.ResizeObserver = (dom.window as unknown as Record<string, unknown>).ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

/** Jest resolves the packages' native build; this reads the web build beside it. */
function mockWebPrimitive(name: "checkbox" | "radio-group" | "select" | "switch" | "toggle") {
  const path = require("node:path") as typeof import("node:path");
  return jest.requireActual(path.join(path.dirname(require.resolve(`@rn-primitives/${name}`)), `${name}.web.js`));
}

jest.mock("react-native", () => ({
  ...jest.requireActual("react-native-web"),
  TurboModuleRegistry: jest.requireActual("react-native").TurboModuleRegistry,
}));
jest.mock("@rn-primitives/checkbox", () => mockWebPrimitive("checkbox"));
jest.mock("@rn-primitives/radio-group", () => mockWebPrimitive("radio-group"));
// The engine directly: the lazy wrapper around it is not what is under test.
jest.mock("../overlayPrimitives/select", () => mockWebPrimitive("select"));
jest.mock("react-native-screens", () => ({
  FullWindowOverlay: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock("@rn-primitives/switch", () => mockWebPrimitive("switch"));
jest.mock("@rn-primitives/toggle", () => mockWebPrimitive("toggle"));
jest.mock("@expo/ui", () => ({}));
jest.mock("../nativeTextField", () => ({ NativeTextField: () => null }));
jest.mock("../nativeSegmentedControl", () => ({ NativeSegmentedControl: () => null }));
jest.mock("../Icon", () => ({ Icon: () => null, registerIcons: () => {} }));
jest.mock("../Image", () => ({ Image: () => null }));
jest.mock("../Video", () => ({ Video: () => null }));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaInsetsContext: require("react").createContext(null),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock("../../lib/MotionView", () => jest.requireActual("../../lib/MotionView.tsx"));

// Loaded after the DOM is in place: react-dom and react-native-web read it at
// module scope.
const { act } = require("react") as typeof import("react");
const { createRoot } = require("react-dom/client") as typeof import("react-dom/client");
const { Button } = require("../Button") as typeof import("../Button");
const { Checkbox } = require("../Checkbox") as typeof import("../Checkbox");
const { InputOTP } = require("../InputOTP") as typeof import("../InputOTP");
const { MediaViewer } = require("../MediaViewer") as typeof import("../MediaViewer");
const { RadioGroup, RadioGroupItem } = require("../RadioGroup") as typeof import("../RadioGroup");
const { SegmentedControl } = require("../SegmentedControl") as typeof import("../SegmentedControl");
const { Select, SelectTrigger } = require("../Select") as typeof import("../Select");
const { Switch } = require("../Switch") as typeof import("../Switch");
const { TextInput } = require("../TextInput") as typeof import("../TextInput");
const { UploadQueue } = require("../UploadQueue") as typeof import("../UploadQueue");
const { Toggle } = require("../Toggle") as typeof import("../Toggle");

globals.IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

const show = (element: React.ReactElement) => act(async () => root.render(element));
const find = (selector: string) => {
  const found = host.querySelector(selector);
  if (!found) throw new Error(`nothing matches ${selector} in ${host.innerHTML}`);
  return found as HTMLElement;
};

describe.each([
  ["TextInput", (errorText?: string) => <TextInput label="Email" helperText="We never share it" errorText={errorText} />],
  ["InputOTP", (errorText?: string) => <InputOTP errorText={errorText} />],
] as const)("%s errorText on web", (_name, field) => {
  it("arrives in a live region that was already there, and stays the same element", async () => {
    await show(field());
    const region = find("[aria-live=polite]");
    expect(region.textContent).toBe("");
    // Out of flow while empty, so a `gap` on the field's wrapper adds nothing.
    expect(getComputedStyle(region).position).toBe("absolute");

    await show(field("That is not right"));
    expect(find("[aria-live=polite]")).toBe(region);
    expect(region.textContent).toBe("That is not right");
    expect(getComputedStyle(region).position).not.toBe("absolute");

    await show(field());
    expect(find("[aria-live=polite]")).toBe(region);
    expect(region.textContent).toBe("");
  });

  it("marks the input invalid while it shows", async () => {
    await show(field());
    expect(find("input").getAttribute("aria-invalid")).toBe("false");
    await show(field("That is not right"));
    expect(find("input").getAttribute("aria-invalid")).toBe("true");
  });
});

describe("TextInput on web", () => {
  it("keeps the helper text out of the live region, or clearing an error would read it aloud", async () => {
    await show(<TextInput label="Email" helperText="We never share it" />);

    expect(host.textContent).toContain("We never share it");
    expect(find("[aria-live=polite]").textContent).toBe("");
  });

  it("is described by whichever text shows", async () => {
    const described = () => document.getElementById(find("input").getAttribute("aria-describedby") ?? "")?.textContent;
    await show(<TextInput label="Email" helperText="We never share it" />);
    expect(described()).toBe("We never share it");

    await show(<TextInput label="Email" helperText="We never share it" errorText="Enter your email" />);
    expect(described()).toBe("Enter your email");
  });

  it("keeps the caller's aria-required and aria-invalid when its own props say nothing", async () => {
    await show(<TextInput label="Email" aria-required aria-invalid />);

    expect(find("input").getAttribute("aria-required")).toBe("true");
    expect(find("input").getAttribute("aria-invalid")).toBe("true");
  });

  it("states required from its own prop, and nothing when neither is set", async () => {
    await show(<TextInput label="Email" required />);
    expect(find("input").getAttribute("aria-required")).toBe("true");

    await show(<TextInput label="Email" />);
    expect(find("input").hasAttribute("aria-required")).toBe(false);
  });

  it("says a field that cannot be edited is disabled, and leaves its text in reach", async () => {
    const ref = React.createRef<React.ComponentRef<typeof TextInput>>();
    await show(<TextInput ref={ref as never} label="Email" value="a@b.test" editable={false} />);
    const input = find("input") as HTMLInputElement;

    expect(input.getAttribute("aria-disabled")).toBe("true");
    expect(input.readOnly).toBe(true);
    // The native attribute would take it out of the Tab order.
    expect(input.disabled).toBe(false);
    expect(ref.current).toBe(input);

    await show(<TextInput ref={ref as never} label="Email" value="a@b.test" />);
    expect(input.hasAttribute("aria-disabled")).toBe(false);
    expect(input.readOnly).toBe(false);
  });
});

describe("busy on web", () => {
  it.each([
    ["Button", (loading: boolean) => <Button loading={loading} text="Save" />, "button"],
    ["Toggle", (loading: boolean) => <Toggle loading={loading} pressed={false} onPressedChange={() => {}} accessibilityLabel="Bold">{null}</Toggle>, "button"],
    ["Switch", (loading: boolean) => <Switch loading={loading} checked={false} onCheckedChange={() => {}} accessibilityLabel="Alerts" />, "[role=switch]"],
  ] as const)("a loading %s says so, and stops when it is done", async (_name, control, selector) => {
    await show(control(false));
    expect(find(selector).hasAttribute("aria-busy")).toBe(false);

    await show(control(true));
    expect(find(selector).getAttribute("aria-busy")).toBe("true");

    await show(control(false));
    expect(find(selector).hasAttribute("aria-busy")).toBe(false);
  });

  it("leaves an aria-busy the caller passes to a Button", async () => {
    await show(<Button aria-busy text="Play" />);

    expect(find("button").getAttribute("aria-busy")).toBe("true");
  });
});

describe("SegmentedControl on web", () => {
  it("says which segment is selected", async () => {
    const pressed = () => [...host.querySelectorAll("button")].map((button) => button.getAttribute("aria-pressed"));
    const values = ["Day", "Week", "Month"];
    await show(<SegmentedControl values={values} value="Week" onValueChange={() => {}} />);
    expect(pressed()).toEqual(["false", "true", "false"]);

    await show(<SegmentedControl values={values} value="Month" onValueChange={() => {}} />);
    expect(pressed()).toEqual(["false", "false", "true"]);
  });
});

describe("an error shown by color", () => {
  it.each([
    ["Checkbox", (error?: boolean) => <Checkbox error={error} checked={false} onCheckedChange={() => {}} label="Terms" />, "[role=checkbox]"],
    [
      "RadioGroup",
      (error?: boolean) => (
        <RadioGroup error={error} value="a" onValueChange={() => {}}>
          <RadioGroupItem value="a" label="A" />
        </RadioGroup>
      ),
      "[role=radiogroup]",
    ],
    ["Select", (error?: boolean) => <Select><SelectTrigger error={error}>{null}</SelectTrigger></Select>, "button[aria-expanded]"],
  ] as const)("%s is marked invalid too", async (_name, control, selector) => {
    await show(control());
    expect(find(selector).hasAttribute("aria-invalid")).toBe(false);

    await show(control(true));
    expect(find(selector).getAttribute("aria-invalid")).toBe("true");
  });
});

describe("what is announced on iOS and Android", () => {
  const regions = () => [...document.querySelectorAll("[aria-live=polite]")].map((region) => region.textContent);
  const upload = (status: "uploading" | "done" | "failed", fileName: string, progress?: number) =>
    ({ id: fileName, fileName, kind: "image", status, progress }) as const;

  it("UploadQueue speaks a row that finishes, and no progress on the way", async () => {
    await show(<UploadQueue entries={[upload("uploading", "a.jpg", 0.1), upload("done", "b.jpg")]} />);
    const [region] = document.querySelectorAll("[aria-live=polite]");
    // The second row was finished when it arrived: nothing happened to it.
    expect(regions()).toEqual(["", ""]);

    await show(<UploadQueue entries={[upload("uploading", "a.jpg", 0.9), upload("done", "b.jpg")]} />);
    expect(regions()).toEqual(["", ""]);

    await show(<UploadQueue entries={[upload("done", "a.jpg"), upload("done", "b.jpg")]} />);
    expect(regions()).toEqual(["a.jpg, Uploaded", ""]);
    expect(document.querySelector("[aria-live=polite]")).toBe(region);
  });

  it("UploadQueue speaks a retry that fails again", async () => {
    await show(<UploadQueue entries={[upload("failed", "a.jpg")]} />);
    expect(regions()).toEqual([""]);

    await show(<UploadQueue entries={[upload("uploading", "a.jpg")]} />);
    await show(<UploadQueue entries={[upload("failed", "a.jpg")]} />);
    expect(regions()).toEqual(["a.jpg, Failed"]);

    await show(<UploadQueue entries={[upload("uploading", "a.jpg")]} />);
    expect(regions()).toEqual([""]);
  });

  it("MediaViewer speaks the item it moves to, inside its own dialog, and nothing on opening", async () => {
    const items = ["a", "b"].map((key) => ({ key, type: "image" as const, source: { uri: `${key}.jpg` }, alt: "", title: `Photo ${key}` }));
    await show(<MediaViewer visible items={items} onClose={() => {}} />);
    expect(regions()).toEqual([""]);

    await act(async () => {
      document
        .querySelector("[data-testid=media-viewer]")!
        .dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
    });
    expect(regions()).toEqual(["Photo b, 2 of 2"]);
    expect(document.querySelector("[aria-live=polite]")!.closest("[aria-modal=true]")).not.toBeNull();
  });
});
