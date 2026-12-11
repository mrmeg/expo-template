import React from "react";
import { Text } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { ErrorBoundary } from "../ErrorBoundary";

function ThrowingChild(): React.ReactNode {
  throw new Error("render failed");
}

describe("ErrorBoundary", () => {
  let consoleErrorSpy: jest.SpyInstance;

  beforeEach(() => {
    consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  it("calls the app-owned error reporter when a child throws", async () => {
    const onError = jest.fn();

    await render(
      <ErrorBoundary
        catchErrors="always"
        FallbackComponent={() => <Text>Recovered</Text>}
        onError={onError}
      >
        <ThrowingChild />
      </ErrorBoundary>
    );

    expect(screen.getByText("Recovered")).toBeTruthy();
    expect(onError).toHaveBeenCalledWith(expect.any(Error), expect.objectContaining({
      componentStack: expect.any(String),
    }));
  });

  it("draws a default fallback with a way out when given no FallbackComponent", async () => {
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
    // `__DEV__` is true under Jest: the error text shows.
    expect(screen.getByText("render failed")).toBeTruthy();

    shouldThrow = false;
    await fireEvent.press(screen.getByText("Try again"));

    expect(screen.getByText("Loaded")).toBeTruthy();
    expect(screen.queryByText("Something went wrong")).toBeNull();
  });

  it("leaves the error text out of the default fallback outside __DEV__", async () => {
    const dev = (global as { __DEV__?: boolean }).__DEV__;
    (global as { __DEV__?: boolean }).__DEV__ = false;
    try {
      await render(
        <ErrorBoundary catchErrors="always">
          <ThrowingChild />
        </ErrorBoundary>
      );
      expect(screen.getByText("Something went wrong")).toBeTruthy();
      expect(screen.queryByText("render failed")).toBeNull();
    } finally {
      (global as { __DEV__?: boolean }).__DEV__ = dev;
    }
  });

  it("prefers the app's FallbackComponent over the default", async () => {
    await render(
      <ErrorBoundary catchErrors="always" FallbackComponent={() => <Text>Custom screen</Text>}>
        <ThrowingChild />
      </ErrorBoundary>
    );

    expect(screen.getByText("Custom screen")).toBeTruthy();
    expect(screen.queryByText("Something went wrong")).toBeNull();
  });
});
