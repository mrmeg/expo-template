import { fromNativeOffset, toNativeOffset } from "../characterOffsets";

// Jest runs as iOS, where SwiftUI counts characters as a reader does.
describe.each([["with Intl.Segmenter", true], ["without it, as on Hermes", false]])("%s", (_name, has) => {
  const real = Intl.Segmenter;
  beforeAll(() => { if (!has) Object.defineProperty(Intl, "Segmenter", { configurable: true, value: undefined }); });
  afterAll(() => Object.defineProperty(Intl, "Segmenter", { configurable: true, value: real }));

  test.each([
    ["milk", 2, 2],
    ["😀 milk", 1, 2],
    ["👨‍👩‍👧 milk", 1, 8],
    ["🇩🇪🇫🇷 milk", 2, 8],
    ["👍🏽 milk", 1, 4],
    ["cafe\u0301 au", 4, 5],
    ["a\nb", 2, 2],
    ["milk", 9, 4],
  ])("%j: character %i is unit %i", (text, characters, units) => {
    expect(fromNativeOffset(text, characters)).toBe(units);
    expect(toNativeOffset(text, units)).toBe(Math.min(characters, 4));
  });
});
