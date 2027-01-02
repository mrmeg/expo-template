import { rowWidths, scrollsAsOne } from "../fit";

describe("scrollsAsOne", () => {
  it("is false while the title and the buttons leave room, however much there is to scroll", () => {
    expect(scrollsAsOne({ available: 500, column: 400, region: 200, content: 200 })).toBe(false);
    expect(scrollsAsOne({ available: 500, column: 500, region: 300, content: 2000 })).toBe(false);
  });

  it("is true when they take all but a few lines, and false when the rest needs no more than that", () => {
    expect(scrollsAsOne({ available: 500, column: 500, region: 80, content: 300 })).toBe(true);
    expect(scrollsAsOne({ available: 500, column: 480, region: 60, content: 60 })).toBe(false);
  });

  it("answers the same in the mode it leads to, so the card does not flip between the two", () => {
    // 420 of title and buttons: first with the region squeezed, then drawn in full.
    expect(scrollsAsOne({ available: 500, column: 500, region: 80, content: 300 })).toBe(true);
    expect(scrollsAsOne({ available: 500, column: 720, region: 300, content: 300 })).toBe(true);
  });
});

describe("rowWidths", () => {
  const box = (offsetWidth: number, children: object[] = []) => ({ offsetWidth, children });

  it("adds the children and the gaps between them", () => {
    expect(rowWidths(box(300, [box(120), box(90)]), 8, 20)).toEqual({ needed: 218, available: 280 });
  });

  it("looks through a view without a box of its own", () => {
    expect(rowWidths(box(300, [box(0, [box(150)]), box(0, [box(170)])]), 8, 0)?.needed).toBe(328);
  });

  it("has no answer where nothing can be measured", () => {
    expect(rowWidths(null, 8, 0)).toBeUndefined();
    expect(rowWidths({}, 8, 0)).toBeUndefined();
  });
});
