import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";

import { ErrorScreen } from "../ErrorScreen";

describe("ErrorScreen", () => {
  it("offers a retry and a way out that exists, not a support contact", async () => {
    const resetError = jest.fn();
    await render(<ErrorScreen error={new Error("boom")} errorInfo={null} resetError={resetError} />);

    expect(screen.getByText("Something went wrong")).toBeTruthy();
    expect(screen.getByText(/close and reopen the app/)).toBeTruthy();
    expect(screen.queryByText(/support/i)).toBeNull();

    await fireEvent.press(screen.getByText("Try again"));
    expect(resetError).toHaveBeenCalledTimes(1);
  });
});
