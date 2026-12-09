/**
 * Regression guard for `test/mockTheme.ts`: its mocked `theme.colors` must
 * carry every token in `rawThemeColors.light` (including `text`, `textDim`,
 * and `link`) so components like `Icon color="textDim"` never fall through as
 * an invalid SVG color string and spam warnings in tests.
 */
import "@/test/mockTheme";

import React from "react";
import { render, screen } from "@testing-library/react-native";
import { rawThemeColors } from "@mrmeg/expo-ui/constants";
import { useTheme } from "@mrmeg/expo-ui/hooks";
import { Icon } from "@mrmeg/expo-ui/components/Icon";

function ThemeProbe({ onRead }: { onRead: (colors: Record<string, unknown>) => void }) {
  const { theme } = useTheme();
  onRead(theme.colors as unknown as Record<string, unknown>);
  return null;
}

describe("test/mockTheme", () => {
  it("provides every color token the real light theme defines, including textDim, text, and link", async () => {
    let mockedColors: Record<string, unknown> = {};
    await render(<ThemeProbe onRead={(c) => { mockedColors = c; }} />);

    for (const token of Object.keys(rawThemeColors.light)) {
      expect(typeof mockedColors[token]).toBe("string");
      expect((mockedColors[token] as string).length).toBeGreaterThan(0);
    }
  });

  it("resolves theme.colors.textDim from the mock and draws Icon with that color and no warning", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    const error = jest.spyOn(console, "error").mockImplementation(() => {});
    let resolvedTextDim: string | undefined;

    function DimIcon() {
      const { theme } = useTheme();
      resolvedTextDim = theme.colors.textDim;
      return <Icon name="x" color={theme.colors.textDim} decorative />;
    }

    await render(<DimIcon />);

    const svg = screen.getByTestId("icon-x", { includeHiddenElements: true });
    expect(resolvedTextDim).toMatch(/^#/);
    expect(svg.props.color).toBe(resolvedTextDim);
    expect(warn).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });
});
