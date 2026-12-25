/**
 * Web entry: Expo Router, plus a reach to the layouts every page renders.
 *
 * With `asyncRoutes` each layout is an async entry, so what it imports counts as
 * shared between entries rather than part of the first chunk, and granular
 * chunking gives each slightly different group of owners a file of its own: 56
 * always-loaded files, most under 2 kB, each costing a request and a fresh
 * compression dictionary. Reaching the layouts from here makes them part of
 * `entry`, so those modules ship in one file.
 *
 * `reachLayouts` never runs. Metro reads its `require`s to build the graph, and
 * the layouts still evaluate when the router loads them, in the same order. It is
 * exported because an unreferenced function is dropped before Metro reads it. List
 * only layouts every page renders: anything here is in every visitor's download.
 * See docs/bundle-analysis.md, Layouts in the entry.
 */
require("expo-router/entry");

exports.reachLayouts = function reachLayouts() {
  require("./app/_layout");
  require("./app/(main)/_layout.web");
  require("./app/(main)/(tabs)/_layout");
};
