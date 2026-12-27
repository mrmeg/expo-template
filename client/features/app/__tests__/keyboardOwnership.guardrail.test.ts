/**
 * Keyboard ownership guardrails (source-level).
 *
 * The native root no longer wraps the app in an animated KeyboardAvoidingView:
 * that resized every screen, header and tab bar on each keyboard frame. The
 * contract that replaces it:
 *   - `RootLayout` passes `keyboardAvoiding={false}` to `UIProvider` (the
 *     package default stays on for other consumers);
 *   - each tab screen that renders a text input owns keyboard handling, through
 *     `KeyboardAwareScrollView` (client/features/keyboard/platform; rendered
 *     directly or as `Screen`'s `scrollComponent`) or the UI package's
 *     `DismissKeyboard`, which brings its own avoiding view;
 *   - the auth screen, which the profile tab shows while signed out, keeps its
 *     `DismissKeyboard` for the same reason;
 *   - the gallery screens that draw live input previews (a component's page,
 *     Blocks, a look's page, the surface lab) scroll with
 *     `KeyboardAwareScrollView`. Their inputs come from the preview registry,
 *     so no `<TextInput` in the screen's own source says so.
 *
 * Dropping any of these is a silent regression: the field still focuses, it
 * just sits under the keyboard.
 */
import { readdirSync, readFileSync } from "fs";
import { join } from "path";

const root = join(__dirname, "..", "..", "..", "..");
const read = (relative: string) => readFileSync(join(root, relative), "utf8");

const TEXT_INPUT_USE = /<(?:TextInput|FormTextInput|AuthTextField|InputOTP)\b/;
const KEYBOARD_OWNER = /<(?:KeyboardAwareScrollView|DismissKeyboard)\b|\bscrollComponent=\{KeyboardAwareScrollView\}/;

describe("keyboard ownership", () => {
  it("keeps the root free of keyboard avoidance", () => {
    expect(read("client/features/app/RootLayout.tsx")).toMatch(
      /<UIProvider\b[^>]*\bkeyboardAvoiding=\{false\}/,
    );
  });

  it("gives every tab screen with a text input its own keyboard handling", () => {
    const tabsDir = join(root, "app", "(main)", "(tabs)");
    const screens = [
      "client/showcase/ExploreScreen.tsx",
      ...readdirSync(tabsDir)
        .filter((name) => /\.tsx$/.test(name) && !name.startsWith("_layout"))
        .map((name) => `app/(main)/(tabs)/${name}`),
    ];
    const withInputs = screens.filter((name) => TEXT_INPUT_USE.test(read(name)));

    // The Explore search field is the one today; the list must not go empty
    // silently (e.g. after a rename), or this check would stop checking.
    expect(withInputs).toContain("client/showcase/ExploreScreen.tsx");
    for (const name of withInputs) {
      const source = read(name);
      expect({ name, ownsKeyboard: KEYBOARD_OWNER.test(source) }).toEqual({
        name,
        ownsKeyboard: true,
      });
    }
  });

  it("scrolls the gallery screens that draw input previews with the keyboard-aware scroll view", () => {
    // Found on a Pixel 6a: with the keyboard up, the fields and the end of a
    // component's page could not be scrolled clear of it, because nothing
    // padded the content. This scroll view pads it by the keyboard's height.
    for (const name of [
      "ComponentDetailScreen.tsx",
      "BlocksGalleryScreen.tsx",
      "ThemedShowcaseScreen.tsx",
      "SurfaceLabScreen.tsx",
    ]) {
      const source = read(`client/showcase/${name}`);
      expect({ name, ownsKeyboard: KEYBOARD_OWNER.test(source) }).toEqual({
        name,
        ownsKeyboard: true,
      });
    }
  });

  it("keeps the auth screen's DismissKeyboard", () => {
    // Its own avoiding view and scroll view, neither turned off. Other props
    // (the bottom inset as content padding) are fine.
    const [tag] = read("client/features/auth/components/AuthScreen.tsx").match(
      /<DismissKeyboard\s+style=\{styles\.content\}[^>]*>/,
    ) ?? [""];
    expect(tag).not.toBe("");
    expect(tag).not.toMatch(/avoidKeyboard|scrollable/);
  });
});
