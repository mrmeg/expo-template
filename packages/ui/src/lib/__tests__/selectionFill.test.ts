import { colors } from "../../constants/colors";
import { raisedSelectionFill } from "../selectionFill";

describe("raisedSelectionFill", () => {
  it("uses background in light, a white pill over the grey track", () => {
    expect(raisedSelectionFill(colors.light)).toBe(colors.light.colors.background);
  });

  it("uses borderStrong in dark, one step lighter than the muted track", () => {
    expect(raisedSelectionFill(colors.dark)).toBe(colors.dark.colors.borderStrong);
    expect(raisedSelectionFill(colors.dark)).not.toBe(colors.dark.colors.muted);
  });
});
