/**
 * TextInput on web: the field is named from `label` and described by the
 * helper/error text through `aria-describedby`. `./forceWebPlatform` must be the
 * first import so `Platform.OS` is "web" before the component graph loads.
 */
import "./forceWebPlatform";
import "@/test/mockTheme";

import React from "react";
import { StyleSheet, View } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { TextInput } from "../TextInput";
import { configureExpoUiI18n } from "../../lib/i18n";
import { useThemeStore } from "../../state/themeStore";
import { spacing } from "../../constants/spacing";

// The error icon is irrelevant here, and react-native-svg warns about the web
// build's `var(--c-*)` stroke colors under Jest.
jest.mock("../Icon", () => ({ ...jest.requireActual("../Icon"), Icon: () => null }));

const mockHydrated = jest.fn(() => true);
jest.mock("../../hooks/useHydrated", () => ({ useHydrated: () => mockHydrated() }));

describe("TextInput on web", () => {
  beforeEach(() => {
    mockHydrated.mockReturnValue(true);
  });

  it("leaves inputMode unset when keyboardType is passed, so the keyboard follows it", async () => {
    await render(<TextInput keyboardType="email-address" placeholder="Email address" />);

    const input = screen.getByPlaceholderText("Email address");
    expect(input.props.keyboardType).toBe("email-address");
    expect(input.props.inputMode).toBeUndefined();
  });

  it("keeps an inputMode the caller passes, and defaults to text with neither", async () => {
    await render(
      <View>
        <TextInput inputMode="numeric" keyboardType="email-address" placeholder="Amount" />
        <TextInput placeholder="Name" />
      </View>
    );

    expect(screen.getByPlaceholderText("Amount").props.inputMode).toBe("numeric");
    expect(screen.getByPlaceholderText("Name").props.inputMode).toBe("text");
  });

  it("survives a variant that changes to underlined and back", async () => {
    const view = await render(<TextInput variant="outline" placeholder="Email address" />);

    await view.rerender(<TextInput variant="underlined" placeholder="Email address" />);
    await view.rerender(<TextInput variant="filled" placeholder="Email address" />);

    expect(screen.getByPlaceholderText("Email address")).toBeTruthy();
  });

  it.each([
    ["outline", { borderWidth: 1 }, "borderBottomWidth"],
    ["underlined", { borderBottomWidth: 2, borderRadius: 0 }, "borderWidth"],
    ["filled", { borderBottomWidth: 2 }, "borderWidth"],
  ] as const)(
    "writes the %s edge once, never a shorthand with a longhand over it",
    async (variant, expected, absent) => {
      await render(<TextInput variant={variant} placeholder="Email address" />);

      // The other form is not set at all: with both on the element, the
      // shorthand could win on a server-rendered page (#257).
      const style = StyleSheet.flatten(screen.getByPlaceholderText("Email address").props.style);
      expect(style).toMatchObject(expected);
      expect(style).not.toHaveProperty(absent);
    },
  );

  it("names the input from label", async () => {
    await render(<TextInput label="Email" placeholder="Email address" />);

    expect(screen.getByPlaceholderText("Email address").props.accessibilityLabel).toBe("Email");
  });

  it("lets a consumer's accessibilityLabel win over label", async () => {
    await render(<TextInput label="Email" accessibilityLabel="Work email" placeholder="Email address" />);

    expect(screen.getByPlaceholderText("Email address").props.accessibilityLabel).toBe("Work email");
  });

  it("passes no accessibilityHint (react-native-web would drop it)", async () => {
    await render(
      <TextInput label="Email" helperText="We never share it" errorText="Email is required" placeholder="Email address" />
    );

    expect(screen.getByPlaceholderText("Email address").props).not.toHaveProperty("accessibilityHint");
  });

  it("links the error text to the input with aria-describedby once hydrated", async () => {
    await render(<TextInput label="Email" errorText="Email is required" placeholder="Email address" />);

    const input = screen.getByPlaceholderText("Email address");
    const error = screen.getByText("Email is required");
    expect(error.props.nativeID).toBeTruthy();
    expect(input.props["aria-describedby"]).toBe(error.props.nativeID);
  });

  it("describes the input with helperText when there is no errorText", async () => {
    await render(<TextInput label="Password" helperText="At least 8 characters" placeholder="Password" />);

    const helper = screen.getByText("At least 8 characters");
    expect(helper.props.nativeID).toBeTruthy();
    expect(screen.getByPlaceholderText("Password").props["aria-describedby"]).toBe(helper.props.nativeID);
  });

  it("builds the description id on the consumer's nativeID", async () => {
    await render(
      <TextInput nativeID="signup-email" label="Email" errorText="Email is required" placeholder="Email address" />
    );

    const input = screen.getByPlaceholderText("Email address");
    expect(screen.getByText("Email is required").props.nativeID).toBe("signup-email-desc");
    expect(input.props["aria-describedby"]).toBe("signup-email-desc");
    expect(input.props.nativeID).toBe("signup-email");
  });

  it("keeps a consumer's own aria-describedby alongside the description", async () => {
    await render(
      <TextInput
        nativeID="signup-email"
        aria-describedby="form-hint"
        errorText="Email is required"
        placeholder="Email address"
      />
    );

    expect(screen.getByPlaceholderText("Email address").props["aria-describedby"]).toBe(
      "form-hint signup-email-desc"
    );
  });

  it("emits neither id before hydration, where useId values differ from the server's", async () => {
    mockHydrated.mockReturnValue(false);
    await render(<TextInput label="Email" errorText="Email is required" placeholder="Email address" />);

    expect(screen.getByText("Email is required").props.nativeID).toBeUndefined();
    expect(screen.getByPlaceholderText("Email address").props["aria-describedby"]).toBeUndefined();
    // The name does not depend on an id, so it is present from the server render on.
    expect(screen.getByPlaceholderText("Email address").props.accessibilityLabel).toBe("Email");
  });

  it("keeps the described-by element in the accessibility tree", async () => {
    await render(<TextInput label="Email" errorText="Email is required" required placeholder="Email address" />);

    // `aria-describedby` needs a referenceable element, so nothing hides it on web
    // (the native path hides its copy because the field's hint carries the text).
    const error = screen.getByText("Email is required");
    expect(error.props.nativeID).toBeTruthy();
    expect(error.parent?.props.accessibilityElementsHidden).toBeFalsy();
    expect(error.parent?.props.importantForAccessibility).not.toBe("no-hide-descendants");
    expect(error.props["aria-hidden"]).toBeFalsy();
    expect(error.props.accessibilityElementsHidden).toBeFalsy();
    expect(error.props.importantForAccessibility).not.toBe("no-hide-descendants");
  });

  it("states required with aria-required and leaves the name and description plain", async () => {
    await render(<TextInput label="Email" helperText="We never share it" required placeholder="Email address" />);

    const input = screen.getByPlaceholderText("Email address");
    expect(input.props["aria-required"]).toBe(true);
    expect(input.props.accessibilityLabel).toBe("Email");
    expect(input.props).not.toHaveProperty("accessibilityHint");
    expect(screen.getByText("We never share it")).toBeTruthy();
  });

  it("ignores requiredHint on web, where aria-required states it", async () => {
    await render(<TextInput label="Correo" required requiredHint="obligatorio" placeholder="Correo" />);

    const input = screen.getByPlaceholderText("Correo");
    expect(input.props["aria-required"]).toBe(true);
    expect(input.props).not.toHaveProperty("requiredHint");
    expect(input.props).not.toHaveProperty("accessibilityHint");
  });

  it("emits no description id without helper or error text", async () => {
    await render(<TextInput label="Email" placeholder="Email address" />);

    expect(screen.getByPlaceholderText("Email address").props["aria-describedby"]).toBeUndefined();
  });

  it("keeps the web font stack and ignores setFonts postScript overrides on web", async () => {
    try {
      const { rerender } = await render(<TextInput placeholder="Email" />);
      expect(StyleSheet.flatten(screen.getByPlaceholderText("Email").props.style).fontFamily).toContain("\"Allo Sharp\"");

      await act(async () => {
        useThemeStore.getState().setFonts({
          families: {
            sansSerif: {
              regular: "BrandSans_400Regular",
              postScript: { regular: "BrandSans-Regular" },
            },
          },
          webWeightStrategy: "family",
        });
      });
      await rerender(<TextInput placeholder="Email" />);
      expect(StyleSheet.flatten(screen.getByPlaceholderText("Email").props.style).fontFamily).toBe("BrandSans_400Regular");
    } finally {
      await act(async () => {
        useThemeStore.getState().setFonts({});
      });
    }
  });

  it("translates clear, password toggle, and error icon labels on web", async () => {
    const es: Record<string, string> = {
      "input.clear": "Borrar campo",
      "input.showPassword": "Mostrar contraseña",
      "input.hidePassword": "Ocultar contraseña",
      "input.error": "Error de campo",
    };
    configureExpoUiI18n((key) => es[key] ?? key);
    try {
      const { rerender } = await render(
        <TextInput value="hello" clearable placeholder="Field" />
      );
      expect(screen.getByLabelText("Borrar campo")).toBeTruthy();

      await rerender(
        <TextInput value="hello" error placeholder="Field" />
      );
      expect(screen.getByLabelText("Error de campo")).toBeTruthy();

      await rerender(
        <TextInput value="hello" clearable rightElement={<View />} placeholder="Field" />
      );
      expect(screen.getByLabelText("Borrar campo")).toBeTruthy();

      await rerender(
        <TextInput value="secret" secureTextEntry showSecureEntryToggle placeholder="Pass" />
      );
      const toggle = screen.getByLabelText("Mostrar contraseña");
      await fireEvent.press(toggle);
      expect(screen.getByLabelText("Ocultar contraseña")).toBeTruthy();
    } finally {
      configureExpoUiI18n(null);
    }
  });

  it("names its controls from the field's own label props, over the keys", async () => {
    configureExpoUiI18n((key) => ({ "input.clear": "Borrar campo", "input.error": "Error de campo" })[key] ?? key);
    try {
      const { rerender } = await render(
        <TextInput value="tea" clearable clearLabel="Clear search" placeholder="Field" />
      );
      expect(screen.getByLabelText("Clear search")).toBeTruthy();
      expect(screen.queryByLabelText("Borrar campo")).toBeNull();

      // The clear button beside a right element takes the same name.
      await rerender(
        <TextInput value="tea" clearable clearLabel="Clear search" rightElement={<View />} placeholder="Field" />
      );
      expect(screen.getByLabelText("Clear search")).toBeTruthy();

      await rerender(<TextInput value="tea" error errorLabel="Invalid" placeholder="Field" />);
      expect(screen.getByLabelText("Invalid")).toBeTruthy();
      expect(screen.queryByLabelText("Error de campo")).toBeNull();

      await rerender(
        <TextInput
          value="1234"
          secureTextEntry
          showSecureEntryToggle
          showPasswordLabel="Show PIN"
          hidePasswordLabel="Hide PIN"
          placeholder="PIN"
        />
      );
      await fireEvent.press(screen.getByLabelText("Show PIN"));
      expect(screen.getByLabelText("Hide PIN")).toBeTruthy();
    } finally {
      configureExpoUiI18n(null);
    }
  });

  it("asks the translator for a control's name only while that control is drawn", async () => {

    const asked: string[] = [];

    configureExpoUiI18n((key) => {

      asked.push(key);

      return key;

    });

    const names = ["input.clear", "input.showPassword", "input.hidePassword"];

    try {

      const { rerender } = await render(<TextInput value="tea" placeholder="Field" />);

      expect(asked.filter((key) => names.includes(key))).toEqual([]);


      await rerender(<TextInput value="tea" clearable placeholder="Field" />);

      expect([...new Set(asked.filter((key) => names.includes(key)))]).toEqual(["input.clear"]);


      asked.length = 0;

      await rerender(<TextInput value="tea" secureTextEntry showSecureEntryToggle placeholder="Field" />);

      expect([...new Set(asked.filter((key) => names.includes(key)))]).toEqual(["input.showPassword"]);

    } finally {

      configureExpoUiI18n(null);

    }

  });


  it("keeps the English names with no props and no translator", async () => {
    const { rerender } = await render(<TextInput value="hello" clearable placeholder="Field" />);
    expect(screen.getByLabelText("Clear input")).toBeTruthy();

    await rerender(<TextInput value="hello" error placeholder="Field" />);
    expect(screen.getByLabelText("Error")).toBeTruthy();

    await rerender(<TextInput value="secret" secureTextEntry showSecureEntryToggle placeholder="Pass" />);
    await fireEvent.press(screen.getByLabelText("Show password"));
    expect(screen.getByLabelText("Hide password")).toBeTruthy();
  });
});

describe("the web focus ring's corners", () => {
  // The ring is a box-shadow on the wrapper around the field, so it takes its
  // corners from the wrapper's radius.
  const wrapperStyle = () =>
    StyleSheet.flatten(screen.getByPlaceholderText("Field").parent!.props.style) as Record<string, unknown>;
  const focus = () => fireEvent(screen.getByPlaceholderText("Field"), "focus", {});

  it("keeps the look's field radius when the field sets none", async () => {
    await render(<TextInput placeholder="Field" />);
    await focus();
    expect(wrapperStyle().boxShadow).toEqual(expect.stringContaining("0 0 0 3px"));
    expect(wrapperStyle().borderRadius).toBe(spacing.radiusSm);
  });

  it("follows the field's own radius", async () => {
    await render(<TextInput placeholder="Field" style={[{ height: 52 }, { borderRadius: 26 }]} />);
    await focus();
    expect(wrapperStyle().borderRadius).toBe(26);
    // Only the corners: the wrapper keeps its own size and fill.
    expect(wrapperStyle().height).toBeUndefined();
  });

  it("follows single corners, physical and logical", async () => {
    const corners = { borderRadius: 26, borderTopLeftRadius: 0, borderBottomEndRadius: 4 };
    await render(<TextInput placeholder="Field" style={corners} />);
    await focus();
    expect(wrapperStyle()).toMatchObject(corners);
  });

  it("follows a radius that only the focused field has, on every variant", async () => {
    await render(
      <TextInput placeholder="Field" variant="underlined" style={{ borderRadius: 4 }} focusedStyle={{ borderRadius: 12 }} />
    );
    await focus();
    expect(wrapperStyle().borderRadius).toBe(12);
  });

  it("draws the halo stronger for a brand ring, against the web theme's CSS variables", async () => {
    await render(<TextInput placeholder="Field" />);
    await focus();
    expect(wrapperStyle().boxShadow).toBe("0 0 0 3px var(--c-unset, rgba(var(--c-ring-rgb), 0.5))");

    // `background` stays a `var()` here, so its literal value has to be looked up.
    await act(() => useThemeStore.setState({ userTheme: "light", hasLoadedTheme: true, colorOverrides: { light: { ring: "#0F766E" } } }));
    expect(wrapperStyle().boxShadow).toBe("0 0 0 3px rgba(15, 118, 110, 0.7)");
    await act(() => useThemeStore.setState({ userTheme: "system", colorOverrides: {} }));
  });
});
