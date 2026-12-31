/**
 * A sign-in the provider accepted counts once the store has the person. The real
 * hook and store; only the provider is a fake.
 */
import { renderHook } from "@testing-library/react-native";

import { useAuthStore } from "../../stores/authStore";
import { useAuth } from "../useAuth";

const ADA = { userId: "ada", username: "ada" };
const mockClient = {
  init: async () => {},
  onAuthChange: () => {},
  getCurrentUser: jest.fn(),
  signIn: jest.fn(),
  signUp: jest.fn(),
  confirmSignInCode: jest.fn(),
  confirmSignUp: jest.fn(),
};
jest.mock("../../provider", () => ({
  ...jest.requireActual("../../provider/types"),
  getAuthClient: async () => mockClient,
}));
jest.mock("@/client/lib/analytics", () => ({ resetAnalytics: async () => {}, setAnalyticsUser: () => {} }));
jest.mock("@/client/lib/devtools", () => ({ logDev: jest.fn() }));

const offline = () => mockClient.getCurrentUser.mockRejectedValue(new Error("NetworkError"));
const auth = async () => (await renderHook(() => useAuth())).result.current;
/** The outcome, once every wait for another read is over. */
async function settled<T>(work: Promise<T>) {
  const outcome = work.then((value) => ({ value }), (error: { code?: string }) => ({ code: error.code }));
  await jest.advanceTimersByTimeAsync(5_000);
  return outcome;
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockClient.getCurrentUser.mockReset();
  mockClient.signIn.mockResolvedValue({ status: "complete" });
  mockClient.signUp.mockResolvedValue({ status: "complete" });
  mockClient.confirmSignInCode.mockResolvedValue({ status: "complete" });
  mockClient.confirmSignUp.mockResolvedValue({ status: "complete", autoSignedIn: true });
  useAuthStore.setState({ user: null, state: "unauthenticated", error: null, sessionUnread: false });
});
afterEach(() => jest.useRealTimers());

it("reads the session again when the first read fails", async () => {
  offline();
  mockClient.getCurrentUser.mockRejectedValueOnce(new Error("NetworkError")).mockResolvedValue(ADA);
  const { confirmSignInCode } = await auth();
  expect(await settled(confirmSignInCode({ code: "12345678" }))).toEqual({ value: { status: "complete" } });
  expect(useAuthStore.getState().user).toEqual(ADA);
});

it.each(["signIn", "confirmSignInCode", "confirmSignUp", "signUp"] as const)(
  "%s: accepted but unread is an error, and the next try reads without sending it again",
  async (flow) => {
    offline();
    const hook = await auth();
    const attempt = () =>
      settled<unknown>(hook[flow]({ email: "ada@example.com", password: "password1", code: "123456" }));
    expect(await attempt()).toEqual({ code: "sessionUnread" });
    expect(await attempt()).toEqual({ code: "sessionUnread" });

    mockClient.getCurrentUser.mockResolvedValue(ADA);
    expect(await attempt()).toMatchObject({ value: { status: "complete" } });
    expect(mockClient[flow]).toHaveBeenCalledTimes(1);
    expect(useAuthStore.getState().state).toBe("authenticated");
  },
);

it("a sign-up the pool confirmed without a session is not an error", async () => {
  mockClient.getCurrentUser.mockResolvedValue(null);
  const { signUp } = await auth();
  expect(await settled(signUp({ email: "ada@example.com" }))).toEqual({ value: { status: "complete" } });
  expect(mockClient.getCurrentUser).toHaveBeenCalledTimes(1);
});

it("once the unread session is gone, the next try is a real one", async () => {
  offline();
  const { signIn } = await auth();
  const attempt = () => settled(signIn({ email: "ada@example.com", password: "password1" }));
  await attempt();
  mockClient.getCurrentUser.mockResolvedValueOnce(null).mockResolvedValue(ADA);
  expect(await attempt()).toEqual({ value: { status: "complete" } });
  expect(mockClient.signIn).toHaveBeenCalledTimes(2);
});
