/**
 * The Notifications group in Settings on native (Jest runs as iOS), over a fake
 * `/api/ops`: what it shows in each state, and that only the button asks.
 */
import "@/test/mockTheme";

import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { QueryClientProvider } from "@tanstack/react-query";

import { createQueryClient } from "@/client/lib/queryClient";

const mockProvider = { current: "cognito" as string | null };
const mockAuth = { current: "authenticated" };
const mockPermission = jest.fn();
const mockRequest = jest.fn();
const mockNotify = jest.fn();
const mockCalls: { name: string; body: unknown }[] = [];
const mockAnswer: { current: (name: string) => { status: number; body: unknown } } = { current: () => ({ status: 500, body: {} }) };

jest.mock("@mrmeg/expo-ui/state", () => ({
  ...jest.requireActual("@mrmeg/expo-ui/state"),
  notify: { error: (...args: unknown[]) => mockNotify(...args) },
}));
jest.mock("@/client/features/auth/provider", () => ({ getAuthProvider: () => mockProvider.current }));
jest.mock("@/client/features/auth/stores/authStore", () => ({
  useAuthStore: (select: (store: { state: string }) => unknown) => select({ state: mockAuth.current }),
}));
jest.mock("@/client/lib/push", () => ({
  onPushChange: () => () => {},
  pushPermission: () => mockPermission(),
  requestPushPermission: () => mockRequest(),
}));
jest.mock("@/client/lib/ops/client", () => {
  const { createAppOpsClient } = jest.requireActual("@/client/lib/ops/client");
  return {
    opsClient: createAppOpsClient({
      retries: 0,
      fetch: async (url: string, init: RequestInit) => {
        const name = url.replace(/^\/api\/ops\//, "").replace(/\?.*$/, "");
        mockCalls.push({ name, body: init.body ? JSON.parse(String(init.body)) : undefined });
        const answer = mockAnswer.current(name);
        return new Response(JSON.stringify(answer.body), { status: answer.status, headers: { "content-type": "application/json" } });
      },
    }),
  };
});

import { useSignInPrompt } from "@/client/features/auth/signInPrompt";
// Jest cannot run `import()`, so the lazy form is the form itself. Required, so
// the stub is in place before the module calls `lazy`.
jest.spyOn(React, "lazy").mockImplementation((() => jest.requireActual("../NotificationForm").NotificationForm) as never);
const { NotificationSettings } = jest.requireActual<typeof import("../NotificationSettings")>("../NotificationSettings");

const saved = { kinds: [{ kind: "task.completed", enabled: true }, { kind: "from.a.newer.server", enabled: true }], quietHours: null };
const ok = (data: unknown) => ({ status: 200, body: { data, journalId: null } });

async function renderGroup() {
  await render(
    <QueryClientProvider client={createQueryClient()}>
      <NotificationSettings />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockCalls.length = 0;
  mockProvider.current = "cognito";
  mockAuth.current = "authenticated";
  mockPermission.mockResolvedValue("ask");
  mockAnswer.current = () => ok(saved);
});

test("without sign-in configured it says so, and asks neither the server nor the person", async () => {
  mockProvider.current = null;
  await renderGroup();
  expect(screen.getByText("notifications.notConfigured")).toBeTruthy();
  expect(mockCalls).toEqual([]);
  expect(mockPermission).not.toHaveBeenCalled();
});

test("signed out, it offers the sign-in and reads nothing", async () => {
  mockAuth.current = "unauthenticated";
  await renderGroup();
  const before = useSignInPrompt.getState().opening;
  await fireEvent.press(screen.getByTestId("notifications-sign-in"));
  expect(useSignInPrompt.getState().opening).toBe(before + 1);
  expect(mockCalls).toEqual([]);
});

test("a server without a database shows the same not-configured words", async () => {
  mockAnswer.current = () => ({ status: 503, body: { error: { code: "not_configured", message: "No database." } } });
  await renderGroup();
  expect(await screen.findByText("notifications.notConfigured")).toBeTruthy();
});

test("only the button asks for permission", async () => {
  mockRequest.mockResolvedValue("granted");
  await renderGroup();
  expect(await screen.findByText("notifications.permission.ask")).toBeTruthy();
  expect(mockRequest).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId("notifications-allow"));
  expect(await screen.findByText("notifications.permission.granted")).toBeTruthy();
  expect(mockRequest).toHaveBeenCalledTimes(1);
});

test("a phone that cannot be registered says so", async () => {
  mockRequest.mockRejectedValue(new Error("no FCM"));
  await renderGroup();
  await fireEvent.press(await screen.findByTestId("notifications-allow"));
  await waitFor(() => expect(mockNotify).toHaveBeenCalledWith("notifications.registerFailed"));
});

test("allowed but not registered, it does not say on, and offers to try again", async () => {
  mockPermission.mockResolvedValue("unregistered");
  mockRequest.mockResolvedValue("granted");
  await renderGroup();
  expect(await screen.findByText("notifications.permission.unregistered")).toBeTruthy();
  await fireEvent.press(screen.getByText("notifications.tryAgain"));
  expect(await screen.findByText("notifications.permission.granted")).toBeTruthy();
});

test("turning a kind off saves it, and a kind this build does not know is left out", async () => {
  await renderGroup();
  await fireEvent.press(await screen.findByTestId("notifications-task.completed"));
  await waitFor(() =>
    expect(mockCalls).toContainEqual({ name: "push.setPreference", body: { kind: "task.completed", enabled: false } }));
  expect(screen.queryByTestId("notifications-from.a.newer.server")).toBeNull();
});

test("a refused change goes back to what was saved", async () => {
  mockAnswer.current = (name) =>
    name === "push.preferences" ? ok(saved) : { status: 400, body: { error: { code: "invalid_input", message: "No." } } };
  await renderGroup();
  await fireEvent.press(await screen.findByTestId("notifications-quiet-hours"));
  await waitFor(() => expect(mockNotify).toHaveBeenCalledWith("No."));
  expect(screen.getByTestId("notifications-quiet-hours").props.accessibilityState?.checked).toBe(false);
});
