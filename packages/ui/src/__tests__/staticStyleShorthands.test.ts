/**
 * No static style in the kit sets a shorthand together with one of its
 * longhands (`padding` with `paddingBottom`, `borderWidth` with
 * `borderBottomWidth`, `flex` with `flexShrink`, ...).
 *
 * On native the longhand wins, and in one react-native-web sheet it does too:
 * the shorthand's rule is written in an earlier group. A server-rendered page
 * has two sheets, though. The server's flush carries every rule the server had
 * registered when it rendered, with its selectors doubled so they outrank the
 * client sheet, and react-native-web shares one atomic class per declaration
 * across every component. So a flush can hold `padding: 16px` (some other
 * component registered it) and not yet `padding-bottom: 4px` (this component's
 * module had not loaded on the server). The client then adds the longhand to
 * its own sheet at single-class specificity, the doubled shorthand beats it,
 * and the element is padded by the shorthand until the server has rendered a
 * page that loads the module. `CardHeader` did this (#257).
 *
 * The suite loads every kit module with `StyleSheet.create` recorded, once per
 * platform, so module-scope styles and both themes of every
 * `createThemedStyles` are read. It cannot see a pair split across two style
 * objects merged on one element, or a style built during render. `CardHeader`
 * keeps one such split pair on iOS and Android on purpose (`headerAll` under
 * `headerBottom`): native resolves the two by property, so nothing races
 * there, and its style stays what it was before the web fix.
 */
import fs from "fs";
import path from "path";

// `expo-audio` has no native module under Jest, and `AudioPlayer` loads it at
// import. The repo's stand-in lets that file's styles be read too.
jest.mock("expo-audio", () => require("@/test/mocks/expoAudio"));

type StyleObject = Record<string, unknown>;
type Recorded = { file: string; name: string; style: StyleObject };

const SRC = path.resolve(__dirname, "..");

const EDGES = ["Top", "Right", "Bottom", "Left"] as const;

/**
 * What each style property writes on web, as declaration names. A property
 * not listed writes only itself.
 *
 * A `start` or `end` form resolves to left or right by direction, so it
 * overlaps both physical sides but not its opposite: `start` with `left` is a
 * pair, `start` with `end` is not. Each side therefore also writes one shared
 * name per side it can land on.
 */
const WRITES: Record<string, string[]> = {};

/** The four names for one box's left, right, start and end. */
function inlineSides(name: (side: string) => string) {
  const [left, right, start, end] = ["Left", "Right", "Start", "End"].map(name);
  return {
    left: [left, `${left}|${start}`, `${left}|${end}`],
    right: [right, `${right}|${start}`, `${right}|${end}`],
    start: [start, `${left}|${start}`, `${right}|${start}`],
    end: [end, `${left}|${end}`, `${right}|${end}`],
  };
}

function box(family: string, part: string, names: { horizontal: string[]; vertical: string[]; start: string[]; end: string[]; blockStart: string[]; blockEnd: string[] }) {
  const side = (edge: string) => `${family}${edge}${part}`;
  const inline = inlineSides(side);
  const [top, bottom] = [side("Top"), side("Bottom")];
  const all = [...inline.left, ...inline.right, ...inline.start, ...inline.end];
  WRITES[`${family}${part}`] = [top, bottom, ...all];
  WRITES[side("Left")] = inline.left;
  WRITES[side("Right")] = inline.right;
  for (const name of names.horizontal) WRITES[name] = all;
  for (const name of names.vertical) WRITES[name] = [top, bottom];
  for (const name of names.start) WRITES[name] = inline.start;
  for (const name of names.end) WRITES[name] = inline.end;
  for (const name of names.blockStart) WRITES[name] = [top];
  for (const name of names.blockEnd) WRITES[name] = [bottom];
}

for (const family of ["padding", "margin"]) {
  box(family, "", {
    horizontal: [`${family}Horizontal`, `${family}Inline`],
    vertical: [`${family}Vertical`, `${family}Block`],
    start: [`${family}Start`, `${family}InlineStart`],
    end: [`${family}End`, `${family}InlineEnd`],
    blockStart: [`${family}BlockStart`],
    blockEnd: [`${family}BlockEnd`],
  });
}

for (const part of ["Width", "Color", "Style"]) {
  box("border", part, {
    horizontal: [`borderInline${part}`],
    vertical: [`borderBlock${part}`],
    start: [`borderStart${part}`, `borderInlineStart${part}`],
    end: [`borderEnd${part}`, `borderInlineEnd${part}`],
    blockStart: [`borderBlockStart${part}`],
    blockEnd: [`borderBlockEnd${part}`],
  });
}
// Web-only shorthands a kit style could pass through.
WRITES.border = [...WRITES.borderWidth, ...WRITES.borderColor, ...WRITES.borderStyle];
for (const edge of EDGES) {
  WRITES[`border${edge}`] = ["Width", "Color", "Style"].flatMap((part) => WRITES[`border${edge}${part}`]);
}

{
  const inline = inlineSides((side) => side.toLowerCase());
  const all = [...inline.left, ...inline.right, ...inline.start, ...inline.end];
  WRITES.inset = ["top", "bottom", ...all];
  WRITES.left = inline.left;
  WRITES.right = inline.right;
  WRITES.insetInline = all;
  WRITES.insetBlock = ["top", "bottom"];
  WRITES.insetBlockStart = ["top"];
  WRITES.insetBlockEnd = ["bottom"];
  for (const name of ["start", "insetInlineStart"]) WRITES[name] = inline.start;
  for (const name of ["end", "insetInlineEnd"]) WRITES[name] = inline.end;
}

WRITES.borderRadius = [];
for (const [block, logical] of [["Top", "Start"], ["Bottom", "End"]] as const) {
  const corner = inlineSides((side) => `border${block}${side}Radius`);
  WRITES[`border${block}LeftRadius`] = corner.left;
  WRITES[`border${block}RightRadius`] = corner.right;
  for (const name of [`border${block}StartRadius`, `border${logical}StartRadius`]) WRITES[name] = corner.start;
  for (const name of [`border${block}EndRadius`, `border${logical}EndRadius`]) WRITES[name] = corner.end;
  WRITES.borderRadius.push(...corner.left, ...corner.right, ...corner.start, ...corner.end);
}

WRITES.flex = ["flexGrow", "flexShrink", "flexBasis"];
WRITES.flexFlow = ["flexDirection", "flexWrap"];
WRITES.gap = ["rowGap", "columnGap"];
WRITES.overflow = ["overflowX", "overflowY"];
WRITES.overscrollBehavior = ["overscrollBehaviorX", "overscrollBehaviorY"];
WRITES.outline = ["outlineWidth", "outlineStyle", "outlineColor"];
WRITES.textDecoration = ["textDecorationLine", "textDecorationStyle", "textDecorationColor"];
WRITES.transition = ["transitionProperty", "transitionDuration", "transitionTimingFunction", "transitionDelay"];
WRITES.animation = [
  "animationName",
  "animationKeyframes",
  "animationDuration",
  "animationTimingFunction",
  "animationDelay",
  "animationIterationCount",
  "animationDirection",
  "animationFillMode",
  "animationPlayState",
];
WRITES.background = ["backgroundColor", "backgroundImage", "backgroundPosition", "backgroundSize", "backgroundRepeat"];

const writes = (property: string) => WRITES[property] ?? [property];

/** Pairs of properties in one style that write the same declaration. */
function overlappingPairs(style: StyleObject): string[] {
  const set = Object.keys(style).filter((property) => style[property] != null);
  const pairs: string[] = [];
  for (let a = 0; a < set.length; a += 1) {
    for (let b = a + 1; b < set.length; b += 1) {
      const first = writes(set[a]);
      if (writes(set[b]).some((declaration) => first.includes(declaration))) {
        pairs.push(`${set[a]} + ${set[b]}`);
      }
    }
  }
  return pairs;
}

function sources(dir: string, acc: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "__tests__" || entry.name === "fonts" || entry.name === "icons") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) sources(full, acc);
    else if (/\.tsx?$/.test(entry.name) && !entry.name.endsWith(".d.ts")) acc.push(full);
  }
  return acc;
}

/** The kit source file a `StyleSheet.create` call was made from. */
function callerOf(stack: string | undefined): string {
  for (const line of (stack ?? "").split("\n")) {
    const match = line.match(/\(?([^\s()]+\.tsx?):\d+:\d+\)?$/);
    if (!match) continue;
    const file = match[1];
    if (file.startsWith(SRC) && !file.includes("__tests__")) return path.relative(SRC, file);
  }
  return "unknown";
}

type Os = "ios" | "android" | "web";

/** `Platform.select` as React Native (and react-native-web) resolve it for `os`. */
function selectFor(os: Os) {
  return <T>(spec: Partial<Record<Os | "native" | "default", T>>): T | undefined => {
    if (os in spec) return spec[os];
    if (os !== "web" && "native" in spec) return spec.native;
    return spec.default;
  };
}

/**
 * Load every kit module as `os`, recording each object given to
 * `StyleSheet.create`. A file's platform variants are each loaded by name, so
 * `X.android.tsx` and `X.tsx` are both read whatever Jest would resolve `./X`
 * to. A module that cannot load under Jest is returned in `skipped`.
 *
 * Both ways a module asks for its platform are switched: `Platform.OS`, and
 * `Platform.select`, which is its own function and under Jest goes on
 * answering for iOS whatever `OS` says. `platform` is what the kit's modules
 * were told, read back after they loaded.
 */
function recordStaticStyles(os: Os): {
  recorded: Recorded[];
  skipped: string[];
  platform: { os: string; selected: unknown };
} {
  const recorded: Recorded[] = [];
  const skipped: string[] = [];
  let platform = { os: "", selected: undefined as unknown };
  jest.isolateModules(() => {
    const reactNative = require("react-native") as typeof import("react-native");
    reactNative.Platform.OS = os;
    (reactNative.Platform as { select: unknown }).select = selectFor(os);
    const create = reactNative.StyleSheet.create;
    // `create` is typed read-only; the recorder replaces it for this registry only.
    (reactNative.StyleSheet as { create: typeof create }).create = ((styles: Record<string, StyleObject>) => {
      const file = callerOf(new Error().stack);
      for (const [name, style] of Object.entries(styles)) {
        if (style && typeof style === "object") recorded.push({ file, name, style });
      }
      return create(styles as never);
    }) as typeof create;
    for (const file of sources(SRC)) {
      try {
        require(file);
      } catch (error) {
        skipped.push(`${path.relative(SRC, file)}: ${String(error).split("\n")[0]}`);
      }
    }
    platform = {
      os: reactNative.Platform.OS,
      selected: reactNative.Platform.select({ ios: "ios", android: "android", web: "web" }),
    };
  });
  return { recorded, skipped, platform };
}

describe("overlappingPairs", () => {
  it("finds a shorthand with one of its longhands, on either side of the object", () => {
    expect(overlappingPairs({ padding: 16, paddingBottom: 4 })).toEqual(["padding + paddingBottom"]);
    expect(overlappingPairs({ borderBottomWidth: 1, borderWidth: 0 })).toEqual(["borderBottomWidth + borderWidth"]);
    expect(overlappingPairs({ paddingHorizontal: 8, paddingStart: 4 })).toEqual(["paddingHorizontal + paddingStart"]);
    expect(overlappingPairs({ flex: 1, flexShrink: 0 })).toEqual(["flex + flexShrink"]);
    expect(overlappingPairs({ borderRadius: 8, borderTopLeftRadius: 0 })).toEqual(["borderRadius + borderTopLeftRadius"]);
    expect(overlappingPairs({ inset: 0, top: 4 })).toEqual(["inset + top"]);
    expect(overlappingPairs({ left: 0, start: 4 })).toEqual(["left + start"]);
    expect(overlappingPairs({ borderTopStartRadius: 4, borderTopLeftRadius: 0 })).toEqual([
      "borderTopStartRadius + borderTopLeftRadius",
    ]);
  });

  it("passes longhands that write different declarations, and an unset one", () => {
    expect(overlappingPairs({ paddingTop: 16, paddingHorizontal: 16, paddingBottom: 4 })).toEqual([]);
    expect(overlappingPairs({ paddingVertical: 8, paddingHorizontal: 16 })).toEqual([]);
    expect(overlappingPairs({ borderWidth: 1, borderColor: "#000", borderRadius: 8 })).toEqual([]);
    expect(overlappingPairs({ padding: 16, paddingBottom: undefined })).toEqual([]);
    expect(overlappingPairs({ flexGrow: 1, flexShrink: 0, flexBasis: 0 })).toEqual([]);
    expect(overlappingPairs({ start: 0, end: 0, top: 0 })).toEqual([]);
    expect(overlappingPairs({ left: 0, right: 0, paddingStart: 4, paddingEnd: 8 })).toEqual([]);
    expect(overlappingPairs({ borderTopLeftRadius: 4, borderTopRightRadius: 4, borderBottomStartRadius: 2 })).toEqual([]);
  });
});

describe("selectFor", () => {
  it("picks the platform's own branch, then native (off the web), then default", () => {
    expect(selectFor("web")({ ios: 1, android: 2, web: 3 })).toBe(3);
    expect(selectFor("android")({ ios: 1, android: 2, web: 3 })).toBe(2);
    expect(selectFor("android")({ native: 1, default: 2 })).toBe(1);
    expect(selectFor("web")({ native: 1, default: 2 })).toBe(2);
    expect(selectFor("ios")({ web: 1 })).toBeUndefined();
  });
});

describe.each(["ios", "android", "web"] as const)("static styles (%s)", (os) => {
  const { recorded, skipped, platform } = recordStaticStyles(os);

  it("loads the kit as this platform, by Platform.OS and by Platform.select", () => {
    // A style chosen by `Platform.select` is read for this pass only if
    // `select` answers for it; assigning `Platform.OS` alone leaves it on iOS.
    expect(platform).toEqual({ os, selected: os });
  });

  it("reads the kit's styles", () => {
    // Card's own header is the case this suite exists for.
    expect(recorded.some(({ file, name }) => file === "components/Card.tsx" && name === "header")).toBe(true);
    expect(recorded.length).toBeGreaterThan(100);
    expect(skipped).toEqual([]);
  });

  it("no style sets a shorthand and one of its longhands", () => {
    const offenders = recorded.flatMap(({ file, name, style }) =>
      overlappingPairs(style).map((pair) => `${file} ${name}: ${pair}`),
    );
    expect([...new Set(offenders)].sort()).toEqual([]);
  });
});
