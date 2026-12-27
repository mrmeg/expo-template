/**
 * Web overlay lazy-loading resilience:
 * - A failed chunk load never throws out of the kit; the trigger and page stay
 *   intact, the pop-up stays closed, and the error logs once per failed attempt.
 * - A failed load is never remembered: the next press (or state-driven open)
 *   tries again and opens the pop-up once the chunk arrives.
 * - A pop-up opened by app state before its chunk arrives opens when the chunk
 *   arrives.
 * - Rendering a closed overlay does not fetch the chunk: intent on its trigger
 *   (hover, focus, press) or an open state does.
 * - `preloadOverlays` resolves when ready and rejects without emitting an
 *   unhandled rejection of its own.
 */
import React from "react";
import { Pressable, Text, View } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { closeFloatingOverlays } from "../../lib/floatingOverlays";
import { createOverlayLoader } from "../overlayPrimitives/overlayLoader";
import { createLazyOverlayHelpers } from "../overlayPrimitives/lazyPart";

type MockOpenChange = (open: boolean) => void;

/** Minimal in-memory stand-in for `@rn-primitives` web parts. */
function createMockEngine() {
  const DialogCtx = React.createContext<{ open: boolean; onOpenChange: MockOpenChange }>({
    open: false,
    onOpenChange: () => {},
  });

  const DialogRoot = ({
    open: controlledOpen,
    defaultOpen = false,
    onOpenChange,
    children,
  }: {
    open?: boolean;
    defaultOpen?: boolean;
    onOpenChange?: MockOpenChange;
    children?: React.ReactNode;
  }) => {
    const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen);
    const open = controlledOpen ?? uncontrolledOpen;
    const handleChange = (next: boolean) => {
      if (controlledOpen === undefined) setUncontrolledOpen(next);
      onOpenChange?.(next);
    };
    return (
      <DialogCtx.Provider value={{ open, onOpenChange: handleChange }}>
        <View>{children}</View>
      </DialogCtx.Provider>
    );
  };

  const DialogTrigger = React.forwardRef<unknown, { children?: React.ReactNode; onPress?: () => void }>(
    ({ children, onPress, ...rest }, _ref) => {
      const { open, onOpenChange } = React.useContext(DialogCtx);
      return (
        <Pressable
          role="button"
          onPress={() => {
            onPress?.();
            onOpenChange(!open);
          }}
          {...rest}
        >
          {children}
        </Pressable>
      );
    },
  );

  const DialogContent = ({ children }: { children?: React.ReactNode }) => {
    const { open } = React.useContext(DialogCtx);
    return open ? <View testID="dialog-body">{children}</View> : null;
  };

  const PopoverCtx = React.createContext<{ open: boolean; onOpenChange: MockOpenChange }>({
    open: false,
    onOpenChange: () => {},
  });

  const PopoverRoot = ({
    onOpenChange,
    children,
  }: {
    onOpenChange?: MockOpenChange;
    children?: React.ReactNode;
  }) => {
    const [open, setOpen] = React.useState(false);
    const handleChange = (next: boolean) => {
      setOpen(next);
      onOpenChange?.(next);
    };
    return (
      <PopoverCtx.Provider value={{ open, onOpenChange: handleChange }}>
        <View>{children}</View>
      </PopoverCtx.Provider>
    );
  };

  const PopoverTrigger = React.forwardRef<
    { open?: () => void; close?: () => void },
    { children?: React.ReactNode }
  >(({ children, ...rest }, ref) => {
    const { open, onOpenChange } = React.useContext(PopoverCtx);
    React.useImperativeHandle(ref, () => ({
      open: () => onOpenChange(true),
      close: () => onOpenChange(false),
    }));
    return (
      <Pressable role="button" onPress={() => onOpenChange(!open)} {...rest}>
        {children}
      </Pressable>
    );
  });

  const PopoverContent = ({ children }: { children?: React.ReactNode }) => {
    const { open } = React.useContext(PopoverCtx);
    return open ? <View testID="popover-body">{children}</View> : null;
  };

  const SelectCtx = React.createContext<{
    open: boolean;
    value?: { value: string; label: string };
    onOpenChange: MockOpenChange;
  }>({
    open: false,
    onOpenChange: () => {},
  });

  const SelectRoot = ({
    value,
    defaultValue,
    children,
  }: {
    value?: { value: string; label: string };
    defaultValue?: { value: string; label: string };
    children?: React.ReactNode;
  }) => {
    const [open, setOpen] = React.useState(false);
    return (
      <SelectCtx.Provider value={{ open, value: value ?? defaultValue, onOpenChange: setOpen }}>
        <View>{children}</View>
      </SelectCtx.Provider>
    );
  };

  const SelectTrigger = React.forwardRef<
    { open?: () => void; close?: () => void },
    { children?: React.ReactNode }
  >(({ children, ...rest }, ref) => {
    const { open, onOpenChange } = React.useContext(SelectCtx);
    React.useImperativeHandle(ref, () => ({
      open: () => onOpenChange(true),
      close: () => onOpenChange(false),
    }));
    return (
      <Pressable role="button" onPress={() => onOpenChange(!open)} {...rest}>
        {children}
      </Pressable>
    );
  });

  const SelectValue = ({ placeholder }: { placeholder?: string }) => {
    const { value } = React.useContext(SelectCtx);
    return <Text>{value?.label ?? placeholder}</Text>;
  };

  const SelectPortal = ({ children }: { children?: React.ReactNode }) => {
    const { open } = React.useContext(SelectCtx);
    return open ? <View testID="select-portal">{children}</View> : null;
  };

  return {
    dialog: {
      Root: DialogRoot,
      Trigger: DialogTrigger,
      Content: DialogContent,
      useRootContext: () => React.useContext(DialogCtx),
    },
    popover: {
      Root: PopoverRoot,
      Trigger: PopoverTrigger,
      Content: PopoverContent,
      useRootContext: () => React.useContext(PopoverCtx),
    },
    select: {
      Root: SelectRoot,
      Trigger: SelectTrigger,
      Value: SelectValue,
      Portal: SelectPortal,
      useRootContext: () => React.useContext(SelectCtx),
    },
  };
}

function flushMicrotasks() {
  return act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("createOverlayLoader", () => {
  it("shares one in-flight load across concurrent callers and caches success", async () => {
    let resolveLoad!: (value: string) => void;
    const loadModule = jest.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveLoad = resolve;
        }),
    );
    const loader = createOverlayLoader(loadModule);

    const a = loader.load();
    const b = loader.load();
    expect(a).toBe(b);
    expect(loadModule).toHaveBeenCalledTimes(1);

    resolveLoad("engine");
    await expect(a).resolves.toBe("engine");
    expect(loader.getSnapshot()).toBe("engine");

    await expect(loader.load()).resolves.toBe("engine");
    expect(loadModule).toHaveBeenCalledTimes(1);
  });

  it("clears a failed load immediately, logs once per failure, and emits no unhandled rejection", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown) => {
      unhandled.push(reason);
    };
    process.on("unhandledRejection", onUnhandled);

    try {
      const error = new Error("offline");
      const onError = jest.fn();
      const loadModule = jest
        .fn<Promise<string>, []>()
        .mockRejectedValueOnce(error)
        .mockResolvedValueOnce("ready");

      const loader = createOverlayLoader(loadModule, onError);

      // Fire-and-forget two concurrent callers: both share one failure, logged once.
      void loader.load();
      void loader.load();
      await new Promise((r) => setTimeout(r, 0));

      expect(loadModule).toHaveBeenCalledTimes(1);
      expect(onError).toHaveBeenCalledTimes(1);
      expect(onError).toHaveBeenCalledWith(error);
      expect(loader.getSnapshot()).toBeNull();
      expect(unhandled).toEqual([]);

      // Next call retries immediately and succeeds.
      await expect(loader.load()).resolves.toBe("ready");
      expect(loadModule).toHaveBeenCalledTimes(2);
      expect(loader.getSnapshot()).toBe("ready");
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});

describe("lazy web overlay primitives resilience", () => {
  it("survives a failed load without an error boundary, keeps the trigger intact, and opens on a retry press", async () => {
    const mockEngine = createMockEngine();
    const onError = jest.fn();
    const loadModule = jest
      .fn<Promise<typeof mockEngine>, []>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockRejectedValueOnce(new Error("still offline"))
      .mockResolvedValueOnce(mockEngine);

    const loader = createOverlayLoader(loadModule, onError);
    const { lazyRoot, lazyPart } = createLazyOverlayHelpers(loader);
    const Root = lazyRoot("dialog", "Root");
    const Trigger = lazyPart("dialog", "Trigger");
    const Content = lazyPart("dialog", "Content");

    // 1. First render: no throw, trigger & surrounding page stay rendered, pop-up stays closed, nothing fetched.
    await render(
      <View>
        <Text>Page stays visible</Text>
        <Root>
          <Trigger>
            <Text>Open dialog</Text>
          </Trigger>
          <Content>
            <Text>Dialog body</Text>
          </Content>
        </Root>
      </View>,
    );
    await flushMicrotasks();

    expect(screen.getByText("Page stays visible")).toBeTruthy();
    expect(screen.getByText("Open dialog")).toBeTruthy();
    expect(screen.queryByTestId("dialog-body")).toBeNull();
    expect(loadModule).not.toHaveBeenCalled();

    // 2. Presses while offline: each tries, logs once, and stays closed.
    await fireEvent.press(screen.getByRole("button"));
    await flushMicrotasks();

    expect(screen.getByText("Open dialog")).toBeTruthy();
    expect(screen.queryByTestId("dialog-body")).toBeNull();
    expect(loadModule).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByRole("button"));
    await flushMicrotasks();

    expect(screen.queryByTestId("dialog-body")).toBeNull();
    expect(loadModule).toHaveBeenCalledTimes(2);
    expect(onError).toHaveBeenCalledTimes(2);

    // 3. Second press once network is back: loads and opens immediately.
    await fireEvent.press(screen.getByRole("button"));
    await flushMicrotasks();

    expect(loadModule).toHaveBeenCalledTimes(3);
    expect(screen.getByTestId("dialog-body")).toBeTruthy();
    expect(screen.getByText("Dialog body")).toBeTruthy();
  });

  it("opens an uncontrolled Popover / Select via its trigger handle once a retry press succeeds", async () => {
    const mockEngine = createMockEngine();
    const loadModule = jest
      .fn<Promise<typeof mockEngine>, []>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(mockEngine);

    const loader = createOverlayLoader(loadModule);
    const { lazyRoot, lazyPart } = createLazyOverlayHelpers(loader);
    const PopoverRoot = lazyRoot("popover", "Root");
    const PopoverTrigger = lazyPart("popover", "Trigger");
    const PopoverContent = lazyPart("popover", "Content");

    await render(
      <PopoverRoot>
        <PopoverTrigger>
          <Text>Show popover</Text>
        </PopoverTrigger>
        <PopoverContent>
          <Text>Popover body</Text>
        </PopoverContent>
      </PopoverRoot>,
    );
    await flushMicrotasks();
    expect(screen.queryByTestId("popover-body")).toBeNull();

    // Press while offline: fails and stays closed.
    await fireEvent.press(screen.getByRole("button"));
    await flushMicrotasks();
    expect(screen.queryByTestId("popover-body")).toBeNull();

    // Press once network is back: loads and opens through the real trigger handle.
    await fireEvent.press(screen.getByRole("button"));
    await flushMicrotasks();

    expect(screen.getByTestId("popover-body")).toBeTruthy();
  });

  it("does not open a waiting Popover once the screen has changed", async () => {
    const mockEngine = createMockEngine();
    let arrive = (_engine: typeof mockEngine) => {};
    const loader = createOverlayLoader(() => new Promise<typeof mockEngine>((resolve) => (arrive = resolve)));
    const { lazyRoot, lazyPart } = createLazyOverlayHelpers(loader);
    const PopoverRoot = lazyRoot("popover", "Root");
    const PopoverTrigger = lazyPart("popover", "Trigger");
    const PopoverContent = lazyPart("popover", "Content");

    await render(
      <PopoverRoot>
        <PopoverTrigger>
          <Text>Show popover</Text>
        </PopoverTrigger>
        <PopoverContent>
          <Text>Popover body</Text>
        </PopoverContent>
      </PopoverRoot>,
    );
    await fireEvent.press(screen.getByRole("button"));
    closeFloatingOverlays();
    await act(async () => arrive(mockEngine));
    await flushMicrotasks();
    expect(screen.queryByTestId("popover-body")).toBeNull();

    // A press after that opens it as usual.
    await fireEvent.press(screen.getByRole("button"));
    expect(screen.getByTestId("popover-body")).toBeTruthy();
  });

  it("a chunk that arrives in the same update as a screen change does not open the waiting popover", async () => {
    const mockEngine = createMockEngine();
    let arrive!: (engine: typeof mockEngine) => void;
    const loader = createOverlayLoader(() => new Promise<typeof mockEngine>((resolve) => (arrive = resolve)));
    const { lazyRoot, lazyPart } = createLazyOverlayHelpers(loader);
    const PopoverRoot = lazyRoot("popover", "Root");
    const PopoverTrigger = lazyPart("popover", "Trigger");
    const PopoverContent = lazyPart("popover", "Content");
    let changeScreen!: (path: string) => void;
    function App() {
      const [path, setPath] = React.useState("/a");
      React.useSyncExternalStore(loader.subscribe, loader.getSnapshot);
      changeScreen = setPath;
      return (
        <>
          <Closer path={path} />
          <PopoverRoot>
            <PopoverTrigger>
              <Text>Open popover</Text>
            </PopoverTrigger>
            <PopoverContent>
              <Text>Body</Text>
            </PopoverContent>
          </PopoverRoot>
        </>
      );
    }
    function Closer({ path }: { path: string }) {
      React.useEffect(() => closeFloatingOverlays(), [path]);
      return null;
    }

    await render(<App />);
    await fireEvent.press(screen.getByRole("button"));
    const unsubscribe = loader.subscribe(() => changeScreen("/b"));
    await act(async () => arrive(mockEngine));
    unsubscribe();
    await flushMicrotasks();
    expect(screen.queryByTestId("popover-body")).toBeNull();

    await fireEvent.press(screen.getByRole("button"));
    expect(screen.getByTestId("popover-body")).toBeTruthy();
  });

  it("a dialog press waiting for the chunk is dropped by `dialogs`, not by the plain call", async () => {
    for (const dialogs of [false, true]) {
      const mockEngine = createMockEngine();
      let arrive!: (engine: typeof mockEngine) => void;
      const loader = createOverlayLoader(() => new Promise<typeof mockEngine>((resolve) => (arrive = resolve)));
      const { lazyRoot, lazyPart } = createLazyOverlayHelpers(loader);
      const DialogRoot = lazyRoot("dialog", "Root");
      const DialogTrigger = lazyPart("dialog", "Trigger");
      const DialogContent = lazyPart("dialog", "Content");
      const view = await render(
        <DialogRoot>
          <DialogTrigger>
            <Text>Open</Text>
          </DialogTrigger>
          <DialogContent>
            <Text testID="waiting-body">Body</Text>
          </DialogContent>
        </DialogRoot>,
      );
      await fireEvent.press(screen.getByRole("button"));
      closeFloatingOverlays({ dialogs });
      await act(async () => arrive(mockEngine));
      await flushMicrotasks();
      expect(screen.queryByTestId("waiting-body") === null).toBe(dialogs);
      await view.unmount();
    }
  });

  it("a dialog the app opened with `open` hears that it closed while it waits for the chunk", async () => {
    const loader = createOverlayLoader(() => new Promise<ReturnType<typeof createMockEngine>>(() => {}));
    const { lazyRoot } = createLazyOverlayHelpers(loader);
    const DialogRoot = lazyRoot("dialog", "Root");
    const onOpenChange = jest.fn();
    const view = await render(<DialogRoot open onOpenChange={onOpenChange} />);
    closeFloatingOverlays();
    expect(onOpenChange).not.toHaveBeenCalled();
    closeFloatingOverlays({ dialogs: true });
    expect(onOpenChange.mock.calls).toEqual([[false]]);

    await view.rerender(<DialogRoot open={false} onOpenChange={onOpenChange} />);
    closeFloatingOverlays({ dialogs: true });
    expect(onOpenChange).toHaveBeenCalledTimes(1);
  });

  it("keeps Select.Value readable while the chunk is unavailable and opens once recovered", async () => {
    const mockEngine = createMockEngine();
    const loadModule = jest
      .fn<Promise<typeof mockEngine>, []>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(mockEngine);

    const loader = createOverlayLoader(loadModule);
    const { lazyRoot, lazyPart } = createLazyOverlayHelpers(loader);
    const SelectRoot = lazyRoot("select", "Root");
    const SelectTrigger = lazyPart("select", "Trigger");
    const SelectValue = lazyPart("select", "Value");
    const SelectPortal = lazyPart("select", "Portal");

    await render(
      <SelectRoot value={{ value: "us", label: "United States" }}>
        <SelectTrigger>
          <SelectValue placeholder="Choose country" />
        </SelectTrigger>
        <SelectPortal>
          <Text>Options</Text>
        </SelectPortal>
      </SelectRoot>,
    );
    await flushMicrotasks();

    expect(screen.getByText("United States")).toBeTruthy();
    expect(screen.queryByTestId("select-portal")).toBeNull();

    await fireEvent.press(screen.getByRole("button"));
    await flushMicrotasks();

    expect(screen.getByText("United States")).toBeTruthy();
    expect(screen.queryByTestId("select-portal")).toBeNull();

    await fireEvent.press(screen.getByRole("button"));
    await flushMicrotasks();

    expect(screen.getByTestId("select-portal")).toBeTruthy();
  });

  it.each([" ", "ArrowDown", "ArrowUp"])("the key %p opens a Select whose chunk is still on its way", async (key) => {
    const mockEngine = createMockEngine();
    const loader = createOverlayLoader(async () => mockEngine);
    const { lazyRoot, lazyPart } = createLazyOverlayHelpers(loader);
    const SelectRoot = lazyRoot("select", "Root");
    const SelectTrigger = lazyPart("select", "Trigger");
    const SelectPortal = lazyPart("select", "Portal");
    const onKeyDown = jest.fn();
    // The mock trigger's types name neither prop.
    const triggerProps = { testID: "trigger", onKeyDown };
    await render(
      <SelectRoot value={{ value: "us", label: "United States" }}>
        <SelectTrigger {...triggerProps}><Text>Country</Text></SelectTrigger>
        <SelectPortal><Text>Options</Text></SelectPortal>
      </SelectRoot>,
    );
    await flushMicrotasks();
    // A combobox has to say that it is closed.
    expect(screen.getByTestId("trigger").props.accessibilityState).toMatchObject({ expanded: false });

    const event = { key, defaultPrevented: false, preventDefault: jest.fn() };
    await fireEvent(screen.getByTestId("trigger"), "keyDown", event);
    await flushMicrotasks();

    expect(onKeyDown).toHaveBeenCalledWith(event);
    // Or the page would scroll.
    expect(event.preventDefault).toHaveBeenCalled();
    expect(screen.getByTestId("select-portal")).toBeTruthy();
  });

  it("opens a state-controlled overlay automatically once its chunk arrives", async () => {
    const mockEngine = createMockEngine();
    let resolveEngine!: (engine: typeof mockEngine) => void;
    const loadModule = jest.fn(
      () =>
        new Promise<typeof mockEngine>((resolve) => {
          resolveEngine = resolve;
        }),
    );

    const loader = createOverlayLoader(loadModule);
    const { lazyRoot, lazyPart } = createLazyOverlayHelpers(loader);
    const Root = lazyRoot("dialog", "Root");
    const Content = lazyPart("dialog", "Content");

    await render(
      <Root open onOpenChange={() => {}}>
        <Content>
          <Text>State-opened content</Text>
        </Content>
      </Root>,
    );

    expect(screen.queryByTestId("dialog-body")).toBeNull();

    await act(async () => {
      resolveEngine(mockEngine);
      await Promise.resolve();
    });

    expect(screen.getByTestId("dialog-body")).toBeTruthy();
    expect(screen.getByText("State-opened content")).toBeTruthy();
  });

  it("retries when a controlled overlay flips open after an earlier failed open", async () => {
    const mockEngine = createMockEngine();
    const loadModule = jest
      .fn<Promise<typeof mockEngine>, []>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(mockEngine);

    const loader = createOverlayLoader(loadModule);
    const { lazyRoot, lazyPart } = createLazyOverlayHelpers(loader);
    const Root = lazyRoot("dialog", "Root");
    const Content = lazyPart("dialog", "Content");
    const withOpen = (open: boolean) => (
      <Root open={open} onOpenChange={() => {}}>
        <Content>
          <Text>Controlled content</Text>
        </Content>
      </Root>
    );

    const { rerender } = await render(withOpen(false));
    await flushMicrotasks();
    expect(loadModule).not.toHaveBeenCalled();

    await rerender(withOpen(true));
    await flushMicrotasks();
    expect(loadModule).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("dialog-body")).toBeNull();

    await rerender(withOpen(false));
    await flushMicrotasks();
    expect(loadModule).toHaveBeenCalledTimes(1);

    await rerender(withOpen(true));
    await flushMicrotasks();

    expect(loadModule).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId("dialog-body")).toBeTruthy();
  });

  it("opens a controlled Dialog on retry press without flipping open while offline", async () => {
    const mockEngine = createMockEngine();
    const loadModule = jest
      .fn<Promise<typeof mockEngine>, []>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(mockEngine);

    const loader = createOverlayLoader(loadModule);
    const { lazyRoot, lazyPart } = createLazyOverlayHelpers(loader);
    const Root = lazyRoot("dialog", "Root");
    const Trigger = lazyPart("dialog", "Trigger");
    const Content = lazyPart("dialog", "Content");

    const onOpenChange = jest.fn();
    function Harness() {
      const [open, setOpen] = React.useState(false);
      return (
        <Root
          open={open}
          onOpenChange={(next: boolean) => {
            onOpenChange(next);
            setOpen(next);
          }}
        >
          <Trigger>
            <Text>Open controlled</Text>
          </Trigger>
          <Content>
            <Text>Controlled dialog body</Text>
          </Content>
        </Root>
      );
    }

    await render(<Harness />);
    await flushMicrotasks();

    // Still offline: pressing trigger retries, fails, and does not falsely flip `open`.
    await fireEvent.press(screen.getByRole("button"));
    await flushMicrotasks();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.queryByTestId("dialog-body")).toBeNull();

    // Online: pressing trigger loads and calls `onOpenChange(true)` to open the dialog.
    await fireEvent.press(screen.getByRole("button"));
    await flushMicrotasks();
    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(screen.getByTestId("dialog-body")).toBeTruthy();
  });

  describe("loading on intent", () => {
    function closedDialog() {
      const mockEngine = createMockEngine();
      const loadModule = jest.fn(async () => mockEngine);
      const { lazyRoot, lazyPart } = createLazyOverlayHelpers(createOverlayLoader(loadModule));
      const Root = lazyRoot("dialog", "Root");
      const Trigger = lazyPart("dialog", "Trigger");
      const Content = lazyPart("dialog", "Content");
      const tree = (
        <Root>
          <Trigger>
            <Text>Open dialog</Text>
          </Trigger>
          <Content>
            <Text>Dialog body</Text>
          </Content>
        </Root>
      );
      return { loadModule, tree };
    }

    it("fetches nothing for a closed overlay nobody reaches for", async () => {
      const { loadModule, tree } = closedDialog();
      await render(tree);
      await flushMicrotasks();

      expect(screen.getByText("Open dialog")).toBeTruthy();
      expect(loadModule).not.toHaveBeenCalled();
    });

    it.each(["pointerEnter", "focus"])("starts the chunk on %s without opening", async (eventName) => {
      const { loadModule, tree } = closedDialog();
      await render(tree);

      await fireEvent(screen.getByRole("button"), eventName);
      await flushMicrotasks();

      expect(loadModule).toHaveBeenCalledTimes(1);
      expect(screen.queryByTestId("dialog-body")).toBeNull();
    });

    it("does not load for a disabled trigger", async () => {
      const mockEngine = createMockEngine();
      const loadModule = jest.fn(async () => mockEngine);
      const { lazyRoot, lazyPart } = createLazyOverlayHelpers(createOverlayLoader(loadModule));
      const Root = lazyRoot("dialog", "Root");
      const Trigger = lazyPart("dialog", "Trigger");
      await render(
        <Root>
          <Trigger {...({ disabled: true, testID: "trigger" } as object)}>
            <Text>Open dialog</Text>
          </Trigger>
        </Root>,
      );

      await fireEvent(screen.getByTestId("trigger"), "pointerEnter");
      await fireEvent(screen.getByTestId("trigger"), "focus");
      await flushMicrotasks();

      expect(loadModule).not.toHaveBeenCalled();
    });

    it("fetches at once for an overlay that starts open", async () => {
      const mockEngine = createMockEngine();
      const loadModule = jest.fn(async () => mockEngine);
      const { lazyRoot, lazyPart } = createLazyOverlayHelpers(createOverlayLoader(loadModule));
      const Root = lazyRoot("dialog", "Root");
      const Content = lazyPart("dialog", "Content");
      await render(
        <Root defaultOpen>
          <Content>
            <Text>Dialog body</Text>
          </Content>
        </Root>,
      );
      await flushMicrotasks();

      expect(loadModule).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("dialog-body")).toBeTruthy();
    });
  });

  it("preloadOverlays resolves when ready and rejects without an unhandled rejection when ignored", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown) => {
      unhandled.push(reason);
    };
    process.on("unhandledRejection", onUnhandled);

    try {
      const mockEngine = createMockEngine();
      const loadModule = jest
        .fn<Promise<typeof mockEngine>, []>()
        .mockRejectedValueOnce(new Error("offline"))
        .mockResolvedValueOnce(mockEngine);
      const loader = createOverlayLoader(loadModule);
      const { preloadOverlays } = createLazyOverlayHelpers(loader);

      // Caller awaits the rejection.
      await expect(preloadOverlays()).rejects.toThrow("offline");

      // Fire-and-forget rejection on another loader emits no unhandledRejection.
      const failingLoader = createOverlayLoader(() => Promise.reject(new Error("offline 2")));
      const { preloadOverlays: preloadFailing } = createLazyOverlayHelpers(failingLoader);
      void preloadFailing();
      await new Promise((r) => setTimeout(r, 0));
      expect(unhandled).toEqual([]);

      // Retry on the first loader resolves cleanly.
      await expect(preloadOverlays()).resolves.toBeUndefined();
      expect(loader.getSnapshot()).toBe(mockEngine);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
