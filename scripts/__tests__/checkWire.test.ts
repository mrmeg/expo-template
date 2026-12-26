/**
 * @jest-environment node
 */
import { MAX_FONT_BYTES } from "../check-first-load";
import { compareToBaseline } from "../check-wire";

describe("compareToBaseline", () => {
  const baseline = { "/": { bytes: 100_000, requests: 10 } };

  it("passes within the threshold and fails past it", () => {
    expect(compareToBaseline({ "/": { bytes: 105_000, requests: 10, fontBytes: 0 } }, baseline, 0.05).failed).toBe(false);
    const over = compareToBaseline({ "/": { bytes: 105_001, requests: 10, fontBytes: 0 } }, baseline, 0.05);
    expect(over.failed).toBe(true);
    expect(over.lines[0]).toContain("OVER");
  });

  it("passes when a route shrinks", () => {
    expect(compareToBaseline({ "/": { bytes: 50_000, requests: 3, fontBytes: 0 } }, baseline, 0.05).failed).toBe(false);
  });

  it("fails a route with no budget", () => {
    const result = compareToBaseline({ "/new": { bytes: 1, requests: 1, fontBytes: 0 } }, baseline, 0.05);
    expect(result.failed).toBe(true);
    expect(result.lines[0]).toContain("no baseline");
  });

  it("fails a route whose fonts pass the limit, even when its total is within budget", () => {
    const at = { "/": { bytes: 100_000, requests: 10, fontBytes: MAX_FONT_BYTES } };
    const over = { "/": { bytes: 100_000, requests: 10, fontBytes: MAX_FONT_BYTES + 1 } };
    expect(compareToBaseline(at, baseline, 0.05).failed).toBe(false);
    expect(compareToBaseline(over, baseline, 0.05).failed).toBe(true);
  });

  it("holds only the gallery to its own record, and no route the baseline happens to exempt", () => {
    const heavy = { bytes: 400_000, fontBytes: 200_000 };
    const failed = (route: string, fontBytes: number) =>
      compareToBaseline({ [route]: { bytes: 400_000, requests: 10, fontBytes } }, { [route]: heavy }, 0.05).failed;
    expect(failed("/components", 210_000)).toBe(false);
    expect(failed("/components", 210_001)).toBe(true);
    expect(failed("/", 200_000)).toBe(true);
  });
});
