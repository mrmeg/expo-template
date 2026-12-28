/**
 * Arrow keys follow the order on screen, against a real jsdom document,
 * `react-dom/client`, `react-native-web`, Radix and the web builds of the
 * primitives.
 *
 * Radix sorts a group's items by where their `data-radix-collection-item`
 * elements sit in the document. react-native-web drops `data-*` props, so the
 * items the kit draws had none and Radix kept them in the order they last
 * rendered: an item that rendered by itself, for a focus ring or a highlight,
 * went to the end.
 */
import React from "react";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><head></head><body></body></html>", { url: "https://kit.test/" });
const globals = globalThis as unknown as Record<string, unknown>;
globals.window = dom.window;
globals.document = dom.window.document;
globals.navigator = dom.window.navigator;
globals.localStorage = dom.window.localStorage;
for (const name of [
  "Element",
  "HTMLElement",
  "HTMLButtonElement",
  "HTMLInputElement",
  "HTMLFormElement",
  "SVGElement",
  "Node",
  "NodeFilter",
  "Event",
  "CustomEvent",
  "KeyboardEvent",
  "MouseEvent",
  "FocusEvent",
  "MutationObserver",
  "ShadowRoot",
  "CSSStyleSheet",
  "DOMRect",
]) {
  globals[name] = (dom.window as unknown as Record<string, unknown>)[name];
}
globals.PointerEvent = dom.window.MouseEvent;
globals.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
globals.ResizeObserver = (dom.window as unknown as Record<string, unknown>).ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
dom.window.Element.prototype.scrollIntoView = () => {};

/** Jest resolves the packages' native build; this reads the web build beside it. */
function mockWebPrimitive(name: "dropdown-menu" | "radio-group" | "tabs" | "toggle-group") {
  const path = require("node:path") as typeof import("node:path");
  return jest.requireActual(path.join(path.dirname(require.resolve(`@rn-primitives/${name}`)), `${name}.web.js`));
}

jest.mock("react-native", () => ({
  ...jest.requireActual("react-native-web"),
  TurboModuleRegistry: jest.requireActual("react-native").TurboModuleRegistry,
}));
jest.mock("@rn-primitives/radio-group", () => mockWebPrimitive("radio-group"));
jest.mock("@rn-primitives/tabs", () => mockWebPrimitive("tabs"));
jest.mock("@rn-primitives/toggle-group", () => mockWebPrimitive("toggle-group"));
// The engine directly: the lazy wrapper around it is not what is under test.
jest.mock("../overlayPrimitives/dropdownMenu", () => mockWebPrimitive("dropdown-menu"));
jest.mock("../WebPortal", () => jest.requireActual("../WebPortal.tsx"));
jest.mock("../nativeSegmentedControl", () => ({ NativeSegmentedControl: () => null }));
jest.mock("../Icon", () => ({ Icon: () => null, registerIcons: () => {} }));
jest.mock("../../lib/MotionView", () => jest.requireActual("../../lib/MotionView.tsx"));
jest.mock("../../hooks/useReduceMotion", () => ({ useReducedMotion: () => true }));
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaInsetsContext: require("react").createContext(null),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock("react-native-screens", () => ({
  FullWindowOverlay: ({ children }: { children: React.ReactNode }) => children,
}));

// Loaded after the DOM is in place: react-dom and react-native-web read it at
// module scope.
const { act } = require("react") as typeof import("react");
const { createRoot } = require("react-dom/client") as typeof import("react-dom/client");
const { Pressable, Text } = require("react-native") as typeof import("react-native");
const Menu = require("../DropdownMenu") as typeof import("../DropdownMenu");
const { RadioGroup, RadioGroupItem } = require("../RadioGroup") as typeof import("../RadioGroup");
const { Tabs, TabsList, TabsTrigger } = require("../Tabs") as typeof import("../Tabs");
const { ThemeSelector } = require("../ThemeSelector") as typeof import("../ThemeSelector");
const { ToggleGroup, ToggleGroupItem } = require("../ToggleGroup") as typeof import("../ToggleGroup");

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

const render = (element: React.ReactElement) => act(async () => root.render(element));
const byId = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!;
const focused = () => (document.activeElement as HTMLElement | null)?.dataset.testid;
/** Radix moves focus in a timeout. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const focus = (id: string) =>
  act(async () => {
    byId(id).focus();
    await settle();
  });

/** Presses `key` once per step and returns where focus was after each. */
async function walk(key: string, steps: number) {
  const path: (string | undefined)[] = [];
  for (let step = 0; step < steps; step += 1) {
    await act(async () => {
      document.activeElement?.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
      await settle();
    });
    path.push(focused());
  }
  return path;
}

const IDS = ["a", "b", "c", "d"];
const GROUPS: [string, React.ReactElement][] = [
  [
    "ToggleGroup",
    <ToggleGroup key="g" type="single" value="b" onValueChange={() => {}}>
      {IDS.map((id) => (
        <ToggleGroupItem key={id} value={id} testID={id}><Text>{id}</Text></ToggleGroupItem>
      ))}
    </ToggleGroup>,
  ],
  [
    "RadioGroup",
    <RadioGroup key="g" value="b" onValueChange={() => {}}>
      {IDS.map((id) => <RadioGroupItem key={id} value={id} testID={id} label={id} />)}
    </RadioGroup>,
  ],
  [
    "Tabs",
    <Tabs key="g" value="b" onValueChange={() => {}}>
      <TabsList>
        {IDS.map((id) => <TabsTrigger key={id} value={id} testID={id}><Text>{id}</Text></TabsTrigger>)}
      </TabsList>
    </Tabs>,
  ],
];

it.each(GROUPS)("%s: the same after leaving the group and coming back", async (_name, group) => {
  await render(<>{group}<Pressable testID="outside" accessibilityRole="button" /></>);
  await focus("b");
  expect(await walk("ArrowRight", 4)).toEqual(["c", "d", "a", "b"]);

  await focus("outside");
  await focus("b");
  expect(await walk("ArrowRight", 4)).toEqual(["c", "d", "a", "b"]);

  await focus("outside");
  await focus("b");
  expect(await walk("ArrowLeft", 4)).toEqual(["a", "d", "c", "b"]);
});

describe("a disabled item", () => {
  /** `b` is disabled; returns what the group asked its owner to select. */
  async function renderGroup(kind: "tabs" | "radio", disabled = true) {
    const chosen: string[] = [];
    function App({ off }: { off: boolean }) {
      const [value, setValue] = React.useState("a");
      const choose = (next: string) => {
        chosen.push(next);
        setValue(next);
      };
      return kind === "tabs" ? (
        <Tabs value={value} onValueChange={choose}>
          <TabsList>
            {["a", "b", "c"].map((id) => (
              <TabsTrigger key={id} value={id} testID={id} disabled={off && id === "b"}>
                <Text testID={`${id}-label`}>{id}</Text>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      ) : (
        <RadioGroup value={value} onValueChange={choose}>
          {["a", "b", "c"].map((id) => (
            <RadioGroupItem key={id} value={id} testID={id} label={id} disabled={off && id === "b"} />
          ))}
        </RadioGroup>
      );
    }
    await render(<App off={disabled} />);
    return { chosen, setDisabled: (off: boolean) => render(<App off={off} />) };
  }
  const press = (id: string) =>
    act(async () => {
      byId(id).dispatchEvent(new dom.window.MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 }));
      byId(id).click();
      await settle();
    });
  const key = (name: string) =>
    act(async () => {
      document.activeElement?.dispatchEvent(new dom.window.KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }));
      await settle();
    });
  const ringed = (id: string) =>
    [byId(id), ...byId(id).querySelectorAll<HTMLElement>("*")].some((el) =>
      dom.window.getComputedStyle(el).boxShadow.includes("0 0 0 3px"));

  it("Tabs: no press, focus or key opens it", async () => {
    const { chosen, setDisabled } = await renderGroup("tabs");
    await press("b-label");
    await focus("b");
    await key(" ");
    await key("Enter");
    expect(chosen).toEqual([]);
    expect(byId("a").getAttribute("aria-selected")).toBe("true");
    expect(byId("b").getAttribute("aria-disabled")).toBe("true");

    await setDisabled(false);
    await press("b-label");
    expect(chosen).toEqual(["b"]);
  });

  it.each(["tabs", "radio"] as const)("%s: the arrows pass over it, and the ring shows where they are", async (kind) => {
    const { chosen } = await renderGroup(kind);
    await focus("a");
    expect(await walk("ArrowRight", 1)).toEqual(["b"]);
    expect(ringed("b")).toBe(true);
    expect(chosen).toEqual([]);
    expect(await walk("ArrowRight", 1)).toEqual(["c"]);
    expect(ringed("b")).toBe(false);
  });
});

it("ThemeSelector: one Tab stop, and the arrows choose and wrap", async () => {
  const chosen: string[] = [];
  function App() {
    const [value, setValue] = React.useState<"system" | "light" | "dark">("system");
    return (
      <ThemeSelector
        testID="t"
        value={value}
        onValueChange={(next) => {
          chosen.push(next);
          setValue(next);
        }}
      />
    );
  }
  await render(<App />);
  const stops = () => ["system", "light", "dark"].filter((option) => byId(`t-${option}`).tabIndex === 0);
  expect(stops()).toEqual(["system"]);

  await focus("t-system");
  expect(await walk("ArrowRight", 3)).toEqual(["t-light", "t-dark", "t-system"]);
  expect(await walk("ArrowLeft", 1)).toEqual(["t-dark"]);
  expect(chosen).toEqual(["light", "dark", "system", "dark"]);
  expect(stops()).toEqual(["dark"]);
});

it("DropdownMenu: every kind of item, down and back up, and one that arrives later", async () => {
  const App = ({ extra }: { extra: boolean }) => (
    <Menu.DropdownMenu>
      <Menu.DropdownMenuTrigger testID="trigger"><Text>Open</Text></Menu.DropdownMenuTrigger>
      <Menu.DropdownMenuContent>
        <Menu.DropdownMenuItem testID="item"><Text>Item</Text></Menu.DropdownMenuItem>
        {extra ? <Menu.DropdownMenuItem testID="extra"><Text>Extra</Text></Menu.DropdownMenuItem> : null}
        <Menu.DropdownMenuCheckboxItem testID="checkbox" checked={false} onCheckedChange={() => {}}>
          <Text>Checkbox</Text>
        </Menu.DropdownMenuCheckboxItem>
        <Menu.DropdownMenuRadioGroup value="r" onValueChange={() => {}}>
          <Menu.DropdownMenuRadioItem testID="radio" value="r"><Text>Radio</Text></Menu.DropdownMenuRadioItem>
        </Menu.DropdownMenuRadioGroup>
        <Menu.DropdownMenuSub>
          <Menu.DropdownMenuSubTrigger testID="sub"><Text>Sub</Text></Menu.DropdownMenuSubTrigger>
        </Menu.DropdownMenuSub>
      </Menu.DropdownMenuContent>
    </Menu.DropdownMenu>
  );
  await render(<App extra={false} />);
  await act(async () => {
    byId("trigger").dispatchEvent(new dom.window.MouseEvent("pointerdown", { bubbles: true, button: 0 }));
    byId("trigger").click();
    await settle();
  });
  await focus("item");
  expect(await walk("ArrowDown", 3)).toEqual(["checkbox", "radio", "sub"]);
  expect(await walk("ArrowUp", 3)).toEqual(["radio", "checkbox", "item"]);

  await render(<App extra />);
  expect(await walk("ArrowDown", 4)).toEqual(["extra", "checkbox", "radio", "sub"]);
});
