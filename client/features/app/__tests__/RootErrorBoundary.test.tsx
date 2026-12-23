/**
 * The root boundary around a lazy screen whose chunk is gone, as after a
 * deploy. The boundary, `React.lazy` and the guard are real; the navigation
 * itself, storage, the connection and Sentry stand in.
 */
import React, { Suspense } from "react";
import { Platform, Text } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

const mockReload = jest.fn();
const mockCapture = jest.fn();
let mockHref = "/tasks?filter=open#today";
jest.mock("@/client/lib/reloadPage", () => ({ reloadPageAt: (address: string) => mockReload(address) }));
jest.mock("@/client/lib/sentry", () => ({ captureException: (...args: unknown[]) => mockCapture(...args) }));
jest.mock("expo-router", () => ({ useUnstableGlobalHref: () => mockHref }));

import { RootErrorBoundary } from "../RootErrorBoundary";

const TITLE = "Something went wrong";
const platform = Platform.OS;
const saved = {
  addEventListener: Object.getOwnPropertyDescriptor(globalThis, "addEventListener"),
  removeEventListener: Object.getOwnPropertyDescriptor(globalThis, "removeEventListener"),
  sessionStorage: Object.getOwnPropertyDescriptor(globalThis, "sessionStorage"),
  navigator: Object.getOwnPropertyDescriptor(globalThis, "navigator"),
};
let online: boolean;
let store: Map<string, string>;
let onPopState: Set<() => void>;

const chunkError = () =>
  Object.assign(new Error("Loading module https://app.example/_expo/static/js/web/tasks-1.js failed."), {
    name: "AsyncRequireError",
  });

/** Opens a lazy screen whose load fails with `error`, and lets the 0 ms timers run. */
async function openScreen(error: Error, load = jest.fn(() => Promise.reject(error))) {
  const Screen = React.lazy(load as () => Promise<{ default: React.ComponentType }>);
  const app = () => (
    <RootErrorBoundary>
      <Suspense fallback={<Text>Loading</Text>}>
        <Screen />
      </Suspense>
    </RootErrorBoundary>
  );
  await render(app());
  await act(async () => {
    await jest.advanceTimersByTimeAsync(1);
  });
  return { load, rerender: () => screen.rerender(app()) };
}

beforeEach(() => {
  jest.useFakeTimers();
  // React logs every caught error; the boundary logs it again in development.
  jest.spyOn(console, "error").mockImplementation(() => {});
  mockReload.mockClear();
  mockCapture.mockClear();
  mockHref = "/tasks?filter=open#today";
  Platform.OS = "web";
  online = true;
  store = new Map();
  onPopState = new Set();
  Object.defineProperty(globalThis, "addEventListener", {
    configurable: true,
    writable: true,
    value: (type: string, listener: () => void) => type === "popstate" && onPopState.add(listener),
  });
  Object.defineProperty(globalThis, "removeEventListener", {
    configurable: true,
    writable: true,
    value: (_type: string, listener: () => void) => onPopState.delete(listener),
  });
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
    },
  });
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      get onLine() {
        return online;
      },
    },
  });
});

afterEach(() => {
  jest.useRealTimers();
  Platform.OS = platform;
  for (const [name, descriptor] of Object.entries(saved)) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete (globalThis as Record<string, unknown>)[name];
  }
});

it("reloads the page that failed, once, with no error screen and no report", async () => {
  await openScreen(chunkError());

  expect(mockReload.mock.calls).toEqual([["/tasks?filter=open#today"]]);
  expect(screen.queryByText(TITLE)).toBeNull();
  expect(mockCapture).not.toHaveBeenCalled();
});

it("shows the error screen and reports when the chunk is still missing after the reload", async () => {
  await openScreen(chunkError());
  await screen.unmount();
  mockReload.mockClear();

  const error = chunkError();
  await openScreen(error);

  expect(mockReload).not.toHaveBeenCalled();
  expect(screen.getByText(TITLE)).toBeTruthy();
  expect(mockCapture).toHaveBeenCalledTimes(1);
  expect(mockCapture.mock.calls[0][0]).toBe(error);
});

it("shows the error screen if the page is still here some seconds after the reload began", async () => {
  await openScreen(chunkError());
  await act(async () => {
    await jest.advanceTimersByTimeAsync(5_000);
  });

  expect(screen.getByText(TITLE)).toBeTruthy();
  expect(mockReload).toHaveBeenCalledTimes(1);
});

it("does not reload offline, by itself or from Try again, until the connection is back", async () => {
  online = false;
  const { load, rerender } = await openScreen(chunkError());

  expect(screen.getByText(/Check your connection/)).toBeTruthy();
  await fireEvent.press(screen.getByText("Try again"));
  expect(mockReload).not.toHaveBeenCalled();

  // The router may have moved on; Try again still opens the page that failed.
  mockHref = "/";
  await rerender();
  online = true;
  await fireEvent.press(screen.getByText("Try again"));
  expect(mockReload.mock.calls).toEqual([["/tasks?filter=open#today"]]);
  // A reset would only have thrown the same failure again.
  expect(load).toHaveBeenCalledTimes(1);

  // The reload the user asked for was recorded, so the next document makes no other.
  await screen.unmount();
  mockReload.mockClear();
  await openScreen(chunkError());
  expect(mockReload).not.toHaveBeenCalled();
});

it("lets the browser's Back out of the error screen, offline too", async () => {
  online = false;
  let failing = true;
  const Missing = React.lazy(() => Promise.reject(chunkError()));
  const App = () => (failing ? <Missing /> : <Text>The page before</Text>);
  await render(
    <RootErrorBoundary>
      <Suspense fallback={null}>
        <App />
      </Suspense>
    </RootErrorBoundary>
  );
  expect(screen.getByText(TITLE)).toBeTruthy();

  failing = false;
  await act(async () => onPopState.forEach((listener) => listener()));

  expect(screen.getByText("The page before")).toBeTruthy();
  expect(onPopState.size).toBe(0);
  expect(mockReload).not.toHaveBeenCalled();
});

it("treats an ordinary render error as before: report, error screen, reset", async () => {
  const error = new TypeError("Cannot read properties of undefined");
  let broken = true;
  const Screen = () => {
    if (broken) throw error;
    return <Text>Recovered</Text>;
  };
  await render(
    <RootErrorBoundary>
      <Screen />
    </RootErrorBoundary>
  );

  expect(screen.getByText(/couldn't recover from/)).toBeTruthy();
  expect(mockCapture).toHaveBeenCalledTimes(1);

  broken = false;
  await fireEvent.press(screen.getByText("Try again"));
  expect(screen.getByText("Recovered")).toBeTruthy();
  expect(mockReload).not.toHaveBeenCalled();
});

it("never reloads on native, where the same error is an ordinary crash", async () => {
  Platform.OS = "ios";
  await openScreen(new Error("Requiring unknown module \"12\"."));

  expect(mockReload).not.toHaveBeenCalled();
  expect(screen.getByText(/couldn't recover from/)).toBeTruthy();
  expect(mockCapture).toHaveBeenCalledTimes(1);
});
