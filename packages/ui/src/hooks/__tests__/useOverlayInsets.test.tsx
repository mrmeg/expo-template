import { renderHook } from "@testing-library/react-native";
import { useOverlayInsets } from "../useOverlayInsets";

let mockInsets = { top: 0, right: 0, bottom: 0, left: 0 };
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => mockInsets }));

it("keeps 8 pt from an edge the safe area leaves at less, and the safe area elsewhere", async () => {
  mockInsets = { top: 47, right: 0, bottom: 34, left: 3 };
  const { result } = await renderHook(() => useOverlayInsets());
  expect(result.current).toEqual({ top: 47, right: 8, bottom: 34, left: 8 });
});
