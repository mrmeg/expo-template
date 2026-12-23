/**
 * The ids that link a trigger to its panel on web (Accordion, Collapsible,
 * Tabs): in the server HTML, after hydration, and after a panel mounts later.
 * Three rules hold at every one of those points. No id is on two elements. No
 * `aria-controls` or `aria-labelledby` the kit writes names an element that is
 * not in the document, so a trigger controls its panel only once the panel has
 * mounted (never in the server HTML, where nothing has). And an `id`,
 * `aria-controls` or `aria-labelledby` the caller passes is the one on the
 * element, with the other half's link following the id that is really there.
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
const { Text, View } = require("react-native") as typeof import("react-native");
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

/** What a caller may pass to either half. `aria-controls` is not in React Native's types. */
type LinkProps = { id?: string; "aria-controls"?: string; "aria-labelledby"?: string };
type Overrides = { trigger?: LinkProps; panel?: LinkProps };
type PairProps = Overrides & {
  /** `false`: the panel is not rendered (its data has not arrived). */
  withPanel?: boolean;
};

function Details({ open, trigger, panel, withPanel = true }: { open: boolean } & PairProps) {
  return (
    <Collapsible open={open} onOpenChange={() => {}}>
      <CollapsibleTrigger {...(trigger as object)}>
        <Text testID="details-trigger">Advanced options</Text>
      </CollapsibleTrigger>
      {withPanel && (
        <CollapsibleContent {...(panel as object)}>
          <Text testID="details-panel">Retries, timeouts and headers.</Text>
        </CollapsibleContent>
      )}
    </Collapsible>
  );
}

/** One open accordion item. */
function Question({ trigger, panel, withPanel = true }: PairProps) {
  return (
    <Accordion type="single" collapsible defaultValue="billing">
      <AccordionItem value="billing">
        <AccordionTrigger {...(trigger as object)}>
          <Text testID="billing-trigger">How does billing work?</Text>
        </AccordionTrigger>
        {withPanel && (
          <AccordionContent {...(panel as object)}>
            <Text testID="billing-panel">Monthly or yearly, cancel anytime.</Text>
          </AccordionContent>
        )}
      </AccordionItem>
    </Accordion>
  );
}

/** One selected tab. `listLast` puts the panel above the tab list, as a bottom tab bar does. */
function Plan({ trigger, panel, withPanel = true, listLast = false }: PairProps & { listLast?: boolean }) {
  const list = (
    <TabsList>
      <TabsTrigger value="plan" {...(trigger as object)}>
        <Text testID="plan-trigger">Plan</Text>
      </TabsTrigger>
    </TabsList>
  );
  return (
    <Tabs value="plan" onValueChange={() => {}}>
      {!listLast && list}
      {withPanel && (
        <TabsContent value="plan" {...(panel as object)}>
          <Text testID="plan-panel">Monthly</Text>
        </TabsContent>
      )}
      {listLast && list}
    </Tabs>
  );
}

/**
 * Each value a caller can pass, alone and together. `sound` is false where
 * the caller's own link names an element the fixture does not have.
 */
const OVERRIDES: Array<[string, Overrides, { sound: boolean }]> = [
  ["the trigger's id", { trigger: { id: "own-trigger" } }, { sound: true }],
  ["the trigger's aria-controls", { trigger: { "aria-controls": "own-target" } }, { sound: false }],
  ["the panel's id", { panel: { id: "own-panel" } }, { sound: true }],
  ["the panel's aria-labelledby", { panel: { "aria-labelledby": "own-label" } }, { sound: false }],
  [
    "all four",
    {
      trigger: { id: "own-trigger", "aria-controls": "own-panel" },
      panel: { id: "own-panel", "aria-labelledby": "own-trigger" },
    },
    { sound: true },
  ],
];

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
 * `"server"`: the server's HTML, where no effect has run, so no panel has
 * said it is in the document. `"live"`: a mounted tree.
 */
type Stage = "server" | "live";

/** The panel element that holds `panelText`: its nearest ancestor with an id. */
const panelOf = (panelText: string) => text(panelText)!.closest<HTMLElement>("[id]")!;

/**
 * A trigger and its panel: the panel has one id of its own, and the trigger's
 * `aria-controls` is that id once the tree is live. In the server HTML the
 * trigger controls nothing. Returns the pair.
 */
function expectLinked(trigger: HTMLElement, panelText: string, stage: Stage = "live") {
  const panel = panelOf(panelText);
  expect(panel).not.toBeNull();
  expect(panel.id).not.toMatch(/\s/);
  expect(byId(panel.id)).toEqual([panel]);
  if (stage === "server") expect(trigger.hasAttribute("aria-controls")).toBe(false);
  else expect(trigger.getAttribute("aria-controls")).toBe(panel.id);
  return { triggerId: trigger.id, panelId: panel.id, panel };
}

/**
 * What the caller passed is what the element has, and each default link names
 * the id the other half really has. `labelled`: the kit gives this panel an
 * `aria-labelledby` (Tabs and Accordion; a Collapsible's content has none).
 */
function expectCallerWins(
  trigger: HTMLElement,
  panelText: string,
  { trigger: onTrigger = {}, panel: onPanel = {} }: Overrides,
  stage: Stage,
  { labelled, sound }: { labelled: boolean; sound: boolean },
) {
  const panel = panelOf(panelText);
  if (onTrigger.id) expect(trigger.id).toBe(onTrigger.id);
  if (onPanel.id) expect(panel.id).toBe(onPanel.id);
  expect(panel.id).toBeTruthy();
  expect(trigger.getAttribute("aria-controls")).toBe(
    onTrigger["aria-controls"] ?? (stage === "server" ? null : panel.id),
  );
  expect(panel.getAttribute("aria-labelledby")).toBe(
    onPanel["aria-labelledby"] ?? (labelled ? trigger.id : null),
  );
  if (labelled) expect(trigger.id).toBeTruthy();
  expect(duplicateIds()).toEqual([]);
  if (sound) expect(danglingReferences(exposed(all("[aria-controls], [aria-labelledby]")))).toEqual([]);
}

const accordionTrigger = (value: string) =>
  text(`${value}-trigger`)!.closest<HTMLElement>("[role=\"button\"]")!;

/**
 * The accordion's links: every visible trigger has an id of its own, and the
 * open item's trigger and panel name each other. A closed item's trigger
 * controls its panel exactly while that panel is still in the document (it
 * stays until its close has run), and nothing once it is gone.
 */
function expectAccordionLinked(open: string[], closed: string[], stage: Stage = "live") {
  expect(duplicateIds()).toEqual([]);
  expect(danglingReferences(exposed(all("[aria-controls], [aria-labelledby]")))).toEqual([]);
  for (const value of open) {
    const trigger = accordionTrigger(value);
    expect(trigger.id).toBeTruthy();
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    const { panel } = expectLinked(trigger, `${value}-panel`, stage);
    expect(panel.getAttribute("role")).toBe("region");
    expect(panel.getAttribute("aria-labelledby")).toBe(trigger.id);
  }
  for (const value of closed) {
    const trigger = accordionTrigger(value);
    expect(trigger.id).toBeTruthy();
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    const closing = text(`${value}-panel`);
    expect(trigger.getAttribute("aria-controls")).toBe(closing ? panelOf(`${value}-panel`).id : null);
  }
}

const tabTrigger = (value: string) => text(`${value}-trigger`)!.closest<HTMLElement>("[role=\"tab\"]")!;

function expectTabsLinked(selected: string, others: string[], stage: Stage = "live") {
  expect(duplicateIds()).toEqual([]);
  expect(danglingReferences()).toEqual([]);
  const trigger = tabTrigger(selected);
  expect(trigger.id).toBeTruthy();
  expect(trigger.getAttribute("aria-selected")).toBe("true");
  const { panel } = expectLinked(trigger, `${selected}-panel`, stage);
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

  /**
   * Let an open or a close run to its end on `useCollapse`'s fallbacks (no
   * layout or `transitionend` arrives here). Each stage starts its timer in
   * an effect, so each needs a round of its own.
   */
  async function finishMoving() {
    for (let stage = 0; stage < 4; stage += 1) {
      await act(async () => {
        jest.advanceTimersByTime(700);
      });
    }
  }

  /** Re-render the hydrated tree. */
  async function rerender(app: React.ReactElement) {
    await act(async () => {
      root!.render(app);
    });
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
    async function hydrateFaq(app: React.ReactElement = <Faq />) {
      consoleError.mockImplementation(() => {});
      await hydrate(app);
      expect(recoverableErrors).toEqual([]);
      return consoleError.mock.calls.map((call) => call.join(" ")).join("\n");
    }

    it("links each trigger to its panel in the server HTML, with no id twice", () => {
      container.innerHTML = renderOnServer(<Faq />);

      expectAccordionLinked(["billing"], ["cancel", "refund"], "server");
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

      // "billing" is still mounted while it closes, and its trigger still controls it.
      expectAccordionLinked(["cancel"], ["billing", "refund"]);
      expect(text("billing-panel")).not.toBeNull();
      expect(danglingReferences()).toEqual([]);

      await act(async () => {
        accordionTrigger("refund").click();
      });
      expectAccordionLinked(["refund"], ["billing", "cancel"]);
      expect(danglingReferences()).toEqual([]);

      // Once the closes have run, the panels are gone and so are the links to them.
      await finishMoving();
      expect(text("billing-panel")).toBeNull();
      expect(text("cancel-panel")).toBeNull();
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

    it.each(OVERRIDES)("keeps %s when the caller passes it", async (_name, overrides, { sound }) => {
      const check = (stage: Stage) =>
        expectCallerWins(accordionTrigger("billing"), "billing-panel", overrides, stage, {
          labelled: true,
          sound,
        });

      container.innerHTML = renderOnServer(<Question {...overrides} />);
      check("server");

      await hydrateFaq(<Question {...overrides} />);
      check("live");
    });

    it("gives an open item no aria-controls until its panel is in the document", async () => {
      const trigger = () => accordionTrigger("billing");
      const unlinked = () => {
        expect(trigger().getAttribute("aria-expanded")).toBe("true");
        expect(trigger().hasAttribute("aria-controls")).toBe(false);
        expect(danglingReferences(exposed(all("[aria-controls], [aria-labelledby]")))).toEqual([]);
      };

      container.innerHTML = renderOnServer(<Question withPanel={false} />);
      unlinked();

      await hydrateFaq(<Question withPanel={false} />);
      unlinked();

      // The panel arrives: the link does with it.
      await rerender(<Question />);
      expectAccordionLinked(["billing"], []);
      expect(danglingReferences()).toEqual([]);

      await rerender(<Question withPanel={false} />);
      unlinked();
    });
  });

  describe("Collapsible", () => {
    const trigger = () => text("details-trigger")!.closest<HTMLElement>("[role=\"button\"]")!;

    it("links the trigger to its content in the server HTML and after hydration", async () => {
      container.innerHTML = renderOnServer(<Details open />);
      expect(duplicateIds()).toEqual([]);
      expect(danglingReferences()).toEqual([]);
      const server = expectLinked(trigger(), "details-panel", "server");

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
      await finishMoving();

      // Closed again: the content stays mounted while it closes, and the
      // trigger points at it for exactly that long.
      await act(async () => {
        root!.render(<Details open={false} />);
      });
      expectLinked(trigger(), "details-panel");
      await finishMoving();
      expect(text("details-panel")).toBeNull();
      expect(trigger().hasAttribute("aria-controls")).toBe(false);
      expectNoHydrationErrors();
    });

    it.each(OVERRIDES)("keeps %s when the caller passes it", async (_name, overrides, { sound }) => {
      const check = (stage: Stage) =>
        expectCallerWins(trigger(), "details-panel", overrides, stage, { labelled: false, sound });

      container.innerHTML = renderOnServer(<Details open {...overrides} />);
      check("server");

      await hydrate(<Details open {...overrides} />);
      check("live");
      expectNoHydrationErrors();
    });

    it("gives an open trigger no aria-controls until its content is in the document", async () => {
      const unlinked = () => {
        expect(trigger().getAttribute("aria-expanded")).toBe("true");
        expect(trigger().hasAttribute("aria-controls")).toBe(false);
        expect(danglingReferences()).toEqual([]);
      };

      container.innerHTML = renderOnServer(<Details open withPanel={false} />);
      unlinked();

      await hydrate(<Details open withPanel={false} />);
      unlinked();

      // The content arrives: the link does with it.
      await rerender(<Details open />);
      expectLinked(trigger(), "details-panel");
      expect(danglingReferences()).toEqual([]);

      await rerender(<Details open withPanel={false} />);
      unlinked();
      expectNoHydrationErrors();
    });
  });

  describe("Tabs", () => {
    it("links the selected trigger to its panel in the server HTML and after hydration", async () => {
      container.innerHTML = renderOnServer(<Invoices value="past due" />);
      expectTabsLinked("past due", ["paid"], "server");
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

    it.each(OVERRIDES)("keeps %s when the caller passes it", async (_name, overrides, { sound }) => {
      const check = (stage: Stage) =>
        expectCallerWins(tabTrigger("plan"), "plan-panel", overrides, stage, { labelled: true, sound });

      container.innerHTML = renderOnServer(<Plan {...overrides} />);
      check("server");

      await hydrate(<Plan {...overrides} />);
      check("live");
      expectNoHydrationErrors();
    });

    it("gives a selected tab no aria-controls until its panel is in the document", async () => {
      const unlinked = () => {
        expect(tabTrigger("plan").getAttribute("aria-selected")).toBe("true");
        expect(tabTrigger("plan").hasAttribute("aria-controls")).toBe(false);
        expect(danglingReferences()).toEqual([]);
      };

      container.innerHTML = renderOnServer(<Plan withPanel={false} />);
      unlinked();

      await hydrate(<Plan withPanel={false} />);
      unlinked();

      // The panel arrives: the link does with it.
      await rerender(<Plan />);
      const { panel } = expectLinked(tabTrigger("plan"), "plan-panel");
      expect(panel.getAttribute("aria-labelledby")).toBe(tabTrigger("plan").id);
      expect(danglingReferences()).toEqual([]);

      await rerender(<Plan withPanel={false} />);
      unlinked();
      expectNoHydrationErrors();
    });

    it("keeps the link when the panel or its trigger is replaced in one commit", async () => {
      // The old half leaves the registry and the new one joins it in the same
      // commit: leaving last would drop the link of a panel that is there.
      const app = (key: string, id?: string) => (
        <Tabs value="plan" onValueChange={() => {}}>
          <TabsList>
            <TabsTrigger key={`trigger-${key}`} value="plan">
              <Text testID="plan-trigger">Plan</Text>
            </TabsTrigger>
          </TabsList>
          <TabsContent key={`panel-${key}`} value="plan" {...({ id } as object)}>
            <Text testID="plan-panel">Monthly</Text>
          </TabsContent>
        </Tabs>
      );
      container.innerHTML = renderOnServer(app("a"));
      await hydrate(app("a"));
      const before = panelOf("plan-panel");

      for (const next of [app("b"), app("c", "own-panel"), app("d")]) {
        await rerender(next);
        const { panel } = expectLinked(tabTrigger("plan"), "plan-panel");
        expect(panel).not.toBe(before);
        expect(panel.getAttribute("aria-labelledby")).toBe(tabTrigger("plan").id);
        expect(duplicateIds()).toEqual([]);
        expect(danglingReferences()).toEqual([]);
      }
      expectNoHydrationErrors();
    });

    it("links a panel drawn by the caller's own element (`asChild`)", async () => {
      const app = (value: string) => (
        <Tabs value={value} onValueChange={() => {}}>
          <TabsList>
            {["plan", "team"].map((tab) => (
              <TabsTrigger key={tab} value={tab}>
                <Text testID={`${tab}-trigger`}>{tab}</Text>
              </TabsTrigger>
            ))}
          </TabsList>
          {["plan", "team"].map((tab) => (
            <TabsContent key={tab} value={tab} asChild>
              <View>
                <Text testID={`${tab}-panel`}>Panel: {tab}</Text>
              </View>
            </TabsContent>
          ))}
        </Tabs>
      );
      container.innerHTML = renderOnServer(app("plan"));
      expect(text("plan-panel")).not.toBeNull();
      await hydrate(app("plan"));
      expectLinked(tabTrigger("plan"), "plan-panel");

      await rerender(app("team"));
      expect(text("plan-panel")).toBeNull();
      expectLinked(tabTrigger("team"), "team-panel");
      expect(tabTrigger("plan").hasAttribute("aria-controls")).toBe(false);
      expect(danglingReferences()).toEqual([]);
      expectNoHydrationErrors();
    });

    it("links under Strict Mode, which runs every effect twice", async () => {
      const app = (value: string) => (
        <React.StrictMode>
          <Invoices value={value} />
        </React.StrictMode>
      );
      container.innerHTML = renderOnServer(app("paid"));
      await hydrate(app("paid"));
      expectTabsLinked("paid", ["past due"]);

      await rerender(app("past due"));
      expectTabsLinked("past due", ["paid"]);
      expect(recoverableErrors).toEqual([]);
    });

    it("names no trigger from a panel the server renders before its tab list", async () => {
      // A panel rendered first cannot know the id its trigger will have, and
      // no link is better than one that may name nothing.
      container.innerHTML = renderOnServer(<Plan listLast trigger={{ id: "own-trigger" }} />);
      expect(panelOf("plan-panel").hasAttribute("aria-labelledby")).toBe(false);
      expect(danglingReferences()).toEqual([]);

      await hydrate(<Plan listLast trigger={{ id: "own-trigger" }} />);
      expect(panelOf("plan-panel").getAttribute("aria-labelledby")).toBe("own-trigger");
      expectLinked(tabTrigger("plan"), "plan-panel");
      expect(danglingReferences()).toEqual([]);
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
