/**
 * The three native Allo font maps register exactly the faces
 * `sansPresetFamilies[preset].native` names, each `require`d from its own
 * file in `fonts/allo/native/`. The web variants are empty: web loads the
 * faces from a stylesheet, and a `require`d TTF would still be emitted as a
 * web asset.
 *
 * jest-expo maps asset `require`s to a stub, so file existence is checked on
 * disk and in the `require` paths of each source, not through the values.
 */
import fs from "fs";
import path from "path";

import { sansPresetFamilies, type FontFamilyWeight, type SansPreset } from "../../constants/fonts";
import { alloFonts as alloFontsNative } from "../alloFonts.native";
import { alloFriendlyFonts as alloFriendlyFontsNative } from "../alloFriendlyFonts.native";
import { alloRoundFonts as alloRoundFontsNative } from "../alloRoundFonts.native";

/** Read OpenType `name` table nameID 6 (PostScript name) directly from a .ttf buffer. */
function readPostScriptName(filePath: string): string {
  const buf = fs.readFileSync(filePath);
  const numTables = buf.readUInt16BE(4);
  let nameOffset = -1;
  for (let i = 0; i < numTables; i += 1) {
    const entry = 12 + i * 16;
    if (buf.toString("ascii", entry, entry + 4) === "name") {
      nameOffset = buf.readUInt32BE(entry + 8);
      break;
    }
  }
  if (nameOffset < 0) throw new Error(`No OpenType name table in ${filePath}`);
  const count = buf.readUInt16BE(nameOffset + 2);
  const stringOffset = buf.readUInt16BE(nameOffset + 4);
  for (let i = 0; i < count; i += 1) {
    const rec = nameOffset + 6 + i * 12;
    const platformId = buf.readUInt16BE(rec);
    const nameId = buf.readUInt16BE(rec + 6);
    if (nameId !== 6) continue;
    const length = buf.readUInt16BE(rec + 8);
    const offset = buf.readUInt16BE(rec + 10);
    const slice = buf.subarray(nameOffset + stringOffset + offset, nameOffset + stringOffset + offset + length);
    if (platformId === 3) {
      // UTF-16BE
      let decoded = "";
      for (let j = 0; j + 1 < slice.length; j += 2) {
        decoded += String.fromCharCode(slice.readUInt16BE(j));
      }
      return decoded;
    }
    return slice.toString("latin1");
  }
  throw new Error(`No PostScript name (nameID 6) in ${filePath}`);
}

const libDir = path.join(__dirname, "..");
const nativeDir = path.join(__dirname, "..", "..", "fonts", "allo", "native");

const MAPS: [SansPreset, string, Readonly<Record<string, number>>][] = [
  ["allo", "alloFonts", alloFontsNative],
  ["allo-friendly", "alloFriendlyFonts", alloFriendlyFontsNative],
  ["allo-round", "alloRoundFonts", alloRoundFontsNative],
];

describe("native Allo font maps", () => {
  it.each(MAPS)("the %s map registers exactly the faces its preset names", (preset, _module, map) => {
    const names = [...new Set(Object.values(sansPresetFamilies[preset].native))].sort();
    expect(Object.keys(map).sort()).toEqual(names);
    expect(names).toHaveLength(4);
  });

  it.each(MAPS)("each %s face has its .ttf in fonts/allo/native", (_preset, _module, map) => {
    for (const name of Object.keys(map)) {
      expect(fs.existsSync(path.join(nativeDir, `${name}.ttf`))).toBe(true);
    }
  });

  it.each(MAPS)("the %s map (%s.native.ts) requires each face from its own file", (_preset, module, map) => {
    const source = fs.readFileSync(path.join(libDir, `${module}.native.ts`), "utf8");
    const entries = [...source.matchAll(/(\w+):\s*require\("\.\.\/fonts\/allo\/native\/([^"]+)\.ttf"\)/g)]
      .map((match) => [match[1], match[2]]);

    expect(entries).toHaveLength(Object.keys(map).length);
    for (const [key, file] of entries) {
      expect(file).toBe(key);
    }
  });

  it.each(MAPS)("every %s preset postScript entry matches nameID 6 in its bundled .ttf file", (preset) => {
    const { native, postScript } = sansPresetFamilies[preset];
    expect(postScript).toBeDefined();
    for (const weight of ["light", "regular", "medium", "semibold", "bold"] as FontFamilyWeight[]) {
      const ttfPath = path.join(nativeDir, `${native[weight]}.ttf`);
      expect(postScript![weight]).toBe(readPostScriptName(ttfPath));
    }
  });
});

describe("web Allo font maps", () => {
  it.each(MAPS)("the %s map is empty on web (%s.ts)", (_preset, module) => {
    const web = jest.requireActual<Record<string, unknown>>(path.join(libDir, `${module}.ts`));
    expect(web[module]).toEqual({});
  });
});
