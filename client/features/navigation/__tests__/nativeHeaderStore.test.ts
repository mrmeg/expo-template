import { createNativeHeaderRegistry } from "../nativeHeaderStore";

describe("createNativeHeaderRegistry", () => {
  it("tracks routes independently and only notifies when visibility or elevation flips", () => {
    const registry = createNativeHeaderRegistry();
    const listenerA = jest.fn();
    const listenerB = jest.fn();
    const unsubA = registry.subscribe("route-a", listenerA);
    const unsubB = registry.subscribe("route-b", listenerB);

    // Within top zone: still transparent and shown, no notification.
    registry.reportScroll("route-a", { y: 6, maxY: 1200 }, 100);
    expect(listenerA).not.toHaveBeenCalled();

    // Past elevateThreshold (12): elevates once.
    registry.reportScroll("route-a", { y: 30, maxY: 1200 }, 100);
    expect(listenerA).toHaveBeenCalledTimes(1);
    expect(listenerA).toHaveBeenLastCalledWith(expect.objectContaining({ hidden: false, elevated: true }));

    // Still inside revealZone: no duplicate notification.
    registry.reportScroll("route-a", { y: 60, maxY: 1200 }, 100);
    expect(listenerA).toHaveBeenCalledTimes(1);

    // Past revealZone scrolling down: hides once.
    registry.reportScroll("route-a", { y: 200, maxY: 1200 }, 100);
    expect(listenerA).toHaveBeenCalledTimes(2);
    expect(listenerA).toHaveBeenLastCalledWith(expect.objectContaining({ hidden: true, elevated: true }));

    // Continuing down: still hidden, zero extra notifications.
    registry.reportScroll("route-a", { y: 400, maxY: 1200 }, 100);
    expect(listenerA).toHaveBeenCalledTimes(2);
    expect(listenerB).not.toHaveBeenCalled();

    // Reveal resets to top/transparent.
    registry.reveal("route-a");
    expect(listenerA).toHaveBeenCalledTimes(3);
    expect(listenerA).toHaveBeenLastCalledWith({ hidden: false, elevated: false, lastY: 0 });

    unsubA();
    unsubB();
  });
});
