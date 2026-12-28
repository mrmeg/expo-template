/** The native way to the pages that are not tabs. Web has the sidebar. */
import { Platform } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("../navDestinations", () => ({
  ...jest.requireActual("../navDestinations"),
  APP_PAGES: [
    { name: "profile", label: "Profile" },
    { name: "media", label: "Media", unlisted: true },
  ],
  GALLERY_HOME: "/library",
  IS_GALLERY_APP: false,
}));

import { AppPageLinks } from "../AppPageLinks";

const platform = Platform.OS;
afterEach(() => {
  Platform.OS = platform;
});

describe("AppPageLinks", () => {
  it("links the listed pages, and the component gallery in development", async () => {
    await render(<AppPageLinks />);
    expect(screen.queryByText("Media")).toBeNull();
    await fireEvent.press(screen.getByText("Profile"));
    expect(mockPush).toHaveBeenLastCalledWith("/profile");
    await fireEvent.press(screen.getByText("Component gallery"));
    expect(mockPush).toHaveBeenLastCalledWith("/library");
  });

  it("draws nothing on web", async () => {
    Platform.OS = "web";
    await render(<AppPageLinks />);
    expect(screen.queryByTestId("app-page-links")).toBeNull();
  });
});
