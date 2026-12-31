/** Analytics is told which route is on screen, never its address. Real router. */
import React from "react";
import { Text, View } from "react-native";
import { act } from "@testing-library/react-native";
import { router, Stack } from "expo-router";
import { renderRouter } from "expo-router/testing-library";

import { RouteIdentityObserver } from "@/client/features/app/RouteIdentityObserver";

jest.mock("expo-router", () => jest.requireActual("expo-router"));
const mockTrackRoute = jest.fn();
jest.mock("@/client/lib/analytics", () => ({ trackRoute: (pattern: string) => mockTrackRoute(pattern) }));

it("reports a dynamic route by its pattern, once for each address", async () => {
  const Screen = () => <Text>Screen</Text>;
  await renderRouter(
    {
      _layout: () => (
        <View>
          <RouteIdentityObserver />
          <Stack />
        </View>
      ),
      index: Screen,
      "(main)/invite/[token]": Screen,
      "(main)/invite/new": Screen,
      "+not-found": Screen,
    },
    { initialUrl: "/invite/secret-1" },
  );
  await act(async () => router.push("/invite/secret-2"));
  await act(async () => router.setParams({ sort: "name" }));
  await act(async () => router.push("/invite/new"));
  await act(async () => router.push("/"));
  await act(async () => router.push("/gone/secret-3"));

  expect(mockTrackRoute.mock.calls.map(([pattern]) => pattern)).toEqual([
    "/invite/[token]",
    "/invite/[token]",
    "/invite/new",
    "/",
    "/+not-found",
  ]);
});
