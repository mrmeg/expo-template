import React from "react";
import {
  DeviceEventEmitter,
  Dimensions,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { KeyboardController } from "react-native-keyboard-controller";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { BottomSheet, bottomSheetAncestorClaimWarning } from "../BottomSheet";
import { Button } from "../Button";
import { Icon } from "../Icon";
import { Screen } from "../Screen";
import { spacing } from "../../constants/spacing";
import { configureExpoUiI18n } from "../../lib/i18n";
import { resetAncestorClaimWarningForTests } from "../keyboardDismiss";
import {
  clearKeyboardFocusedInput,
  hasKeyboardFocusedInput,
  setKeyboardFocusedInput,
} from "../keyboardFocusRegistry";
import {
  bottomSheetHostWarning,
  resetBottomSheetHostWarningForTests,
} from "../bottomSheetHostSupport";

const keyboardControllerMock = jest.requireMock("react-native-keyboard-controller");

type Touch = { identifier: number | string };
type TouchEvent = { nativeEvent: Record<string, number | string | Touch[]> };
type Handlers = { props: Record<string, (event?: TouchEvent) => unknown> & { style?: unknown } };

let nextTimestamp = 5000;

/** Same shape as keyboardDismiss.test.tsx: a single-finger touch at (50, 60). */
function touch(overrides: TouchEvent["nativeEvent"] = {}): TouchEvent {
  nextTimestamp += 16;
  return {
    nativeEvent: { identifier: "0", timestamp: nextTimestamp, pageX: 50, pageY: 60, ...overrides },
  };
}

/** Flip Platform.OS for one render, restoring it afterwards. */
async function withPlatform<T>(os: string, run: () => Promise<T>) {
  const originalPlatform = Platform.OS;
  Object.defineProperty(Platform, "OS", { value: os, configurable: true });
  try {
    return await run();
  } finally {
    Object.defineProperty(Platform, "OS", { value: originalPlatform, configurable: true });
  }
}

jest.mock("../../hooks/useTheme", () => ({
  useTheme: () => ({
    theme: {
      colors: {
        card: "#FFFFFF",
        foreground: "#111111",
        text: "#111111",
        primary: "#18181B",
        primaryForeground: "#FAFAFA",
        muted: "#F1F5F9",
        mutedForeground: "#737373",
        secondary: "#F5F5F5",
        secondaryForeground: "#18181B",
        destructive: "#EF4444",
        link: "#0F766E",
        border: "#E5E5E5",
        input: "#E5E5E5",
      },
    },
    getContrastingColor: (_bg: string, light: string) => light,
    getShadowStyle: () => ({}),
    getFocusRingStyle: () => ({}),
  }),
}));

jest.mock("@expo/ui/community/bottom-sheet", () => {
  const React = require("react");
  const { View } = require("react-native");

  return {
    // `onClose` / `onChange` are kept on the mock so tests can fire the native
    // close the way @expo/ui does after its dismissal (see "onDismissed").
    BottomSheet: ({ children, index, handleComponent, backgroundStyle, onClose, onChange }: any) => (
      <View
        testID="native-bottom-sheet"
        accessibilityLabel={handleComponent === null ? "custom-handle" : "native-handle"}
        accessibilityValue={{ now: index }}
        backgroundStyle={backgroundStyle}
        onClose={onClose}
        onChange={onChange}
      >
        {children}
      </View>
    ),
  };
});

describe("BottomSheet.Handle", () => {
  it("walks through snap points and reverses direction at each end", async () => {
    await render(
      <BottomSheet open snapPoints={["25%", "50%", "90%"]}>
        <BottomSheet.Content>
          <BottomSheet.Handle />
          <Text>Sheet content</Text>
        </BottomSheet.Content>
      </BottomSheet>
    );

    const currentIndex = () =>
      screen.getByTestId("native-bottom-sheet").props.accessibilityValue.now;
    const handle = screen.getByLabelText("Change sheet height");

    expect(currentIndex()).toBe(2);
    await fireEvent.press(handle);
    expect(currentIndex()).toBe(1);
    await fireEvent.press(handle);
    expect(currentIndex()).toBe(0);
    await fireEvent.press(handle);
    expect(currentIndex()).toBe(1);
  });

  it("hides the native indicator only when the interactive Handle is present", async () => {
    const { rerender } = await render(
      <BottomSheet open snapPoints={["25%", "90%"]}>
        <BottomSheet.Content>
          <Text>Sheet content</Text>
        </BottomSheet.Content>
      </BottomSheet>
    );

    expect(screen.getByTestId("native-bottom-sheet").props.accessibilityLabel).toBe(
      "native-handle"
    );

    await rerender(
      <BottomSheet open snapPoints={["25%", "90%"]}>
        <BottomSheet.Content>
          <BottomSheet.Handle />
          <Text>Sheet content</Text>
        </BottomSheet.Content>
      </BottomSheet>
    );

    expect(screen.getByTestId("native-bottom-sheet").props.accessibilityLabel).toBe(
      "custom-handle"
    );
  });

  it("skips middle snap points on Android, matching Material sheet states", async () => {
    const originalPlatform = Platform.OS;
    Object.defineProperty(Platform, "OS", { value: "android", configurable: true });

    try {
      await render(
        <BottomSheet open snapPoints={["25%", "50%", "90%"]}>
          <BottomSheet.Content>
            <BottomSheet.Handle />
          </BottomSheet.Content>
        </BottomSheet>
      );

      const currentIndex = () =>
        screen.getByTestId("native-bottom-sheet").props.accessibilityValue.now;
      const handle = screen.getByLabelText("Change sheet height");

      expect(currentIndex()).toBe(2);
      await fireEvent.press(handle);
      expect(currentIndex()).toBe(0);
      await fireEvent.press(handle);
      expect(currentIndex()).toBe(2);
    } finally {
      Object.defineProperty(Platform, "OS", { value: originalPlatform, configurable: true });
    }
  });

  it("disables the Handle when there is nowhere to snap", async () => {
    await render(
      <BottomSheet open snapPoints={["50%"]}>
        <BottomSheet.Content>
          <BottomSheet.Handle />
        </BottomSheet.Content>
      </BottomSheet>
    );

    expect(screen.getByLabelText("Change sheet height").props.accessibilityState.disabled).toBe(
      true
    );
  });
});

describe("BottomSheet.Body", () => {
  it("keeps scrollability measurement updates stable", async () => {
    await render(
      <BottomSheet open snapPoints={["50%"]}>
        <BottomSheet.Content>
          <BottomSheet.Body testID="sheet-body">
            <Text>Scrollable content</Text>
          </BottomSheet.Body>
        </BottomSheet.Content>
      </BottomSheet>
    );

    const body = screen.getByTestId("sheet-body");

    await fireEvent(body, "layout", {
      nativeEvent: { layout: { height: 100 } },
    });
    await fireEvent(body, "contentSizeChange", 320, 200);

    expect(screen.getByLabelText("Close")).toBeTruthy();

    await fireEvent(body, "layout", {
      nativeEvent: { layout: { height: 100 } },
    });
    await fireEvent(body, "contentSizeChange", 320, 200);

    expect(screen.getByLabelText("Close")).toBeTruthy();
  });

  it("registers header and footer without update loops", async () => {
    await render(
      <BottomSheet open snapPoints={["50%"]}>
        <BottomSheet.Content>
          <BottomSheet.Header>
            <Text>Header</Text>
          </BottomSheet.Header>
          <BottomSheet.Body testID="sheet-body">
            <Text>Body</Text>
          </BottomSheet.Body>
          <BottomSheet.Footer>
            <Text>Footer</Text>
          </BottomSheet.Footer>
        </BottomSheet.Content>
      </BottomSheet>
    );

    expect(screen.getByText("Header")).toBeTruthy();
    expect(screen.getByText("Body")).toBeTruthy();
    expect(screen.getByText("Footer")).toBeTruthy();
  });
});

describe("BottomSheet.Content backgroundStyle", () => {
  it("themes the native sheet surface with the card color by default", async () => {
    await render(
      <BottomSheet open>
        <BottomSheet.Content>
          <Text>Sheet content</Text>
        </BottomSheet.Content>
      </BottomSheet>
    );

    expect(screen.getByTestId("native-bottom-sheet").props.backgroundStyle).toEqual({
      backgroundColor: "#FFFFFF",
    });
  });

  it("merges a backgroundStyle override over the card default", async () => {
    await render(
      <BottomSheet open>
        <BottomSheet.Content backgroundStyle={{ backgroundColor: "transparent" }}>
          <Text>Sheet content</Text>
        </BottomSheet.Content>
      </BottomSheet>
    );

    expect(screen.getByTestId("native-bottom-sheet").props.backgroundStyle).toEqual({
      backgroundColor: "transparent",
    });
  });

  it("leaves the content column unfilled so the native surface is the only background", async () => {
    // @expo/ui's iOS sheet starts the hosted column 16pt below the sheet's top
    // edge while the native grabber is shown; a column-level fill made a
    // translucent card read as two layers below that line and one above it.
    await render(
      <BottomSheet open>
        <BottomSheet.Content testID="sheet-column">
          <Text>Sheet content</Text>
        </BottomSheet.Content>
      </BottomSheet>
    );

    const style = StyleSheet.flatten(screen.getByTestId("sheet-column").props.style);
    expect(style.backgroundColor).toBeUndefined();
  });
});

describe("BottomSheet.Body keyboard taps", () => {
  const token = {};

  beforeEach(() => {
    keyboardControllerMock.__setKeyboardState({ isVisible: true, target: 12 });
  });

  afterEach(() => {
    clearKeyboardFocusedInput(token);
    keyboardControllerMock.__setKeyboardState({ isVisible: false, target: -1 });
  });

  it("renders keyboardShouldPersistTaps=\"always\" by default so RN never claims the first tap", async () => {
    await render(
      <BottomSheet open snapPoints={["50%"]}>
        <BottomSheet.Content>
          <BottomSheet.Body testID="sheet-body">
            <Text>Body</Text>
          </BottomSheet.Body>
        </BottomSheet.Content>
      </BottomSheet>
    );

    expect(screen.getByTestId("sheet-body").props.keyboardShouldPersistTaps).toBe("always");
  });

  it("preserves an explicit consumer keyboardShouldPersistTaps value", async () => {
    await render(
      <BottomSheet open snapPoints={["50%"]}>
        <BottomSheet.Content>
          <BottomSheet.Body testID="sheet-body" keyboardShouldPersistTaps="handled">
            <Text>Body</Text>
          </BottomSheet.Body>
        </BottomSheet.Content>
      </BottomSheet>
    );

    expect(screen.getByTestId("sheet-body").props.keyboardShouldPersistTaps).toBe("handled");
  });

  it("fires a control inside Body on the first tap without blurring the focused field", async () => {
    const blur = jest.fn();
    setKeyboardFocusedInput(token, blur);
    const onPress = jest.fn();
    await render(
      <BottomSheet open snapPoints={["55%"]}>
        <BottomSheet.Content testID="sheet-column">
          <BottomSheet.Body testID="sheet-body">
            <Pressable testID="body-control" onPress={onPress}>
              <Text>In stock</Text>
            </Pressable>
          </BottomSheet.Body>
        </BottomSheet.Content>
      </BottomSheet>
    );
    const column = screen.getByTestId("sheet-column") as unknown as Handlers;

    // Same shape as the Content boundary case: the Pressable claims the touch,
    // so only the plain touch events bubble to the column.
    const start = touch();
    column.props.onTouchStart(start);
    await fireEvent.press(screen.getByTestId("body-control"));
    column.props.onTouchEnd(touch());

    expect(onPress).toHaveBeenCalledTimes(1);
    expect(blur).not.toHaveBeenCalled();
    expect(hasKeyboardFocusedInput()).toBe(true);
  });

  it("still dismisses an unclaimed dead-space tap on the column with a Body mounted", async () => {
    const blur = jest.fn();
    setKeyboardFocusedInput(token, blur);
    await render(
      <BottomSheet open snapPoints={["55%"]}>
        <BottomSheet.Content testID="sheet-column">
          <BottomSheet.Body testID="sheet-body">
            <Text>Body</Text>
          </BottomSheet.Body>
        </BottomSheet.Content>
      </BottomSheet>
    );
    const column = screen.getByTestId("sheet-column") as unknown as Handlers;
    const start = touch();

    expect(column.props.onStartShouldSetResponder(start)).toBe(false);
    column.props.onTouchStart(start);
    expect(blur).not.toHaveBeenCalled();
    expect(hasKeyboardFocusedInput()).toBe(true);

    column.props.onTouchEnd(touch());

    expect(blur).toHaveBeenCalledTimes(1);
    expect(hasKeyboardFocusedInput()).toBe(false);
  });
});

describe("BottomSheet.Content keyboard dismiss boundary", () => {
  const token = {};

  beforeEach(() => {
    keyboardControllerMock.__setKeyboardState({ isVisible: true, target: 12 });
  });

  afterEach(() => {
    clearKeyboardFocusedInput(token);
    keyboardControllerMock.__setKeyboardState({ isVisible: false, target: -1 });
  });

  async function setup() {
    const blur = jest.fn();
    setKeyboardFocusedInput(token, blur);
    const onPress = jest.fn();
    await render(
      <BottomSheet open snapPoints={["55%"]}>
        <BottomSheet.Content testID="sheet-column">
          <Pressable testID="control" onPress={onPress}>
            <Text>Save</Text>
          </Pressable>
        </BottomSheet.Content>
      </BottomSheet>
    );
    const column = screen.getByTestId("sheet-column") as unknown as Handlers;
    return { blur, onPress, column };
  }

  it("mounts no overlay and never claims the responder", async () => {
    const { column } = await setup();

    expect(screen.queryByLabelText("Dismiss keyboard")).toBeNull();
    expect(column.props.onStartShouldSetResponder(touch())).toBe(false);
  });

  it("dismisses an unclaimed dead-space tap on release and drops focus presence", async () => {
    const { column, blur } = await setup();
    const start = touch();

    expect(column.props.onStartShouldSetResponder(start)).toBe(false);
    column.props.onTouchStart(start);
    expect(blur).not.toHaveBeenCalled();
    expect(hasKeyboardFocusedInput()).toBe(true);

    column.props.onTouchEnd(touch());

    expect(blur).toHaveBeenCalledTimes(1);
    expect(hasKeyboardFocusedInput()).toBe(false);
    expect(KeyboardController.dismiss).not.toHaveBeenCalled();
  });

  it("does not dismiss a tap that travels 12 units before release", async () => {
    const { column, blur } = await setup();
    const start = touch();

    column.props.onStartShouldSetResponder(start);
    column.props.onTouchStart(start);
    column.props.onTouchMove(touch({ pageY: 72 }));
    column.props.onTouchEnd(touch({ pageY: 72 }));

    expect(blur).not.toHaveBeenCalled();
    expect(hasKeyboardFocusedInput()).toBe(true);
  });

  it("does not dismiss a touch a child claimed, so the control fires on the first tap", async () => {
    const { column, blur, onPress } = await setup();
    // A claiming child (the Pressable) ends the bubble negotiation before the
    // column is asked; only the plain touch events still bubble up to it.
    const start = touch();
    column.props.onTouchStart(start);
    await fireEvent.press(screen.getByTestId("control"));
    column.props.onTouchEnd(touch());

    expect(onPress).toHaveBeenCalledTimes(1);
    expect(blur).not.toHaveBeenCalled();
    expect(hasKeyboardFocusedInput()).toBe(true);
  });

  it("arms from focus-registry presence alone when keyboard-controller cannot see the sheet keyboard", async () => {
    keyboardControllerMock.__setKeyboardState({ isVisible: false, target: -1 });
    const { column, blur } = await setup();
    const start = touch();

    column.props.onStartShouldSetResponder(start);
    column.props.onTouchStart(start);
    column.props.onTouchEnd(touch());

    expect(blur).toHaveBeenCalledTimes(1);
    expect(hasKeyboardFocusedInput()).toBe(false);
  });
});

describe("BottomSheet.Content column height", () => {
  type SnapPoints = NonNullable<React.ComponentProps<typeof BottomSheet>["snapPoints"]>;

  // A Dynamic Island phone: the sheet's top edge sits 10 pt under the top inset.
  const INSETS = { top: 59, bottom: 34, left: 0, right: 0 };
  const available = () => Dimensions.get("window").height - INSETS.top - 10;

  async function columnStyle(snapPoints: SnapPoints, options: { handle?: boolean } = {}) {
    await render(
      <SafeAreaInsetsContext.Provider value={INSETS}>
        <BottomSheet open snapPoints={snapPoints}>
          <BottomSheet.Content testID="sheet-column">
            {options.handle && <BottomSheet.Handle />}
            <Text>Sheet content</Text>
          </BottomSheet.Content>
        </BottomSheet>
      </SafeAreaInsetsContext.Provider>
    );
    return StyleSheet.flatten(screen.getByTestId("sheet-column").props.style) as Record<
      string,
      unknown
    >;
  }

  it("caps the column at the fraction of the sheet's available height on iOS, less the host's grabber padding", async () => {
    const style = await columnStyle(["55%"]);
    expect(style.flex).toBe(1);
    expect(style.maxHeight).toBe(0.55 * available() - 16);
  });

  it("caps the column at a fixed detent on iOS, less the host's grabber padding", async () => {
    const style = await columnStyle([320]);
    expect(style.flex).toBe(1);
    expect(style.maxHeight).toBe(320 - 16);
  });

  it("clamps a fixed detent to the height UIKit can give the sheet", async () => {
    const style = await columnStyle([available() + 200]);
    expect(style.maxHeight).toBe(available() - 16);
  });

  it("keeps the full detent when the kit Handle replaces the native grabber", async () => {
    const style = await columnStyle(["55%"], { handle: true });
    expect(style.maxHeight).toBe(0.55 * available());
  });

  it("lets the column fill the Material host on Android with no maxHeight", async () => {
    await withPlatform("android", async () => {
      const style = await columnStyle(["55%"]);
      expect(style.flex).toBe(1);
      expect(style).not.toHaveProperty("maxHeight");
    });
  });
});

describe("BottomSheet.Content keyboard avoidance is platform-owned", () => {
  // Device-verified (iPhone 17 Pro, iOS 27, @expo/ui 58): UIKit's sheet
  // presentation keeps the hosted column above the keyboard by itself — a 45%
  // sheet is lifted whole, a 92% one is shrunk — so the column's bottom edge
  // already lands at the keyboard's top and any JS inset would stack on it.
  // `measureInWindow` inside the sheet host is host-relative (the 45% column
  // reported bottom 409 while sitting at screen y 546), so no measured inset
  // can be right either. The column must observe no keyboard and pad nothing.
  const measureInWindow = (View.prototype as unknown as { measureInWindow: jest.Mock })
    .measureInWindow;
  let addListener: jest.SpyInstance;

  function columnStyle() {
    return StyleSheet.flatten(screen.getByTestId("sheet-column").props.style) as Record<
      string,
      unknown
    >;
  }

  function renderSheet(avoidKeyboard?: boolean, style?: Record<string, unknown>) {
    return render(
      <BottomSheet open snapPoints={["45%"]}>
        <BottomSheet.Content testID="sheet-column" avoidKeyboard={avoidKeyboard} style={style}>
          <BottomSheet.Body>
            <Text>Body</Text>
          </BottomSheet.Body>
          <BottomSheet.Footer>
            <Text>Footer</Text>
          </BottomSheet.Footer>
        </BottomSheet.Content>
      </BottomSheet>
    );
  }

  /** What the device reported for a 45% sheet with the keyboard up. */
  const deviceKeyboardFrame = {
    endCoordinates: { screenX: 0, screenY: 546, width: 402, height: 328 },
    startCoordinates: { screenX: 0, screenY: 874, width: 402, height: 328 },
    duration: 250,
    easing: "keyboard",
    isEventFromThisApp: true,
  };

  beforeEach(() => {
    addListener = jest.spyOn(Keyboard, "addListener");
    // Host-relative, as on device: the column starts 16 below the host top.
    measureInWindow.mockImplementation((cb: (...args: number[]) => void) => cb(0, 16, 402, 393));
  });

  afterEach(() => {
    addListener.mockRestore();
    measureInWindow.mockReset();
  });

  it.each([undefined, true, false])(
    "subscribes to no keyboard event and measures nothing on iOS (avoidKeyboard=%s)",
    async (avoidKeyboard) => {
      await renderSheet(avoidKeyboard);

      expect(addListener).not.toHaveBeenCalled();
      expect(measureInWindow).not.toHaveBeenCalled();
      expect(columnStyle()).not.toHaveProperty("paddingBottom");
    }
  );

  it("keeps the column unpadded through keyboard frame events on iOS", async () => {
    await renderSheet(undefined, { paddingBottom: 8 });

    await act(async () => {
      DeviceEventEmitter.emit("keyboardWillChangeFrame", deviceKeyboardFrame);
      DeviceEventEmitter.emit("keyboardDidChangeFrame", deviceKeyboardFrame);
      DeviceEventEmitter.emit("keyboardDidShow", deviceKeyboardFrame);
    });

    // A consumer's own paddingBottom survives untouched: 8, not 8 + overlap.
    expect(columnStyle().paddingBottom).toBe(8);
    expect(measureInWindow).not.toHaveBeenCalled();
  });

  it("adds no paddingBottom on Android, where Material3 owns avoidance", async () => {
    await withPlatform("android", async () => {
      await renderSheet();

      expect(addListener).not.toHaveBeenCalled();
      expect(columnStyle()).not.toHaveProperty("paddingBottom");
    });
  });
});

describe("BottomSheet.Content host floor warning", () => {
  // On Android the column follows the keyboard only because `RNHostView`
  // re-reports its Compose size to the shadow tree; expo-modules-core <= 57.0.3
  // dropped that report until the activity redrew (expo/expo#47778). The sheet
  // names that floor once, in dev, when the app's native core is older.
  type ExpoGlobal = { expo?: { expoModulesCoreVersion?: unknown } };
  const originalExpo = (globalThis as ExpoGlobal).expo;
  const staleCore = { version: "57.0.3", major: 57, minor: 0, patch: 3 };
  let warn: jest.SpyInstance;

  beforeEach(() => {
    resetBottomSheetHostWarningForTests();
    warn = jest.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    warn.mockRestore();
    (globalThis as ExpoGlobal).expo = originalExpo;
    resetBottomSheetHostWarningForTests();
  });

  function renderSheet() {
    return render(
      <BottomSheet open snapPoints={["45%"]}>
        <BottomSheet.Content testID="sheet-column">
          <BottomSheet.Body>
            <Text>Body</Text>
          </BottomSheet.Body>
          <BottomSheet.Footer>
            <Text>Footer</Text>
          </BottomSheet.Footer>
        </BottomSheet.Content>
      </BottomSheet>
    );
  }

  it("warns once on Android when the native expo-modules-core predates 57.0.4", async () => {
    (globalThis as ExpoGlobal).expo = { expoModulesCoreVersion: staleCore };
    await withPlatform("android", async () => {
      const first = await renderSheet();
      await first.unmount();
      await renderSheet();
    });

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(bottomSheetHostWarning(staleCore));
    // The column itself is untouched: no inset, no height, `flex: 1` only.
    expect(
      StyleSheet.flatten(screen.getByTestId("sheet-column").props.style)
    ).not.toHaveProperty("paddingBottom");
  });

  it("does not warn on Android with a fixed core, nor on iOS with a stale one", async () => {
    (globalThis as ExpoGlobal).expo = {
      expoModulesCoreVersion: { version: "58.0.2", major: 58, minor: 0, patch: 2 },
    };
    await withPlatform("android", async () => {
      await renderSheet();
    });

    (globalThis as ExpoGlobal).expo = { expoModulesCoreVersion: staleCore };
    resetBottomSheetHostWarningForTests();
    await renderSheet();

    expect(warn).not.toHaveBeenCalled();
  });
});

describe("BottomSheet.Content ancestor claim diagnostic", () => {
  // Sheet content is drawn in the Material dialog window but stays in the
  // screen's React tree, so an ancestor ScrollView on RN's default
  // `keyboardShouldPersistTaps="never"` claims a Footer tap in the capture phase
  // once a sheet field is focused and blurs the field on release (Pixel_10 /
  // API 36: 0 of 3 taps fired inside a default ScrollView, 3 of 3 inside
  // `always` or a plain View). The column cannot preempt that claim; it names it
  // once, in dev, on Android, from a touch start that no capture reached.
  const token = {};
  let warn: jest.SpyInstance;

  beforeEach(() => {
    resetAncestorClaimWarningForTests();
    warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    keyboardControllerMock.__setKeyboardState({ isVisible: true, target: 12 });
  });

  afterEach(() => {
    warn.mockRestore();
    clearKeyboardFocusedInput(token);
    keyboardControllerMock.__setKeyboardState({ isVisible: false, target: -1 });
    resetAncestorClaimWarningForTests();
  });

  async function setup(os: string) {
    const blur = jest.fn();
    setKeyboardFocusedInput(token, blur);
    const onPress = jest.fn();
    await withPlatform(os, async () => {
      await render(
        <BottomSheet open snapPoints={["60%"]}>
          <BottomSheet.Content testID="sheet-column">
            <BottomSheet.Body>
              <Text>Body</Text>
            </BottomSheet.Body>
            <BottomSheet.Footer>
              <Pressable testID="footer-control" onPress={onPress}>
                <Text>Submit</Text>
              </Pressable>
            </BottomSheet.Footer>
          </BottomSheet.Content>
        </BottomSheet>
      );
    });
    return { blur, onPress, column: screen.getByTestId("sheet-column") as unknown as Handlers };
  }

  it("warns once on Android when a touch starts on the column without reaching its capture handler while a field is focused, and leaves the boundary alone", async () => {
    const { column, blur } = await setup("android");

    // An ancestor ScrollView claimed in capture: neither the column's capture
    // handler nor any bubble negotiation runs; only the plain touch events do.
    const swallowed = touch();
    column.props.onTouchStart(swallowed);
    column.props.onTouchEnd(touch());
    column.props.onTouchStart(touch());
    column.props.onTouchEnd(touch());

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(bottomSheetAncestorClaimWarning);
    expect(bottomSheetAncestorClaimWarning).toContain('keyboardShouldPersistTaps="always"');
    // The boundary never armed (it was not asked), so it did not dismiss either;
    // the ancestor's own release handler is what blurred the field on device.
    expect(blur).not.toHaveBeenCalled();
    expect(hasKeyboardFocusedInput()).toBe(true);
  });

  it("stays silent on Android for a tap that reached the column, whether a child or dead space took it", async () => {
    const { column, blur, onPress } = await setup("android");

    // Footer control: capture reaches the column, the Pressable claims in bubble.
    const claimed = touch();
    expect(column.props.onStartShouldSetResponderCapture(claimed)).toBe(false);
    column.props.onTouchStart(claimed);
    await fireEvent.press(screen.getByTestId("footer-control"));
    column.props.onTouchEnd(touch());
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(blur).not.toHaveBeenCalled();

    // Dead space: capture reaches the column, nobody claims, boundary dismisses.
    const dead = touch();
    expect(column.props.onStartShouldSetResponderCapture(dead)).toBe(false);
    expect(column.props.onStartShouldSetResponder(dead)).toBe(false);
    column.props.onTouchStart(dead);
    column.props.onTouchEnd(touch());
    expect(blur).toHaveBeenCalledTimes(1);

    expect(warn).not.toHaveBeenCalled();
  });

  it("adds no capture handler and never warns on iOS", async () => {
    const { column, blur } = await setup("ios");

    expect(column.props.onStartShouldSetResponderCapture).toBeUndefined();
    const start = touch();
    column.props.onTouchStart(start);
    column.props.onTouchEnd(touch());

    expect(warn).not.toHaveBeenCalled();
    // The boundary itself is unchanged on iOS: an unarmed start never dismisses.
    expect(blur).not.toHaveBeenCalled();
  });
});

describe("BottomSheet onDismissed", () => {
  type NativeSheet = { props: { accessibilityValue: { now: number }; onClose: () => void; onChange: (index: number) => void } };
  const nativeSheet = () => screen.getByTestId("native-bottom-sheet") as unknown as NativeSheet;

  /** @expo/ui fires onClose, then onChange(-1), once the native sheet has dismissed. */
  async function fireNativeClose() {
    await act(async () => {
      nativeSheet().props.onClose();
      nativeSheet().props.onChange(-1);
    });
  }

  function sheet(props: { open?: boolean; defaultOpen?: boolean; onOpenChange?: (open: boolean) => void; onDismissed?: () => void }) {
    return (
      <BottomSheet {...props}>
        <BottomSheet.Content>
          <Text>Sheet content</Text>
          <BottomSheet.Close>
            <Text>Close</Text>
          </BottomSheet.Close>
        </BottomSheet.Content>
      </BottomSheet>
    );
  }

  it("tells onOpenChange once when a sheet that keeps its own state closes", async () => {
    const onOpenChange = jest.fn();
    await render(sheet({ defaultOpen: true, onOpenChange }));
    expect(onOpenChange).not.toHaveBeenCalled();

    await fireNativeClose();

    expect(onOpenChange.mock.calls).toEqual([[false]]);
  });

  it("tells onOpenChange once when a sheet the app holds open is closed", async () => {
    const onOpenChange = jest.fn();
    await render(sheet({ open: true, onOpenChange }));

    await fireNativeClose();

    expect(onOpenChange.mock.calls).toEqual([[false]]);
  });

  it("fires once after the native sheet reports its dismissal, not when open flips to false", async () => {
    const onDismissed = jest.fn();
    const onOpenChange = jest.fn();
    const { rerender } = await render(sheet({ open: true, onOpenChange, onDismissed }));

    await rerender(sheet({ open: false, onOpenChange, onDismissed }));

    expect(nativeSheet().props.accessibilityValue.now).toBe(-1);
    expect(onDismissed).not.toHaveBeenCalled();

    await fireNativeClose();

    expect(onDismissed).toHaveBeenCalledTimes(1);
    // The sheet was already closed by its owner: no redundant onOpenChange(false).
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("reports a user dismissal to onOpenChange(false) first, then onDismissed, once", async () => {
    const onDismissed = jest.fn();
    const onOpenChange = jest.fn();
    // The owner never flips `open`, so every native report re-requests the
    // close (unchanged behavior); `onDismissed` must still fire once.
    await render(sheet({ open: true, onOpenChange, onDismissed }));

    await fireNativeClose();
    // A second native report for the same close (defensive: @expo/ui guards this itself).
    await act(async () => {
      nativeSheet().props.onClose();
    });

    expect(onOpenChange).toHaveBeenCalled();
    expect(onOpenChange.mock.calls.every(([next]) => next === false)).toBe(true);
    expect(onDismissed).toHaveBeenCalledTimes(1);
    expect(onOpenChange.mock.invocationCallOrder[0]).toBeLessThan(
      onDismissed.mock.invocationCallOrder[0]
    );
  });

  it("fires again for the next close after the sheet reopens", async () => {
    const onDismissed = jest.fn();
    const { rerender } = await render(sheet({ open: true, onDismissed }));

    await rerender(sheet({ open: false, onDismissed }));
    await fireNativeClose();
    await rerender(sheet({ open: true, onDismissed }));
    await rerender(sheet({ open: false, onDismissed }));
    await fireNativeClose();

    expect(onDismissed).toHaveBeenCalledTimes(2);
  });

  it("calls the latest onDismissed prop", async () => {
    const stale = jest.fn();
    const latest = jest.fn();
    const { rerender } = await render(sheet({ open: true, onDismissed: stale }));

    await rerender(sheet({ open: false, onDismissed: latest }));
    await fireNativeClose();

    expect(stale).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledTimes(1);
  });

  it("fires once for an uncontrolled sheet closed through BottomSheet.Close", async () => {
    const onDismissed = jest.fn();
    await render(sheet({ defaultOpen: true, onDismissed }));

    await fireEvent.press(screen.getByText("Close"));

    expect(nativeSheet().props.accessibilityValue.now).toBe(-1);
    expect(onDismissed).not.toHaveBeenCalled();

    await fireNativeClose();

    expect(onDismissed).toHaveBeenCalledTimes(1);
  });

  it("fires on the same tick on web when no dialog element encloses the column", async () => {
    await withPlatform("web", async () => {
      const onDismissed = jest.fn();
      const { rerender } = await render(sheet({ open: true, onDismissed }));

      await rerender(sheet({ open: false, onDismissed }));
      await fireNativeClose();

      expect(onDismissed).toHaveBeenCalledTimes(1);
    });
  });
});

describe("BottomSheet safe-area padding inside the sheet", () => {
  const INSETS = { top: 59, bottom: 34, left: 0, right: 0 };

  async function renderParts(withFooter: boolean) {
    await render(
      <SafeAreaInsetsContext.Provider value={INSETS}>
        <BottomSheet open snapPoints={["60%"]}>
          <BottomSheet.Content>
            <BottomSheet.Body testID="sheet-body">
              <Text>Row</Text>
            </BottomSheet.Body>
            {withFooter && (
              <BottomSheet.Footer testID="sheet-footer">
                <Text>Share</Text>
              </BottomSheet.Footer>
            )}
          </BottomSheet.Content>
        </BottomSheet>
      </SafeAreaInsetsContext.Provider>
    );
  }

  const bodyPaddingBottom = () =>
    (StyleSheet.flatten(screen.getByTestId("sheet-body").props.contentContainerStyle) as Record<string, number>)
      .paddingBottom;
  const footerPaddingBottom = () =>
    (StyleSheet.flatten(screen.getByTestId("sheet-footer").props.style) as Record<string, number>).paddingBottom;

  it("iOS: the footer pads no bottom inset — the SwiftUI host already keeps the column inside the safe area", async () => {
    await renderParts(true);
    expect(footerPaddingBottom()).toBe(spacing.md);
    expect(bodyPaddingBottom()).toBe(spacing.md);
  });

  it("iOS: a footer-less body pads only its own spacing", async () => {
    await renderParts(false);
    expect(bodyPaddingBottom()).toBe(spacing.md);
  });

  it("Android: the footer pads no bottom inset — Material's host already keeps the column above the navigation bar", async () => {
    await withPlatform("android", async () => {
      await renderParts(true);
      expect(footerPaddingBottom()).toBe(spacing.md);
      expect(bodyPaddingBottom()).toBe(spacing.md);
    });
  });

  it("Android: a footer-less body pads only its own spacing", async () => {
    await withPlatform("android", async () => {
      await renderParts(false);
      expect(bodyPaddingBottom()).toBe(spacing.md);
    });
  });

  it("web: the kit's own overlay sheet still clears the window's bottom inset", async () => {
    await withPlatform("web", async () => {
      await renderParts(true);
      expect(footerPaddingBottom()).toBe(spacing.md + INSETS.bottom);
    });
  });
});

describe("BottomSheet.Close", () => {
  it("gives the default Pressable button role and Close label even when holding only an icon", async () => {
    const onOpenChange = jest.fn();
    await render(
      <BottomSheet open onOpenChange={onOpenChange}>
        <BottomSheet.Content>
          <BottomSheet.Close>
            <Icon name="x" />
          </BottomSheet.Close>
        </BottomSheet.Content>
      </BottomSheet>
    );

    const close = screen.getByRole("button", { name: "Close" });
    expect(close.props.accessibilityRole).toBe("button");
    expect(close.props.accessibilityLabel).toBe("Close");

    await fireEvent.press(close);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("lets callers pass their own accessibilityLabel on the default Pressable", async () => {
    const onOpenChange = jest.fn();
    await render(
      <BottomSheet open onOpenChange={onOpenChange}>
        <BottomSheet.Content>
          <BottomSheet.Close accessibilityLabel="Dismiss filters">
            <Icon name="x" />
          </BottomSheet.Close>
        </BottomSheet.Content>
      </BottomSheet>
    );

    const close = screen.getByRole("button", { name: "Dismiss filters" });
    expect(close.props.accessibilityLabel).toBe("Dismiss filters");

    await fireEvent.press(close);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("asChild adds button role and Close label when the child sets neither", async () => {
    const onOpenChange = jest.fn();
    await render(
      <BottomSheet open onOpenChange={onOpenChange}>
        <BottomSheet.Content>
          <BottomSheet.Close asChild>
            <Pressable testID="child-close">
              <Icon name="x" />
            </Pressable>
          </BottomSheet.Close>
        </BottomSheet.Content>
      </BottomSheet>
    );

    const close = screen.getByTestId("child-close");
    expect(close.props.accessibilityRole).toBe("button");
    expect(close.props.accessibilityLabel).toBe("Close");

    await fireEvent.press(close);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("asChild applies BottomSheet.Close's accessibilityLabel when the child sets none", async () => {
    await render(
      <BottomSheet open>
        <BottomSheet.Content>
          <BottomSheet.Close asChild accessibilityLabel="Dismiss sheet">
            <Pressable testID="child-close">
              <Icon name="x" />
            </Pressable>
          </BottomSheet.Close>
        </BottomSheet.Content>
      </BottomSheet>
    );

    const close = screen.getByTestId("child-close");
    expect(close.props.accessibilityRole).toBe("button");
    expect(close.props.accessibilityLabel).toBe("Dismiss sheet");
  });

  it("asChild keeps any accessibilityRole and accessibilityLabel the child sets itself", async () => {
    await render(
      <BottomSheet open>
        <BottomSheet.Content>
          <BottomSheet.Close asChild accessibilityLabel="Fallback">
            <Pressable
              testID="child-close"
              accessibilityRole="link"
              accessibilityLabel="Cancel changes"
            >
              <Icon name="x" />
            </Pressable>
          </BottomSheet.Close>
        </BottomSheet.Content>
      </BottomSheet>
    );

    const close = screen.getByTestId("child-close");
    expect(close.props.accessibilityRole).toBe("link");
    expect(close.props.accessibilityLabel).toBe("Cancel changes");
  });

  it("asChild respects a child's ARIA role and aria-label without overwriting them", async () => {
    await render(
      <BottomSheet open>
        <BottomSheet.Content>
          <BottomSheet.Close asChild>
            <Pressable testID="child-close" role="menuitem" aria-label="Dismiss panel">
              <Icon name="x" />
            </Pressable>
          </BottomSheet.Close>
        </BottomSheet.Content>
      </BottomSheet>
    );

    const close = screen.getByTestId("child-close");
    expect(close.props.role).toBe("menuitem");
    expect(close.props.accessibilityRole).toBeUndefined();
    // RN Pressable normalizes `aria-label` onto `accessibilityLabel` on the host
    // View; checking it equals the child's label confirms Close did not overwrite it.
    expect(close.props.accessibilityLabel).toBe("Dismiss panel");
  });

  it("asChild does not clobber a Button's visible text with the default Close label", async () => {
    const onOpenChange = jest.fn();
    await render(
      <BottomSheet open onOpenChange={onOpenChange}>
        <BottomSheet.Content>
          <BottomSheet.Close asChild>
            <Button text="Done" />
          </BottomSheet.Close>
        </BottomSheet.Content>
      </BottomSheet>
    );

    const close = screen.getByRole("button", { name: "Done" });
    expect(close.props.accessibilityLabel).toBeUndefined();

    await fireEvent.press(close);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("gives the kit's own floating close and Header auto-close button role and Close label", async () => {
    const onOpenChange = jest.fn();
    const { rerender } = await render(
      <BottomSheet open onOpenChange={onOpenChange} closeOnBackdropPress={false}>
        <BottomSheet.Content>
          <Text>Floating close sheet</Text>
        </BottomSheet.Content>
      </BottomSheet>
    );

    const floatingClose = screen.getByRole("button", { name: "Close" });
    expect(floatingClose.props.accessibilityRole).toBe("button");
    expect(floatingClose.props.accessibilityLabel).toBe("Close");
    await fireEvent.press(floatingClose);
    expect(onOpenChange).toHaveBeenCalledWith(false);

    onOpenChange.mockClear();
    await rerender(
      <BottomSheet open onOpenChange={onOpenChange} closeOnBackdropPress={false}>
        <BottomSheet.Content>
          <BottomSheet.Header>
            <Text>Header close sheet</Text>
          </BottomSheet.Header>
        </BottomSheet.Content>
      </BottomSheet>
    );

    const headerClose = screen.getByRole("button", { name: "Close" });
    expect(headerClose.props.accessibilityRole).toBe("button");
    expect(headerClose.props.accessibilityLabel).toBe("Close");
    await fireEvent.press(headerClose);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

describe("BottomSheet i18n accessibility labels", () => {
  afterEach(() => {
    configureExpoUiI18n(null);
  });

  it("translates handle and close labels through configureExpoUiI18n while keeping caller labels", async () => {
    const es: Record<string, string> = {
      "sheet.changeHeight": "Cambiar altura",
      "sheet.changeHeightHint": "Mueve la hoja al siguiente punto",
      "sheet.close": "Cerrar",
    };
    configureExpoUiI18n((key) => es[key] ?? key);

    await render(
      <BottomSheet open snapPoints={["40%", "80%"]} closeOnBackdropPress={false}>
        <BottomSheet.Content>
          <BottomSheet.Handle />
          <BottomSheet.Close>
            <Icon name="x" />
          </BottomSheet.Close>
          <BottomSheet.Close accessibilityLabel="Custom close">
            <Icon name="x" />
          </BottomSheet.Close>
        </BottomSheet.Content>
      </BottomSheet>
    );

    const handle = screen.getByLabelText("Cambiar altura");
    expect(handle.props.accessibilityHint).toBe("Mueve la hoja al siguiente punto");
    // Floating close + default BottomSheet.Close both use sheet.close.
    expect(screen.getAllByLabelText("Cerrar")).toHaveLength(2);
    expect(screen.getByLabelText("Custom close")).toBeTruthy();
  });

  it("falls back to English when a translator echoes missing keys back", async () => {
    configureExpoUiI18n((key) => key);

    await render(
      <BottomSheet open snapPoints={["40%", "80%"]}>
        <BottomSheet.Content>
          <BottomSheet.Handle />
          <BottomSheet.Close>
            <Icon name="x" />
          </BottomSheet.Close>
        </BottomSheet.Content>
      </BottomSheet>
    );

    expect(screen.getByLabelText("Change sheet height").props.accessibilityHint).toBe(
      "Moves the sheet to the next snap point"
    );
    expect(screen.getByLabelText("Close")).toBeTruthy();
  });

  it("names the sheet's own close button from closeLabel, over the key, floating or in the Header", async () => {
    configureExpoUiI18n((key) => ({ "sheet.close": "Cerrar" })[key] ?? key);

    const { rerender } = await render(
      <BottomSheet open closeOnBackdropPress={false} closeLabel="Close filters">
        <BottomSheet.Content>
          <BottomSheet.Close>
            <Icon name="x" />
          </BottomSheet.Close>
        </BottomSheet.Content>
      </BottomSheet>
    );
    // The floating X takes `closeLabel`; `BottomSheet.Close` keeps its own default.
    expect(screen.getAllByLabelText("Close filters")).toHaveLength(1);
    expect(screen.getAllByLabelText("Cerrar")).toHaveLength(1);

    await rerender(
      <BottomSheet open closeOnBackdropPress={false} closeLabel="Close filters">
        <BottomSheet.Content>
          <BottomSheet.Header>
            <Text>Filters</Text>
          </BottomSheet.Header>
        </BottomSheet.Content>
      </BottomSheet>
    );
    expect(screen.getAllByLabelText("Close filters")).toHaveLength(1);
    expect(screen.queryByLabelText("Cerrar")).toBeNull();
  });
});

describe("the Screen a sheet is written in", () => {
  const taps = () => screen.getByTestId("page", { includeHiddenElements: true }).props.keyboardShouldPersistTaps;
  const page = (open: boolean, content = true) => (
    <>
      <Screen edges={[]} scroll testID="page">
        <BottomSheet open={open} onOpenChange={() => {}}>
          {content ? (
            <BottomSheet.Content>
              <Text>Body</Text>
            </BottomSheet.Content>
          ) : null}
        </BottomSheet>
      </Screen>
      <Screen edges={[]} scroll testID="other" />
    </>
  );

  it("takes no touch while the sheet is open on Android, and does again once it closes", async () => {
    await withPlatform("android", async () => {
      const { rerender } = await render(page(false));
      expect(taps()).toBe("handled");
      await rerender(page(true));
      expect(taps()).toBe("always");
      expect(screen.getByTestId("other", { includeHiddenElements: true }).props.keyboardShouldPersistTaps).toBe("handled");
      await rerender(page(false));
      expect(taps()).toBe("handled");
      await rerender(page(true));
      await rerender(page(true, false));
      expect(taps()).toBe("handled");
    });
  });

  it("is left alone on iOS, where the touch's end arrives", async () => {
    await withPlatform("ios", async () => {
      await render(page(true));
      expect(taps()).toBe("handled");
    });
  });
});
