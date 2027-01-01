/** Push follows who is signed in, and a session that could not be read says nothing about that. */
import { act, render } from "@testing-library/react-native";

import { useAuthStore } from "@/client/features/auth/stores/authStore";
import { setPushUser, startPush } from "@/client/lib/push";

import { PushHost } from "../PushHost";

const mockClient = { getCurrentUser: jest.fn(), signOut: jest.fn(async () => {}) };
jest.mock("@/client/features/auth/provider", () => ({ getAuthClient: async () => mockClient }));
jest.mock("@/client/lib/push", () => ({
  preparePush: jest.fn(),
  setPushUser: jest.fn(),
  startPush: jest.fn(() => () => {}),
  releasePush: jest.fn(async () => {}),
}));

const alice = { userId: "alice", username: "alice" };
const read = () => act(() => useAuthStore.getState().initialize({ force: true }));

beforeEach(() => {
  jest.clearAllMocks();
  useAuthStore.setState({ user: null, state: "loading", error: null, sessionUnread: false });
});

test("opened offline nobody is signed out, and the tap that opened the app waits for its person", async () => {
  await render(<PushHost />);
  mockClient.getCurrentUser.mockRejectedValueOnce(new Error("offline"));
  await read();
  expect(useAuthStore.getState()).toMatchObject({ state: "unauthenticated", sessionUnread: true });
  expect(setPushUser).not.toHaveBeenCalled();
  expect(startPush).not.toHaveBeenCalled();
  mockClient.getCurrentUser.mockResolvedValueOnce(alice);
  await read();
  expect(jest.mocked(setPushUser).mock.calls).toEqual([["alice"]]);
  expect(startPush).toHaveBeenCalledTimes(1);
});

test("nobody signed in is told as such", async () => {
  await render(<PushHost />);
  mockClient.getCurrentUser.mockResolvedValueOnce(null);
  await read();
  expect(jest.mocked(setPushUser).mock.calls).toEqual([[null]]);
  expect(startPush).toHaveBeenCalledTimes(1);
});

test.each(["works", "fails"])("signing out after a re-read failed still signs push out (it %s)", async (how) => {
  await render(<PushHost />);
  mockClient.getCurrentUser.mockResolvedValueOnce(alice);
  await read();
  mockClient.getCurrentUser.mockRejectedValueOnce(new Error("offline"));
  await read();
  expect(useAuthStore.getState()).toMatchObject({ state: "authenticated", sessionUnread: true });
  expect(setPushUser).not.toHaveBeenCalledWith(null);
  jest.spyOn(console, "error").mockImplementation(() => {});
  if (how === "fails") mockClient.signOut.mockRejectedValueOnce(new Error("offline"));
  await act(() => useAuthStore.getState().signOut());
  expect(setPushUser).toHaveBeenLastCalledWith(null);
});
