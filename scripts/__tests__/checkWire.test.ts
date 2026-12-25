/**
 * @jest-environment node
 */
import { compareToBaseline } from "../check-wire";

describe("compareToBaseline", () => {
  const baseline = { "/": { bytes: 100_000, requests: 10 } };

  it("passes within the threshold and fails past it", () => {
    expect(compareToBaseline({ "/": { bytes: 105_000, requests: 10 } }, baseline, 0.05).failed).toBe(false);
    const over = compareToBaseline({ "/": { bytes: 105_001, requests: 10 } }, baseline, 0.05);
    expect(over.failed).toBe(true);
    expect(over.lines[0]).toContain("OVER");
  });

  it("passes when a route shrinks", () => {
    expect(compareToBaseline({ "/": { bytes: 50_000, requests: 3 } }, baseline, 0.05).failed).toBe(false);
  });

  it("fails a route with no budget", () => {
    const result = compareToBaseline({ "/new": { bytes: 1, requests: 1 } }, baseline, 0.05);
    expect(result.failed).toBe(true);
    expect(result.lines[0]).toContain("no baseline");
  });
});
