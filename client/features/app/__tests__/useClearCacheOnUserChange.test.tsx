import { renderHook, act } from "@testing-library/react-native";
import { QueryClient } from "@tanstack/react-query";

import { useAuthStore } from "@/client/features/auth/stores/authStore";
import { useClearCacheOnUserChange } from "../useClearCacheOnUserChange";

const as = (userId: string | null) =>
  act(async () => {
    useAuthStore.setState({ user: userId ? ({ userId } as never) : null });
  });

it.each([
  ["signs out", null],
  ["is replaced by someone else", "user_2"],
])("drops cached data when the user %s", async (_what, next) => {
  await as(null);
  const client = new QueryClient();
  await renderHook(() => useClearCacheOnUserChange(client));
  await as("user_1");
  client.setQueryData(["media", "list"], ["uploads/user_1/a.jpg"]);
  await as("user_1");
  expect(client.getQueryData(["media", "list"])).toBeDefined();
  await as(next);
  expect(client.getQueryData(["media", "list"])).toBeUndefined();
  client.clear();
});
