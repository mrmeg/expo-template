/** What the running queue does to the rest of the app: the saved board, and a deleted account. */
import React from "react";
import { act, cleanup, render, waitFor } from "@testing-library/react-native";
import { QueryClientProvider } from "@tanstack/react-query";

import { createQueryClient } from "@/client/lib/queryClient";
import { completeTask, createTask } from "@/core/tasks/operations";
import { accountDeleted, useAuthStore } from "@/client/features/auth/stores/authStore";

const mockOnline = { current: false };
jest.mock("@/client/lib/connectivity", () => ({ isOnline: () => mockOnline.current, onConnectivityChange: () => () => {} }));
const mockAnswer = { current: (_name: string): Response => new Response("{}", { status: 504 }) };
jest.mock("@/client/lib/ops/client", () => {
  const { createAppOpsClient } = jest.requireActual("@/client/lib/ops/client");
  return { opsClient: createAppOpsClient({ retries: 0, fetch: async (url: string) => mockAnswer.current(url.replace("/api/ops/", "")) }) };
});

const mockRoute = { pathname: "/tasks", push: jest.fn() };
jest.mock("expo-router", () => ({ usePathname: () => mockRoute.pathname, router: { push: (path: string) => mockRoute.push(path) } }));
jest.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

import { globalUIStore } from "@mrmeg/expo-ui/state";
import { OfflineSync } from "../OfflineSync";
import { offlineQueue } from "../queue";

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const KEY = ["tasks.board", {}];
const task = { id: A, title: "Water the plants", doneAt: null, canEdit: true, version: 1 };

async function start() {
  const client = createQueryClient();
  client.setQueryData(KEY, { open: { count: 1, tasks: [task] }, done: { count: 0, tasks: [] } });
  await render(
    <QueryClientProvider client={client}>
      <OfflineSync />
    </QueryClientProvider>,
  );
  await act(async () => {
    await offlineQueue.submit(createTask, { id: B, title: "Call mum" });
    await offlineQueue.submit(completeTask, { id: A, expectedVersion: 1 });
  });
  return client;
}

beforeEach(() => {
  mockOnline.current = false;
  mockRoute.pathname = "/tasks";
  globalUIStore.getState().hide();
  useAuthStore.setState({ user: { userId: "ada", username: "ada" }, state: "authenticated", sessionUnread: false });
});
afterEach(async () => {
  await offlineQueue.clear("ada");
  await offlineQueue.open(null);
});

it("puts what was sent into the saved board, so it stays when the read after it fails", async () => {
  const client = await start();
  mockAnswer.current = () => new Response(JSON.stringify({ data: task, journalId: "j" }), { status: 200 });
  mockOnline.current = true;
  await act(() => offlineQueue.flush());
  expect(offlineQueue.pending()).toEqual([]);
  expect(client.getQueryData(KEY)).toMatchObject({
    open: { count: 1, tasks: [{ id: B, title: "Call mum" }] },
    done: { count: 1, tasks: [{ id: A, version: 2 }] },
  });
});

it("marks the board stale when the server refused something", async () => {
  const client = await start();
  mockAnswer.current = () => new Response(JSON.stringify({ error: { code: "task_changed", message: "Changed." } }), { status: 409 });
  mockOnline.current = true;
  await act(() => offlineQueue.flush());
  expect(client.getQueryState(KEY)?.isInvalidated).toBe(true);
});

it("says that a change was refused and leads to the list, but not on the list itself", async () => {
  const refuse = async () => {
    mockAnswer.current = () => new Response(JSON.stringify({ error: { code: "task_changed", message: "Changed." } }), { status: 409 });
    mockOnline.current = true;
    await act(() => offlineQueue.flush());
    return globalUIStore.getState().alert;
  };
  await start();
  const alert = await refuse();
  expect(alert).toMatchObject({ show: true, type: "error", title: "offline.refusedNotice", action: { label: "offline.review" } });
  alert?.action?.onPress();
  expect(mockRoute.push).toHaveBeenCalledWith("/sync-issues");

  await cleanup();
  globalUIStore.getState().hide();
  mockRoute.pathname = "/sync-issues";
  mockOnline.current = false;
  await start();
  expect((await refuse())?.show ?? false).toBe(false);
});

it("deletes a person's waiting writes with their account", async () => {
  await start();
  expect(offlineQueue.pending()).toHaveLength(2);
  await act(() => accountDeleted("ada"));
  await waitFor(() => expect(offlineQueue.pending()).toEqual([]));
  await act(() => offlineQueue.open(null));
  await act(() => offlineQueue.open("ada"));
  expect(offlineQueue.pending()).toEqual([]);
});
