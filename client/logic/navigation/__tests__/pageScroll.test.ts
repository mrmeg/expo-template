import {
  classifyRouteChange,
  createPageScrollController,
  isPageHeld,
  normalizePath,
  traversalFromPopState,
  type PageScrollEnvironment,
  type PageScrollOptions,
} from "../pageScroll";

const VIEWPORT = 844;
const PHONE: PageScrollOptions = { autoHideTopBar: true, pinned: false, revealZone: 53 };
const DESKTOP: PageScrollOptions = { autoHideTopBar: false, pinned: false, revealZone: 53 };

const explore = { key: "explore", path: "/" };
const settings = (n: number) => ({ key: `settings-${n}`, path: "/screen-settings" });
const keys = (...routes: { key: string }[]) => new Set(routes.map((route) => route.key));

/**
 * A page the controller can drive: an offset clamped to the page's height, a
 * top bar flag, a hold flag, and restores that land at once on a tall enough
 * page or wait for `grow()`. `pin()` / `unpin()` hold it the way `@expo/ui`'s
 * BottomSheet does; `release()` tells the waits that a hold let go.
 */
function setup(options: PageScrollOptions = PHONE, { height = 4000 } = {}) {
  const page = { y: 0, height, barHidden: false, held: false, pinnedAt: null as number | null };
  const pending: { target: number; done: () => void; cancelled: boolean }[] = [];
  const waits: { released: () => void; cancelled: boolean }[] = [];
  // A pinned body leaves the document one viewport tall.
  const max = () => (page.pinnedAt === null ? Math.max(0, page.height - VIEWPORT) : 0);
  const env: PageScrollEnvironment = {
    scrollY: () => page.y,
    maxScrollY: max,
    setTopBarHidden: (hidden) => {
      page.barHidden = hidden;
    },
    held: () => page.held,
    restore(target, done) {
      page.y = Math.min(target, max());
      if (page.y >= target) {
        done();
        return () => {};
      }
      const restore = { target, done, cancelled: false };
      pending.push(restore);
      return () => {
        restore.cancelled = true;
      };
    },
    whenReleased(released) {
      const wait = { released, cancelled: false };
      waits.push(wait);
      return () => {
        wait.cancelled = true;
      };
    },
  };
  const controller = createPageScrollController(env, options);
  /** One scroll event, then the frame that decides the bar. */
  const scrollEvent = () => {
    controller.scrolled();
    controller.decideTopBar();
  };
  /** Nothing holds the page any more: the waits hear of it (the MutationObserver). */
  const release = () => {
    page.held = false;
    for (const wait of waits.splice(0)) if (!wait.cancelled) wait.released();
  };
  /** The sheet pins body at the current offset: scrollY reads 0 until it lets go. */
  const pin = () => {
    page.pinnedAt = page.y;
    page.held = true;
    page.y = 0;
  };
  /**
   * The sheet lets go: unpins and scrolls back to where it pinned, in one task.
   * The browser reports the release before that scroll's event; here the event
   * comes first, the harsher order, so nothing depends on it.
   */
  const unpin = () => {
    const at = page.pinnedAt ?? 0;
    page.pinnedAt = null;
    page.held = false;
    page.y = Math.min(at, max());
    scrollEvent();
    release();
  };
  /** Waits for a hold to let go that have not been given up. */
  const waiting = () => waits.filter((wait) => !wait.cancelled).length;
  /** The visitor scrolls: one scroll event, then the frame that decides the bar. */
  const scrollTo = (y: number) => {
    page.y = Math.max(0, Math.min(y, max()));
    scrollEvent();
  };
  /** Late content arrives; a pending restore follows it like the ResizeObserver does. */
  const grow = (nextHeight: number) => {
    page.height = nextHeight;
    for (const restore of pending.splice(0)) {
      if (restore.cancelled) continue;
      page.y = Math.min(restore.target, max());
      controller.scrolled();
      controller.decideTopBar();
      if (page.y >= restore.target) restore.done();
      else pending.push(restore);
    }
  };
  return { page, controller, scrollTo, grow, pin, unpin, release, waiting };
}

describe("normalizePath / traversalFromPopState / classifyRouteChange", () => {
  it("compares paths the way the router and location.pathname spell them", () => {
    expect(normalizePath("/components/")).toBe("/components");
    expect(normalizePath("/")).toBe("/");
    expect(normalizePath("/looks/caf%C3%A9")).toBe("/looks/café");
    expect(normalizePath("/bad%E0%A4%A")).toBe("/bad%E0%A4%A");
  });

  it("ignores the popstate of the app's own back, which arrives after the screen changed", () => {
    expect(traversalFromPopState("/", "/")).toBeNull();
    expect(traversalFromPopState("/screen-settings", "/")).toBe("/screen-settings");
    expect(traversalFromPopState("/", null)).toBe("/");
  });

  it("tells a new screen from a new path under the same key and from a query-only change", () => {
    expect(classifyRouteChange(null, explore)).toBe("first");
    expect(classifyRouteChange(explore, settings(1))).toBe("screen");
    expect(classifyRouteChange({ key: "c", path: "/components/Button" }, { key: "c", path: "/components/Icon" })).toBe("path");
    expect(classifyRouteChange({ key: "c", path: "/components/Button" }, { key: "c", path: "/components/Button/" })).toBe("none");
  });

  it("sees every hold: the kit's lock, a pinned body, Radix's lock", () => {
    const free = { rootOverflow: "", bodyOverflow: "", bodyPosition: "", bodyScrollLocked: false };
    expect(isPageHeld(free)).toBe(false);
    expect(isPageHeld({ ...free, rootOverflow: "hidden" })).toBe(true);
    expect(isPageHeld({ ...free, bodyOverflow: "hidden" })).toBe(true);
    expect(isPageHeld({ ...free, bodyPosition: "fixed" })).toBe(true);
    expect(isPageHeld({ ...free, bodyScrollLocked: true })).toBe(true);
  });
});

describe("page offsets per route", () => {
  it("restores a screen still underneath and starts a push at the top", () => {
    const { page, controller, scrollTo } = setup();
    controller.routeChanged(explore, keys(explore));
    scrollTo(700);
    controller.routeChanged(settings(1), keys(explore, settings(1)));
    expect(page.y).toBe(0);
    scrollTo(500);
    controller.routeChanged(explore, keys(explore));
    expect(page.y).toBe(700);
  });

  // Review item 1.
  it("opens the same push at the top again after the app's back button", () => {
    const { page, controller, scrollTo } = setup();
    controller.routeChanged(explore, keys(explore));
    controller.routeChanged(settings(1), keys(explore, settings(1)));
    scrollTo(500);
    // router.back(): the state changes first, history.go(-1)'s popstate comes after.
    controller.routeChanged(explore, keys(explore));
    controller.popState("/");
    controller.routeChanged(settings(2), keys(explore, settings(2)));
    expect(page.y).toBe(0);
  });

  it("opens a router.replace to a visited path at the top after the app's back button", () => {
    const { page, controller, scrollTo } = setup();
    controller.routeChanged(explore, keys(explore));
    controller.routeChanged(settings(1), keys(explore, settings(1)));
    scrollTo(500);
    controller.routeChanged(explore, keys(explore));
    controller.popState("/");
    scrollTo(300);
    controller.routeChanged(settings(2), keys(settings(2)));
    expect(page.y).toBe(0);
  });

  it("still restores on browser back and forward", () => {
    const { page, controller, scrollTo } = setup();
    controller.routeChanged(explore, keys(explore));
    scrollTo(700);
    controller.routeChanged(settings(1), keys(explore, settings(1)));
    scrollTo(500);
    // Browser back: popstate first, then the state.
    controller.popState("/");
    controller.routeChanged(explore, keys(explore));
    expect(page.y).toBe(700);
    // Forward re-creates the popped screen under a new key.
    controller.popState("/screen-settings");
    controller.routeChanged(settings(2), keys(explore, settings(2)));
    expect(page.y).toBe(500);
  });

  // Review item 8.
  it("starts at the top when the same route key shows a new path, and leaves query-only changes alone", () => {
    const { page, controller, scrollTo } = setup();
    const button = { key: "detail", path: "/components/Button" };
    const icon = { key: "detail", path: "/components/Icon" };
    controller.routeChanged(button, keys(button));
    scrollTo(800);
    // A query-only change keeps the pathname.
    controller.routeChanged({ ...button }, keys(button));
    expect(page.y).toBe(800);
    controller.routeChanged(icon, keys(icon));
    expect(page.y).toBe(0);
    scrollTo(200);
    // Browser back to the first path under the same key restores it.
    controller.popState("/components/Button");
    controller.routeChanged(button, keys(button));
    expect(page.y).toBe(800);
  });

  // Round 3, item C.
  describe("a path left under the same key before any scroll records it", () => {
    const button = { key: "detail", path: "/components/Button" };
    const icon = { key: "detail", path: "/components/Icon" };
    const other = { key: "other", path: "/screen-settings" };

    function backToShortButtonThenAway() {
      const env = setup();
      const { page, controller, scrollTo } = env;
      controller.routeChanged(button, keys(button));
      scrollTo(800);
      controller.routeChanged(icon, keys(icon));
      scrollTo(200);
      // Browser back to Button before its content has arrived: the restore
      // follows the short page and nothing is recorded.
      page.height = 900;
      controller.popState("/components/Button");
      controller.routeChanged(button, keys(button));
      expect(page.y).toBe(56);
      // A push elsewhere before it grew.
      controller.routeChanged(other, keys(button, other));
      page.height = 4000;
      return env;
    }

    it("browser back to it restores its own offset, not the other path's", () => {
      const { page, controller } = backToShortButtonThenAway();
      controller.popState("/components/Button");
      controller.routeChanged(button, keys(button));
      expect(page.y).toBe(800);
    });

    it("the app's back to it restores its own offset too", () => {
      const { page, controller } = backToShortButtonThenAway();
      controller.routeChanged(button, keys(button));
      controller.popState("/components/Button");
      expect(page.y).toBe(800);
    });
  });
});

describe("restoring into a page that is still growing (review item 2)", () => {
  function leaveAndComeBack() {
    const env = setup();
    const { controller, scrollTo } = env;
    controller.routeChanged(explore, keys(explore));
    controller.routeChanged(settings(1), keys(explore, settings(1)));
    scrollTo(2400);
    scrollTo(2350); // a little up: the bar is shown
    controller.popState("/");
    controller.routeChanged(explore, keys(explore));
    // Forward into a screen whose content has not arrived yet.
    env.page.height = 900;
    controller.popState("/screen-settings");
    controller.routeChanged(settings(2), keys(explore, settings(2)));
    return env;
  }

  it("lands on the saved offset once the page is tall enough, with the bar still shown", () => {
    const { page, grow } = leaveAndComeBack();
    expect(page.y).toBe(56); // clamped to the short page
    expect(page.barHidden).toBe(false);
    grow(1600); // still short: the restore keeps following
    expect(page.barHidden).toBe(false);
    grow(4000);
    expect(page.y).toBe(2350);
    expect(page.barHidden).toBe(false);
  });

  it("does not record the clamped offsets as the visitor's", () => {
    const { page, controller, grow } = leaveAndComeBack();
    grow(1600);
    // The visitor leaves before the page grew tall enough, then comes forward again.
    controller.popState("/");
    controller.routeChanged(explore, keys(explore));
    page.height = 4000;
    controller.popState("/screen-settings");
    controller.routeChanged(settings(3), keys(explore, settings(3)));
    expect(page.y).toBe(2350);
  });

  it("measures the next scroll from where the restore landed", () => {
    const { page, grow, scrollTo } = leaveAndComeBack();
    grow(4000);
    scrollTo(2330); // up: shown
    expect(page.barHidden).toBe(false);
    scrollTo(2500); // down: hidden
    expect(page.barHidden).toBe(true);
  });
});

describe("while an overlay holds the page (review item 3c)", () => {
  it("records nothing and leaves the bar alone while the body is pinned", () => {
    const { page, controller, scrollTo } = setup();
    controller.routeChanged(explore, keys(explore));
    scrollTo(1300);
    scrollTo(1200); // up: shown
    expect(page.barHidden).toBe(false);
    // The BottomSheet pins body: scrollY reads 0 until it lets go.
    page.held = true;
    scrollTo(0);
    expect(page.barHidden).toBe(false);
    // It lets go and scrolls back.
    page.held = false;
    scrollTo(1200);
    expect(page.barHidden).toBe(false);
    // Nothing recorded at 0: leaving and coming back restores 1200.
    controller.routeChanged(settings(1), keys(explore, settings(1)));
    controller.routeChanged(explore, keys(explore));
    expect(page.y).toBe(1200);
  });

  it("shows the bar while the drawer is open and measures from there when it closes", () => {
    const { page, controller, scrollTo } = setup();
    controller.routeChanged(explore, keys(explore));
    scrollTo(900); // down: hidden
    expect(page.barHidden).toBe(true);
    page.held = true;
    controller.setOptions({ ...PHONE, pinned: true });
    expect(page.barHidden).toBe(false);
    page.held = false;
    controller.setOptions(PHONE);
    scrollTo(880); // up a little: still shown
    expect(page.barHidden).toBe(false);
    scrollTo(1000);
    expect(page.barHidden).toBe(true);
  });

  // Round 3, item B: an action in the sheet does `setOpen(false); router.push(...)`.
  // The route changes in a layout effect while body is still pinned; the
  // sheet's passive cleanup then unpins and scrolls back.
  it("a route change while the sheet pins the page lands once it lets go, with nothing recorded before", () => {
    const { page, controller, scrollTo, pin, unpin } = setup();
    controller.routeChanged(explore, keys(explore));
    scrollTo(1300); // down: hidden
    expect(page.barHidden).toBe(true);
    pin();
    controller.routeChanged(settings(1), keys(explore, settings(1)));
    expect(page.barHidden).toBe(false);
    unpin(); // the sheet scrolls back to 1300, then the release
    expect(page.y).toBe(0);
    expect(page.barHidden).toBe(false);
    // The visitor's own scrolls count again, measured from the top.
    scrollTo(40);
    expect(page.barHidden).toBe(false);
    // Nothing was recorded for settings at 1300: away and back by key opens it at 40.
    controller.routeChanged(settings(2), keys(explore, settings(1), settings(2)));
    controller.routeChanged(settings(1), keys(explore, settings(1)));
    expect(page.y).toBe(40);
  });

  it("a route change under a lock that leaves script scrolling on lands at once, and stays there on release", () => {
    const { page, controller, scrollTo, release } = setup();
    controller.routeChanged(explore, keys(explore));
    scrollTo(700);
    controller.routeChanged(settings(1), keys(explore, settings(1)));
    scrollTo(1300);
    // A Radix dialog's lock, which outlives the close by its fade-out.
    page.held = true;
    controller.routeChanged(explore, keys(explore));
    expect(page.y).toBe(700);
    scrollTo(700); // a scroll event during the fade: not the visitor's
    release();
    expect(page.y).toBe(700);
    expect(page.barHidden).toBe(false);
    scrollTo(650);
    controller.routeChanged(settings(2), keys(explore, settings(2)));
    controller.routeChanged(explore, keys(explore));
    expect(page.y).toBe(650);
  });

  it("gives up the wait when the route changes again, so only the last target lands", () => {
    const { page, controller, scrollTo, pin, unpin, waiting } = setup();
    controller.routeChanged(explore, keys(explore));
    scrollTo(700);
    controller.routeChanged(settings(1), keys(explore, settings(1)));
    scrollTo(1300);
    pin();
    controller.routeChanged(explore, keys(explore));
    controller.routeChanged(settings(2), keys(explore, settings(2)));
    expect(waiting()).toBe(1);
    unpin();
    expect(page.y).toBe(0);
    expect(page.barHidden).toBe(false);
    expect(waiting()).toBe(0);
  });

  it("a hold that never reports its release does not leave the controller quiet after the next route change", () => {
    const { page, controller, scrollTo, pin } = setup();
    controller.routeChanged(explore, keys(explore));
    scrollTo(1300);
    pin();
    controller.routeChanged(settings(1), keys(explore, settings(1)));
    // The hold goes without a release reaching the controller.
    page.pinnedAt = null;
    page.held = false;
    controller.routeChanged(settings(2), keys(explore, settings(1), settings(2)));
    scrollTo(500);
    scrollTo(900); // down: hidden, so scrolls are the visitor's again
    expect(page.barHidden).toBe(true);
  });

  it("dispose gives up the wait", () => {
    const { controller, scrollTo, pin, waiting } = setup();
    controller.routeChanged(explore, keys(explore));
    scrollTo(1300);
    pin();
    controller.routeChanged(settings(1), keys(explore, settings(1)));
    controller.dispose();
    expect(waiting()).toBe(0);
  });
});

describe("switching into phone width while scrolled (review item 7)", () => {
  it("measures the first scroll from where the page is, not from 0", () => {
    const { page, controller, scrollTo } = setup(DESKTOP);
    controller.routeChanged(explore, keys(explore));
    scrollTo(1200);
    controller.setOptions(PHONE);
    scrollTo(1170);
    expect(page.barHidden).toBe(false);
  });

  it("keeps the anchor current while auto-hide is off", () => {
    const { page, controller, scrollTo } = setup(DESKTOP);
    controller.routeChanged(explore, keys(explore));
    scrollTo(1200);
    // The options arrive with a render; scrolls before it are measured from the last frame.
    scrollTo(1250);
    controller.setOptions(PHONE);
    scrollTo(1240);
    expect(page.barHidden).toBe(false);
  });
});
