/**
 * The TextInput card previews a whole field. The field takes its width from
 * its parent, and the card's frame centres its preview, so something between
 * the two has to stretch or the field shrinks to a thin line.
 */
import { StyleSheet, type ViewStyle } from "react-native";
import { render, screen } from "@testing-library/react-native";

jest.mock("expo-audio", () => require("@/test/mocks/expoAudio"));

import { renderPreview } from "../previews";

it("gives the TextInput preview the width of its card", async () => {
  await render(renderPreview("TextInput")!);
  let node = screen.getByDisplayValue("hello@example.com").parent;
  const stretches: boolean[] = [];
  while (node) {
    const style = (StyleSheet.flatten(node.props.style as ViewStyle) ?? {}) as ViewStyle;
    stretches.push(style.alignSelf === "stretch");
    node = node.parent;
  }
  expect(stretches).toContain(true);
});
