import { createNativeHeaderRegistry } from "../nativeHeaderStore";

describe("createNativeHeaderRegistry", () => {
  it("tracks routes independently, updates UI-thread offset without JS churn at top, and notifies only on discrete flips", () => {
    const registry = createNativeHeaderRegistry();
    const listenerA = jest.fn();
    const listenerB = jest.fn();
    const unsubA = registry.subscribe("route-a", listenerA);
    const unsubB = registry.subscribe("route-b", listenerB);
    const motionA = registry.getMotion("route-a");

    // Moving down from top (< barHeight): header moves 1:1 on the UI thread with zero JS re-renders.
    registry.reportScroll("route-a", { y: 6, maxY: 1200 });
    expect(motionA.translateY.value).toBe(-6);
    expect(motionA.backdropOpacity.value).toBe(0);
    expect(listenerA).not.toHaveBeenCalled();

    registry.reportScroll("route-a", { y: 30, maxY: 1200 });
    expect(motionA.translateY.value).toBe(-30);
    expect(motionA.backdropOpacity.value).toBe(0);
    expect(listenerA).not.toHaveBeenCalled();

    // Past barHeight (44 on iOS / 56 on Android): latches hidden and pre-arms backdrop = 1 once.
    registry.reportScroll("route-a", { y: 200, maxY: 1200 });
    expect(listenerA).toHaveBeenCalledTimes(1);
    expect(listenerA).toHaveBeenLastCalledWith(
      expect.objectContaining({ hidden: true, elevated: true, phase: "hidden" }),
    );
    expect(motionA.backdropOpacity.value).toBe(1);

    // Continuing down: still hidden, zero extra notifications.
    registry.reportScroll("route-a", { y: 400, maxY: 1200 });
    expect(listenerA).toHaveBeenCalledTimes(1);
    expect(listenerB).not.toHaveBeenCalled();

    // Small scroll up: reveals with backdrop already at 1.
    registry.reportScroll("route-a", { y: 360, maxY: 1200 });
    expect(listenerA).toHaveBeenCalledTimes(2);
    expect(listenerA).toHaveBeenLastCalledWith(
      expect.objectContaining({ hidden: false, elevated: true, phase: "revealed" }),
    );
    expect(motionA.backdropOpacity.value).toBe(1);

    // Reveal at top resets to transparent at rest.
    registry.reveal("route-a", 0);
    expect(listenerA).toHaveBeenCalledTimes(3);
    expect(listenerA).toHaveBeenLastCalledWith(
      expect.objectContaining({ hidden: false, elevated: false, lastY: 0, phase: "top" }),
    );

    unsubA();
    unsubB();
  });

  it("keeps pinned-backdrop routes (F1) visible and elevated across scroll and reveal", () => {
    const registry = createNativeHeaderRegistry();
    const listener = jest.fn();
    const unsub = registry.subscribe("chat-1", listener, { pinnedBackdrop: true });
    const motion = registry.getMotion("chat-1", { pinnedBackdrop: true });

    expect(registry.getState("chat-1", { pinnedBackdrop: true })).toMatchObject({
      hidden: false,
      elevated: true,
      pinnedBackdrop: true,
      phase: "pinned",
    });
    expect(motion.backdropOpacity.value).toBe(1);
    expect(motion.translateY.value).toBe(0);

    registry.reportScroll("chat-1", { y: 300, maxY: 1200 });
    expect(motion.hidden.value).toBe(false);
    expect(motion.translateY.value).toBe(0);
    expect(motion.backdropOpacity.value).toBe(1);
    expect(listener).not.toHaveBeenCalled();

    registry.reveal("chat-1", 0);
    expect(motion.backdropOpacity.value).toBe(1);
    expect(motion.hidden.value).toBe(false);

    unsub();
  });

  it("restores a scrolled tab as revealed with backdrop when returning Back instead of transparent", () => {
    const registry = createNativeHeaderRegistry();
    const motion = registry.getMotion("tabs-1");
    let currentScroll = 380;
    const unregister = motion.registerFocusedOffsetGetter(() => currentScroll);

    registry.reportScroll("tabs-1", { y: 380, maxY: 1600 });
    expect(motion.hidden.value).toBe(true);

    // Coming Back to the scrolled Explore tab reveals with backdrop on, never stuck hidden.
    registry.reveal("tabs-1");
    expect(motion.hidden.value).toBe(false);
    expect(motion.phase.value).toBe("revealed");
    expect(motion.backdropOpacity.value).toBe(1);

    // Switching to another tab that sits at the top reveals transparent.
    currentScroll = 0;
    registry.reveal("tabs-1");
    expect(motion.hidden.value).toBe(false);
    expect(motion.phase.value).toBe("top");
    expect(motion.backdropOpacity.value).toBe(0);

    unregister();
  });
});
