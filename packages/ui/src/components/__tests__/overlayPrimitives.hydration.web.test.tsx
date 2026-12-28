/**
 * Server-rendered markup and first client hydration for web overlays match with
 * zero hydration warnings — both when the overlay chunk is still loading and
 * when `preloadOverlays()` already resolved before `hydrateRoot`.
 */
import { dirname, join } from "node:path";
import React from "react";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><head></head><body></body></html>");
const globals = globalThis as unknown as Record<string, unknown>;
globals.window = dom.window;
globals.document = dom.window.document;
globals.navigator = dom.window.navigator;
for (const name of [
  "CSSStyleSheet",
  "CustomEvent",
  "Element",
  "Event",
  "HTMLElement",
  "HTMLInputElement",
  "MutationObserver",
  "Node",
  "NodeFilter",
  "ShadowRoot",
]) {
  globals[name] = (dom.window as unknown as Record<string, unknown>)[name];
}
globals.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
globals.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

jest.mock("react-native", () => ({
  ...jest.requireActual("react-native-web"),
  TurboModuleRegistry: jest.requireActual("react-native").TurboModuleRegistry,
}));
jest.mock("../Icon", () => ({ Icon: () => null, registerIcons: () => {} }));

const { act } = require("react") as typeof import("react");
const { hydrateRoot } = require("react-dom/client") as typeof import("react-dom/client");
const { renderToString } = require("react-dom/server") as typeof import("react-dom/server");
const { Text, View } = require("react-native") as typeof import("react-native");
const { createOverlayLoader } = require("../overlayPrimitives/overlayLoader") as typeof import("../overlayPrimitives/overlayLoader");
const { createLazyOverlayHelpers } = require("../overlayPrimitives/lazyPart") as typeof import("../overlayPrimitives/lazyPart");

function createSimpleEngine() {
  const Root = ({ children }: { children?: React.ReactNode }) => React.createElement(View, null, children);
  const Trigger = React.forwardRef<unknown, { children?: React.ReactNode }>(({ children }, ref) =>
    React.createElement(View, { ref: ref as never, role: "button", tabIndex: 0 }, children),
  );
  const Content = () => null;
  const Value = ({ placeholder }: { placeholder?: string }) => React.createElement(Text, null, placeholder);
  const Portal = () => null;
  return {
    dialog: { Root, Trigger, Content, useRootContext: () => ({ open: false, onOpenChange: () => {} }) },
    select: { Root, Trigger, Value, Portal, useRootContext: () => ({ open: false, onOpenChange: () => {} }) },
  };
}

/** Jest resolves the packages' native build; this reads the web build beside it. */
function requireWebPrimitive(name: "popover" | "tooltip") {
  const entry = require.resolve(`@rn-primitives/${name}`);
  return jest.requireActual(join(dirname(entry), `${name}.web.js`));
}

describe("web overlay SSR and hydration parity", () => {
  let consoleError: jest.SpyInstance;

  beforeEach(() => {
    consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    consoleError.mockRestore();
    document.body.innerHTML = "";
  });

  it("hydrates without warnings whether the chunk loads after mount or was preloaded beforehand", async () => {
    const engine = createSimpleEngine();
    const loader = createOverlayLoader(() => Promise.resolve(engine));
    const { lazyRoot, lazyPart, preloadOverlays } = createLazyOverlayHelpers(loader);
    const DialogRoot = lazyRoot("dialog", "Root");
    const DialogTrigger = lazyPart("dialog", "Trigger");
    const DialogContent = lazyPart("dialog", "Content");
    const SelectRoot = lazyRoot("select", "Root");
    const SelectTrigger = lazyPart("select", "Trigger");
    const SelectValue = lazyPart("select", "Value");

    const tree = React.createElement(
      View,
      null,
      React.createElement(
        DialogRoot,
        null,
        React.createElement(DialogTrigger, null, React.createElement(Text, null, "Open")),
        React.createElement(DialogContent, null),
      ),
      React.createElement(
        SelectRoot,
        null,
        React.createElement(
          SelectTrigger,
          null,
          React.createElement(SelectValue, { placeholder: "Pick one" }),
        ),
      ),
    );

    // Case 1: engine not loaded yet during SSR and hydration.
    const serverHtml = renderToString(tree);
    const host1 = document.createElement("div");
    host1.innerHTML = serverHtml;
    document.body.appendChild(host1);

    let root1: ReturnType<typeof hydrateRoot> | null = null;
    await act(async () => {
      root1 = hydrateRoot(host1, tree);
      await Promise.resolve();
    });
    expect(consoleError).not.toHaveBeenCalled();
    await act(async () => {
      root1?.unmount();
    });

    // Case 2: engine ALREADY preloaded before hydrateRoot — server snapshot must still match.
    await preloadOverlays();
    expect(loader.getSnapshot()).toBe(engine);

    const serverHtmlAfterPreload = renderToString(tree);
    expect(serverHtmlAfterPreload).toBe(serverHtml);

    const host2 = document.createElement("div");
    host2.innerHTML = serverHtmlAfterPreload;
    document.body.appendChild(host2);

    let root2: ReturnType<typeof hydrateRoot> | null = null;
    await act(async () => {
      root2 = hydrateRoot(host2, tree);
      await Promise.resolve();
    });
    expect(consoleError).not.toHaveBeenCalled();
    await act(async () => {
      root2?.unmount();
    });
  });

  it("keeps keyboard focus on the trigger when the chunk replaces it, and takes none otherwise", async () => {
    const engine = createSimpleEngine();
    let arrive!: (value: typeof engine) => void;
    const loader = createOverlayLoader(
      () =>
        new Promise<typeof engine>((resolve) => {
          arrive = resolve;
        }),
    );
    const { lazyRoot, lazyPart } = createLazyOverlayHelpers(loader);
    const DialogRoot = lazyRoot("dialog", "Root");
    const DialogTrigger = lazyPart("dialog", "Trigger");
    const trigger = (label: string) =>
      React.createElement(
        DialogRoot,
        { key: label },
        React.createElement(DialogTrigger, null, React.createElement(Text, null, label)),
      );
    const tree = React.createElement(View, null, trigger("First"), trigger("Second"));

    const host = document.createElement("div");
    host.innerHTML = renderToString(tree);
    document.body.appendChild(host);
    let root: ReturnType<typeof hydrateRoot> | null = null;
    await act(async () => {
      root = hydrateRoot(host, tree);
    });

    const secondBefore = host.querySelectorAll<HTMLElement>("[role=button], button")[1];
    secondBefore.focus();
    expect(document.activeElement).toBe(secondBefore);

    await act(async () => {
      arrive(engine);
      await Promise.resolve();
    });

    const secondAfter = host.querySelectorAll<HTMLElement>("[role=button], button")[1];
    expect(secondAfter).not.toBe(secondBefore);
    expect(secondAfter.textContent).toBe("Second");
    expect(document.activeElement).toBe(secondAfter);
    await act(async () => {
      root?.unmount();
    });
  });

  it("loads as it renders around a text field, so the chunk never replaces one being typed in", async () => {
    const engine = createSimpleEngine();
    const loadModule = jest.fn(async () => engine);
    const { lazyRoot, lazyPart } = createLazyOverlayHelpers(createOverlayLoader(loadModule));
    const DialogRoot = lazyRoot("dialog", "Root");
    const DialogTrigger = lazyPart("dialog", "Trigger");
    const overlay = (child: React.ReactElement) =>
      React.createElement(DialogRoot, null, React.createElement(DialogTrigger, null, child));

    const host = document.createElement("div");
    document.body.appendChild(host);
    const { createRoot } = require("react-dom/client") as typeof import("react-dom/client");
    const root = createRoot(host);
    await act(async () => {
      root.render(overlay(React.createElement("input", { type: "checkbox", readOnly: true })));
    });
    expect(loadModule).not.toHaveBeenCalled();
    await act(async () => {
      root.render(React.createElement(View, null, overlay(React.createElement("input"))));
    });
    expect(loadModule).toHaveBeenCalledTimes(1);

    const field = host.querySelector("input") as HTMLInputElement;
    field.focus();
    await act(async () => {
      await Promise.resolve();
    });
    expect(host.querySelector("input")).toBe(field);
    expect(document.activeElement).toBe(field);
    await act(async () => {
      root.unmount();
    });
  });

  describe("a dialog the app opened, whose chunk failed to load", () => {
    async function openWhileUnreachable() {
      const engine = { dialog: { ...createSimpleEngine().dialog, Content: () => <Text>Discard changes?</Text> } };
      let reachable = false;
      const loadModule = jest.fn(async () => {
        if (!reachable) throw new Error("offline");
        return engine;
      });
      const { lazyRoot, lazyPart } = createLazyOverlayHelpers(createOverlayLoader(loadModule));
      const Root = lazyRoot("dialog", "Root") as React.ElementType;
      const Content = lazyPart("dialog", "Content") as React.ElementType;
      const host = document.createElement("div");
      document.body.appendChild(host);
      const { createRoot } = require("react-dom/client") as typeof import("react-dom/client");
      const root = createRoot(host);
      const show = (open: boolean) =>
        act(async () => {
          root.render(
            <View>
              <button onClick={(event) => event.stopPropagation()}>Cancel</button>
              <Root open={open}>
                <Content />
              </Root>
            </View>,
          );
        });
      await show(true);
      expect(loadModule).toHaveBeenCalledTimes(1);
      return {
        loadModule,
        show,
        reconnect: () => (reachable = true),
        press: () => act(async () => host.querySelector("button")?.click()),
        comeOnline: () => act(async () => void dom.window.dispatchEvent(new dom.window.Event("online"))),
        text: () => host.textContent,
        unmount: () => act(async () => root.unmount()),
      };
    }

    it.each(["press", "comeOnline"] as const)("shows it after the next %s once the chunk can be reached", async (again) => {
      const dialog = await openWhileUnreachable();
      await dialog[again]();
      expect(dialog.loadModule).toHaveBeenCalledTimes(2);
      expect(dialog.text()).not.toContain("Discard changes?");
      dialog.reconnect();
      await dialog[again]();
      expect(dialog.text()).toContain("Discard changes?");
      await dialog.press();
      expect(dialog.loadModule).toHaveBeenCalledTimes(3);
      await dialog.unmount();
    });

    it("stops asking once the app closes it", async () => {
      const dialog = await openWhileUnreachable();
      await dialog.show(false);
      await dialog.press();
      await dialog.comeOnline();
      expect(dialog.loadModule).toHaveBeenCalledTimes(1);
      await dialog.unmount();
    });
  });

  describe("a chunk that arrives while the user is in a text field", () => {
    async function mountSearch(place: "inside the trigger" | "beside the trigger") {
      const engine = { popover: requireWebPrimitive("popover") } as unknown as Record<"popover", Record<string, React.ElementType>>;
      let arrive!: (value: typeof engine) => void;
      const loader = createOverlayLoader(() => new Promise<typeof engine>((resolve) => (arrive = resolve)));
      const { lazyRoot, lazyPart } = createLazyOverlayHelpers(loader);
      const Root = lazyRoot("popover", "Root") as React.ElementType;
      const Trigger = lazyPart("popover", "Trigger") as React.ElementType;
      const inside = place === "inside the trigger";
      const fields = (
        <View>
          <input aria-label="Notes" />
          <input aria-label="Search" defaultValue="nandu" />
          <input aria-label="Email" type="email" />
        </View>
      );
      const host = document.createElement("div");
      document.body.appendChild(host);
      const { createRoot } = require("react-dom/client") as typeof import("react-dom/client");
      const root = createRoot(host);
      await act(async () => {
        root.render(
          <Root>
            <Trigger asChild={inside}>{inside ? fields : <Text>Results</Text>}</Trigger>
            {inside ? null : fields}
          </Root>,
        );
      });
      const field = (name: string) => host.querySelector<HTMLInputElement>(`[aria-label=${name}]`) as HTMLInputElement;
      return {
        field,
        arrive: () => act(async () => arrive(engine)),
        unmount: () => act(async () => root.unmount()),
      };
    }

    it.each(["inside the trigger", "beside the trigger"] as const)(
      "keeps the focus and the caret in a field %s",
      async (place) => {
        const { field, arrive, unmount } = await mountSearch(place);
        const before = field("Search");
        before.focus();
        before.setSelectionRange(1, 3);
        await arrive();
        const after = field("Search");
        expect(after).not.toBe(before);
        expect(document.activeElement).toBe(after);
        expect([after.selectionStart, after.selectionEnd]).toEqual([1, 3]);
        await unmount();
      },
    );

    it("keeps the focus in a field that has no selection", async () => {
      const { field, arrive, unmount } = await mountSearch("inside the trigger");
      field("Email").focus();
      await arrive();
      expect(document.activeElement).toBe(field("Email"));
      await unmount();
    });

    it("takes no focus when the user is elsewhere", async () => {
      const { field, arrive, unmount } = await mountSearch("inside the trigger");
      field("Search").focus();
      const other = document.body.appendChild(document.createElement("input"));
      other.focus();
      await arrive();
      expect(document.activeElement).toBe(other);
      await unmount();
    });
  });

  it.each([
    ["pointer", "pointerdown", "pointerup"],
    ["key", "keydown", "keyup"],
  ])("does not replace the trigger while a %s is down on it", async (_name, down, up) => {
    jest.useFakeTimers();
    const engine = createSimpleEngine();
    let arrive!: (value: typeof engine) => void;
    const loader = createOverlayLoader(() => new Promise<typeof engine>((resolve) => (arrive = resolve)));
    const { lazyRoot, lazyPart } = createLazyOverlayHelpers(loader);
    const DialogRoot = lazyRoot("dialog", "Root");
    const DialogTrigger = lazyPart("dialog", "Trigger");
    const { createRoot } = require("react-dom/client") as typeof import("react-dom/client");
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(React.createElement(DialogRoot, null, React.createElement(DialogTrigger, null, "Open")));
    });
    const trigger = () => host.querySelector("[role=button], button") as HTMLElement;
    const pressed = trigger();
    const send = (type: string) => pressed.dispatchEvent(new dom.window.Event(type, { bubbles: true }));

    void loader.load();
    send(down);
    await act(async () => arrive(engine));
    expect(trigger()).toBe(pressed);

    send(up);
    await act(async () => {
      jest.advanceTimersByTime(20);
    });
    // Time for the click that follows.
    expect(trigger()).toBe(pressed);
    await act(async () => {
      jest.advanceTimersByTime(100);
    });
    expect(loader.getSnapshot()).toBe(engine);
    expect(trigger()).not.toBe(pressed);
    await act(async () => {
      root.unmount();
    });
    jest.useRealTimers();
  });

  it.each([
    ["shows a tooltip for a pointer resting on its trigger when the chunk arrives", false],
    ["shows none once the pointer has left", true],
  ])("%s", async (_name, leaves) => {
    globals.PointerEvent ??= dom.window.PointerEvent ?? dom.window.MouseEvent;
    const moved = jest.fn();
    const simple = createSimpleEngine();
    const engine = {
      tooltip: {
        Root: simple.dialog.Root,
        Trigger: React.forwardRef<HTMLButtonElement, { children?: React.ReactNode }>(({ children }, ref) =>
          React.createElement("button", { ref, onPointerMove: moved }, children),
        ),
      },
    };
    let arrive!: (value: typeof engine) => void;
    const loader = createOverlayLoader(() => new Promise<typeof engine>((resolve) => (arrive = resolve)));
    const { lazyRoot, lazyPart } = createLazyOverlayHelpers(loader);
    const Root = lazyRoot("tooltip", "Root");
    const Trigger = lazyPart("tooltip", "Trigger");
    const { createRoot } = require("react-dom/client") as typeof import("react-dom/client");
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(React.createElement(Root, null, React.createElement(Trigger, null, "Help")));
    });
    const trigger = host.querySelector("[role=button], button") as HTMLElement;
    const send = (type: string) =>
      trigger.dispatchEvent(new dom.window.MouseEvent(type, { bubbles: true, relatedTarget: document.body }));
    // React makes enter and leave out of these.
    send("pointerover");
    if (leaves) send("pointerout");
    await act(async () => arrive(engine));
    expect(moved).toHaveBeenCalledTimes(leaves ? 0 : 1);
    await act(async () => {
      root.unmount();
    });
  });

  describe("a button with both a tooltip and a popover, on the real primitives", () => {
    async function mountBoth() {
      const engine = {
        popover: requireWebPrimitive("popover"),
        tooltip: requireWebPrimitive("tooltip"),
      } as unknown as Record<"popover" | "tooltip", Record<string, React.ElementType>>;
      let arrive!: (value: typeof engine) => void;
      const loader = createOverlayLoader(
        () =>
          new Promise<typeof engine>((resolve) => {
            arrive = resolve;
          }),
      );
      const { lazyRoot, lazyPart } = createLazyOverlayHelpers(loader);
      const h = React.createElement;
      const tooltipTrigger = h(
        lazyPart("tooltip", "Trigger"),
        { asChild: true },
        h(lazyPart("popover", "Trigger"), null, h(Text, null, "Filters")),
      );
      const tree = h(
        lazyRoot("popover", "Root"),
        null,
        h(
          lazyRoot("tooltip", "Root"),
          null,
          tooltipTrigger,
          h(lazyPart("tooltip", "Portal"), null, h(lazyPart("tooltip", "Content"), null, h(Text, null, "Filter the list"))),
        ),
        h(lazyPart("popover", "Portal"), null, h(lazyPart("popover", "Content"), null, h(Text, null, "Filter form"))),
      );

      const host = document.createElement("div");
      document.body.appendChild(host);
      const { createRoot } = require("react-dom/client") as typeof import("react-dom/client");
      const root = createRoot(host);
      await act(async () => {
        root.render(tree);
      });
      const button = host.querySelector<HTMLElement>("[role=button], button");
      if (!button) throw new Error("the trigger is missing while the chunk loads");

      return {
        button,
        // React builds pointer enter from pointerover.
        hover: () =>
          act(async () => {
            button.dispatchEvent(
              new dom.window.MouseEvent("pointerover", { bubbles: true, relatedTarget: document.body }),
            );
          }),
        press: () => act(async () => button.click()),
        arrive: () =>
          act(async () => {
            arrive(engine);
            await Promise.resolve();
          }),
        unmount: () => act(async () => root.unmount()),
      };
    }

    const shown = () => document.body.textContent ?? "";

    it("opens the popover for a press made while the chunk loads", async () => {
      const both = await mountBoth();
      await both.press();
      await both.arrive();
      expect(shown()).toContain("Filter form");
      await both.unmount();
    });

    it("does not open the popover for a pointer that only rests on the button while the chunk loads", async () => {
      const both = await mountBoth();
      await both.hover();
      await both.arrive();
      expect(shown()).toBe("Filters");
      await both.unmount();
    });

    it("shows the tooltip once the chunk arrives when the button has keyboard focus", async () => {
      const both = await mountBoth();
      both.button.focus();
      await both.arrive();
      expect(document.activeElement?.textContent).toBe("Filters");
      expect(shown()).toContain("Filter the list");
      expect(shown()).not.toContain("Filter form");
      await both.unmount();
    });
  });
});
