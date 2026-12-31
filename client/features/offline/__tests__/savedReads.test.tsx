/** What a phone keeps of its reads, for whom, and when it goes. */
import React from "react";
import { act, render, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { QueryClient } from "@tanstack/react-query";

import { createQueryClient } from "@/client/lib/queryClient";
import { useAuthStore } from "@/client/features/auth/stores/authStore";
import { useSavedReads } from "../savedReads";

const KEY = "saved-reads.v1";
const ADA = { userId: "ada", username: "ada" };
const BOB = { userId: "bob", username: "bob" };

function Host({ client }: { client: QueryClient }) {
  useSavedReads(client);
  return null;
}

const signIn = (user: typeof ADA) => act(async () => useAuthStore.setState({ user, state: "authenticated", sessionUnread: false }));
const saved = async () => (await AsyncStorage.getItem(KEY)) ?? "";

beforeEach(async () => {
  await AsyncStorage.clear();
  useAuthStore.setState({ user: null, state: "loading", sessionUnread: false });
});

/** A run of the app that read the board as Ada and saved it. */
async function saveAsAda() {
  const client = createQueryClient();
  const view = await render(<Host client={client} />);
  await signIn(ADA);
  await act(async () => {
    client.setQueryData(["tasks.board", {}], "Ada's board");
    client.setQueryDefaults(["signed-url"], { meta: { persist: false } });
    await client.fetchQuery({ queryKey: ["signed-url"], queryFn: () => "https://secret" });
  });
  await waitFor(async () => expect(await saved()).toContain("Ada's board"), { timeout: 3_000 });
  await view.unmount();
  // The next run of the app does not know yet who is here.
  useAuthStore.setState({ user: null, state: "loading", sessionUnread: false });
}

describe("useSavedReads", () => {
  it("opens the next start with what the same person last saw, and never saves a read marked persist: false", async () => {
    await saveAsAda();
    expect(await saved()).not.toContain("https://secret");
    const next = createQueryClient();
    await render(<Host client={next} />);
    await signIn(ADA);
    await waitFor(() => expect(next.getQueryData(["tasks.board", {}])).toBe("Ada's board"));
  });

  it("keeps a read whose refresh failed, and opens on it without the old failure", async () => {
    await saveAsAda();
    const second = createQueryClient();
    const view = await render(<Host client={second} />);
    await signIn(ADA);
    await waitFor(() => expect(second.getQueryData(["tasks.board", {}])).toBe("Ada's board"));
    await act(async () => {
      await second
        .fetchQuery({ queryKey: ["tasks.board", {}], queryFn: () => Promise.reject(new Error("no answer")), retry: false, staleTime: 0 })
        .catch(() => undefined);
    });
    expect(second.getQueryState(["tasks.board", {}])?.status).toBe("error");
    // The saver writes at most once a second.
    await act(() => new Promise((resolve) => setTimeout(resolve, 1_200)));
    expect(await saved()).toContain("Ada's board");
    await view.unmount();

    useAuthStore.setState({ user: null, state: "loading", sessionUnread: false });
    const third = createQueryClient();
    await render(<Host client={third} />);
    await signIn(ADA);
    await waitFor(() => expect(third.getQueryState(["tasks.board", {}])).toMatchObject({ data: "Ada's board", status: "success", error: null }));
  });

  it("gives another person nothing", async () => {
    await saveAsAda();
    const next = createQueryClient();
    await render(<Host client={next} />);
    await signIn(BOB);
    await waitFor(async () => expect(await saved()).not.toContain("Ada's board"));
    expect(next.getQueryData(["tasks.board", {}])).toBeUndefined();
  });

  it("deletes it on sign-out, but not while it is unknown who is here", async () => {
    await saveAsAda();
    await render(<Host client={createQueryClient()} />);
    await act(async () => useAuthStore.setState({ user: null, state: "unauthenticated", sessionUnread: true }));
    expect(await saved()).toContain("Ada's board");
    await act(async () => useAuthStore.setState({ user: null, state: "unauthenticated", sessionUnread: false }));
    await waitFor(async () => expect(await saved()).toBe(""));
  });
});
