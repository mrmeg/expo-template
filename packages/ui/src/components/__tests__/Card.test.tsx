/**
 * Card component family tests — covers the composable surface adopters
 * actually use (Header / Title / Description / Content / Footer).
 */

import "@/test/mockTheme";

import React from "react";
import { StyleSheet, Text, type StyleProp, type ViewStyle } from "react-native";

import { render, screen } from "@testing-library/react-native";

import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "../Card";
import { spacing } from "../../constants/spacing";

// React Native's own resolution of a `style` prop: what reaches the host view.
// Internal modules, so untyped.
const { create: createAttributePayload } =
  require("react-native/Libraries/ReactNative/ReactFabricPublicInstance/ReactNativeAttributePayload") as {
    create: (props: object, validAttributes: object) => Record<string, unknown> | null;
  };
const ReactNativeStyleAttributes = (
  require("react-native/Libraries/Components/View/ReactNativeStyleAttributes") as { default: object }
).default;

describe("Card", () => {
  it("renders all composed sections in order", async () => {
    await render(
      <Card>
        <CardHeader>
          <CardTitle>Plan</CardTitle>
          <CardDescription>Pro tier</CardDescription>
        </CardHeader>
        <CardContent>
          <Text>Body text</Text>
        </CardContent>
        <CardFooter>
          <Text>Footer text</Text>
        </CardFooter>
      </Card>,
    );

    expect(screen.getByText("Plan")).toBeTruthy();
    expect(screen.getByText("Pro tier")).toBeTruthy();
    expect(screen.getByText("Body text")).toBeTruthy();
    expect(screen.getByText("Footer text")).toBeTruthy();
  });

  it("renders without optional sections", async () => {
    await render(
      <Card>
        <CardContent>
          <Text>Only content</Text>
        </CardContent>
      </Card>,
    );

    expect(screen.getByText("Only content")).toBeTruthy();
    expect(screen.queryByText("Plan")).toBeNull();
  });

  /**
   * On iOS and Android the header's style is what 0.47.0 composed, for every
   * style a caller passes: `padding` under `paddingBottom`, then the caller's.
   * The web's one-longhand-per-edge split (Card.web.test.tsx) is not applied
   * here, because React Native resolves a style array by property and an
   * `undefined` or `null` in a caller's style clears exactly that property:
   * over three longhands it cleared an edge the shorthand used to hold.
   */
  describe("CardHeader padding on native", () => {
    /** The style array 0.47.0's `CardHeader` rendered. */
    const header047 = (caller?: StyleProp<ViewStyle>) => [
      { padding: spacing.cardPadding, paddingBottom: spacing.xs, gap: spacing.xs },
      caller,
    ];

    /** What React Native sends the host view for `style`: its Fabric attribute payload. */
    const payload = (style: StyleProp<ViewStyle>) =>
      createAttributePayload({ style }, { style: ReactNativeStyleAttributes });

    async function headerStyle(style?: StyleProp<ViewStyle>): Promise<StyleProp<ViewStyle>> {
      await render(
        <Card>
          <CardHeader style={style}>
            <Text>Plan</Text>
          </CardHeader>
        </Card>,
      );
      return screen.getByText("Plan").parent!.props.style;
    }

    const EDGES = ["padding", "paddingVertical", "paddingHorizontal", "paddingTop", "paddingBottom"] as const;
    const VALUES = [24, 0, undefined, null] as const;
    const callerStyles: Array<[string, StyleProp<ViewStyle>]> = [
      ["no style", undefined],
      ...EDGES.flatMap((edge) =>
        VALUES.map((value): [string, StyleProp<ViewStyle>] => [
          `${edge}: ${String(value)}`,
          { [edge]: value } as ViewStyle,
        ]),
      ),
      ["every edge at once", { padding: 1, paddingVertical: 2, paddingHorizontal: 3, paddingTop: 4, paddingBottom: 5 }],
      ["padding with an undefined top", { padding: 24, paddingTop: undefined }],
      ["an array", [{ gap: 2 }, { padding: 0 }]],
      ["an array that sets and then clears", [{ paddingTop: 8 }, { paddingTop: undefined }]],
      ["a registered style", StyleSheet.create({ own: { paddingVertical: 24 } }).own],
    ];

    it.each(callerStyles)("composes %s as 0.47.0 did", async (_name, caller) => {
      const style = await headerStyle(caller);

      // The same properties with the same values, a held `undefined` included.
      expect(StyleSheet.flatten(style)).toStrictEqual(StyleSheet.flatten(header047(caller)));
      // And the same payload for the host view.
      expect(payload(style)).toStrictEqual(payload(header047(caller)));
    });

    it("pads the top and sides by cardPadding and the bottom by xs", async () => {
      expect(payload(await headerStyle())).toMatchObject({
        padding: spacing.cardPadding,
        paddingBottom: spacing.xs,
      });
    });
  });
});
