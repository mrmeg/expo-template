/** The Media tab's title on web, where the shell hides the header: over the files, and over a state with none. */
import React from "react";
import { Platform } from "react-native";
import { render, screen } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mockList: { items: unknown[] } = { items: [] };
const mockQuery = (data: unknown) => ({ data, isLoading: false, isRefetching: false, error: null, refetch: jest.fn() });
jest.mock("../hooks/useMediaList", () => ({
  ...jest.requireActual("../hooks/useMediaList"),
  useMediaList: ({ mediaType }: { mediaType: string }) =>
    mockQuery({ items: mediaType === "uploads" ? mockList.items : [] }),
}));
jest.mock("../hooks/usePairedVideoList", () => ({
  usePairedVideoList: () => mockQuery({ videos: [], orphanedThumbnails: [] }),
}));

// Wide enough for the sidebar, where a tab and a page alike title themselves.
jest.mock("@/client/features/navigation/navRail", () => ({
  ...jest.requireActual("@/client/features/navigation/navRail"),
  useNavRailDocks: () => true,
}));

import MediaRoute from "@/app/(main)/(tabs)/media";

const realOS = Platform.OS;
beforeEach(() => {
  Platform.OS = "web";
});
afterEach(() => {
  Platform.OS = realOS;
});

const file = { key: "images/lake.jpg", size: 1024, lastModified: "2026-01-01T00:00:00.000Z" };

it.each([
  ["no files", []],
  ["files", [file]],
])("is the page's one h1 with %s", async (_name, items) => {
  mockList.items = items;
  await render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MediaRoute />
    </QueryClientProvider>,
  );
  // The state view and the grid are two layouts, each with its own header block.
  expect(screen.queryByTestId("media-loading")).toBeNull();
  const top = screen.getAllByRole("header").filter((node) => (node.props["aria-level"] ?? 1) === 1);
  expect(top.map((node) => node.props.children)).toEqual(["Media"]);
});
