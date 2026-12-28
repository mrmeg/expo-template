import { renderHook } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { useOverlayInsets } from "../useOverlayInsets";

it("keeps 8 pt from an edge the safe area leaves at less, and the safe area elsewhere", async () => {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <SafeAreaInsetsContext.Provider value={{ top: 47, right: 0, bottom: 34, left: 3 }}>{children}</SafeAreaInsetsContext.Provider>
  );
  const { result } = await renderHook(() => useOverlayInsets(), { wrapper });
  expect(result.current).toEqual({ top: 47, right: 8, bottom: 34, left: 8 });
});

it("needs no SafeAreaProvider", async () => {
  const { result } = await renderHook(() => useOverlayInsets());
  expect(result.current).toEqual({ top: 8, right: 8, bottom: 8, left: 8 });
});
