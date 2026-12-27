/**
 * Web wrappers that load the overlay engines lazily in one chunk instead of
 * with the initial page bundle.
 *
 * Until the chunk arrives (on the server, during hydration, before the visitor
 * reaches for an overlay, while downloading, or after an offline / stale-chunk
 * failure), each overlay renders a closed fallback shell that keeps the trigger
 * and page intact and never throws out of the kit.
 *
 * Rendering an overlay does not load the chunk: a closed overlay is a trigger. It
 * loads once the page is idle (`idlePreload.ts`), or sooner on intent. Hovering or
 * focusing a trigger starts the download; pressing it (or a controlled or default
 * `open` of `true`) also opens the overlay as soon as the chunk arrives, and
 * retries a failed load (for an `open` of `true`, see `loadUntilArrived.ts`). The arrival waits for a press in progress (`pressHold.ts`).
 *
 * An overlay around a text field (a search field as a Popover's trigger) loads the
 * chunk as it renders. The chunk's arrival replaces the elements inside, and if focus
 * started the download that would be while the visitor types. On a slow connection it
 * can still be, so the field that has the focus gets it back.
 *
 * `useSyncExternalStore` with a `null` server snapshot ensures the first
 * render on the server and the hydration pass on the client always produce the
 * same fallback shell, even if `preloadOverlays()` resolved early.
 */
import * as React from "react";
import { Pressable, Text, View } from "react-native";
import { Pressable as SlotPressable, View as SlotView } from "@rn-primitives/slot";
import { composeRefs } from "../../lib/composeRefs";
import { useFloatingOverlay } from "../../lib/floatingOverlayRegistry";
import { captureFieldFocus, hasTextField, restoreFieldFocus, type FieldFocus } from "../../lib/typingFocus";
import { createOverlayLoader, type OverlayLoader } from "./overlayLoader";
import { preloadWhenIdle } from "./idlePreload";
import { loadUntilArrived } from "./loadUntilArrived";

type Engine = typeof import("./engine");

/** A Root's state, linked to the Root around it: one button can be the trigger of two (a Tooltip on a Popover's button). */
interface RootLink<Self> {
  primitive: string;
  parent: Self | null;
}

interface FallbackRootState extends RootLink<FallbackRootState> {
  /** Starts the chunk on a sign the visitor is about to open this overlay. */
  preload: () => void;
  requestOpen: () => void;
  cancelPendingOpen: () => void;
  /** Called as the fallback trigger leaves the page while it holds keyboard focus. */
  keepTriggerFocus: () => void;
  rootContext: Record<string, unknown>;
}

interface PendingOpenContextValue extends RootLink<PendingOpenContextValue> {
  consumePendingOpen: () => boolean;
  consumeTriggerFocus: () => boolean;
}

/** The nearest Root of `primitive`, skipping Roots of other primitives in between. */
function nearestRoot<T extends RootLink<T>>(state: T | null, primitive: string): T | null {
  let current = state;
  while (current && current.primitive !== primitive) current = current.parent;
  return current;
}

const FallbackRootContext = React.createContext<FallbackRootState | null>(null);
const PendingOpenContext = React.createContext<PendingOpenContextValue | null>(null);

const noop = () => {};

/** Whether a ref holds a DOM element; a renderer without a DOM has no `Element`. */
const isElement = (node: unknown): node is Element => typeof Element !== "undefined" && node instanceof Element;

/** What `closeFloatingOverlays` closes only when asked for `dialogs`; the rest are popups. */
const DIALOGS = new Set(["dialog", "alertDialog"]);

/** What opens a list field besides Enter, which `Pressable` answers itself. */
const LIST_OPEN_KEYS = [" ", "ArrowDown", "ArrowUp"];

const getServerSnapshot = (): Engine | null => null;

function FallbackTrigger({
  fallback,
  forwardedRef,
  asChild,
  disabled,
  onPress,
  onPointerEnter,
  onPointerLeave,
  onFocus,
  onKeyDown,
  ...props
}: Record<string, unknown> & {
  fallback: FallbackRootState;
  forwardedRef: React.ForwardedRef<unknown>;
}) {
  const triggerRef = React.useRef<Record<string, unknown> | null>(null);

  const openEvent = React.useCallback(() => {
    if (!disabled) fallback.requestOpen();
  }, [disabled, fallback]);

  const closeEvent = React.useCallback(() => {
    fallback.cancelPendingOpen();
  }, [fallback]);

  const attachHandle = React.useCallback(
    (node: unknown) => {
      if (!node || typeof node !== "object") return;
      const aug = node as Record<string, unknown>;
      aug.open = openEvent;
      aug.close = closeEvent;
    },
    [openEvent, closeEvent],
  );

  const composedRef = React.useMemo(
    () => composeRefs(forwardedRef, triggerRef, attachHandle),
    [forwardedRef, attachHandle],
  );

  // The real trigger is a new element, so a focused fallback would drop the
  // keyboard's place on the page when the chunk arrives. The cleanup runs before
  // the element is removed.
  const { keepTriggerFocus } = fallback;
  React.useLayoutEffect(() => {
    const node: unknown = triggerRef.current;
    return () => {
      if (node && typeof document !== "undefined" && document.activeElement === node) {
        keepTriggerFocus();
      }
    };
  }, [keepTriggerFocus]);

  const handlePress = (event: unknown) => {
    if (typeof onPress === "function") onPress(event);
    if (disabled) return;
    // A press closes a tooltip, so it drops one that is waiting to show.
    if (fallback.primitive === "tooltip") fallback.cancelPendingOpen();
    else fallback.requestOpen();
  };

  const handlePointerEnter = (event: unknown) => {
    if (typeof onPointerEnter === "function") onPointerEnter(event);
    if (disabled) return;
    const isTouch = (event as { nativeEvent?: { pointerType?: string } } | undefined)?.nativeEvent?.pointerType === "touch";
    if (fallback.primitive === "tooltip" && !isTouch) fallback.requestOpen();
    else fallback.preload();
  };

  const handlePointerLeave = (event: unknown) => {
    if (typeof onPointerLeave === "function") onPointerLeave(event);
    if (fallback.primitive === "tooltip") fallback.cancelPendingOpen();
  };

  const handleFocus = (event: unknown) => {
    if (typeof onFocus === "function") onFocus(event);
    if (!disabled) fallback.preload();
  };

  // A labeled `Select` is a combobox, which the browser does not press on Space.
  const isSelect = fallback.primitive === "select";
  const handleKeyDown = isSelect
    ? (event: { key: string; defaultPrevented: boolean; preventDefault: () => void }) => {
        if (typeof onKeyDown === "function") onKeyDown(event);
        if (event.defaultPrevented || !LIST_OPEN_KEYS.includes(event.key)) return;
        event.preventDefault();
        openEvent();
      }
    : onKeyDown;

  const Component = (asChild ? SlotPressable : Pressable) as React.ElementType;
  return (
    <Component
      ref={composedRef}
      role="button"
      {...(isSelect ? { "aria-expanded": false } : null)}
      disabled={disabled}
      onPress={handlePress}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onFocus={handleFocus}
      {...(handleKeyDown !== undefined ? { onKeyDown: handleKeyDown } : null)}
      {...props}
    />
  );
}

function FallbackSelectValue({
  fallback,
  forwardedRef,
  asChild: _asChild,
  placeholder,
  children,
  ...props
}: Record<string, unknown> & {
  fallback: FallbackRootState;
  forwardedRef: React.ForwardedRef<unknown>;
}) {
  const option = fallback.rootContext.value as { label?: string; value?: string } | undefined;
  // Empty strings are how `Select` says that nothing is chosen.
  const display = option?.label || option?.value || (placeholder as string | undefined);
  return (
    <Text ref={forwardedRef as never} {...props}>
      {(children as React.ReactNode) ?? display}
    </Text>
  );
}

/**
 * Notes the text field in use as the fallback leaves the page. Its own component,
 * placed before the container: React cleans up in that order, and by the time the
 * container or the Root is cleaned up the elements are gone.
 */
function FieldFocusKeeper({
  containerRef,
  fieldFocusRef,
}: {
  containerRef: React.RefObject<unknown>;
  fieldFocusRef: React.RefObject<FieldFocus | null>;
}) {
  const note = React.useEffectEvent(() => {
    const container = containerRef.current;
    fieldFocusRef.current = isElement(container) ? captureFieldFocus(container) : null;
  });
  React.useLayoutEffect(() => () => note(), []);
  return null;
}

type RootContextHook = () => { onOpenChange: (open: boolean) => void };

interface RealTriggerProps extends Record<string, unknown> {
  Part: React.ElementType;
  primitive: string;
  forwardedRef: React.ForwardedRef<unknown>;
}

function RealTrigger({ Part, primitive, forwardedRef, ...props }: RealTriggerProps) {
  const pending = nearestRoot(React.useContext(PendingOpenContext), primitive);
  const triggerRef = React.useRef<{ focus?: (options?: FocusOptions) => void } | null>(null);
  const composedRef = React.useMemo(
    () => composeRefs(forwardedRef, triggerRef),
    [forwardedRef],
  );

  React.useLayoutEffect(() => {
    if (pending?.consumeTriggerFocus()) {
      triggerRef.current?.focus?.({ preventScroll: true });
    }
  }, [pending]);

  return <Part ref={composedRef} {...props} />;
}

/**
 * A tooltip opens on a pointer move, and a pointer that came to rest on the fallback
 * makes none, so this makes the move for it. The fallback drops the wait when the
 * pointer leaves; `:hover` can't tell, since a new element matches it only later.
 */
function RealTooltipTrigger({ forwardedRef, ...props }: RealTriggerProps) {
  const pending = nearestRoot(React.useContext(PendingOpenContext), props.primitive);
  const triggerRef = React.useRef<unknown>(null);
  const composedRef = React.useMemo(() => composeRefs(forwardedRef, triggerRef), [forwardedRef]);
  const openOnArrival = React.useEffectEvent(() => {
    const node = triggerRef.current;
    if (!pending?.consumePendingOpen() || typeof PointerEvent === "undefined") return;
    if (!(node instanceof Element)) return;
    node.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerType: "mouse" }));
  });

  React.useEffect(() => {
    openOnArrival();
  }, []);

  return <RealTrigger {...props} forwardedRef={composedRef} />;
}

/**
 * Opens through the primitive's own Root, not the `open()` handle on the trigger
 * element: two primitives that share a button overwrite each other's handle.
 */
function RealPopupTrigger({ useRootContext, ...props }: RealTriggerProps & { useRootContext: RootContextHook }) {
  const pending = nearestRoot(React.useContext(PendingOpenContext), props.primitive);
  const { onOpenChange } = useRootContext();
  const openOnArrival = React.useEffectEvent(() => {
    if (pending?.consumePendingOpen()) onOpenChange(true);
  });

  // Passive, so a `closeFloatingOverlays()` from a screen change in the same
  // commit runs first and drops the press.
  React.useEffect(() => {
    openOnArrival();
  }, []);

  return <RealTrigger {...props} />;
}

/**
 * Factory for the lazy overlay helpers, parameterized on the loader so tests
 * can exercise failures, retries, preloading, and SSR/hydration deterministically.
 */
export function createLazyOverlayHelpers<E extends Record<string, Record<string, unknown>>>(
  loader: OverlayLoader<E>,
) {
  // Here, not a hook in `lazyRoot`: the React Compiler lifts a callback that captures
  // nothing from the component up to module scope, out of reach of `loader`.
  const preloadOnIntent = () => {
    void loader.load();
  };

  function preloadOverlays(): Promise<void> {
    const promise = loader.load().then(() => undefined);
    // Mark the derived promise handled too so fire-and-forget `preloadOverlays()`
    // never triggers an unhandled rejection while `await preloadOverlays()` still rejects.
    promise.catch(() => {});
    return promise;
  }

  function lazyPart<K extends keyof E, P extends keyof E[K]>(primitive: K, part: P): E[K][P] {
    const Lazy = React.forwardRef<unknown, Record<string, unknown>>(function LazyOverlayPart(props, ref) {
      const fallback = nearestRoot(React.useContext(FallbackRootContext), String(primitive));
      if (fallback) {
        if (part === "Trigger") {
          return <FallbackTrigger fallback={fallback} forwardedRef={ref} {...props} />;
        }
        if (primitive === "select" && part === "Value") {
          return <FallbackSelectValue fallback={fallback} forwardedRef={ref} {...props} />;
        }
        return null;
      }

      const engine = loader.getSnapshot();
      if (!engine) return null;
      const Part = engine[primitive][part] as unknown as React.ElementType;
      if (part === "Trigger") {
        const triggerProps = { ...props, Part, primitive: String(primitive), forwardedRef: ref };
        const useRootContext = engine[primitive].useRootContext as RootContextHook | undefined;
        // Only a tooltip has no root hook.
        return useRootContext ? (
          <RealPopupTrigger {...triggerProps} useRootContext={useRootContext} />
        ) : (
          <RealTooltipTrigger {...triggerProps} />
        );
      }
      return <Part ref={ref} {...props} />;
    });
    Lazy.displayName = `${String(primitive)}.${String(part)}`;
    return Lazy as unknown as E[K][P];
  }

  function lazyRoot<K extends keyof E, P extends keyof E[K]>(primitive: K, part: P): E[K][P] {
    const Root = React.forwardRef<unknown, Record<string, unknown>>(function LazyOverlayRoot(props, ref) {
      const engine = React.useSyncExternalStore(
        loader.subscribe,
        loader.getSnapshot,
        getServerSnapshot as () => E | null,
      );
      const parentFallback = React.useContext(FallbackRootContext);
      const parentPending = React.useContext(PendingOpenContext);
      const pendingOpenRef = React.useRef(false);
      const triggerFocusRef = React.useRef(false);
      // An overlay that is open needs the chunk now, and keeps asking for it. A
      // closed one waits for intent on its trigger, or for an idle page: see the top
      // of this file.
      const wantsOpen = props.open === true || props.defaultOpen === true;
      const containerRef = React.useRef<unknown>(null);
      const composedRef = React.useMemo(() => composeRefs(ref, containerRef), [ref]);
      React.useEffect(() => {
        if (engine) return;
        const container = containerRef.current;
        const holdsTextField = isElement(container) && hasTextField(container);
        if (wantsOpen) return loadUntilArrived(preloadOnIntent);
        if (!holdsTextField) return preloadWhenIdle(preloadOnIntent);
        preloadOnIntent();
      }, [engine, wantsOpen]);

      const fieldFocusRef = React.useRef<FieldFocus | null>(null);
      React.useLayoutEffect(() => {
        const fieldFocus = fieldFocusRef.current;
        const container = containerRef.current;
        if (!engine || !fieldFocus) return;
        fieldFocusRef.current = null;
        if (isElement(container)) restoreFieldFocus(container, fieldFocus);
      }, [engine]);

      const pendingOpenContext = React.useMemo<PendingOpenContextValue>(
        () => ({
          primitive: String(primitive),
          parent: parentPending,
          consumePendingOpen: () => {
            if (!pendingOpenRef.current) return false;
            pendingOpenRef.current = false;
            return true;
          },
          consumeTriggerFocus: () => {
            if (!triggerFocusRef.current) return false;
            triggerFocusRef.current = false;
            return true;
          },
        }),
        [parentPending],
      );

      const requestOpen = React.useCallback(() => {
        pendingOpenRef.current = true;
        loader.load().catch(() => {
          pendingOpenRef.current = false;
        });
      }, []);

      const cancelPendingOpen = React.useCallback(() => {
        pendingOpenRef.current = false;
      }, []);

      // A press, or an `open` of `true`, waits for the chunk here. If the screen
      // changes first, the overlay must not open over the next one. Registered after
      // the chunk arrives too: the real trigger takes the press only later in that
      // commit.
      useFloatingOverlay(
        true,
        () => {
          cancelPendingOpen();
          if (!engine && props.open === true && typeof props.onOpenChange === "function") props.onOpenChange(false);
        },
        DIALOGS.has(String(primitive)) ? "dialog" : "popup",
      );

      const keepTriggerFocus = React.useCallback(() => {
        triggerFocusRef.current = true;
      }, []);

      const fallbackState = React.useMemo<FallbackRootState>(
        () => ({
          primitive: String(primitive),
          parent: parentFallback,
          preload: preloadOnIntent,
          requestOpen,
          cancelPendingOpen,
          keepTriggerFocus,
          rootContext: {
            open: false,
            onOpenChange: (next: boolean) => {
              if (next) requestOpen();
              else cancelPendingOpen();
            },
            value: props.value ?? props.defaultValue,
            onValueChange: typeof props.onValueChange === "function" ? props.onValueChange : noop,
          },
        }),
        [
          parentFallback,
          requestOpen,
          cancelPendingOpen,
          keepTriggerFocus,
          props.value,
          props.defaultValue,
          props.onValueChange,
        ],
      );

      if (!engine) {
        const {
          asChild,
          open: _open,
          defaultOpen: _defaultOpen,
          onOpenChange: _onOpenChange,
          value: _value,
          defaultValue: _defaultValue,
          onValueChange: _onValueChange,
          delayDuration: _delayDuration,
          skipDelayDuration: _skipDelayDuration,
          disableHoverableContent: _disableHoverableContent,
          ...viewProps
        } = props;
        const Container = asChild ? SlotView : View;
        return (
          <FallbackRootContext.Provider key="fallback" value={fallbackState}>
            <FieldFocusKeeper containerRef={containerRef} fieldFocusRef={fieldFocusRef} />
            <Container ref={composedRef as never} {...viewProps} />
          </FallbackRootContext.Provider>
        );
      }

      const Part = engine[primitive][part] as unknown as React.ElementType;
      return (
        <PendingOpenContext.Provider key="engine" value={pendingOpenContext}>
          <Part ref={composedRef} {...props} />
        </PendingOpenContext.Provider>
      );
    });
    Root.displayName = `${String(primitive)}.${String(part)}`;
    return Root as unknown as E[K][P];
  }

  function lazyHook<K extends keyof E, P extends keyof E[K]>(primitive: K, hook: P): E[K][P] {
    const useLazyHook = (...args: unknown[]) => {
      const fallback = nearestRoot(React.useContext(FallbackRootContext), String(primitive));
      if (fallback) {
        return fallback.rootContext;
      }
      const engine = loader.getSnapshot();
      if (!engine) {
        throw new Error(`${String(primitive)} compound components cannot be rendered outside ${String(primitive)}`);
      }
      const primitiveHook = engine[primitive][hook] as unknown as (...hookArgs: unknown[]) => unknown;
      return primitiveHook(...args);
    };
    return useLazyHook as unknown as E[K][P];
  }

  return { lazyPart, lazyRoot, lazyHook, preloadOverlays };
}

const engineLoader = createOverlayLoader<Engine>(
  () => import("./engine"),
  (error) => {
    console.error("[expo-ui] Failed to load overlay primitives:", error);
  },
);

const defaults = createLazyOverlayHelpers<Engine>(engineLoader);

/** A component that renders `primitive.part` once the engine is available. */
export const lazyPart = defaults.lazyPart;

/** `lazyPart` for a primitive's outermost part: renders a closed fallback until the chunk arrives. */
export const lazyRoot = defaults.lazyRoot;

/** A hook from a primitive, for callers already inside its Root. */
export const lazyHook = defaults.lazyHook;

/** Fetches the web overlay chunk early so overlays open without waiting for the network. */
export const preloadOverlays = defaults.preloadOverlays;
