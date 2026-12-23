// The browser entry of the Claude design system's component bundle
// (`components/bundle.js`); `bundle.mjs` beside it builds it with esbuild.
//
// It exports the whole @mrmeg/expo-ui barrel as `window.ExpoUI`, plus `Glass`
// (which the barrel leaves out) and `SafeAreaProvider` (which every preview
// mounts under), registers the template's icons, and maps the page's
// `<html data-theme / data-contrast>` onto the theme store, so a card on a
// "*-accessible" theme runs at `more` contrast.
//
// `@ui/` is `packages/ui/src/` and `@client/` is `client/`: `bundle.mjs`
// resolves both, and says why they are not relative paths.
import { registerIcons, useThemeStore, rawThemeColors } from "@ui/index";
import { appIcons as templateIcons } from "@client/icons.generated";
export * from "@ui/index";
export * from "@ui/components/Glass";
export { SafeAreaProvider } from "react-native-safe-area-context";

registerIcons(templateIcons);

const cssVar = (name) => `--c-${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
const COLOR_VARS = Object.keys(rawThemeColors.light).map(cssVar);

function toTriplet(value) {
  const rgb = value.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
  if (rgb) return `${rgb[1]}, ${rgb[2]}, ${rgb[3]}`;
  let hex = value.replace(/^#/, "").trim();
  if (hex.length === 3 || hex.length === 4) hex = hex.slice(0, 3).split("").map((c) => c + c).join("");
  if (hex.length === 8) hex = hex.slice(0, 6);
  const m = /^([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return m ? `${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}` : null;
}

function syncDocumentTheme() {
  if (typeof document > "u") return;
  const root = document.documentElement;
  const style = document.createElement("style");
  style.id = "expo-ui-rgb-triplets";
  let last = "";
  const dataset = root.dataset;
  let syncing = false;
  let firstThemeWriteSeen = false;
  const storeScheme = () => (useThemeStore.getState().userTheme === "dark" ? "dark" : "light");
  // The package writes data-theme / data-contrast itself; here the page owns them.
  const guarded = new Proxy(dataset, {
    set(target, key, value) {
      if (key === "theme" || key === "contrast") {
        if (syncing) return true;
        if (key === "theme" && !firstThemeWriteSeen && value === storeScheme()) return (firstThemeWriteSeen = true), true;
        if (key === "contrast") return true;
      }
      target[key] = value;
      return true;
    },
    get(target, key) {
      return target[key];
    },
  });
  try {
    Object.defineProperty(root, "dataset", { configurable: true, get: () => guarded });
  } catch {
    // A root that will not take the getter keeps the package's own writes.
  }
  const sync = () => {
    const theme = root.getAttribute("data-theme") || "";
    const scheme = /^dark(\b|-)/.test(theme) ? "dark" : "light";
    const contrast = /-accessible$/.test(theme) || root.getAttribute("data-contrast") === "more" ? "more" : "standard";
    const state = useThemeStore.getState();
    if (state.userTheme !== scheme || state.userContrast !== contrast || !state.hasLoadedTheme) {
      syncing = true;
      try {
        useThemeStore.setState({ userTheme: scheme, userContrast: contrast, hasLoadedTheme: true });
      } finally {
        syncing = false;
      }
    }
    const computed = getComputedStyle(root);
    let triplets = "";
    for (const name of COLOR_VARS) {
      const triplet = toTriplet(computed.getPropertyValue(name).trim());
      if (triplet) triplets += `${name}-rgb: ${triplet}; `;
    }
    const css = `:root { ${triplets}}`;
    if (css !== last) {
      last = css;
      style.textContent = css;
    }
    if (!style.isConnected) (document.head || root).appendChild(style);
  };
  sync();
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ["data-theme", "data-contrast", "style", "class"] });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", sync, { once: true });
  window.addEventListener("load", sync, { once: true });
}
syncDocumentTheme();
