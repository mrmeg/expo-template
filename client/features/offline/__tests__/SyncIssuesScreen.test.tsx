/** The list of what the server has not taken, over the real queue and a fake `/api/ops`. */
import "@/test/mockTheme";

import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { QueryClientProvider } from "@tanstack/react-query";

import { createQueryClient } from "@/client/lib/queryClient";
import { completeTask, createTask } from "@/core/tasks/operations";

jest.mock("expo-router", () => ({ router: { push: jest.fn() }, Stack: { Screen: "Screen" } }));

const mockOnline = { current: true };
jest.mock("@/client/lib/connectivity", () => ({ isOnline: () => mockOnline.current, onConnectivityChange: () => () => {} }));

const mockSent: { name: string; body: Record<string, unknown>; key: string | null }[] = [];
const mockBoard = { current: null as unknown };
const mockAnswer = { current: (): { status: number; body: unknown } => ({ status: 500, body: {} }) };
jest.mock("@/client/lib/ops/client", () => {
  const { createAppOpsClient } = jest.requireActual("@/client/lib/ops/client");
  return {
    opsClient: createAppOpsClient({
      retries: 0,
      fetch: async (url: string, init: RequestInit) => {
        if (url.startsWith("/api/ops/tasks.board")) {
          return new Response(JSON.stringify({ data: mockBoard.current, journalId: null }), { status: mockBoard.current ? 200 : 504, headers: { "content-type": "application/json" } });
        }
        mockSent.push({ name: url.replace("/api/ops/", ""), body: JSON.parse(String(init.body)), key: new Headers(init.headers).get("idempotency-key") });
        const { status, body } = mockAnswer.current();
        return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
      },
    }),
  };
});

import { offlineQueue } from "../queue";
import { SyncIssuesScreen } from "../SyncIssuesScreen";

const A = "00000000-0000-4000-8000-00000000000a";
const task = { id: A, title: "Water the plants", doneAt: null, canEdit: true, version: 7 };
const refuse = (code: string, message: string) => () => ({ status: 409, body: { error: { code, message } } });

const boardWith = (version: number) => ({ open: { count: 1, tasks: [{ ...task, version }] }, done: { count: 0, tasks: [] } });

/** The phone's saved board has version 3; the server's has 7. */
async function renderScreen() {
  const client = createQueryClient();
  client.setQueryData(["tasks.board", {}], boardWith(3));
  await render(
    <QueryClientProvider client={client}>
      <SyncIssuesScreen />
    </QueryClientProvider>,
  );
}

const queueOffline = async (send: () => Promise<unknown>) => {
  mockOnline.current = false;
  await send();
  mockOnline.current = true;
};

beforeEach(async () => {
  mockSent.length = 0;
  mockBoard.current = boardWith(7);
  await offlineQueue.open("ada");
});
afterEach(async () => {
  mockOnline.current = true;
  await offlineQueue.clear("ada");
  await offlineQueue.open(null);
});

describe("SyncIssuesScreen", () => {
  it("says so when nothing waits", async () => {
    await renderScreen();
    expect(screen.getByText("offline.emptyTitle")).toBeTruthy();
  });

  it("shows a refused change with its sentence, and Retry sends it against the task as it is now", async () => {
    await queueOffline(() => offlineQueue.submit(completeTask, { id: A, expectedVersion: 3 }));
    mockAnswer.current = refuse("task_changed", "This task changed since you saw it.");
    await offlineQueue.flush();
    await renderScreen();
    expect(screen.getByText("Water the plants")).toBeTruthy();
    expect(screen.getByText("This task changed since you saw it.")).toBeTruthy();
    // A completed task has no text to correct.
    expect(screen.queryByText("offline.edit")).toBeNull();

    mockAnswer.current = () => ({ status: 200, body: { data: { ...task, doneAt: "2026-12-31T10:00:00.000Z", version: 8 }, journalId: "journal-1" } });
    await fireEvent.press(screen.getByText("offline.retry"));
    await waitFor(() => expect(screen.getByText("offline.emptyTitle")).toBeTruthy());
    expect(mockSent.map((request) => request.body)).toEqual([{ id: A, expectedVersion: 3 }, { id: A, expectedVersion: 7 }]);
    expect(mockSent[0]!.key).toBeTruthy();
    expect(mockSent[1]!.key).not.toBe(mockSent[0]!.key);
  });

  it("retries with what it has when the board cannot be read", async () => {
    await queueOffline(() => offlineQueue.submit(completeTask, { id: A, expectedVersion: 2 }));
    mockAnswer.current = refuse("task_changed", "Changed.");
    await offlineQueue.flush();
    mockBoard.current = null;
    await renderScreen();
    await fireEvent.press(screen.getByText("offline.retry"));
    await waitFor(() => expect(mockSent.at(-1)!.body).toEqual({ id: A, expectedVersion: 3 }));
  });

  it("lets a refused text be corrected and sent, or discarded", async () => {
    await queueOffline(() => offlineQueue.submit(createTask, { id: A, title: "Call mum" }));
    mockAnswer.current = refuse("task_exists", "Already there.");
    await offlineQueue.flush();
    await renderScreen();

    await fireEvent.press(screen.getByText("offline.edit"));
    await fireEvent.changeText(screen.getByTestId("offline-edit"), "Call dad");
    await fireEvent.press(screen.getByText("offline.send"));
    await waitFor(() => expect(mockSent.at(-1)!.body).toEqual({ id: A, title: "Call dad" }));

    await fireEvent.press(await screen.findByText("offline.discard"));
    await waitFor(() => expect(screen.getByText("offline.emptyTitle")).toBeTruthy());
    await act(() => offlineQueue.open(null));
    await act(() => offlineQueue.open("ada"));
    expect(offlineQueue.failed()).toEqual([]);
  });

  it("lists what still waits, in the person's words", async () => {
    await queueOffline(() => offlineQueue.submit(createTask, { id: A, title: "Call mum" }));
    await renderScreen();
    expect(screen.getByText("Call mum")).toBeTruthy();
    expect(screen.getByText("offline.waitingFooter")).toBeTruthy();
    expect(screen.queryByText("offline.retry")).toBeNull();
  });
});
