import { useCallback, useEffect, useInsertionEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { Platform } from "react-native";

const SKIP_ARIA_HIDDEN_TAGS = new Set(["SCRIPT", "STYLE", "TEMPLATE", "NOSCRIPT", "LINK", "META"]);

// Reference counts shared across active modal overlays on the page so nested
// modals never clear an `aria-hidden` attribute owned by an outer modal or by
// the host app itself.
const ariaHiddenCount = new WeakMap<Element, number>();
const originallyHidden = new WeakMap<Element, boolean>();

function isHtmlElement(node: unknown): node is HTMLElement {
  return (
    typeof node === "object" &&
    node !== null &&
    "nodeType" in node &&
    (node as Node).nodeType === 1 &&
    typeof (node as HTMLElement).focus === "function"
  );
}

function isHiddenFromUser(node: HTMLElement, stopAt: HTMLElement): boolean {
  if (typeof getComputedStyle === "function") {
    if (getComputedStyle(node).visibility === "hidden") return true;
  }
  let current: HTMLElement | null = node;
  while (current) {
    if (current.hidden || current.getAttribute("aria-hidden") === "true" || current.hasAttribute("inert")) {
      return true;
    }
    if (typeof getComputedStyle === "function" && getComputedStyle(current).display === "none") {
      return true;
    }
    if (current === stopAt) return false;
    current = current.parentElement;
  }
  return false;
}

/**
 * Returns every visible, keyboard-tabbable element inside `container` in DOM
 * order. Matches Radix FocusScope's candidate rules (tabIndex >= 0, not
 * disabled, not hidden, not `<input type="hidden">`).
 */
export function getTabbableElements(container: HTMLElement): HTMLElement[] {
  const doc = container.ownerDocument;
  if (!doc || typeof doc.createTreeWalker !== "function") return [];

  const nodes: HTMLElement[] = [];
  const filterShowElement = typeof NodeFilter !== "undefined" ? NodeFilter.SHOW_ELEMENT : 1;
  const walker = doc.createTreeWalker(container, filterShowElement);

  let current = walker.nextNode();
  while (current) {
    if (isHtmlElement(current)) {
      const tag = current.tagName;
      const isHiddenInput = tag === "INPUT" && (current as HTMLInputElement).type === "hidden";
      const isDisabled = "disabled" in current && Boolean((current as HTMLButtonElement).disabled);
      if (
        !isHiddenInput &&
        !isDisabled &&
        current.tabIndex >= 0 &&
        !isHiddenFromUser(current, container)
      ) {
        nodes.push(current);
      }
    }
    current = walker.nextNode();
  }

  return nodes;
}

/**
 * Marks every sibling subtree outside `target` up to `document.body` with
 * `aria-hidden="true"`, matching the behaviour of `aria-hidden`'s `hideOthers`
 * used by Radix `Dialog`. Returns a cleanup function and the set of hidden
 * elements so the focus trap can tell background nodes from nested portals.
 */
export function hideOthersFromScreenReaders(target: HTMLElement): {
  undo: () => void;
  hiddenElements: Set<Element>;
} {
  const body = target.ownerDocument?.body;
  const hiddenElements = new Set<Element>();
  if (!body || !body.contains(target)) {
    return { undo: () => {}, hiddenElements };
  }

  const keep = new Set<Node>();
  let ancestor: Node | null = target;
  while (ancestor) {
    keep.add(ancestor);
    if (ancestor === body) break;
    ancestor = ancestor.parentNode;
  }

  const walk = (parent: Element) => {
    if (parent === target) return;
    for (const child of Array.from(parent.children)) {
      if (keep.has(child)) {
        walk(child);
        continue;
      }
      if (SKIP_ARIA_HIDDEN_TAGS.has(child.tagName)) continue;

      const count = ariaHiddenCount.get(child) ?? 0;
      if (count === 0) {
        const attr = child.getAttribute("aria-hidden");
        const alreadyHidden = attr !== null && attr !== "false";
        originallyHidden.set(child, alreadyHidden);
        if (!alreadyHidden) {
          child.setAttribute("aria-hidden", "true");
        }
      }
      ariaHiddenCount.set(child, count + 1);
      hiddenElements.add(child);
    }
  };

  walk(body);

  let undone = false;
  const undo = () => {
    if (undone) return;
    undone = true;
    for (const node of hiddenElements) {
      const next = (ariaHiddenCount.get(node) ?? 1) - 1;
      if (next <= 0) {
        ariaHiddenCount.delete(node);
        const wasHidden = originallyHidden.get(node);
        originallyHidden.delete(node);
        if (!wasHidden) {
          node.removeAttribute("aria-hidden");
        }
      } else {
        ariaHiddenCount.set(node, next);
      }
    }
  };

  return { undo, hiddenElements };
}

function focusElement(element: HTMLElement | null | undefined) {
  if (!element || !element.isConnected) return;
  try {
    element.focus({ preventScroll: true });
  } catch {
    element.focus();
  }
}

function isInsideHiddenSubtree(node: Node | null, hiddenElements: Set<Element>): boolean {
  if (!node) return false;
  for (const hidden of hiddenElements) {
    if (hidden.contains(node)) return true;
  }
  return false;
}

const DIALOG = "[role=dialog], [role=alertdialog]";

/** The dialogs and drawers on screen, each with where its focus goes back to, the best place first. */
const onScreen = new Set<{ node: HTMLElement; openers: HTMLElement[] }>();
/** The same for a dialog that closes in the commit under way. */
let closingOpeners: HTMLElement[] = [];

/**
 * The element that opens a dialog, and what to go back to when that is gone by
 * the time the dialog closes: a menu's trigger for an item of it, and for a
 * button in another dialog, what opened that one.
 */
function openersFrom(element: HTMLElement): HTMLElement[] {
  const found = [element];
  for (let at: HTMLElement | null = element; at; ) {
    const trigger: string | null | undefined = at.closest("[role=menu]")?.getAttribute("aria-labelledby");
    at = trigger ? element.ownerDocument.getElementById(trigger) : null;
    if (at && found.includes(at)) break;
    if (at) found.push(at);
  }
  const inDialog = found.at(-1)?.closest(DIALOG);
  const around = inDialog && [...onScreen].find(({ node }) => node.closest(DIALOG) === inDialog);
  return around ? [...found, ...around.openers.filter((opener) => opener.isConnected)] : found;
}

/**
 * Web-only modal focus trap and background `aria-hidden` manager, matching the
 * kit's `Dialog` behaviour:
 * - Moves focus into the panel when `active` turns true (first tabbable child,
 *   or the panel itself via `tabIndex={-1}`).
 * - Traps Tab and Shift+Tab inside the panel without interfering with nested
 *   portaled overlays (such as a `Select` or `Dialog` opened from inside).
 * - Hides everything outside the panel from screen readers with `aria-hidden`
 *   while active, and restores it on close.
 * - Returns focus to `returnFocusRef`, or else to the element that had focus
 *   before opening, if it is still connected to the document.
 *
 * Returns a callback ref to attach to the modal panel element. No-op on native.
 */
export function useWebModalFocus(active: boolean, returnFocusRef?: RefObject<unknown>): (node: unknown) => void {
  const [panel, setPanel] = useState<HTMLElement | null>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const lastFocusedInsideRef = useRef<HTMLElement | null>(null);
  // Read when the panel closes, which must not wait for the effect below to run again.
  const returnTarget = useRef(returnFocusRef);
  useLayoutEffect(() => {
    returnTarget.current = returnFocusRef;
  });

  const panelRef = useCallback((node: unknown) => {
    setPanel(isHtmlElement(node) ? node : null);
  }, []);

  // Capture the opener synchronously when `active` flips to true, before a
  // portaled panel finishes committing.
  useLayoutEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    if (active && !previouslyFocusedRef.current) {
      const current = document.activeElement;
      if (isHtmlElement(current)) {
        previouslyFocusedRef.current = current;
      }
    }
  }, [active]);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    if (!active || !panel) return;

    const doc = panel.ownerDocument ?? document;
    if (!previouslyFocusedRef.current && isHtmlElement(doc.activeElement) && !panel.contains(doc.activeElement)) {
      previouslyFocusedRef.current = doc.activeElement;
    }

    const card = { node: panel, openers: previouslyFocusedRef.current ? openersFrom(previouslyFocusedRef.current) : [] };
    onScreen.add(card);
    const { undo: undoAriaHidden, hiddenElements } = hideOthersFromScreenReaders(panel);

    // Move focus inside the panel on open unless focus is already inside it.
    if (!panel.contains(doc.activeElement)) {
      const tabbable = getTabbableElements(panel);
      const initialTarget = tabbable[0] ?? panel;
      focusElement(initialTarget);
      if (panel.contains(doc.activeElement) && isHtmlElement(doc.activeElement)) {
        lastFocusedInsideRef.current = doc.activeElement;
      } else {
        focusElement(panel);
        lastFocusedInsideRef.current = panel;
      }
    } else if (isHtmlElement(doc.activeElement)) {
      lastFocusedInsideRef.current = doc.activeElement;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) {
        return;
      }
      const activeEl = doc.activeElement;
      const inPanel = activeEl !== null && panel.contains(activeEl);
      const inBackground = activeEl === null || activeEl === doc.body || isInsideHiddenSubtree(activeEl, hiddenElements);

      // Leave Tab alone when focus lives in a nested portaled overlay above us.
      if (!inPanel && !inBackground) return;

      const tabbable = getTabbableElements(panel);
      if (tabbable.length === 0) {
        event.preventDefault();
        focusElement(panel);
        return;
      }

      const first = tabbable[0];
      const last = tabbable[tabbable.length - 1];

      if (!inPanel) {
        event.preventDefault();
        focusElement(event.shiftKey ? last : first);
        return;
      }

      if (!event.shiftKey && (activeEl === last || activeEl === panel)) {
        event.preventDefault();
        focusElement(first);
      } else if (event.shiftKey && (activeEl === first || activeEl === panel)) {
        event.preventDefault();
        focusElement(last);
      }
    };

    const onFocusIn = (event: FocusEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (panel.contains(target)) {
        if (isHtmlElement(target)) {
          lastFocusedInsideRef.current = target;
        }
        return;
      }
      // Pull focus back only if it moved into the hidden background page (not a
      // nested portaled dialog, popover, select, or menu opened from inside).
      if (isInsideHiddenSubtree(target, hiddenElements)) {
        const fallback =
          (lastFocusedInsideRef.current && panel.contains(lastFocusedInsideRef.current)
            ? lastFocusedInsideRef.current
            : getTabbableElements(panel)[0]) ?? panel;
        focusElement(fallback);
      }
    };

    doc.addEventListener("keydown", onKeyDown);
    doc.addEventListener("focusin", onFocusIn);

    return () => {
      doc.removeEventListener("keydown", onKeyDown);
      doc.removeEventListener("focusin", onFocusIn);
      undoAriaHidden();
      onScreen.delete(card);
      const wanted = returnTarget.current?.current;
      const restoreTarget = isHtmlElement(wanted) ? wanted : previouslyFocusedRef.current;
      previouslyFocusedRef.current = null;
      lastFocusedInsideRef.current = null;
      if (restoreTarget && restoreTarget.isConnected) {
        focusElement(restoreTarget);
      }
    };
  }, [active, panel]);

  return panelRef;
}

/**
 * Web-only, for a dialog whose focus Radix manages. Radix gives the focus back
 * to the dialog's own `Trigger` and to nothing else, so a dialog the app opens
 * from a button of its own left it on the page. Returns an `onCloseAutoFocus`
 * that gives it to `returnFocusRef`, or else to the element that had it when
 * `open` turned true (see `openersFrom`). Where there is none (Safari does not focus a button that
 * is clicked), Radix decides. `cardRef` goes on the dialog's card, so that one
 * opened from a button in it can go back further.
 */
export function useWebReturnFocus(
  open: boolean,
  returnFocusRef: RefObject<unknown> | undefined,
): { cardRef: (node: unknown) => (() => void) | undefined; giveFocusBack: (event: Event) => void } {
  const openers = useRef<HTMLElement[]>([]);
  // An insertion effect, because a field in the dialog with `autoFocus` takes
  // the focus in this same commit, before any layout effect.
  useInsertionEffect(() => {
    if (Platform.OS !== "web" || !open || typeof document === "undefined") return;
    const current = document.activeElement;
    openers.current = isHtmlElement(current) && current !== document.body ? openersFrom(current) : [];
    return () => {
      closingOpeners = openers.current;
      queueMicrotask(() => {
        closingOpeners = [];
      });
    };
  }, [open]);
  // Without motion a dialog that closes as this one opens is gone by now, with the button that had the focus.
  useLayoutEffect(() => {
    if (Platform.OS === "web" && open && openers.current.length === 0) openers.current = closingOpeners;
  }, [open]);
  const cardRef = useCallback((node: unknown) => {
    if (Platform.OS !== "web" || !isHtmlElement(node)) return undefined;
    const entry = {
      node,
      get openers() {
        return openers.current;
      },
    };
    onScreen.add(entry);
    return () => {
      onScreen.delete(entry);
    };
  }, []);
  const giveFocusBack = (event: Event) => {
    const wanted = returnFocusRef?.current;
    const target = [wanted, ...openers.current].find((element) => isHtmlElement(element) && element.isConnected);
    if (event.defaultPrevented || !isHtmlElement(target)) return;
    event.preventDefault();
    focusElement(target);
  };
  return { cardRef, giveFocusBack };
}
