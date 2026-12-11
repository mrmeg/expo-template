import { Platform } from "react-native";

import { decorativePreviewProps } from "../decorativePreview";

describe("decorativePreviewProps", () => {
  const realOS = Platform.OS;
  afterEach(() => {
    Platform.OS = realOS;
  });

  it("makes the preview inert on web, where a control inside a link card stays a Tab stop", () => {
    Platform.OS = "web";
    expect(decorativePreviewProps()).toEqual({ inert: true });
  });

  it("adds nothing on native, where the card is one accessible element", () => {
    Platform.OS = "ios";
    expect(decorativePreviewProps()).toEqual({});
  });
});
