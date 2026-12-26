const barrelImports = require("@mrmeg/expo-metro/barrel-imports");

module.exports = function babelConfig(api) {
  // Web production client bundles only: see packages/metro/barrel-imports.js and
  // docs/bundle-analysis.md, Barrel imports. `api.caller` keys Babel's cache.
  const rewriteBarrels = api.caller(barrelImports.shouldRewriteBarrels);
  return {
    presets: ["babel-preset-expo"],
    plugins: rewriteBarrels ? [barrelImports] : [],
  };
};
