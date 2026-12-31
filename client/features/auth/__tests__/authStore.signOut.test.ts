/** Signing out sends the person's last analytics events while their token still works. */
const mockCalls: string[] = [];

jest.mock("../provider", () => ({
  getAuthClient: async () => ({ signOut: async () => void mockCalls.push("provider.signOut") }),
}));
jest.mock("@/client/lib/analytics", () => ({
  resetAnalytics: async () => {
    await Promise.resolve();
    mockCalls.push("resetAnalytics");
  },
  discardAnalytics: async () => {},
  setAnalyticsUser: () => {},
}));
jest.mock("@/client/lib/devtools", () => ({ logDev: jest.fn() }));

import { useAuthStore } from "../stores/authStore";

it("resets analytics before the provider drops the token", async () => {
  useAuthStore.getState().setUser({ userId: "u_1", username: "ada" });
  await useAuthStore.getState().signOut();
  expect(mockCalls).toEqual(["resetAnalytics", "provider.signOut"]);
  expect(useAuthStore.getState()).toMatchObject({ state: "unauthenticated", user: null });
});
