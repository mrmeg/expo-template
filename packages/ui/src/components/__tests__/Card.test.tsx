/**
 * Card component family tests — covers the composable surface adopters
 * actually use (Header / Title / Description / Content / Footer).
 */

import "@/test/mockTheme";

import React from "react";
import { StyleSheet, Text, type ViewStyle } from "react-native";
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
   * The header's padding per edge, resolved the way React Native does it: a
   * longhand beats the axis shorthand, which beats `padding`.
   */
  describe("CardHeader padding", () => {
    async function headerPadding(style?: ViewStyle | ViewStyle[]) {
      await render(
        <Card>
          <CardHeader style={style}>
            <Text>Plan</Text>
          </CardHeader>
        </Card>,
      );
      const flat = StyleSheet.flatten(screen.getByText("Plan").parent!.props.style) as ViewStyle;
      return {
        flat,
        top: flat.paddingTop ?? flat.paddingVertical ?? flat.padding,
        bottom: flat.paddingBottom ?? flat.paddingVertical ?? flat.padding,
        sides: flat.paddingLeft ?? flat.paddingHorizontal ?? flat.padding,
      };
    }

    it("pads the top and sides by cardPadding and the bottom by xs, as longhands only", async () => {
      const { flat, top, bottom, sides } = await headerPadding();

      expect({ top, bottom, sides }).toEqual({
        top: spacing.cardPadding,
        bottom: spacing.xs,
        sides: spacing.cardPadding,
      });
      // No shorthand for a longhand to race on server-rendered web (#257).
      expect(flat.padding).toBeUndefined();
      expect(flat.paddingVertical).toBeUndefined();
    });

    it("a caller's padding reaches the top and sides; the bottom stays the header's", async () => {
      expect(await headerPadding({ padding: 24 })).toMatchObject({ top: 24, sides: 24, bottom: spacing.xs });
    });

    it("a caller's paddingVertical reaches the top only", async () => {
      expect(await headerPadding({ paddingVertical: 24 })).toMatchObject({
        top: 24,
        sides: spacing.cardPadding,
        bottom: spacing.xs,
      });
    });

    it("a caller's paddingHorizontal, paddingTop and paddingBottom each replace that edge", async () => {
      expect(await headerPadding({ paddingHorizontal: 2, paddingTop: 3, paddingBottom: 5 })).toMatchObject({
        top: 3,
        sides: 2,
        bottom: 5,
      });
    });

    it("reads a caller's shorthand out of a style array", async () => {
      expect(await headerPadding([{ gap: 2 }, { padding: 0 }])).toMatchObject({ top: 0, sides: 0, bottom: spacing.xs });
    });
  });
});
