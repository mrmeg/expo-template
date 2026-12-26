/**
 * The default fallback still gives a way out when the kit pieces it is built
 * from throw too (here `Button`), as they would if the crash came from the
 * theme or a shared module: a plain React Native fallback takes over.
 */
import React from "react";
import { Text } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { ErrorBoundary } from "../ErrorBoundary";
import { configureExpoUiI18n } from "../../lib/i18n";

jest.mock("../Button", () => ({
  Button: () => {
    throw new Error("kit broke");
  },
}));

describe("ErrorBoundary default fallback guard", () => {
  let consoleErrorSpy: jest.SpyInstance;

  beforeEach(() => {
    consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  it("falls back to plain primitives, and Try again still resets", async () => {
    let shouldThrow = true;
    function FlakyChild(): React.ReactNode {
      if (shouldThrow) throw new Error("render failed");
      return <Text>Loaded</Text>;
    }

    await render(
      <ErrorBoundary catchErrors="always">
        <FlakyChild />
      </ErrorBoundary>
    );

    expect(screen.getByText("Something went wrong")).toBeTruthy();
    const retry = screen.getByRole("button", { name: "Try again" });

    shouldThrow = false;
    await fireEvent.press(retry);

    expect(screen.getByText("Loaded")).toBeTruthy();
  });

  it("translates the plain fallback, and survives a translator that throws", async () => {
    configureExpoUiI18n((key) =>
      ({ "errorBoundary.title": "Algo salió mal", "errorBoundary.retry": "Reintentar" })[key] ?? key,
    );
    try {
      const view = await render(
        <ErrorBoundary catchErrors="always">
          <ThrowingChild />
        </ErrorBoundary>
      );
      expect(screen.getByText("Algo salió mal")).toBeTruthy();
      expect(screen.getByRole("button", { name: "Reintentar" })).toBeTruthy();
      await view.unmount();

      configureExpoUiI18n(() => {
        throw new Error("i18n is down");
      });
      await render(
        <ErrorBoundary catchErrors="always">
          <ThrowingChild />
        </ErrorBoundary>
      );
      expect(screen.getByText("Something went wrong")).toBeTruthy();
      expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
    } finally {
      configureExpoUiI18n(null);
    }
  });
});

function ThrowingChild(): React.ReactNode {
  throw new Error("render failed");
}
