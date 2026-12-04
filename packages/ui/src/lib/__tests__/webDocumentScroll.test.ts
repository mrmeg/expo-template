/**
 * @jest-environment jsdom
 */
import { lockWebDocumentScroll } from "../webDocumentScroll";

function setScrollbar(width: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: 1280 });
  Object.defineProperty(document.documentElement, "clientWidth", { configurable: true, value: 1280 - width });
}

describe("lockWebDocumentScroll", () => {
  beforeEach(() => {
    document.body.style.overflow = "";
    document.body.style.marginRight = "";
    setScrollbar(0);
  });

  it("stops the page scrolling and restores what was there on release", () => {
    document.body.style.overflow = "auto";
    const release = lockWebDocumentScroll();
    expect(document.body.style.overflow).toBe("hidden");
    release();
    expect(document.body.style.overflow).toBe("auto");
  });

  it("makes up for the scrollbar it removes, so nothing shifts sideways", () => {
    setScrollbar(15);
    const release = lockWebDocumentScroll();
    expect(document.body.style.marginRight).toBe("15px");
    release();
    expect(document.body.style.marginRight).toBe("");
  });

  it("adds no margin where scrollbars take no room (phones, overlay scrollbars)", () => {
    const release = lockWebDocumentScroll();
    expect(document.body.style.marginRight).toBe("");
    release();
  });

  it("is counted: nested overlays release in any order", () => {
    const first = lockWebDocumentScroll();
    const second = lockWebDocumentScroll();
    first();
    expect(document.body.style.overflow).toBe("hidden");
    // Releasing twice is harmless.
    first();
    expect(document.body.style.overflow).toBe("hidden");
    second();
    expect(document.body.style.overflow).toBe("");
  });
});
