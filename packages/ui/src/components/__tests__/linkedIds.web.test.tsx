/**
 * The ids that link a trigger to its panel on web (Accordion, Collapsible,
 * Tabs): in the server HTML, after hydration, and after a panel mounts later.
 *
 * Under Expo Router the server renders the app inside `app/+html.tsx` and the
 * client hydrates `#root` alone, so every `useId()` differs between the two
 * (docs/server-guide.md). The suite reproduces that: `renderOnServer` renders
 * the app below a fork the client never sees, with no `document` global, and
 * `hydrate` hydrates the app alone. Each hydration test asserts that premise
 * (the ids did change), so it cannot pass for want of a difference.
 *
 * Set up like collapseHydration.web.test.tsx: react-dom renders
 * react-native-web and the web primitives (Radix) in a jsdom document the
 * suite installs itself.
 */
import React from "react";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><head></head><body></body></html>");
const globals = globalThis as unknown as Record<string, unknown>;
globals.window = dom.window;
globals.document = dom.window.document;
globals.navigator = dom.window.navigator;
for (const name of ["Element", "HTMLElement", "Node", "ShadowRoot", "CSSStyleSheet"]) {
  globals[name] = (dom.window as unknown as Record<string, unknown>)[name];
}
globals.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);

class ReportOnceResizeObserver {
  constructor(private readonly callback: (entries: Array<{ target: Element }>) => void) {}
  observe(target: Element) {
    setTimeout(() => this.callback([{ target }]), 0);
  }
  unobserve() {}
  disconnect() {}
}
(dom.window as unknown as Record<string, unknown>).ResizeObserver = ReportOnceResizeObserver;

// See Collapsible.web.test.tsx for each of these.
jest.mock("react-native", () => ({
  ...jest.requireActual("react-native-web"),
  TurboModuleRegistry: jest.requireActual("react-native").TurboModuleRegistry,
}));
jest.mock("../Icon", () => ({ Icon: () => null, registerIcons: () => {} }));
jest.mock("@rn-primitives/accordion", () => {
  const { dirname, join } = jest.requireActual("path");
  return jest.requireActual(
    join(dirname(require.resolve("@rn-primitives/accordion")), "accordion.web.js"),
  );
});
jest.mock("@rn-primitives/collapsible", () => {
  const { dirname, join } = jest.requireActual("path");
  return jest.requireActual(
    join(dirname(require.resolve("@rn-primitives/collapsible")), "collapsible.web.js"),
  );
});
jest.mock("@rn-primitives/tabs", () => {
  const { dirname, join } = jest.requireActual("path");
  return jest.requireActual(join(dirname(require.resolve("@rn-primitives/tabs")), "tabs.web.js"));
});
jest.mock("../../hooks/useCollapse", () => jest.requireActual("../../hooks/useCollapse.ts"));
jest.mock("../../lib/MotionView", () => jest.requireActual("../../lib/MotionView.tsx"));
jest.mock("../../hooks/useTheme", () => ({
  useTheme: () => ({
    theme: {
      colors: {
        foreground: "#111",
        mutedForeground: "#666",
        muted: "#eee",
        background: "#fff",
        border: "#ddd",
        borderStrong: "#bbb",
        textDim: "#666",
      },
    },
    getShadowStyle: () => ({}),
    getFocusRingStyle: () => ({}),
  }),
}));

// Loaded after the DOM is in place: react-dom and react-native-web read it at
// module scope.
const { act } = require("react") as typeof import("react");
const { createRoot, hydrateRoot } = require("react-dom/client") as typeof import("react-dom/client");
const { renderToString } = require("react-dom/server") as typeof import("react-dom/server");
const { Text } = require("react-native") as typeof import("react-native");
const { Accordion, AccordionContent, AccordionItem, AccordionTrigger } =
  require("../Accordion") as typeof import("../Accordion");
const { Collapsible, CollapsibleContent, CollapsibleTrigger } =
  require("../Collapsible") as typeof import("../Collapsible");
const { Tabs, TabsContent, TabsList, TabsTrigger } = require("../Tabs") as typeof import("../Tabs");
const { idToken } = require("../../hooks/useLinkedId") as typeof import("../../hooks/useLinkedId");

function Faq() {
  return (
    <Accordion type="single" collapsible defaultValue="billing">
      {[
        ["billing", "How does billing work?", "Monthly or yearly, cancel anytime."],
        ["cancel", "Can I cancel anytime?", "Yes, from settings."],
        ["refund", "Do you offer refunds?", "Within 14 days."],
      ].map(([value, question, answer]) => (
        <AccordionItem key={value} value={value}>
          <AccordionTrigger>
            <Text testID={`${value}-trigger`}>{question}</Text>
          </AccordionTrigger>
          <AccordionContent>
            <Text testID={`${value}-panel`}>{answer}</Text>
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}

function Details({ open }: { open: boolean }) {
  return (
    <Collapsible open={open} onOpenChange={() => {}}>
      <CollapsibleTrigger>
        <Text testID="details-trigger">Advanced options</Text>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <Text testID="details-panel">Retries, timeouts and headers.</Text>
      </CollapsibleContent>
    </Collapsible>
  );
}

/** "past due" has a space: an id built from it must not split `aria-controls` in two. */
function Invoices({ value }: { value: string }) {
  return (
    <Tabs value={value} onValueChange={() => {}}>
      <TabsList>
        {["paid", "past due"].map((tab) => (
          <TabsTrigger key={tab} value={tab}>
            <Text testID={`${tab}-trigger`}>{tab}</Text>
          </TabsTrigger>
        ))}
      </TabsList>
      {["paid", "past due"].map((tab) => (
        <TabsContent key={tab} value={tab}>
          <Text testID={`${tab}-panel`}>Invoices: {tab}</Text>
        </TabsContent>
      ))}
    </Tabs>
  );
}

let container: HTMLDivElement;
let root: ReturnType<typeof hydrateRoot> | null;
let recoverableErrors: unknown[];
let consoleError: jest.SpyInstance;

/**
 * The app's markup as Expo Router's server writes it: below a fork the client
 * does not render, and with no `document`.
 */
function renderOnServer(app: React.ReactElement): string {
  const browserDocument = globals.document;
  globals.document = undefined;
  let html: string;
  try {
    html = renderToString(
      <div>
        <header />
        <main>{app}</main>
      </div>,
    );
  } finally {
    globals.document = browserDocument;
  }
  const page = document.createElement("div");
  page.innerHTML = html;
  return page.querySelector("main")!.innerHTML;
}

async function hydrate(app: React.ReactElement) {
  await act(async () => {
    root = hydrateRoot(container, app, {
      onRecoverableError: (error) => recoverableErrors.push(error),
    });
  });
}

const all = (selector: string) => Array.from(container.querySelectorAll<HTMLElement>(selector));
const text = (testId: string) => container.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
const byId = (id: string | null) => all("[id]").filter((element) => element.id === id);

/** Ids that are on more than one element. */
function duplicateIds(): string[] {
  const ids = all("[id]").map((element) => element.id);
  return ids.filter((id, index) => ids.indexOf(id) !== index);
}

/** `attribute="token"` for every `aria-controls` and `aria-labelledby` token that names no element. */
function danglingReferences(elements: HTMLElement[] = all("[aria-controls], [aria-labelledby]")): string[] {
  const dangling: string[] = [];
  for (const element of elements) {
    for (const attribute of ["aria-controls", "aria-labelledby"]) {
      for (const token of (element.getAttribute(attribute) ?? "").split(/\s+/).filter(Boolean)) {
        if (byId(token).length === 0) dangling.push(`${attribute}="${token}"`);
      }
    }
  }
  return dangling;
}

/** What an assistive technology is given: everything outside `aria-hidden`. */
const exposed = (elements: HTMLElement[]) =>
  elements.filter((element) => element.closest("[aria-hidden=\"true\"]") === null);

/**
 * A trigger and its panel name each other: the trigger's `aria-controls` is
 * the panel's `id`, and the panel's `aria-labelledby`, where it has one, is the
 * trigger's `id`. Returns the pair.
 */
function expectLinked(trigger: HTMLElement, panelText: string) {
  const panelId = trigger.getAttribute("aria-controls");
  expect(panelId).toBeTruthy();
  expect(panelId).not.toMatch(/\s/);
  const [panel, ...others] = byId(panelId);
  expect(others).toEqual([]);
  expect(panel).toBeDefined();
  expect(panel.contains(text(panelText))).toBe(true);
  return { triggerId: trigger.id, panelId, panel };
}

const accordionTrigger = (value: string) =>
  text(`${value}-trigger`)!.closest<HTMLElement>("[role=\"button\"]")!;

/**
 * The accordion's links: every visible trigger has an id of its own, the open
 * item's trigger and panel name each other, and a closed item's trigger, whose
 * panel is not in the document, controls nothing.
 */
function expectAccordionLinked(open: string[], closed: string[]) {
  expect(duplicateIds()).toEqual([]);
  expect(danglingReferences(exposed(all("[aria-controls], [aria-labelledby]")))).toEqual([]);
  for (const value of open) {
    const trigger = accordionTrigger(value);
    expect(trigger.id).toBeTruthy();
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    const { panel } = expectLinked(trigger, `${value}-panel`);
    expect(panel.getAttribute("role")).toBe("region");
    expect(panel.getAttribute("aria-labelledby")).toBe(trigger.id);
  }
  for (const value of closed) {
    const trigger = accordionTrigger(value);
    expect(trigger.id).toBeTruthy();
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(trigger.hasAttribute("aria-controls")).toBe(false);
  }
}

const tabTrigger = (value: string) => text(`${value}-trigger`)!.closest<HTMLElement>("[role=\"tab\"]")!;

function expectTabsLinked(selected: string, others: string[]) {
  expect(duplicateIds()).toEqual([]);
  expect(danglingReferences()).toEqual([]);
  const trigger = tabTrigger(selected);
  expect(trigger.id).toBeTruthy();
  expect(trigger.getAttribute("aria-selected")).toBe("true");
  const { panel } = expectLinked(trigger, `${selected}-panel`);
  expect(panel.getAttribute("role")).toBe("tabpanel");
  expect(panel.getAttribute("aria-labelledby")).toBe(trigger.id);
  for (const value of others) {
    expect(tabTrigger(value).id).toBeTruthy();
    expect(tabTrigger(value).hasAttribute("aria-controls")).toBe(false);
    expect(text(`${value}-panel`)).toBeNull();
  }
}

describe("trigger and panel ids on web", () => {
  afterAll(() => {
    dom.window.close();
  });

  beforeEach(() => {
    jest.useFakeTimers();
    recoverableErrors = [];
    consoleError = jest.spyOn(console, "error");
    container = document.createElement("div");
    document.body.appendChild(container);
    root = null;
  });

  afterEach(async () => {
    await act(async () => {
      root?.unmount();
    });
    container.remove();
    consoleError.mockRestore();
    jest.useRealTimers();
  });

  function expectNoHydrationErrors() {
    expect(recoverableErrors).toEqual([]);
    expect(consoleError).not.toHaveBeenCalled();
  }

  describe("Accordion", () => {
    /** The hidden Radix buttons the web primitive renders beside each visible trigger. */
    const hiddenButtons = () => all("button[aria-hidden=\"true\"]");
    const values = ["billing", "cancel", "refund"];
    const triggerIds = () => values.map((value) => accordionTrigger(value).id);

    /**
     * Hydrate the server's markup. The hidden buttons are Radix's own elements
     * and still carry its `useId()` values, so React logs its development-only
     * attribute mismatch for them; the kit cannot reach their props. Returns
     * what was logged.
     */
    async function hydrateFaq() {
      consoleError.mockImplementation(() => {});
      await hydrate(<Faq />);
      expect(recoverableErrors).toEqual([]);
      return consoleError.mock.calls.map((call) => call.join(" ")).join("\n");
    }

    it("links each trigger to its panel in the server HTML, with no id twice", () => {
      container.innerHTML = renderOnServer(<Faq />);

      expectAccordionLinked(["billing"], ["cancel", "refund"]);
      // The hidden buttons are in the markup, each with an id of its own.
      expect(hiddenButtons()).toHaveLength(3);
    });

    it("keeps the links through hydration and moves them to the client's ids", async () => {
      container.innerHTML = renderOnServer(<Faq />);
      const serverIds = triggerIds();

      const logged = await hydrateFaq();

      expectAccordionLinked(["billing"], ["cancel", "refund"]);
      const clientIds = triggerIds();
      // The premise: the server and the client did disagree about every id.
      for (const [index, id] of clientIds.entries()) expect(id).not.toBe(serverIds[index]);
      // None of the kit's ids is part of a mismatch React reported.
      for (const id of [...serverIds, ...clientIds]) expect(logged).not.toContain(id);
    });

    it("leaves the hidden buttons with no id and nothing to control once mounted", async () => {
      container.innerHTML = renderOnServer(<Faq />);
      await hydrateFaq();

      expect(hiddenButtons()).toHaveLength(3);
      for (const button of hiddenButtons()) {
        expect(button.hasAttribute("id")).toBe(false);
        expect(button.hasAttribute("aria-controls")).toBe(false);
      }
      // So nothing in the document, hidden or not, points at a missing id.
      expect(danglingReferences()).toEqual([]);
    });

    it("links a panel that opens after hydration to its trigger", async () => {
      container.innerHTML = renderOnServer(<Faq />);
      await hydrateFaq();

      await act(async () => {
        accordionTrigger("cancel").click();
      });

      // "billing" is still mounted while it closes; its trigger no longer controls it.
      expectAccordionLinked(["cancel"], ["billing", "refund"]);
      expect(danglingReferences()).toEqual([]);

      await act(async () => {
        accordionTrigger("refund").click();
      });
      expectAccordionLinked(["refund"], ["billing", "cancel"]);
      expect(danglingReferences()).toEqual([]);
    });

    it("has the links on the first render of a tree that never hydrated", async () => {
      await act(async () => {
        root = createRoot(container);
        root.render(<Faq />);
      });

      expectAccordionLinked(["billing"], ["cancel", "refund"]);
      expect(danglingReferences()).toEqual([]);
      expectNoHydrationErrors();
    });
  });

  describe("Collapsible", () => {
    const trigger = () => text("details-trigger")!.closest<HTMLElement>("[role=\"button\"]")!;

    it("links the trigger to its content in the server HTML and after hydration", async () => {
      container.innerHTML = renderOnServer(<Details open />);
      expect(duplicateIds()).toEqual([]);
      expect(danglingReferences()).toEqual([]);
      const server = expectLinked(trigger(), "details-panel");

      await hydrate(<Details open />);

      expect(duplicateIds()).toEqual([]);
      expect(danglingReferences()).toEqual([]);
      const client = expectLinked(trigger(), "details-panel");
      expect(client.panelId).not.toBe(server.panelId);
      expectNoHydrationErrors();
    });

    it("controls nothing while closed, and links content that opens after hydration", async () => {
      container.innerHTML = renderOnServer(<Details open={false} />);
      expect(trigger().hasAttribute("aria-controls")).toBe(false);
      expect(all("[id]")).toEqual([]);

      await hydrate(<Details open={false} />);
      expect(trigger().hasAttribute("aria-controls")).toBe(false);

      await act(async () => {
        root!.render(<Details open />);
      });
      expect(duplicateIds()).toEqual([]);
      expect(danglingReferences()).toEqual([]);
      expectLinked(trigger(), "details-panel");

      // Closed again: the content stays mounted while it closes, and the
      // trigger stops pointing at it.
      await act(async () => {
        root!.render(<Details open={false} />);
      });
      expect(trigger().hasAttribute("aria-controls")).toBe(false);
      expectNoHydrationErrors();
    });
  });

  describe("Tabs", () => {
    it("links the selected trigger to its panel in the server HTML and after hydration", async () => {
      container.innerHTML = renderOnServer(<Invoices value="past due" />);
      expectTabsLinked("past due", ["paid"]);
      const serverId = tabTrigger("past due").id;

      await hydrate(<Invoices value="past due" />);

      expectTabsLinked("past due", ["paid"]);
      expect(tabTrigger("past due").id).not.toBe(serverId);
      expectNoHydrationErrors();
    });

    it("links the panel of a tab selected after hydration", async () => {
      container.innerHTML = renderOnServer(<Invoices value="paid" />);
      await hydrate(<Invoices value="paid" />);
      expectTabsLinked("paid", ["past due"]);

      await act(async () => {
        root!.render(<Invoices value="past due" />);
      });

      expectTabsLinked("past due", ["paid"]);
      expectNoHydrationErrors();
    });
  });

  describe("idToken", () => {
    it("leaves letters, digits and hyphens, and writes anything else as its code point", () => {
      expect(idToken("past-due-2")).toBe("past-due-2");
      expect(idToken("past due")).toBe("past_w_due");
      expect(idToken("a_b")).not.toBe(idToken("a b"));
      expect(idToken("a.b")).not.toBe(idToken("a_1a_b"));
      expect(idToken("日本")).toMatch(/^[A-Za-z0-9_-]+$/);
    });
  });
});
