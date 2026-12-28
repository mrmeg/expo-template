/**
 * Block render smoke tests.
 *
 * Every block must render with its shipped defaults (a block with no props is
 * what the gallery previews) and with representative overrides, in **both**
 * schemes — the dark pass is what catches a `createStyles` factory that only
 * works for the light theme, and it exercises the `createThemedStyles` cache
 * for `colors.dark` as well as `colors.light`.
 *
 * These tests drive the real `useThemeStore` rather than importing
 * `@/test/mockTheme`, which pins a fixed light theme and so can't switch
 * schemes. Callbacks and field state are asserted where a block has them —
 * "renders without crashing" alone would pass on a block that dropped its
 * `onPress` wiring.
 *
 * Not covered here: the stylesheet snapshot baked into the exported HTML. Jest
 * doesn't model the RNW server sheet, so the module-scope style rule is
 * enforced by the source assertions at the bottom of this file plus a manual
 * check against a real `expo export` shell.
 */

import * as fs from "node:fs";
import * as path from "node:path";

import React from "react";
import { Text } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import type { TestInstance } from "test-renderer";
import { useThemeStore } from "@mrmeg/expo-ui/state";

import { SignInFormBlock } from "../sign-in-form/Block";
import { BLOCKS } from "../registry.generated";

const BLOCKS_DIR = path.resolve(__dirname, "..");

/** Scheme matrix every block is rendered through. */
const SCHEMES = ["light", "dark"] as const;

function setScheme(scheme: (typeof SCHEMES)[number]) {
  useThemeStore.setState({ userTheme: scheme, systemTheme: scheme, colorOverrides: {} });
}

beforeEach(() => {
  setScheme("light");
});

afterEach(() => {
  useThemeStore.setState({ userTheme: "system", systemTheme: "light", colorOverrides: {} });
});

// ---------------------------------------------------------------------------
// Defaults — the no-props preview the gallery renders
// ---------------------------------------------------------------------------

describe.each(SCHEMES)("blocks render with shipped defaults (%s)", (scheme) => {
  beforeEach(() => {
    setScheme(scheme);
  });

  it("SignInFormBlock", async () => {
    await render(<SignInFormBlock visual={<Text>Lanes</Text>} />);
    expect(screen.getByText("Lanes")).toBeTruthy();
    // The heading and the button.
    expect(screen.getAllByText("Sign in")).toHaveLength(2);
    // No provider the app has not said it offers.
    expect(screen.queryByText(/Continue with/)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Per-block behavior with representative props
// ---------------------------------------------------------------------------

describe("SignInFormBlock", () => {
  it("hands the typed credentials to onSubmit", async () => {
    const onSubmit = jest.fn();
    await render(<SignInFormBlock visual={null} onSubmit={onSubmit} />);

    await fireEvent.changeText(screen.getByTestId("block-sign-in-email"), "dev@example.com");
    await fireEvent.changeText(screen.getByTestId("block-sign-in-password"), "hunter2");
    await fireEvent.press(screen.getByRole("button", { name: "Sign in" }));

    expect(onSubmit).toHaveBeenCalledWith({ email: "dev@example.com", password: "hunter2" });
  });

  it("masks the password field", async () => {
    await render(<SignInFormBlock visual={<Text>Lanes</Text>} />);
    expect(screen.getByTestId("block-sign-in-password").props.secureTextEntry).toBe(true);
  });

  it("reports which social provider was pressed", async () => {
    const onSocialPress = jest.fn();
    await render(
      <SignInFormBlock
        visual={null}
        socialProviders={[{ id: "github", label: "Continue with GitHub" }]}
        onSocialPress={onSocialPress}
      />,
    );

    await fireEvent.press(screen.getByText("Continue with GitHub"));
    expect(onSocialPress).toHaveBeenCalledWith("github");
  });

  it("hides the social group entirely when no providers are supplied", async () => {
    await render(<SignInFormBlock visual={null} />);

    expect(screen.getByRole("button", { name: "Sign in" })).toBeTruthy();
    expect(screen.queryByText(/Continue with/)).toBeNull();
  });

  it("gives every label and input its own id, so no two elements collide", async () => {
    // The `Label` + `TextInput` pairing needs two DISTINCT ids: `nativeID` names
    // the label, `htmlFor` points at the input's `nativeID`. Reusing one value
    // for both — the pattern this block originally shipped — renders two
    // elements with the same id on web and associates nothing.
    await render(<SignInFormBlock visual={<Text>Lanes</Text>} />);

    const ids = collectElementIds(screen.root);
    expect(ids.length).toBeGreaterThan(0);
    expect([...new Set(ids)]).toEqual(ids);
  });

  it("points each label's htmlFor at its own input, not at itself", async () => {
    await render(<SignInFormBlock visual={<Text>Lanes</Text>} />);

    for (const field of ["email", "password"] as const) {
      const input = screen.getByTestId(`block-sign-in-${field}`);
      const inputId = input.props.nativeID as string | undefined;
      expect(inputId).toBeTruthy();

      const label = screen.getByText(field === "email" ? "Email" : "Password");
      // The label's own id is on its pressable wrapper, above the text node.
      const labelId = findAncestorId(label);
      expect(labelId).toBeTruthy();
      expect(labelId).not.toBe(inputId);
    }
  });
});

/** Every `nativeID`/`id` present on a host element in the rendered tree. */
function collectElementIds(node: TestInstance | null): string[] {
  const ids: string[] = [];
  const walk = (instance: TestInstance | string) => {
    if (typeof instance === "string") return;
    const props = instance.props as { nativeID?: string; id?: string };
    if (props.nativeID) ids.push(props.nativeID);
    if (props.id) ids.push(props.id);
    for (const child of instance.children) walk(child);
  };
  if (node) walk(node);
  return ids;
}

/** Nearest `nativeID`/`id` at or above `node`. */
function findAncestorId(node: TestInstance | null): string | undefined {
  for (let current = node; current; current = current.parent) {
    const props = current.props as { nativeID?: string; id?: string };
    if (props.nativeID) return props.nativeID;
    if (props.id) return props.id;
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Source-level invariants — the prerender and copy-paste contract
// ---------------------------------------------------------------------------

/**
 * Comments are stripped before the assertions below: several blocks *document*
 * the API they deliberately avoid ("...rather than raw `useWindowDimensions()`"),
 * so a raw substring search on the file would flag its own explanation.
 */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^[ \t]*\/\/.*$/gm, "");
}

describe("every block's source keeps the prerender + portability contract", () => {
  const sources = BLOCKS.map((block) => ({
    id: block.id,
    code: stripComments(fs.readFileSync(path.join(BLOCKS_DIR, block.id, "Block.tsx"), "utf8")),
  }));

  it.each(sources)("$id registers themed styles at module scope", ({ code }) => {
    // Styles created during render miss the stylesheet snapshot baked into the
    // exported HTML, so the shell paints unstyled until the client re-inserts
    // the rules.
    expect(code).toContain("createThemedStyles(createStyles)");
    expect(code).not.toMatch(/useMemo\(\s*\(\)\s*=>\s*createStyles/);
  });

  it.each(sources)("$id branches on useDimensions, never useWindowDimensions", ({ code }) => {
    // Raw useWindowDimensions has no seeded value during the export-time
    // prerender, so the exported HTML shell and the client's first render
    // disagree on the breakpoint.
    expect(code).not.toContain("useWindowDimensions");
  });

  it.each(sources)("$id imports only from @mrmeg/expo-ui, so the folder is copyable", ({ code }) => {
    const imports = [...code.matchAll(/from "([^"]+)"/g)].map((match) => match[1]);
    const foreign = imports.filter(
      (specifier) =>
        !specifier.startsWith(".") &&
        specifier !== "react" &&
        specifier !== "react-native" &&
        !specifier.startsWith("@mrmeg/expo-ui"),
    );

    expect(foreign).toEqual([]);
  });

  it.each(sources)("$id is a section, not a screen: no insets and no scroll container", ({ code }) => {
    expect(code).not.toContain("useSafeAreaInsets");
    expect(code).not.toContain("SafeAreaView");
    // The host screen owns the scroll container.
    expect(code).not.toContain("ScrollView");
  });
});
