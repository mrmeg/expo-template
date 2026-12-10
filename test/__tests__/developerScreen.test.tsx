/**
 * Developer tools: "Clear all" deletes every stored key, which can't be
 * undone, so it asks first. (A route file under `app/` can't hold its test:
 * Expo Router would load the test as a route.)
 */
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

const mockClear = jest.fn(() => Promise.resolve());

jest.mock("@/client/lib/storage", () => ({
  getAllKeys: () => Promise.resolve(["has-seen-onboarding"]),
  load: () => Promise.resolve(true),
  clear: () => mockClear(),
}));

jest.mock("expo-router", () => ({
  router: { push: jest.fn() },
}));

jest.mock("@/client/features/auth/provider", () => ({
  getAuthProvider: () => "clerk",
}));

import DeveloperScreen from "@/app/(main)/(demos)/developer";

describe("DeveloperScreen", () => {
  beforeEach(() => mockClear.mockClear());

  it("asks before clearing storage, and clears only on confirm", async () => {
    await render(<DeveloperScreen />);

    await fireEvent.press(screen.getByText("Refresh"));
    expect(await screen.findByText("has-seen-onboarding")).toBeTruthy();

    await fireEvent.press(screen.getByTestId("developer-clear-storage"));
    expect(await screen.findByText("Clear all storage?")).toBeTruthy();
    expect(mockClear).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId("developer-confirm-clear"));
    await waitFor(() => expect(mockClear).toHaveBeenCalledTimes(1));
  });

  it("names the active auth provider, not a fixed one", async () => {
    await render(<DeveloperScreen />);
    expect(screen.getByText(/with Clerk\./)).toBeTruthy();
    expect(screen.queryByText(/Cognito/)).toBeNull();
  });
});
