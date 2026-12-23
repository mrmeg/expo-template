/**
 * `tokens.json` of the Claude design system, checked against the code.
 *
 * The file is written by hand: every token carries a `usage` note, and the
 * semantic colors alias palette entries, neither of which the code can supply.
 * What the code can do is say where the file has fallen behind it. `checkTokens`
 * compares every color the file gives with the colors the built bundle carries,
 * and `stampTokens` rewrites the provenance in `meta`, the one part of the file
 * that is fully determined by the build.
 */

const ALIAS = /^\{(.+)\}$/;
const normalize = (value) => String(value).toLowerCase().replace(/\s+/g, "");

/** `c-card-foreground` is the theme color `cardForeground`. */
const colorKey = (tokenName) => tokenName.slice(2).replace(/-(\w)/g, (_, letter) => letter.toUpperCase());
const tokenName = (key) => `c-${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;

/**
 * Compare the color tokens with the bundle's namespace (`loadBundle`).
 *
 * Semantic tokens (`c-*`) are resolved through their aliases in each of the
 * file's themes and compared with `rawThemeColors`, with
 * `contrastColorOverrides` on top for an `*-accessible` theme. A palette token
 * is compared with `palette`. A token that is neither (the glass edges) is
 * listed as unchecked.
 *
 * Returns `{ checked, problems, unchecked }`; `problems` are sentences.
 */
export function checkTokens(tokens, ui) {
  const list = tokens.color.tokens;
  const themes = tokens.color.themes.map((theme) => theme.id);
  const byName = new Map(list.map((token) => [token.name, token]));
  const problems = [];
  const unchecked = [];
  let checked = 0;

  if (byName.size !== list.length) {
    const seen = new Set();
    for (const { name } of list) {
      if (seen.has(name)) problems.push(`${name} is listed twice`);
      seen.add(name);
    }
  }

  /** A token's literal value in a theme; a theme the token does not name takes the first theme's. */
  const resolve = (name, theme, trail = []) => {
    const token = byName.get(name);
    if (!token) throw new Error(`${trail.at(-1)} aliases {${name}}, which is not a token`);
    if (trail.includes(name)) throw new Error(`${name} aliases itself`);
    const value = typeof token.value === "object" ? (token.value[theme] ?? token.value[themes[0]]) : token.value;
    const alias = ALIAS.exec(value);
    return alias ? resolve(alias[1], theme, [...trail, name]) : value;
  };

  const expected = (theme) => {
    const scheme = theme.startsWith("dark") ? "dark" : "light";
    return {
      ...ui.rawThemeColors[scheme],
      ...(theme.endsWith("accessible") ? ui.contrastColorOverrides[scheme] : {}),
    };
  };

  for (const { name } of list) {
    try {
      if (name.startsWith("c-")) {
        const key = colorKey(name);
        if (!(key in ui.rawThemeColors.light)) {
          problems.push(`${name} is not a theme color in the bundle any more`);
          continue;
        }
        for (const theme of themes) {
          checked += 1;
          const [has, wants] = [resolve(name, theme), expected(theme)[key]];
          if (normalize(has) !== normalize(wants)) problems.push(`${name} in ${theme} is ${has}; the bundle has ${wants}`);
        }
      } else if (name in ui.palette) {
        checked += 1;
        const [has, wants] = [resolve(name, themes[0]), ui.palette[name]];
        if (normalize(has) !== normalize(wants)) problems.push(`${name} is ${has}; the bundle's palette has ${wants}`);
      } else {
        for (const theme of themes) resolve(name, theme);
        unchecked.push(name);
      }
    } catch (error) {
      problems.push(error.message);
    }
  }

  for (const key of Object.keys(ui.rawThemeColors.light)) {
    if (!byName.has(tokenName(key))) problems.push(`${tokenName(key)} is a theme color in the bundle and not a token`);
  }

  return { checked, problems, unchecked };
}

/** The same file with `meta` describing this build. Every other key is untouched. */
export function stampTokens(tokens, { ref, version, synced, components }) {
  return { ...tokens, meta: { ...tokens.meta, ref, version, components, synced } };
}

/** As the file is stored: two-space JSON and a final newline. */
export const serializeTokens = (tokens) => `${JSON.stringify(tokens, null, 2)}\n`;
