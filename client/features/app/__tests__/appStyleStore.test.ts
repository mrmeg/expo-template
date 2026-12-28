import { renderHook, act } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useThemeStore } from "@mrmeg/expo-ui/state";
import {
  APP_STYLE_STORAGE_KEY,
  DEFAULT_APP_STYLE,
  currentAppLook,
  useAppStyle,
  useAppStyleStore,
} from "../appStyleStore";

// The app may have colors of its own; the looks are checked over the kit's.
jest.mock("@/shared/config/brandTheme", () => ({ brandColors: {}, brandShape: {} }));
// The template's own app: one with its own tabs starts on Refined.
jest.mock("@/client/features/navigation/navDestinations", () => ({
  ...jest.requireActual("@/client/features/navigation/navDestinations"),
  IS_GALLERY_APP: true,
}));

beforeEach(async () => {
  await AsyncStorage.clear();
  useThemeStore.getState().setTreatments({});
  useAppStyleStore.setState({ style: DEFAULT_APP_STYLE, hasLoadedStyle: false });
});

afterEach(() => {
  useThemeStore.getState().setTreatments({});
});

describe("appStyleStore", () => {
  it("defaults the template app to Lumen (chrome: glass) when nothing is saved", async () => {
    expect(DEFAULT_APP_STYLE).toBe("lumen");
    expect(currentAppLook().id).toBe("lumen");

    await renderHook(() => useAppStyle());
    await act(async () => {
      await useAppStyleStore.getState().loadStyle();
    });

    expect(useAppStyleStore.getState().style).toBe("lumen");
    expect(useThemeStore.getState().treatmentOverrides.chrome).toBe("glass");
  });

  it("honours a saved Refined preference and lets users toggle back to Lumen", async () => {
    await AsyncStorage.setItem(APP_STYLE_STORAGE_KEY, "refined");

    await renderHook(() => useAppStyle());
    await act(async () => {
      await useAppStyleStore.getState().loadStyle();
    });

    expect(useAppStyleStore.getState().style).toBe("refined");
    expect(useThemeStore.getState().treatmentOverrides.chrome).toBeUndefined();

    await act(() => {
      useAppStyleStore.getState().setStyle("lumen");
    });

    expect(useThemeStore.getState().treatmentOverrides.chrome).toBe("glass");
  });

  it("applies a saved Lumen lit: glass chrome and lit surfaces, and Lumen turns the surfaces flat again", async () => {
    await AsyncStorage.setItem(APP_STYLE_STORAGE_KEY, "lumen-lit");

    await renderHook(() => useAppStyle());
    await act(async () => {
      await useAppStyleStore.getState().loadStyle();
    });

    expect(useAppStyleStore.getState().style).toBe("lumen-lit");
    expect(useThemeStore.getState().treatmentOverrides).toEqual({ chrome: "glass", surface: "lit" });

    await act(() => {
      useAppStyleStore.getState().setStyle("lumen");
    });

    expect(useThemeStore.getState().treatmentOverrides).toEqual({ chrome: "glass" });
  });
});
