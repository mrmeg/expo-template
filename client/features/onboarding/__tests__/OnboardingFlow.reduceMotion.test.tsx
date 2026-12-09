import React from "react";
import { AccessibilityInfo, FlatList } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

import { OnboardingFlow, type OnboardingPage } from "../OnboardingFlow";

// Its own file: the kit shares the Reduce Motion setting across mounts in a
// module-level store, so turning it on here must not leak into the other suite.
const pages: OnboardingPage[] = [
  { id: "welcome", icon: "compass", title: "Welcome", description: "Start here" },
  { id: "finish", icon: "check", title: "Finish", description: "You are ready" },
];

describe("OnboardingFlow under Reduce Motion", () => {
  it("moves between steps without animating", async () => {
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
    const scrollToIndex = jest.spyOn(FlatList.prototype, "scrollToIndex");

    await render(<OnboardingFlow pages={pages} onComplete={jest.fn()} />);
    // Let the Reduce Motion lookup resolve.
    await act(async () => {});

    await fireEvent.press(screen.getByLabelText("Go to step 2 of 2: Finish"));
    expect(scrollToIndex).toHaveBeenCalledWith({ index: 1, animated: false });

    await fireEvent.press(screen.getByTestId("onboarding-next-button"));
    expect(scrollToIndex).toHaveBeenLastCalledWith({ index: 1, animated: false });
  });
});
