import { Platform } from "react-native";

import { statusBarOptions } from "../statusBarOptions";

describe("statusBarOptions", () => {
  const originalOS = Platform.OS;
  afterEach(() => {
    Platform.OS = originalOS;
  });

  it("names the ink for the app's theme on iOS, where a screen without one gets the phone's", () => {
    Platform.OS = "ios";
    expect(statusBarOptions("dark")).toEqual({ statusBarStyle: "light" });
    expect(statusBarOptions("light")).toEqual({ statusBarStyle: "dark" });
  });

  it.each(["android", "web"] as const)("leaves %s to the kit's StatusBar", (os) => {
    Platform.OS = os;
    expect(statusBarOptions("dark")).toEqual({});
  });
});
