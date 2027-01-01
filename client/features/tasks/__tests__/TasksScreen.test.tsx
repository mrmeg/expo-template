/**
 * The Tasks screen on native (Jest runs as iOS): every state comes from the
 * server's answer to `tasks.board` through the real operations client, over
 * a fake `fetch` standing in for `/api/ops`. Web's loader path is the same
 * hook with the loader's answer (`useTasksBoard`).
 */
import "@/test/mockTheme";

import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { QueryClientProvider } from "@tanstack/react-query";

import { createQueryClient } from "@/client/lib/queryClient";

const mockNotify = jest.fn();
const mockPush = jest.fn();
const mockProvider = { current: null as string | null };
const mockAuthState = { current: "unauthenticated" as "loading" | "authenticated" | "unauthenticated" };

jest.mock("@mrmeg/expo-ui/state", () => {
  const actual = jest.requireActual("@mrmeg/expo-ui/state");
  return { ...actual, notify: (...args: unknown[]) => mockNotify(...args) };
});

const mockFocused = { current: true };
jest.mock("expo-router", () => ({
  router: { push: (...args: unknown[]) => mockPush(...args) },
  useLoaderData: () => {
    throw new Error("native never reads loader data");
  },
  Stack: { Screen: "Screen" },
  useIsFocused: () => mockFocused.current,
}));

jest.mock("expo-router/head", () => ({ __esModule: true, default: () => null }));

jest.mock("@/client/features/auth/provider", () => ({
  getAuthProvider: () => mockProvider.current,
}));

jest.mock("@/client/features/auth/stores/authStore", () => ({
  useAuthStore: (select: (store: { state: string }) => unknown) => select({ state: mockAuthState.current }),
}));

const mockDictation = { current: undefined as unknown };
const mockTranscribe = { current: undefined as { service: string; transcribe: (take: object) => Promise<string> } | undefined };
jest.mock("@mrmeg/expo-ui/components/TextInput", () => {
  const actual = jest.requireActual("@mrmeg/expo-ui/components/TextInput");
  return {
    ...actual,
    TextInput: (props: Record<string, unknown>) => {
      mockDictation.current = props.dictation;
      if (props.dictation) mockTranscribe.current = props.transcribe as never;
      return <actual.TextInput {...props} />;
    },
  };
});

type Handler = (body: unknown, url: string) => { status: number; body: unknown };
const mockRoutes = new Map<string, Handler>();
const mockRequests: { name: string; method: string; body: unknown }[] = [];

jest.mock("@/client/lib/ops/client", () => {
  const { createAppOpsClient } = jest.requireActual("@/client/lib/ops/client");
  return {
    opsClient: createAppOpsClient({
      retries: 0,
      fetch: async (url: string, init: RequestInit) => {
        const name = url.replace(/^\/api\/ops\//, "").replace(/\?.*$/, "");
        const body = init.body ? JSON.parse(String(init.body)) : undefined;
        mockRequests.push({ name, method: String(init.method), body });
        const handler = mockRoutes.get(name);
        const answer = handler ? handler(body, url) : { status: 404, body: { error: { code: "not_found", message: "No route." } } };
        return new Response(JSON.stringify(answer.body), { status: answer.status, headers: { "content-type": "application/json" } });
      },
    }),
  };
});

import { useSignInPrompt } from "@/client/features/auth/signInPrompt";
import TasksScreen from "../TasksScreen";

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const DONE_AT = "2026-11-29T10:00:00.000Z";

const row = (id: string, title: string, doneAt: string | null = null) => ({ id, title, doneAt, canEdit: true });
const board = (open: ReturnType<typeof row>[], done: ReturnType<typeof row>[] = []) => ({
  open: { count: open.length, tasks: open },
  done: { count: done.length, tasks: done },
});
const ok = (data: unknown, journalId: string | null = null) => ({ status: 200, body: { data, journalId } });

async function renderScreen() {
  const client = createQueryClient();
  await render(
    <QueryClientProvider client={client}>
      <TasksScreen />
    </QueryClientProvider>,
  );
  return client;
}

beforeEach(() => {
  mockRoutes.clear();
  mockRequests.length = 0;
  mockNotify.mockReset();
  mockPush.mockReset();
  mockProvider.current = null;
  mockAuthState.current = "unauthenticated";
});

describe("states", () => {
  it("no database: the designed not-configured state, even with sign-in configured and signed out", async () => {
    mockProvider.current = "clerk";
    mockRoutes.set("tasks.board", () => ({ status: 503, body: { error: { code: "not_configured", message: "No database." } } }));
    await renderScreen();
    expect(await screen.findByText("tasks.notConfiguredTitle")).toBeTruthy();
    expect(screen.queryByText("tasks.signedOutTitle")).toBeNull();
  });

  it("no auth provider: tasks need a signed-in user, so it says sign-in is not configured", async () => {
    mockRoutes.set("tasks.board", () => ({ status: 401, body: { error: { code: "unauthenticated", message: "Sign in, then try again." } } }));
    await renderScreen();
    expect(await screen.findByText("tasks.signInUnavailableTitle")).toBeTruthy();
  });

  it("signed out with an auth provider: offers sign-in", async () => {
    mockProvider.current = "cognito";
    mockRoutes.set("tasks.board", () => ({ status: 401, body: { error: { code: "unauthenticated", message: "Sign in, then try again." } } }));
    await renderScreen();
    await fireEvent.press(await screen.findByText("tasks.signIn"));
    // Over this screen, in its words: the person is still here once they are in.
    expect(useSignInPrompt.getState()).toMatchObject({ open: true, title: "tasks.signedOutTitle" });
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("another refusal: its sentence and a retry", async () => {
    mockProvider.current = "clerk";
    mockAuthState.current = "authenticated";
    let calls = 0;
    mockRoutes.set("tasks.board", () =>
      ++calls === 1
        ? { status: 503, body: { error: { code: "busy", message: "The service is busy right now. Try again in a moment." } } }
        : ok(board([row(A, "Water the plants")])),
    );
    await renderScreen();
    expect(await screen.findByText("The service is busy right now. Try again in a moment.")).toBeTruthy();
    await fireEvent.press(screen.getByText("tasks.retry"));
    expect(await screen.findByText("Water the plants")).toBeTruthy();
  });
});

describe("the board", () => {
  beforeEach(() => {
    mockProvider.current = "clerk";
    mockAuthState.current = "authenticated";
  });

  it("says why another person's task can't be changed", async () => {
    mockRoutes.set("tasks.board", () =>
      ok(board([row(A, "Water the plants"), { ...row(B, "Their task"), canEdit: false }])),
    );
    await renderScreen();
    expect(await screen.findByText("Their task")).toBeTruthy();
    // One explanation, on the read-only row only.
    expect(screen.getAllByText("tasks.notYours")).toHaveLength(1);
  });

  it("renders open and done sections from tasks.board", async () => {
    mockRoutes.set("tasks.board", () => ok(board([row(A, "Water the plants")], [row(B, "Renew passport", DONE_AT)])));
    await renderScreen();
    expect(await screen.findByText("Water the plants")).toBeTruthy();
    expect(screen.getByText("Renew passport")).toBeTruthy();
    expect(screen.getByText("tasks.openSection")).toBeTruthy();
    expect(screen.getByText("tasks.doneSection")).toBeTruthy();
  });

  it.each([
    ["has a key", () => ok({ serverFallback: true, textKeptDays: 30 }), "OpenAI"],
    ["has none", () => ok({ serverFallback: false }), undefined],
    ["can't be asked", () => ({ status: 500, body: { error: { code: "internal", message: "No." } } }), undefined],
  ])("dictation may send a recording only when the server %s", async (_name, status, service) => {
    mockRoutes.set("tasks.board", () => ok(board([row(A, "Water the plants")])));
    mockRoutes.set("speech.status", status);
    mockRoutes.set("speech.transcribe", () => ok({ text: "Call mum" }, "journal-speech"));
    await renderScreen();
    await screen.findByText("Water the plants");
    await waitFor(() => expect(mockRequests.some(({ name }) => name === "speech.status")).toBe(true));
    await waitFor(() => expect(mockTranscribe.current?.service).toBe(service));
    if (!service) return;
    expect(mockTranscribe.current).toMatchObject({ textKeptDays: 30 });
    const take = { audio: "AAAA", mimeType: "audio/mp4", language: "en-US" };
    expect(await mockTranscribe.current!.transcribe(take)).toBe("Call mum");
    expect(mockRequests.at(-1)).toEqual({ name: "speech.transcribe", method: "POST", body: take });
  });

  it.each([true, false])("dictation is offered only while this screen is the one shown (%s)", async (focused) => {
    mockFocused.current = focused;
    mockRoutes.set("tasks.board", () => ok(board([row(A, "Water the plants")])));
    await renderScreen();
    await screen.findByText("Water the plants");
    expect(mockDictation.current).toBe(focused);
    mockFocused.current = true;
  });

  it("checks a draft with tasks.create's schema before sending it, then creates and refreshes", async () => {
    let tasks = [row(A, "Water the plants")];
    mockRoutes.set("tasks.board", () => ok(board(tasks)));
    mockRoutes.set("tasks.create", (body) => {
      const created = row(B, (body as { title: string }).title);
      tasks = [...tasks, created];
      return ok(created, "journal-create");
    });
    await renderScreen();
    await screen.findByText("Water the plants");

    await fireEvent.press(screen.getByTestId("tasks-add"));
    expect(screen.getByText("tasks.titleRequired")).toBeTruthy();
    expect(mockRequests.some((request) => request.name === "tasks.create")).toBe(false);

    await fireEvent.changeText(screen.getByTestId("tasks-new-title"), "  Call mum  ");
    await fireEvent.press(screen.getByTestId("tasks-add"));
    expect(await screen.findByText("Call mum")).toBeTruthy();
    expect(mockRequests.find((request) => request.name === "tasks.create")).toEqual({
      name: "tasks.create",
      method: "POST",
      body: { title: "Call mum" },
    });
  });

  it("completes a task at once, then offers Undo, which calls the journal's undo", async () => {
    let tasks = [row(A, "Water the plants")];
    let done: ReturnType<typeof row>[] = [];
    mockRoutes.set("tasks.board", () => ok(board(tasks, done)));
    mockRoutes.set("tasks.complete", () => {
      done = [row(A, "Water the plants", DONE_AT)];
      tasks = [];
      return ok(done[0], "journal-1");
    });
    mockRoutes.set("_undo", (body) => {
      expect(body).toEqual({ journalId: "journal-1" });
      tasks = [row(A, "Water the plants")];
      done = [];
      return ok(tasks[0], "journal-2");
    });
    await renderScreen();
    await screen.findByText("Water the plants");

    await fireEvent.press(screen.getByRole("checkbox"));
    await waitFor(() => expect(mockNotify).toHaveBeenCalled());
    const toast = mockNotify.mock.calls[0]![0] as { title: string; action: { label: string; onPress: () => void } };
    expect(toast.title).toBe("tasks.completed");
    expect(toast.action.label).toBe("tasks.undo");
    expect(screen.getByText("tasks.doneSection")).toBeTruthy();

    await act(async () => toast.action.onPress());
    await waitFor(() => expect(mockRequests.some((request) => request.name === "_undo")).toBe(true));
    await waitFor(() => expect(screen.queryByText("tasks.doneSection")).toBeNull());
  });

  it("removes a task", async () => {
    let tasks = [row(A, "Water the plants"), row(B, "Book the dentist")];
    mockRoutes.set("tasks.board", () => ok(board(tasks)));
    mockRoutes.set("tasks.remove", (body) => {
      tasks = tasks.filter((task) => task.id !== (body as { id: string }).id);
      return ok({ id: (body as { id: string }).id, removed: true }, "journal-remove");
    });
    await renderScreen();
    await screen.findByText("Book the dentist");

    // The mocked t() drops the title, so the first label is the first row's.
    await fireEvent.press(screen.getAllByLabelText("tasks.remove")[0]!);
    await waitFor(() => expect(screen.queryByText("Water the plants")).toBeNull());
    expect(mockRequests.find((request) => request.name === "tasks.remove")?.body).toEqual({ id: A });
  });

  it("an empty board offers three sample tasks, in the app's language", async () => {
    let tasks: ReturnType<typeof row>[] = [];
    mockRoutes.set("tasks.board", () => ok(board(tasks)));
    mockRoutes.set("tasks.addSamples", (body) => {
      tasks = (body as { titles: string[] }).titles.map((title, index) =>
        row(`00000000-0000-4000-8000-00000000001${index}`, title),
      );
      return ok({ tasks }, "journal-samples");
    });
    await renderScreen();
    await fireEvent.press(await screen.findByText("tasks.addSamples"));
    expect(await screen.findByText("tasks.samples.first")).toBeTruthy();
    expect(mockRequests.find((request) => request.name === "tasks.addSamples")?.body).toEqual({
      titles: ["tasks.samples.first", "tasks.samples.second", "tasks.samples.third"],
    });
  });
});
