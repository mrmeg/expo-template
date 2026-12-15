/**
 * The surface components hand `testID` (and Card the standard accessibility
 * props) to their root element, so an app can find and label them without
 * wrapping each one in a `View`. An app on 0.41 had to wrap every `Card` for that.
 */

import "@/test/mockTheme";

import React from "react";
import { Text } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";

import { Avatar } from "../Avatar";
import { Badge } from "../Badge";
import { Card, CardContent } from "../Card";
import { Item, ItemContent, ItemTitle } from "../Item";
import { SectionHeader } from "../SectionHeader";

describe("Card", () => {
  it("puts testID and accessibility props on a static card's root", async () => {
    await render(
      <Card
        testID="order-card"
        accessible
        accessibilityLabel="Order 42"
        accessibilityHint="Shows the order"
        accessibilityRole="summary"
        aria-busy
      >
        <CardContent>
          <Text>Body</Text>
        </CardContent>
      </Card>,
    );

    const card = screen.getByTestId("order-card");
    expect(card.props).toMatchObject({
      accessible: true,
      accessibilityLabel: "Order 42",
      accessibilityHint: "Shows the order",
      accessibilityRole: "summary",
      "aria-busy": true,
    });
    expect(screen.getByText("Body")).toBeTruthy();
  });

  it("puts them on the pressable card's button, keeping its role and disabled state", async () => {
    const onPress = jest.fn();
    await render(
      <Card
        testID="order-card"
        onPress={onPress}
        accessibilityLabel="Order 42"
        accessibilityHint="Opens the order"
        accessibilityState={{ selected: true }}
      >
        <CardContent>
          <Text>Body</Text>
        </CardContent>
      </Card>,
    );

    const card = screen.getByTestId("order-card");
    expect(card.props.accessibilityLabel).toBe("Order 42");
    expect(card.props.accessibilityHint).toBe("Opens the order");
    expect(card.props.accessibilityRole).toBe("button");
    expect(card.props.accessibilityState).toEqual({ selected: true, disabled: false });
    expect(screen.getByRole("button", { name: "Order 42" })).toBe(card);

    await fireEvent.press(card);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("lets the caller replace the pressable card's role", async () => {
    await render(
      <Card testID="link-card" onPress={() => {}} accessibilityRole="link" disabled>
        <CardContent>
          <Text>Body</Text>
        </CardContent>
      </Card>,
    );

    const card = screen.getByTestId("link-card");
    expect(card.props.accessibilityRole).toBe("link");
    expect(card.props.accessibilityState).toEqual({ disabled: true });
  });
});

describe("testID on the other surfaces", () => {
  it("reaches Item's row", async () => {
    await render(
      <Item testID="row">
        <ItemContent>
          <ItemTitle>Row</ItemTitle>
        </ItemContent>
      </Item>,
    );
    expect(screen.getByTestId("row")).toBeTruthy();
  });

  it("reaches SectionHeader's root", async () => {
    await render(<SectionHeader testID="header" title="Orders" />);
    expect(screen.getByTestId("header")).toBeTruthy();
    expect(screen.getByTestId("header")).toContainElement(screen.getByText("Orders"));
  });

  it("reaches Badge's root", async () => {
    await render(<Badge testID="status" text="Ready" />);
    expect(screen.getByTestId("status")).toContainElement(screen.getByText("Ready"));
  });

  it("reaches Avatar's root", async () => {
    await render(<Avatar testID="avatar" name="Sam Rivera" />);
    expect(screen.getByTestId("avatar").props.accessibilityLabel).toBe("Sam Rivera");
  });
});
