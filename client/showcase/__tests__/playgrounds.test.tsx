/**
 * Component playgrounds.
 *
 * A playground is data: controls, a `render` and a `code`. `tsc` already holds
 * `render` to the kit's prop types. What it cannot see is whether a value the
 * controls offer draws at all, whether the printed code names the component
 * the stage is showing, or whether an id still exists in the registry. Those
 * are checked here by rendering every playground at its start values and then
 * once per value of every control.
 */

import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react-native";

import {
  Playground,
  choice,
  definePlayground,
  initialValues,
  jsx,
  number,
  raw,
  text,
  toggle,
} from "../playground";
import { PLAYGROUNDS, getPlayground } from "../playgrounds";
import { COMPONENTS } from "../registry";

// jest-expo reports Platform.OS === "ios", so Slider and SegmentedControl route
// to their native @expo/ui community modules, which have no Jest build.
jest.mock("@expo/ui/community/slider", () => {
  const { View } = require("react-native");
  return { Slider: (props: object) => <View testID="native-slider" {...props} /> };
});

jest.mock("@expo/ui/community/segmented-control", () => {
  const { View } = require("react-native");
  return {
    SegmentedControl: (props: object) => <View testID="native-segmented-control" {...props} />,
  };
});

jest.mock("@expo/ui/community/bottom-sheet", () => {
  const { View } = require("react-native");
  return {
    BottomSheet: ({ children }: { children?: React.ReactNode }) => (
      <View testID="native-bottom-sheet">{children}</View>
    ),
  };
});

jest.mock("expo-clipboard", () => ({
  setStringAsync: jest.fn().mockResolvedValue(true),
  getStringAsync: jest.fn().mockResolvedValue(""),
}));

const IDS = Object.keys(PLAYGROUNDS);

/** Every value a control offers: each option, both booleans, the range's ends. */
function valuesOf(control: (typeof PLAYGROUNDS)[string]["controls"][string]): (string | number | boolean)[] {
  if (control.kind === "choice") return [...control.options];
  if (control.kind === "toggle") return [true, false];
  if (control.kind === "number") return [control.min, control.max];
  return ["", "A much longer label than the one the playground opens with"];
}

describe("playground registry", () => {
  it("only holds ids that are in the component registry", () => {
    const registry = new Set(COMPONENTS.map((entry) => entry.id));
    expect(IDS.filter((id) => !registry.has(id))).toEqual([]);
  });

  it("returns null for a component with no playground", () => {
    expect(getPlayground("not-a-component")).toBeNull();
    expect(getPlayground("Button")).toBe(PLAYGROUNDS.Button);
  });

  it.each(IDS)("%s starts every control on a value it offers", (id) => {
    for (const [key, control] of Object.entries(PLAYGROUNDS[id].controls)) {
      if (control.kind === "choice") {
        expect({ key, ok: control.options.includes(control.initial) }).toEqual({ key, ok: true });
      }
      if (control.kind === "number") {
        expect({ key, ok: control.initial >= control.min && control.initial <= control.max }).toEqual({ key, ok: true });
      }
      // Sentence case, no trailing punctuation: a control label is a row title.
      expect(control.label).toMatch(/^[A-Z0-9][^.:]*$/);
    }
  });
});

describe("playground render and code", () => {
  it.each(IDS)("%s draws and prints code at its start values", async (id) => {
    const spec = PLAYGROUNDS[id];
    await render(<Playground spec={spec} name={id} testID="playground" />);

    expect(screen.getByTestId("playground-stage")).toBeTruthy();
    for (const key of Object.keys(spec.controls)) {
      expect(screen.getByTestId(`playground-${key}`)).toBeTruthy();
    }
    // Nothing has changed yet, so there is nothing to reset.
    expect(screen.queryByTestId("playground-reset")).toBeNull();

    const code = spec.code(initialValues(spec.controls));
    expect(code).toContain("<");
    // No em dashes in UI strings, and the code is one.
    expect(code).not.toContain("—");
    expect(within(screen.getByTestId("playground-code")).getByText(code)).toBeTruthy();
  });

  it.each(IDS)("%s draws and prints code for every value of every control", async (id) => {
    const spec = PLAYGROUNDS[id];
    const start = initialValues(spec.controls);

    for (const [key, control] of Object.entries(spec.controls)) {
      for (const value of valuesOf(control)) {
        const values = { ...start, [key]: value };
        const view = await render(<>{spec.render(values)}</>);
        const code = spec.code(values);
        expect({ key, value, empty: code.trim().length === 0 }).toEqual({ key, value, empty: false });
        // A prop printed as `undefined` or `[object Object]` is a printer bug.
        expect(code).not.toMatch(/=\{undefined\}|="undefined"|\[object Object\]|=\{\}/);
        await view.unmount();
      }
    }
  });
});

describe("Playground", () => {
  const spec = definePlayground({
    controls: {
      preset: choice("Preset", ["default", "outline"]),
      loading: toggle("Loading"),
      label: text("Label", "Save"),
      count: number("Count", { min: 0, max: 10 }, 3),
    },
    render: () => <></>,
    code: ({ preset, loading, label, count }) =>
      jsx("Thing", { preset, loading, label, count }, { defaults: { preset: "default", loading: false } }),
  });

  it("rewrites the code as each kind of control changes, and resets", async () => {
    await render(<Playground spec={spec} name="Thing" testID="pg" />);
    const code = () => within(screen.getByTestId("pg-code"));

    const lines = (...props: string[]) => ["<Thing", ...props.map((prop) => `  ${prop}`), "/>"].join("\n");
    expect(code().getByText("<Thing label=\"Save\" count={3} />")).toBeTruthy();

    await fireEvent.press(screen.getByTestId("pg-preset-outline"));
    expect(code().getByText(lines("preset=\"outline\"", "label=\"Save\"", "count={3}"))).toBeTruthy();
    // One value of a prop, so a radio, and the chosen one is the checked one.
    expect(screen.getByTestId("pg-preset-outline").props.accessibilityState).toEqual({ checked: true });
    expect(screen.getByTestId("pg-preset-default").props.accessibilityState).toEqual({ checked: false });

    await fireEvent.press(screen.getByTestId("pg-loading"));
    expect(code().getByText(lines("preset=\"outline\"", "loading", "label=\"Save\"", "count={3}"))).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId("pg-label"), "Send");
    expect(code().getByText(lines("preset=\"outline\"", "loading", "label=\"Send\"", "count={3}"))).toBeTruthy();

    await fireEvent.press(screen.getByTestId("pg-reset"));
    expect(code().getByText("<Thing label=\"Save\" count={3} />")).toBeTruthy();
    expect(screen.queryByTestId("pg-reset")).toBeNull();
  });

  it("names each control after the component for assistive tech", async () => {
    await render(<Playground spec={spec} name="Thing" testID="pg" />);
    // The text field's name is set on the native field, which Jest does not
    // draw; the other three kinds carry theirs in the tree.
    expect(screen.getByLabelText("Thing preset")).toBeTruthy();
    expect(screen.getByLabelText("Thing loading")).toBeTruthy();
    expect(screen.getByLabelText("Thing count")).toBeTruthy();
  });
});

describe("jsx", () => {
  it("prints strings, numbers, true and false the way a person writes them", () => {
    expect(jsx("Tag", { text: "Go", size: 2, on: true, off: false })).toBe(
      "<Tag text=\"Go\" size={2} on off={false} />",
    );
  });

  it("leaves out a prop at its default, and an undefined or null one", () => {
    expect(
      jsx(
        "Button",
        { preset: "default", size: "md", text: "Save", icon: undefined, tone: null },
        { defaults: { preset: "default", size: "md" } },
      ),
    ).toBe("<Button text=\"Save\" />");
  });

  it("prints raw code in braces, even when a default would match", () => {
    expect(jsx("Button", { onPress: raw("handleSave") })).toBe("<Button onPress={handleSave} />");
  });

  it("escapes a quote inside a string value", () => {
    expect(jsx("Label", { text: "Say \"hi\"" })).toBe("<Label text=\"Say \\\"hi\\\"\" />");
  });

  it("breaks to one prop per line past what a phone shows on one", () => {
    // 40 characters fit; one more does not.
    expect(jsx("Field", { label: "Twenty-six characters abcd" })).toBe("<Field label=\"Twenty-six characters abcd\" />");
    expect(jsx("Field", { label: "Twenty-seven characters abc" })).toBe(
      ["<Field", "  label=\"Twenty-seven characters abc\"", "/>"].join("\n"),
    );
    expect(
      jsx("TextInput", {
        label: "Email address",
        placeholder: "you@example.com",
        helperText: "We only use it to sign you in",
      }),
    ).toBe(
      [
        "<TextInput",
        "  label=\"Email address\"",
        "  placeholder=\"you@example.com\"",
        "  helperText=\"We only use it to sign you in\"",
        "/>",
      ].join("\n"),
    );
  });

  it("indents children under the tag", () => {
    expect(jsx("Card", { variant: "outline" }, { children: "<CardTitle>Plan</CardTitle>\n<CardDescription>Monthly</CardDescription>" })).toBe(
      ["<Card variant=\"outline\">", "  <CardTitle>Plan</CardTitle>", "  <CardDescription>Monthly</CardDescription>", "</Card>"].join("\n"),
    );
  });

  it("closes a multi-line opening tag before its children", () => {
    const printed = jsx(
      "EmptyState",
      {
        title: "No results for that search",
        description: "Try a different search, or clear the filter.",
      },
      { children: "<Button text=\"Clear\" />" },
    );
    expect(printed.split("\n")).toEqual([
      "<EmptyState",
      "  title=\"No results for that search\"",
      "  description=\"Try a different search, or clear the filter.\"",
      ">",
      "  <Button text=\"Clear\" />",
      "</EmptyState>",
    ]);
  });
});
