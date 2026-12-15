import { createContext, useContext, useLayoutEffect, useState, useSyncExternalStore } from "react";

/**
 * Web portal target provided by an open `BottomSheet.Content` to its subtree.
 * Overlays opened from inside a sheet portal into this element (a child of the
 * sheet's `<dialog>` and sibling of its panel) so they paint above the sheet
 * and stay interactive on both modal (`showModal()`) and non-modal (`inert`)
 * web sheets. Outside a sheet this is `null` and overlays use their default
 * portal target.
 */
export const BottomSheetPortalContext = createContext<HTMLElement | null>(null);

export function useBottomSheetPortalContainer(): HTMLElement | null {
  return useContext(BottomSheetPortalContext);
}

/**
 * Open sheet layer containers in open order (last entry is the top sheet).
 * `Notification` subscribes to render active toasts inside the top open sheet
 * on web, and moves them back when sheets close without restarting its timer.
 */
const openSheetContainers: HTMLElement[] = [];
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getTopSheetPortalContainer(): HTMLElement | null {
  return openSheetContainers.length > 0
    ? openSheetContainers[openSheetContainers.length - 1]
    : null;
}

function getServerSnapshot(): HTMLElement | null {
  return null;
}

export function registerSheetPortalContainer(container: HTMLElement): () => void {
  const existing = openSheetContainers.indexOf(container);
  if (existing !== -1) {
    openSheetContainers.splice(existing, 1);
  }
  openSheetContainers.push(container);
  emit();

  return () => {
    const index = openSheetContainers.indexOf(container);
    if (index === -1) return;
    openSheetContainers.splice(index, 1);
    emit();
  };
}

export function useTopSheetPortalContainer(): HTMLElement | null {
  return useSyncExternalStore(subscribe, getTopSheetPortalContainer, getServerSnapshot);
}

/**
 * Creates an empty layer host at the end of the `<dialog>` enclosing `node`
 * (a sibling of the sheet panel, so panel transforms and drag listeners never
 * affect portaled overlays or toasts). Returns `null` off web or when no
 * enclosing `<dialog>` exists.
 */
export function createSheetPortalContainer(node: unknown): HTMLElement | null {
  if (typeof document === "undefined") return null;
  const closest = (node as { closest?: (selector: string) => unknown } | null | undefined)
    ?.closest;
  if (typeof closest !== "function") return null;
  const dialog = closest.call(node, "dialog");
  if (!dialog || typeof (dialog as { appendChild?: unknown }).appendChild !== "function") {
    return null;
  }
  const ownerDocument = (dialog as { ownerDocument?: Document }).ownerDocument ?? document;
  const container = ownerDocument.createElement("div");
  container.setAttribute("data-expo-ui-sheet-layers", "");
  (dialog as HTMLElement).appendChild(container);
  return container;
}

/**
 * Mounts and registers a sheet's web layer container while `active` is true and
 * `columnNode` is inside a `<dialog>`, cleaning it up on close or unmount.
 * Backed by a small per-sheet external store so the DOM-owned node is synced
 * without calling `setState` inside an effect and stays `null` during SSR.
 */
export function useSheetPortalContainer(active: boolean, columnNode: unknown): HTMLElement | null {
  const [cell] = useState(() => {
    let current: HTMLElement | null = null;
    const cellListeners = new Set<() => void>();
    return {
      subscribe: (listener: () => void) => {
        cellListeners.add(listener);
        return () => {
          cellListeners.delete(listener);
        };
      },
      getSnapshot: () => current,
      set: (next: HTMLElement | null) => {
        if (current === next) return;
        current = next;
        for (const listener of cellListeners) {
          listener();
        }
      },
    };
  });

  useLayoutEffect(() => {
    if (!active || !columnNode) {
      cell.set(null);
      return;
    }
    const container = createSheetPortalContainer(columnNode);
    if (!container) {
      cell.set(null);
      return;
    }
    cell.set(container);
    const unregister = registerSheetPortalContainer(container);
    return () => {
      unregister();
      cell.set(null);
      container.remove();
    };
  }, [active, columnNode, cell]);

  return useSyncExternalStore(cell.subscribe, cell.getSnapshot, getServerSnapshot);
}
