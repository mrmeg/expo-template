import type { ReactElement } from "react";

import { prepareHeadNodes } from "../documentHead";

const metadata = [
  <title key="metadata-title">Looks</title>,
  <meta key="metadata-meta-1" name="description" content="Style references" />,
];

const summary = (nodes: unknown[]) =>
  (nodes as ReactElement<Record<string, unknown>>[]).map(({ type, props }) => [type, props["data-rh"]]);

describe("prepareHeadNodes", () => {
  it("drops the stylesheet snapshot and keeps every other node", () => {
    const { nodes } = prepareHeadNodes([
      <style key="rnw" id="react-native-stylesheet">{".a{}"}</style>,
      <style key="fonts" id="expo-fonts">{".b{}"}</style>,
      <link key="font" rel="preload" href="/f.woff2" />,
    ]);
    expect(summary(nodes)).toEqual([["style", undefined], ["link", undefined]]);
  });

  it("marks a route's metadata as the browser Head's own, nested as the framework passes it", () => {
    const { nodes, hasRouteMetadata } = prepareHeadNodes([
      <link key="font" rel="preload" href="/f.woff2" />,
      metadata,
    ]);
    expect(hasRouteMetadata).toBe(true);
    expect(summary(nodes)).toEqual([["link", undefined], ["title", "true"], ["meta", "true"]]);
  });

  it("reports a route that has no metadata", () => {
    expect(prepareHeadNodes([<link key="font" rel="preload" href="/f.woff2" />]).hasRouteMetadata).toBe(false);
    expect(prepareHeadNodes(null)).toEqual({ nodes: [], hasRouteMetadata: false });
  });
});
