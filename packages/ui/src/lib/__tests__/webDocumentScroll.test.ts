/**
 * The page lock modal overlays hold under web document scrolling. The React
 * Native preset has no DOM, so the test gives it the few pieces the lock reads.
 */
import { lockWebDocumentScroll } from "../webDocumentScroll";

type FakeBody = { style: { overflow: string; marginRight: string } };

const g = globalThis as unknown as { document?: unknown; window: Record<string, unknown> };
const saved = { document: g.document, innerWidth: g.window.innerWidth, getComputedStyle: g.window.getComputedStyle };
let body: FakeBody;

function page({ scrollbar = 0, bodyMargin = "0px" } = {}) {
  body = { style: { overflow: "", marginRight: "" } };
  g.document = { body, documentElement: { clientWidth: 1280 - scrollbar } };
  g.window.innerWidth = 1280;
  g.window.getComputedStyle = () => ({ marginRight: bodyMargin });
}

afterEach(() => {
  g.document = saved.document;
  g.window.innerWidth = saved.innerWidth;
  g.window.getComputedStyle = saved.getComputedStyle;
});

describe("lockWebDocumentScroll", () => {
  it("stops the page scrolling and restores what was there on release", () => {
    page();
    body.style.overflow = "auto";
    const release = lockWebDocumentScroll();
    expect(body.style.overflow).toBe("hidden");
    release();
    expect(body.style.overflow).toBe("auto");
  });

  it("makes up for the scrollbar it removes, so nothing shifts sideways", () => {
    page({ scrollbar: 15, bodyMargin: "8px" });
    const release = lockWebDocumentScroll();
    expect(body.style.marginRight).toBe("23px");
    release();
    expect(body.style.marginRight).toBe("");
  });

  it("adds no margin where scrollbars take no room (phones, overlay scrollbars)", () => {
    page();
    const release = lockWebDocumentScroll();
    expect(body.style.marginRight).toBe("");
    release();
  });

  it("is counted: nested overlays release in any order", () => {
    page();
    const first = lockWebDocumentScroll();
    const second = lockWebDocumentScroll();
    first();
    expect(body.style.overflow).toBe("hidden");
    // Releasing twice is harmless.
    first();
    expect(body.style.overflow).toBe("hidden");
    second();
    expect(body.style.overflow).toBe("");
  });

  it("does nothing outside the browser", () => {
    g.document = undefined;
    expect(() => lockWebDocumentScroll()()).not.toThrow();
  });
});
