/**
 * What a `Select` trigger says and takes on iOS and Android, on the real
 * primitive (`Select.test.tsx` mocks it).
 */
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Select, SelectTrigger, SelectValue } from "../Select";

const VALUE = { value: "a", label: "Apple" };

async function show({ select, trigger }: { select?: object; trigger?: object } = {}) {
  const onOpenChange = jest.fn();
  await render(
    <Select value={VALUE} onOpenChange={onOpenChange} {...select}>
      <SelectTrigger testID="trigger" accessibilityLabel="Fruit" {...trigger}>
        <SelectValue placeholder="Pick a fruit" />
      </SelectTrigger>
    </Select>,
  );
  return onOpenChange;
}
const props = () => screen.getByTestId("trigger").props;

it("says its value beside its label, which replaces the text inside it", async () => {
  await show();
  expect(props().accessibilityLabel).toBe("Fruit");
  expect(props().accessibilityValue).toMatchObject({ text: "Apple" });
});

it("says no value when nothing is chosen, and keeps a caller's own", async () => {
  await show({ select: { value: undefined } });
  expect(props().accessibilityValue?.text).toBeUndefined();

  await show({ trigger: { accessibilityValue: { text: "Green apple" } } });
  expect(props().accessibilityValue).toMatchObject({ text: "Green apple" });
});

it("with no label the text inside is read, so it adds nothing and warns", async () => {
  const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
  await show({ trigger: { accessibilityLabel: undefined } });
  expect(props().accessibilityValue?.text).toBeUndefined();
  expect(warn).toHaveBeenCalledWith(expect.stringContaining("SelectTrigger: pass `accessibilityLabel`"));
  warn.mockRestore();
});

it.each([
  ["Select", { select: { disabled: true } }],
  ["SelectTrigger", { trigger: { disabled: true } }],
])("`disabled` on %s keeps it closed, and says so", async (_name, options) => {
  const onOpenChange = await show(options);
  await fireEvent.press(screen.getByTestId("trigger"));
  expect(onOpenChange).not.toHaveBeenCalled();
  expect(props().accessibilityState).toMatchObject({ disabled: true });
});

it("opens on a press", async () => {
  const onOpenChange = await show();
  await fireEvent.press(screen.getByTestId("trigger"));
  expect(onOpenChange).toHaveBeenCalledWith(true);
});

it("a value that is cleared goes back to the placeholder", async () => {
  const fruit = (value?: typeof VALUE) => (
    <Select value={value}>
      <SelectTrigger testID="trigger" accessibilityLabel="Fruit">
        <SelectValue placeholder="Pick a fruit" />
      </SelectTrigger>
    </Select>
  );
  await render(fruit());
  expect(screen.getByText("Pick a fruit")).toBeTruthy();
  await screen.rerender(fruit(VALUE));
  expect(screen.getByText("Apple")).toBeTruthy();
  await screen.rerender(fruit());
  expect(screen.getByText("Pick a fruit")).toBeTruthy();
});
