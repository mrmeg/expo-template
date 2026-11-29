/**
 * Accordion content on native, through the real `@rn-primitives/accordion` and
 * the native `useCollapse`. Reanimated is the test/setup.ts stub, whose shared
 * values settle at once, so a close finishes in the same act as the press.
 */
import "@/test/mockTheme";

import React from "react";
import { Text } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "../Accordion";

function Example({ defaultValue }: { defaultValue?: string }) {
  return (
    <Accordion type="single" collapsible defaultValue={defaultValue}>
      <AccordionItem value="shipping">
        <AccordionTrigger>
          <Text>Shipping</Text>
        </AccordionTrigger>
        <AccordionContent>
          <Text>Ships in two days</Text>
        </AccordionContent>
      </AccordionItem>
      <AccordionItem value="returns">
        <AccordionTrigger>
          <Text>Returns</Text>
        </AccordionTrigger>
        <AccordionContent>
          <Text>Thirty-day returns</Text>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}

describe("AccordionContent (native)", () => {
  it("renders only the item open on the first render", async () => {
    await render(<Example defaultValue="shipping" />);

    expect(screen.getByText("Ships in two days")).toBeTruthy();
    expect(screen.queryByText("Thirty-day returns")).toBeNull();
  });

  it("mounts content on open and removes it right after close", async () => {
    await render(<Example />);

    await fireEvent.press(screen.getByText("Returns"));
    expect(screen.getByText("Thirty-day returns")).toBeTruthy();

    await fireEvent.press(screen.getByText("Returns"));
    expect(screen.queryByText("Thirty-day returns")).toBeNull();
  });

  it("swaps: opening one item closes the other", async () => {
    await render(<Example defaultValue="shipping" />);

    await fireEvent.press(screen.getByText("Returns"));

    expect(screen.getByText("Thirty-day returns")).toBeTruthy();
    expect(screen.queryByText("Ships in two days")).toBeNull();
  });
});
