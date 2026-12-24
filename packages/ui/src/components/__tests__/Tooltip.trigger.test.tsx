/** `TooltipTrigger asChild` through the real primitive. */
import React from "react";
import { Pressable, Text } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Tooltip, TooltipTrigger } from "../Tooltip";

it.each([
  ["a button", (button: React.ReactElement) => button],
  ["a button in a fragment", (button: React.ReactElement) => <>{button}</>],
])("opens from %s", async (_name, wrap) => {
  const onOpenChange = jest.fn();
  const onPress = jest.fn();
  await render(
    <Tooltip onOpenChange={onOpenChange}>
      <TooltipTrigger asChild>
        {wrap(
          <Pressable testID="button" onPress={onPress}>
            <Text>Copy</Text>
          </Pressable>,
        )}
      </TooltipTrigger>
    </Tooltip>,
  );

  await fireEvent.press(screen.getByTestId("button"));
  expect(onPress).toHaveBeenCalledTimes(1);
  expect(onOpenChange).toHaveBeenLastCalledWith(true);
});
