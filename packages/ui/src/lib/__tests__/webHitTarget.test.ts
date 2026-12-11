/**
 * Slop helpers: bring a drawn size up to `spacing.touchTarget` (44 here, as
 * Jest runs as iOS), per side, never negative.
 */
import { spacing } from "../../constants/spacing";
import { targetSlopFor, verticalSlopFor } from "../webHitTarget";

describe("verticalSlopFor", () => {
  it("splits the shortfall across both sides, rounding up", () => {
    expect(spacing.touchTarget).toBe(44);
    expect(verticalSlopFor(36)).toBe(4);
    expect(verticalSlopFor(28)).toBe(8);
    expect(verticalSlopFor(33)).toBe(6);
  });

  it("is 0 for a control already at or above the target", () => {
    expect(verticalSlopFor(44)).toBe(0);
    expect(verticalSlopFor(56)).toBe(0);
  });
});

describe("targetSlopFor", () => {
  it("reaches the target on both axes for a small square control", () => {
    expect(targetSlopFor(20)).toEqual({ top: 12, bottom: 12, left: 12, right: 12 });
  });

  it("takes width and height separately", () => {
    expect(targetSlopFor(44, 24)).toEqual({ top: 10, bottom: 10, left: 0, right: 0 });
  });
});
