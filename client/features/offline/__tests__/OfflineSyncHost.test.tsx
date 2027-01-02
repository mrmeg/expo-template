/** The queue's own chunk may fail to load, on the very connection it is for. */
import React from "react";
import { Text } from "react-native";
import { act, render, screen } from "@testing-library/react-native";

import { OfflineSyncHost } from "../OfflineSyncHost";

it("leaves the app alone when its code does not load, and tries again", async () => {
  jest.useFakeTimers();
  const Running = () => <Text>running</Text>;
  const load = jest.fn().mockRejectedValueOnce(new Error("Loading chunk failed")).mockResolvedValue(Running);
  await render(<OfflineSyncHost load={load} />);
  await act(() => jest.advanceTimersByTimeAsync(1_000));
  expect(load).toHaveBeenCalledTimes(1);
  expect(screen.queryByText("running")).toBeNull();
  await act(() => jest.advanceTimersByTimeAsync(30_000));
  expect(screen.getByText("running")).toBeTruthy();
  jest.useRealTimers();
});
