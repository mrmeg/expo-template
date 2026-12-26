#!/usr/bin/env node
/**
 * Draw the gallery's sample pictures: six scenes, written here as SVG.
 *
 * Everything in them is a shape or a gradient in this file, so the repo carries
 * no third-party art. Each scene has light and dark areas with hard edges
 * between them, so text, chips and glass laid over a picture show what the
 * material does. The Media Lab keeps its own test patterns in `assets/media/`
 * (`build-media-fixtures.mjs`), which are for checking fit, crop and orientation.
 *
 * Usage:
 *   bun run showcase:pictures                   draw every scene into assets/showcase/
 *   bun run showcase:pictures --only lake,city  draw some
 *
 * Needs librsvg's `rsvg-convert` (`brew install librsvg`) and `ffmpeg`
 * (`brew install ffmpeg`). The random parts are seeded, so a scene draws the
 * same every time, but the JPEG bytes depend on the encoder's version: that is
 * why this stays out of `bun run gen` and `verify`.
 *
 * `client/showcase/pictures.ts` lists the files with their alt texts.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "assets", "showcase");
/** Every picture takes the best JPEG quality that keeps it within this many bytes. */
const MAX_BYTES = 40_000;
/** ffmpeg's JPEG scale: 2 is the best, 31 the worst. Past 12 the skies show blocks. */
const JPEG_QUALITIES = Array.from({ length: 11 }, (_, i) => i + 2);

// ---------------------------------------------------------------------------
// Drawing helpers
// ---------------------------------------------------------------------------

/** Seeded random numbers from 0 to 1 (mulberry32). */
function random(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const n = (value) => Number(value.toFixed(1));
const between = (next, min, max) => min + next() * (max - min);
const line = (points) => points.map(([x, y], i) => `${i ? "L" : "M"}${n(x)} ${n(y)}`).join("");

/** A ridge: waves of falling size added up. `rough` near 1 is rocky, near 0 a soft hill. */
function ridge({ seed, width, y, height, wave, rough = 0.4, octaves = 5, step = 6 }) {
  const next = random(seed);
  const layers = Array.from({ length: octaves }, (_, i) => ({
    knots: Array.from({ length: Math.ceil(width / (wave / 2 ** i)) + 3 }, next),
    wave: wave / 2 ** i,
    size: rough ** i,
  }));
  const total = layers.reduce((sum, layer) => sum + layer.size, 0);
  const points = [];
  for (let x = 0; x <= width + step; x += step) {
    let value = 0;
    for (const { knots, wave: length, size } of layers) {
      const at = Math.floor(x / length);
      const t = (1 - Math.cos((x / length - at) * Math.PI)) / 2;
      value += (knots[at] * (1 - t) + knots[at + 1] * t) * size;
    }
    points.push([x, y - (value / total) * height]);
  }
  return points;
}

/** Fills from a line of points down to `bottom`. */
const ground = (points, bottom, fill, extra = "") =>
  `<path d="${line(points)}L${n(points.at(-1)[0])} ${bottom}L${n(points[0][0])} ${bottom}Z" fill="${fill}" ${extra}/>`;

const heightAt = (points, x) => points.reduce((best, p) => (Math.abs(p[0] - x) < Math.abs(best[0] - x) ? p : best))[1];

/** A conifer as one outline: tiers that widen towards the ground, each with a ragged edge. */
function pine(next, x, base, height, spread = 0.2) {
  const tiers = Math.max(5, Math.round(height / 26));
  const left = [];
  const right = [];
  for (let i = 1; i <= tiers; i++) {
    const y = base - height + (height * 0.94 * i) / tiers;
    const reach = height * spread * (i / tiers) ** 0.85;
    for (const [side, sign] of [[left, -1], [right, 1]]) {
      const out = reach * between(next, 0.78, 1.12);
      side.push([x + sign * out, y + height * between(next, 0, 0.018)], [x + sign * out * 0.46, y - height * 0.012]);
    }
  }
  const trunk = height * 0.018;
  return `${line([[x, base - height], ...right, [x + trunk, base - height * 0.05], [x + trunk, base + 6], [x - trunk, base + 6], [x - trunk, base - height * 0.05], ...left.reverse()])}Z`;
}

/** Trees standing along a ridge. */
function treeline(seed, points, { width, gap, min, max, spread = 0.2, fill }) {
  const next = random(seed);
  let d = "";
  for (let x = -gap; x < width + gap; x += gap * between(next, 0.5, 1.4)) {
    d += pine(next, x, heightAt(points, x) + 4, between(next, min, max) * (0.7 + 0.3 * Math.sin(x / (gap * 5) + seed)), spread);
  }
  return `<path d="${d}" fill="${fill}"/>`;
}

const gradient = (id, stops, { x2 = 0, y2 = 1 } = {}) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stopList(stops)}</linearGradient>`;
const glow = (id, stops) => `<radialGradient id="${id}">${stopList(stops)}</radialGradient>`;
const stopList = (stops) =>
  stops.map(([at, color, opacity = 1]) => `<stop offset="${at}" stop-color="${color}" stop-opacity="${opacity}"/>`).join("");
const blur = (id, x, y = x) =>
  `<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${x} ${y}"/></filter>`;
const rect = (x, y, w, h, fill, extra = "") =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}" ${extra}/>`;
const circle = (x, y, r, fill, extra = "") => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}" ${extra}/>`;

/** A long, thin cloud: bars with round ends, stacked off centre. */
function cloud(x, y, w, fill, opacity) {
  const bars = [[0, 0, 1], [0.16, -11, 0.56], [0.1, 11, 0.62]];
  return `<g fill="${fill}" opacity="${opacity}">${bars
    .map(([dx, dy, size]) => `<rect x="${n(x + w * dx)}" y="${y + dy}" width="${n(w * size)}" height="12" rx="6"/>`)
    .join("")}</g>`;
}

/** Light on water: short bars that spread out as they come closer. */
function glitter(seed, { x, top, bottom, from, to, gap, fill, opacity = 0.9 }) {
  const next = random(seed);
  let bars = "";
  for (let y = top; y < bottom; ) {
    const t = (y - top) / (bottom - top);
    const w = between(next, 0.45, 1) * (from + (to - from) * t);
    const thick = 2.5 + 4.5 * t;
    bars += `<rect x="${n(x - w / 2 + between(next, -0.22, 0.22) * w)}" y="${n(y)}" width="${n(w)}" height="${n(thick)}" rx="${n(thick / 2)}" opacity="${n(1 - 0.6 * t)}"/>`;
    y += thick + gap * (0.5 + t);
  }
  return `<g fill="${fill}" opacity="${opacity}">${bars}</g>`;
}

// ---------------------------------------------------------------------------
// The scenes
// ---------------------------------------------------------------------------

/** Dusk hills over a lake, with pines on the near shore. */
function lake({ width: W, height: H }) {
  const shore = 396;
  const far = ridge({ seed: 11, width: W, y: shore - 34, height: 150, wave: 420, rough: 0.42 });
  const middle = ridge({ seed: 23, width: W, y: shore - 6, height: 128, wave: 340, rough: 0.36 });
  const near = ridge({ seed: 5, width: W, y: shore + 8, height: 74, wave: 460, rough: 0.34 });
  const hills =
    ground(far, shore, "url(#far)") + ground(middle, shore, "url(#middle)") + ground(near, shore, "url(#near)") +
    treeline(8, near, { width: W, gap: 13, min: 14, max: 34, fill: "#1D4850" });
  // The bank rises at both ends, so the water between them stays bright.
  const bank = [];
  for (let x = 0; x <= W; x += 8) {
    const t = x / W;
    bank.push([x, H - 18 - 150 * Math.max(0, 1 - t / 0.46) ** 1.5 - 168 * Math.max(0, (t - 0.62) / 0.38) ** 1.4 - 5 * Math.sin(x / 31)]);
  }
  const next = random(77);
  const pines = [[846, 210], [902, 330], [964, 470], [1034, 400], [1096, 560], [1164, 450], [1212, 520]]
    .map(([x, size]) => pine(next, x, heightAt(bank, Math.min(x, W)) + 8, size, 0.145))
    .join("");
  let reeds = "";
  for (let i = 0; i < 46; i++) {
    const x = between(next, 6, 420);
    const base = heightAt(bank, x) + 8;
    const tall = between(next, 26, 84) * (1 - x / 760);
    const lean = between(next, -9, 15);
    reeds += `M${n(x)} ${n(base)}Q${n(x + lean * 0.2)} ${n(base - tall * 0.6)} ${n(x + lean)} ${n(base - tall)}`;
  }
  return {
    defs:
      gradient("sky", [[0, "#17394A"], [0.3, "#3F7682"], [0.62, "#E7AE8C"], [1, "#FFE3B8"]]) +
      gradient("water", [[0, "#FFDDAE"], [0.22, "#E3A98C"], [0.6, "#3E7480"], [1, "#143542"]]) +
      gradient("far", [[0, "#A98E8B"], [1, "#E9BF9C"]]) +
      gradient("middle", [[0, "#5B7F83"], [1, "#94A299"]]) +
      gradient("near", [[0, "#1F4C55"], [1, "#2D5F66"]]) +
      glow("halo", [[0, "#FFF6DC", 0.95], [0.35, "#FFE2AE", 0.5], [1, "#FFD39A", 0]]) +
      `<clipPath id="lake">${rect(0, shore, W, H - shore, "#000")}</clipPath>` + blur("soft", 0, 1.5),
    body:
      rect(0, 0, W, shore + 2, "url(#sky)") +
      cloud(120, 118, 330, "#F7CBA6", 0.55) + cloud(690, 84, 300, "#F9D5B2", 0.6) + cloud(300, 208, 250, "#FFE3C0", 0.6) +
      circle(560, 262, 210, "url(#halo)") + circle(560, 262, 52, "#FFF8E6") +
      hills +
      `<g clip-path="url(#lake)">${rect(0, shore, W, H - shore, "url(#water)")}` +
      `<g transform="translate(0 ${shore * 1.62}) scale(1 -0.62)" opacity="0.5" filter="url(#soft)">${hills}</g></g>` +
      glitter(3, { x: 560, top: shore + 10, bottom: H - 8, from: 74, to: 230, gap: 7, fill: "#FFF1CF" }) +
      glitter(9, { x: 250, top: shore + 34, bottom: H - 60, from: 120, to: 210, gap: 22, fill: "#FFE2BC", opacity: 0.55 }) +
      rect(0, shore - 1.5, W, 3, "#FFEBCB", 'opacity="0.75"') +
      `<path d="${reeds}" stroke="#0A2229" stroke-width="3.4" stroke-linecap="round" fill="none"/>` +
      ground(bank, H, "#0A2229") + `<path d="${pines}" fill="#0A2229"/>`,
  };
}

/** A bright bay: a headland with a lighthouse, a sail, surf on a curved beach. */
function coast({ width: W, height: H }) {
  const horizon = 262;
  const islands = ridge({ seed: 41, width: W, y: horizon + 2, height: 62, wave: 300, rough: 0.4 })
    .map(([x, y]) => [x, horizon + 2 - (horizon + 2 - y) * Math.min(1, Math.max(0, (x - 540) / 260)) ** 0.7]);
  // The headland: a grassy top over a pale cliff that steps down into the sea.
  const top = [[0, 128], [70, 118], [150, 124], [236, 140], [318, 150], [392, 172], [430, 196], [452, 232]];
  const cliff = `M0 128L70 118L150 124L236 140L318 150L392 172L430 196L452 232L470 262L488 306L452 318L398 312L352 334L286 330L214 356L132 352L60 384L0 392Z`;
  const facets = "M70 150L104 356L60 384L0 392L0 150ZM214 160L250 344L214 356L170 354L186 166ZM344 172L372 324L352 334L300 330L318 172ZM430 206L452 318L412 313L404 196Z";
  const grass = `${line(top)}L440 236L418 210L380 196L330 184L284 192L236 170L180 178L128 158L74 172L34 156L0 166Z`;
  // One curve for the water's edge; the surf and the wet sand follow it.
  const edge = (dx, dy) => `M${1440 + dx} ${346 + dy}L${1240 + dx} ${356 + dy}C${1010 + dx} ${368 + dy} ${840 + dx} ${430 + dy} ${742 + dx} ${512 + dy}C${670 + dx} ${572 + dy} ${560 + dx} ${628 + dy} ${380 + dx} ${700 + dy}L${180 + dx} ${780 + dy}`;
  const shoreFill = (dx, dy) => `${edge(dx, dy)}L1440 800Z`;
  const next = random(19);
  // Grass on a bank in the near corner.
  const bankAt = (x) => H + 14 - 112 * Math.max(0, (x - 830) / 380) ** 1.25;
  const bank = Array.from({ length: 51 }, (_, i) => [800 + i * 8.4, bankAt(800 + i * 8.4)]);
  let blades = "";
  for (let i = 0; i < 74; i++) {
    const x = between(next, 838, 1216);
    const base = bankAt(x);
    const tall = between(next, 30, 104);
    const lean = between(next, -44, 14);
    blades += `M${n(x)} ${n(base + 16)}Q${n(x + lean * 0.15)} ${n(base - tall * 0.55)} ${n(x + lean)} ${n(base - tall)}`;
  }
  let ripples = "";
  for (let i = 0; i < 46; i++) {
    const y = horizon + 14 + 260 * (i / 46) ** 1.3;
    const x = between(next, 420, 1100) - (y - horizon) * 1.35;
    ripples += rect(x, y, between(next, 30, 90) * (0.5 + i / 46), 2 + i / 24, "#E6FFF8", `rx="2" opacity="${n(between(next, 0.2, 0.6))}"`);
  }
  return {
    defs:
      gradient("sky", [[0, "#6FC3CC"], [0.6, "#BFE6E2"], [1, "#FBF3DF"]]) +
      gradient("sea", [[0, "#0B5C66"], [0.3, "#0F8A88"], [0.62, "#2BBFAE"], [1, "#9BE8D4"]]) +
      gradient("sand", [[0, "#F8E3BC"], [1, "#E9BF8A"]]) +
      gradient("cliff", [[0, "#F2DDBB"], [1, "#B98A66"]]) +
      gradient("isle", [[0, "#6FA6A6"], [1, "#A9CFC8"]]) +
      glow("halo", [[0, "#FFFDF2", 0.95], [0.4, "#FFF6DA", 0.45], [1, "#FFF6DA", 0]]) + blur("soft", 7),
    body:
      rect(0, 0, W, horizon + 4, "url(#sky)") + circle(806, 92, 170, "url(#halo)") + circle(806, 92, 40, "#FFFDF4") +
      cloud(520, 72, 210, "#FFFFFF", 0.75) + cloud(900, 158, 260, "#FFFFFF", 0.7) + cloud(556, 190, 150, "#FFFFFF", 0.6) +
      ground(islands, horizon + 2, "url(#isle)") +
      rect(0, horizon, W, H - horizon, "url(#sea)") + ripples +
      // Sail
      `<path d="M664 306L664 226L618 300Z" fill="#FFFFFF"/><path d="M670 300L670 240L700 298Z" fill="#F4C58E"/><path d="M612 308L708 308L694 322L628 322Z" fill="#123C46"/>` +
      // Headland
      `<path d="M-40 372L60 372L214 344L352 322L488 300L560 312L420 352L250 392L-40 436Z" fill="#0B5C66" opacity="0.45" filter="url(#soft)"/>` +
      `<path d="${cliff}" fill="url(#cliff)"/><path d="${facets}" fill="#8A5E4B" opacity="0.55"/><path d="${grass}" fill="#1F5F50"/>` +
      `<path d="M0 392L60 384L132 352L214 356L286 330L352 334L398 312L452 318L488 306" fill="none" stroke="#F4FFFB" stroke-width="6" stroke-linejoin="round" opacity="0.9"/>` +
      // Lighthouse
      `<path d="M226 142L234 44L262 44L270 146Z" fill="#FFFDF6"/><path d="M231 82L265 82L267.4 110L228.700 110Z" fill="#D9604C"/><path d="M250 44L262 44L270 146L254 145Z" fill="#7A97A0" opacity="0.35"/>` +
      rect(236, 24, 24, 20, "#FFE7A8") + `<path d="M230 25L248 8L266 25Z" fill="#D9604C"/>` + rect(228, 42, 40, 5, "#123C46") +
      // Beach
      `<path d="${shoreFill(-86, -34)}" fill="#B9F1E0" opacity="0.7"/><path d="${edge(-92, -36)}" fill="none" stroke="#FFFFFF" stroke-width="7" stroke-linecap="round"/>` +
      `<path d="${shoreFill(-30, -10)}" fill="#D3A777"/><path d="${edge(-38, -14)}" fill="none" stroke="#FFFFFF" stroke-width="13"/>` +
      `<path d="${shoreFill(18, 10)}" fill="url(#sand)"/>` +
      // Parasol and towel
      `<ellipse cx="962" cy="560" rx="84" ry="13" fill="#A8744C" opacity="0.45"/><path d="M930 470L914 562" stroke="#FFFDF6" stroke-width="6"/>` +
      `<path d="M842 478A92 78 9 0 1 1024 506Z" fill="#D9604C"/><path d="M938 414Q902 440 904 487.500L964 496.800Q972 448 938 414Z" fill="#FFF4DF"/>` +
      ground(bank, H, "#123F3A") + `<path d="${blades}" stroke="#123F3A" stroke-width="4" stroke-linecap="round" fill="none"/>`,
  };
}

/** A river city at night, windows lit, with a bridge. */
function city({ width: W, height: H }) {
  const water = 500;
  const next = random(64);
  /** A row of buildings; windows are drawn on a grid and some are lit. */
  const row = ({ from, to, min, max, wide, fill, lit, colors, base = water }) => {
    let shapes = "";
    let windows = "";
    for (let x = from; x < to; ) {
      const w = between(next, wide[0], wide[1]);
      const middle = 1 - Math.abs((x + w / 2 - W * 0.56) / (W * 0.62));
      const h = between(next, min, max) * (0.52 + 0.62 * Math.max(0, middle));
      const y = base - h;
      shapes += rect(x, y, w + 0.6, h, fill);
      const kind = next();
      if (kind < 0.22) shapes += `<path d="M${n(x)} ${n(y + 0.5)}L${n(x + w)} ${n(y - w * 0.42)}L${n(x + w)} ${n(y + 0.5)}Z" fill="${fill}"/>`;
      else if (kind < 0.42) shapes += rect(x + w * 0.2, y - 16, w * 0.6, 17, fill) + rect(x + w * 0.48, y - 62, 3, 50, fill);
      else if (kind < 0.62) shapes += rect(x + w * 0.14, y - 12, w * 0.4, 13, fill);
      if (lit) {
        for (let wy = y + 14; wy < base - 16; wy += 15) {
          for (let wx = x + 9; wx < x + w - 11; wx += 13) {
            if (next() < lit) windows += rect(wx, wy, 6, 8, colors[Math.floor(next() * colors.length)], `opacity="${n(between(next, 0.6, 1))}"`);
          }
        }
      }
      x += w + (next() < 0.25 ? between(next, 4, 16) : 0);
    }
    return shapes + windows;
  };
  const warm = ["#FFD88A", "#FFC46B", "#FFE9BC", "#FFD88A", "#8BE8DA"];
  const back = row({ from: -20, to: W, min: 170, max: 300, wide: [52, 104], fill: "#8A6088" });
  const middle = row({ from: -40, to: W, min: 140, max: 330, wide: [58, 110], fill: "#262E58", lit: 0.24, colors: warm });
  const front = row({ from: 330, to: W, min: 80, max: 190, wide: [66, 124], fill: "#0E1630", lit: 0.42, colors: warm });
  const skyline = back + middle + front;

  let stars = "";
  for (let i = 0; i < 70; i++) stars += circle(between(next, 0, W), between(next, 6, 210), between(next, 0.9, 2.2), "#FFFFFF", `opacity="${n(between(next, 0.3, 0.9))}"`);

  // The bridge: a deck, two towers, cables hung between them.
  const deck = 470;
  let bridge = rect(-10, deck, 400, 11, "#070C1C");
  for (const x of [84, 318]) bridge += rect(x - 8, deck - 146, 7, 200, "#070C1C") + rect(x + 7, deck - 146, 7, 200, "#070C1C") + rect(x - 8, deck - 118, 22, 7, "#070C1C") + rect(x - 8, deck - 60, 22, 7, "#070C1C");
  const sag = (x) => (x < 84 ? deck - 142 + (84 - x) * 1.15 : x < 318 ? deck - 22 - 120 * ((x - 201) / 117) ** 2 : deck - 142 + (x - 318) * 1.9);
  const cable = [];
  for (let x = -10; x <= 390; x += 10) cable.push([x, Math.min(deck, sag(x))]);
  bridge += `<path d="${line(cable)}" fill="none" stroke="#070C1C" stroke-width="4"/>`;
  bridge += `<path d="${cable.filter((_, i) => i % 2 === 0).map(([x, y]) => `M${x} ${n(y)}L${x} ${deck}`).join("")}" stroke="#070C1C" stroke-width="1.6"/>`;
  let lamps = "";
  for (let x = 10; x < 390; x += 38) lamps += circle(x, deck - 5, 9, "#FFD88A", 'opacity="0.28"') + circle(x, deck - 5, 3.2, "#FFF0CC");

  let streaks = "";
  for (let i = 0; i < 54; i++) {
    const x = between(next, 0, W);
    const y = water + between(next, 6, 130);
    streaks += rect(x, y, between(next, 18, 74), between(next, 2, 4), warm[Math.floor(next() * warm.length)], `rx="2" opacity="${n(between(next, 0.2, 0.75))}"`);
  }
  const reflected = skyline + bridge + lamps;
  return {
    defs:
      gradient("sky", [[0, "#0D1630"], [0.24, "#2B3768"], [0.46, "#75568A"], [0.66, "#DB8A88"], [0.84, "#FFC596"]]) +
      gradient("river", [[0, "#C9776F"], [0.2, "#4C3E69"], [0.6, "#151D3D"], [1, "#080D1E"]]) +
      glow("halo", [[0, "#FFF6E0", 0.55], [0.4, "#FFE8C8", 0.18], [1, "#FFE8C8", 0]]) +
      `<clipPath id="river">${rect(0, water, W, H - water, "#000")}</clipPath>` + blur("soft", 3, 7),
    body:
      rect(0, 0, W, water, "url(#sky)") + stars +
      circle(262, 142, 150, "url(#halo)") + circle(262, 142, 50, "#FFF6E3") + circle(246, 130, 9, "#EBD9BE", 'opacity="0.7"') + circle(278, 156, 13, "#EBD9BE", 'opacity="0.6"') + circle(272, 122, 5, "#EBD9BE", 'opacity="0.6"') +
      cloud(330, 206, 220, "#E7A9A6", 0.5) + cloud(20, 252, 210, "#F3B8A0", 0.5) +
      skyline +
      `<g clip-path="url(#river)">${rect(0, water, W, H - water, "url(#river)")}` +
      `<g transform="translate(0 ${water * 1.6}) scale(1 -0.6)" opacity="0.62" filter="url(#soft)">${reflected}</g></g>` +
      streaks + bridge + lamps + rect(330, water - 5, W, 7, "#070C1C"),
  };
}

/** Pines in mist, one row behind another. */
function forest({ width: W, height: H }) {
  const rows = [
    { y: 560, tall: [110, 190], gap: 30, fill: "#B4CEC6", hill: 150 },
    { y: 690, tall: [150, 260], gap: 40, fill: "#8AB1A8", hill: 150 },
    { y: 830, tall: [200, 340], gap: 54, fill: "#5A8E86", hill: 140 },
    { y: 985, tall: [300, 460], gap: 66, fill: "#2C665F", hill: 120 },
    { y: 1150, tall: [360, 560], gap: 92, fill: "#134640", hill: 90 },
  ];
  const mountains = ridge({ seed: 90, width: W, y: 520, height: 210, wave: 380, rough: 0.46 });
  const layers = rows.map((row, i) => {
    const points = ridge({ seed: 101 + i * 7, width: W, y: row.y, height: row.hill, wave: 420, rough: 0.3 });
    const mist = i < rows.length - 1 ? rect(0, row.y - 170, W, 260, `url(#mist${i})`) : "";
    return treeline(31 + i, points, { width: W, gap: row.gap, min: row.tall[0], max: row.tall[1], spread: 0.17, fill: row.fill }) + ground(points, H, row.fill) + mist;
  });
  // The nearest trees frame the picture from its sides.
  const next = random(12);
  const near = ridge({ seed: 140, width: W, y: 1236, height: 60, wave: 420, rough: 0.3 });
  const frame = [[-6, 640], [92, 470], [196, 330], [520, 300], [610, 520], [716, 860]]
    .map(([x, size]) => pine(next, x, heightAt(near, x) + 12, size, 0.165))
    .join("");
  const birds = [[430, 262, 1], [476, 236, 0.8], [508, 274, 0.7], [392, 226, 0.6]]
    .map(([x, y, s]) => `M${x - 20 * s} ${y - 7 * s}Q${x - 8 * s} ${y - 12 * s} ${x} ${y}Q${x + 8 * s} ${y - 12 * s} ${x + 20 * s} ${y - 7 * s}`)
    .join("");
  return {
    defs:
      gradient("sky", [[0, "#8FC0BE"], [0.28, "#D3E6DC"], [0.5, "#FBF1DC"]]) +
      rows.slice(0, -1).map((_, i) => gradient(`mist${i}`, [[0, "#F3F5EA", 0], [0.62, "#F3F5EA", [0.62, 0.55, 0.42, 0.24][i]], [1, "#F3F5EA", 0]])).join("") +
      glow("halo", [[0, "#FFFDF0", 1], [0.4, "#FFF6DD", 0.55], [1, "#FFF6DD", 0]]),
    body:
      rect(0, 0, W, H, "url(#sky)") + circle(236, 296, 230, "url(#halo)") + circle(236, 296, 56, "#FFFEF6") +
      ground(mountains, 700, "#C9DDD5") +
      `<path d="${birds}" fill="none" stroke="#2C665F" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>` +
      layers.join("") + ground(near, H, "#08262A") + `<path d="${frame}" fill="#08262A"/>`,
  };
}

/** Dunes at noon: a lit side and a shaded side for each, meeting at the crest. */
function dunes({ width: W, height: H }) {
  const back = ridge({ seed: 52, width: W, y: 452, height: 96, wave: 360, rough: 0.2, octaves: 3 });
  const lit = "M-10 486C120 452 214 402 330 356C392 332 440 330 486 352C600 406 760 470 910 486L910 910L-10 910Z";
  const shade = "M330 356C392 332 440 330 486 352C600 406 760 470 910 486L910 760C760 690 640 640 560 580C500 536 420 540 380 500C340 460 392 400 330 356Z";
  const front = "M-10 690C120 640 250 612 372 620C520 630 640 700 910 634L910 910L-10 910Z";
  const frontShade = "M372 620C520 630 640 700 910 634L910 910L300 910C360 850 470 806 452 740C440 692 330 670 372 620Z";
  let ripples = "";
  for (let i = 0; i < 9; i++) {
    const y = 716 + i * 21;
    ripples += `M${-10} ${y + 8}C${70} ${y - 12} ${160} ${y - 20} ${n(330 - i * 7)} ${y - 26 + i * 3}`;
  }
  return {
    defs:
      gradient("sky", [[0, "#3FA9B5"], [0.6, "#A9DDD8"], [1, "#FBF0D9"]]) +
      gradient("back", [[0, "#F0C794"], [1, "#E3A871"]]) +
      gradient("lit", [[0, "#FFE0AC"], [1, "#EFB278"]]) +
      gradient("shade", [[0, "#B8674A"], [1, "#8A443B"]]) +
      gradient("front", [[0, "#FFD598"], [1, "#E69A62"]]) +
      gradient("ripple", [[0, "#B9683F", 0.65], [1, "#B9683F", 0]], { x2: 1, y2: 0 }) +
      gradient("frontShade", [[0, "#7E3B38"], [1, "#3C1F2B"]]) +
      glow("halo", [[0, "#FFFDF0", 0.95], [0.4, "#FFF6DD", 0.4], [1, "#FFF6DD", 0]]),
    body:
      rect(0, 0, W, 520, "url(#sky)") + circle(640, 168, 190, "url(#halo)") + circle(640, 168, 50, "#FFFEF6") +
      cloud(90, 150, 250, "#FFFFFF", 0.6) + cloud(700, 282, 170, "#FFFFFF", 0.5) +
      ground(back, 560, "url(#back)") + `<path d="${lit}" fill="url(#lit)"/><path d="${shade}" fill="url(#shade)"/>` +
      `<path d="${front}" fill="url(#front)"/><path d="${frontShade}" fill="url(#frontShade)"/>` +
      `<path d="${ripples}" fill="none" stroke="url(#ripple)" stroke-width="4" stroke-linecap="round"/>`,
  };
}

/** A snowy peak before sunrise, with a lit tent on the near slope. */
function peaks({ width: W, height: H }) {
  const next = random(7);
  let stars = "";
  for (let i = 0; i < 90; i++) stars += circle(between(next, 0, W), between(next, 10, 520) * between(next, 0.4, 1), between(next, 1, 3), "#FFFFFF", `opacity="${n(between(next, 0.35, 1))}"`);
  const behind = ridge({ seed: 71, width: W, y: 800, height: 250, wave: 260, rough: 0.5 });
  const mountain = "M-20 940L70 806L128 770L196 640L246 598L300 470L342 432L372 372L398 410L432 440L470 536L520 580L566 668L628 716L676 800L760 880L760 1100L-20 1100Z";
  const lit = "M372 372L398 410L432 440L470 536L520 580L566 668L628 716L676 800L760 880L760 1100L470 1100L500 940L440 850L468 740L410 660L430 560L384 480Z";
  const snow = "M372 372L342 432L300 470L246 598L272 584L292 616L316 566L344 604L362 540L384 590L404 548L430 610L452 566L480 622L500 590L520 580L470 536L432 440L398 410Z";
  const snowLit = "M372 372L398 410L432 440L470 536L520 580L500 590L480 622L452 566L430 610L404 548L418 510L384 480Z";
  const hill = ridge({ seed: 33, width: W, y: 1010, height: 110, wave: 420, rough: 0.3 });
  const near = [];
  for (let x = 0; x <= W; x += 8) near.push([x, 1130 - 46 * Math.sin((x / W) * 2.4 + 0.5) + 6 * Math.sin(x / 46)]);
  const treesNear = [[46, 330], [118, 250], [640, 380], [704, 300], [566, 210]].map(([x, size]) => pine(next, x, heightAt(near, x) + 10, size, 0.17)).join("");
  return {
    defs:
      gradient("sky", [[0, "#0E1C3A"], [0.3, "#2B4A73"], [0.5, "#8C7BA0"], [0.64, "#F3A894"], [0.74, "#FFD9AE"]]) +
      gradient("behind", [[0, "#7D7197"], [1, "#D79C97"]]) +
      gradient("rock", [[0, "#3C4870"], [1, "#59608A"]]) +
      gradient("rockLit", [[0, "#C98083"], [1, "#8E6C8B"]]) +
      gradient("mist", [[0, "#FFD9C0", 0], [1, "#FFD9C0", 0.7]]) +
      gradient("hill", [[0, "#1E3F56"], [1, "#2A5A68"]]) +
      gradient("tent", [[0, "#FFE9A8"], [1, "#FF9F5A"]]) +
      glow("halo", [[0, "#FFD27A", 0.75], [0.5, "#FFB45E", 0.25], [1, "#FFB45E", 0]]),
    body:
      rect(0, 0, W, H, "url(#sky)") + stars + ground(behind, 1100, "url(#behind)") +
      `<path d="${mountain}" fill="url(#rock)"/><path d="${lit}" fill="url(#rockLit)"/><path d="${snow}" fill="#A9B8DA"/><path d="${snowLit}" fill="#FFF0E2"/>` +
      rect(0, 760, W, 270, "url(#mist)") +
      treeline(44, hill, { width: W, gap: 24, min: 50, max: 120, spread: 0.17, fill: "#1E3F56" }) + ground(hill, H, "url(#hill)") +
      circle(352, 1092, 170, "url(#halo)") + ground(near, H, "#081C28") + `<path d="${treesNear}" fill="#081C28"/>` +
      `<path d="M262 1104L346 1008L438 1104Z" fill="url(#tent)"/><path d="M346 1008L438 1104L470 1090L372 1004Z" fill="#C8643F"/><path d="M346 1030L322 1104L372 1104Z" fill="#7A3524"/>`,
  };
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

/** Drawn at 1200x675, saved at 1088x612: a phone's column at 3x, exactly 16:9. */
const LANDSCAPE = { width: 1200, height: 675, saveWidth: 1088, saveHeight: 612 };
const PORTRAIT = { width: 720, height: 1280 };
const SQUARE = { width: 900, height: 900 };

/** Landscape and portrait have the shape of the Media Lab's clips, so a scene can be a clip's poster. */
const SCENES = {
  lake: { ...LANDSCAPE, draw: lake },
  coast: { ...LANDSCAPE, draw: coast },
  city: { ...LANDSCAPE, draw: city },
  forest: { ...PORTRAIT, draw: forest },
  peaks: { ...PORTRAIT, draw: peaks },
  dunes: { ...SQUARE, draw: dunes },
};

const args = process.argv.slice(2);
const only = args[0] === "--only" ? (args[1] ?? "").split(",").filter(Boolean) : Object.keys(SCENES);
const unknown = only.filter((name) => !SCENES[name]);
if ((args.length > 0 && args[0] !== "--only") || only.length === 0 || unknown.length > 0) {
  console.error(`Usage: bun run showcase:pictures [--only ${Object.keys(SCENES).join(",")}]`);
  process.exit(1);
}

function run(command, commandArgs, formula) {
  try {
    execFileSync(command, commandArgs, { stdio: ["ignore", "ignore", "inherit"] });
  } catch (error) {
    if (error.code === "ENOENT") throw new Error(`${command} not found. Install it with: brew install ${formula}`);
    throw error;
  }
}

const work = mkdtempSync(join(tmpdir(), "showcase-pictures-"));
try {
  mkdirSync(OUT, { recursive: true });
  for (const name of only) {
    const { width, height, saveWidth = width, saveHeight = height, draw } = SCENES[name];
    const { defs, body } = draw({ width, height });
    const svg = join(work, `${name}.svg`);
    const png = join(work, `${name}.png`);
    const jpg = join(OUT, `${name}.jpg`);
    writeFileSync(svg, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><defs>${defs}</defs>${body}</svg>`);
    run("rsvg-convert", ["-w", String(saveWidth), "-h", String(saveHeight), "-o", png, svg], "librsvg");
    const quality = JPEG_QUALITIES.find((q) => {
      run("ffmpeg", ["-v", "error", "-y", "-i", png, "-q:v", String(q), "-pix_fmt", "yuvj420p", "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:v", "+bitexact", jpg], "ffmpeg");
      return statSync(jpg).size <= MAX_BYTES;
    });
    if (!quality) throw new Error(`${name} is over ${MAX_BYTES} bytes at the lowest quality allowed. Draw it with less detail.`);
    console.log(`drew assets/showcase/${name}.jpg (${saveWidth}x${saveHeight}, quality ${quality}, ${Math.round(statSync(jpg).size / 1000)} kB)`);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
