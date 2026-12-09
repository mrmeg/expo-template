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

beforeEach(async () => {
  await AsyncStorage.clear();
  useThemeStore.getState().setTreatments({});
  useAppStyleStore.setState({ style: DEFAULT_APP_STYLE, hasLoadedStyle: false });
});

afterEach(() => {
  useThemeStore.getState().setTreatments({});
});

describe("appStyleStore", () => {
  it("defaults the template app to Refined (no glass chrome) when nothing is saved", async () => {
    expect(DEFAULT_APP_STYLE).toBe("refined");
    expect(currentAppLook().id).toBe("refined");

    await renderHook(() => useAppStyle());
    await act(async () => {
      await useAppStyleStore.getState().loadStyle();
    });

    expect(useAppStyleStore.getState().style).toBe("refined");
    expect(useThemeStore.getState().treatmentOverrides.chrome).toBeUndefined();
  });

  it("honours a saved Lumen preference and lets users toggle back to Refined", async () => {
    await AsyncStorage.setItem(APP_STYLE_STORAGE_KEY, "lumen");

    await renderHook(() => useAppStyle());
    await act(async () => {
      await useAppStyleStore.getState().loadStyle();
    });

    expect(useAppStyleStore.getState().style).toBe("lumen");
    expect(useThemeStore.getState().treatmentOverrides.chrome).toBe("glass");

    await act(() => {
      useAppStyleStore.getState().setStyle("refined");
    });

    expect(useThemeStore.getState().treatmentOverrides.chrome).toBeUndefined();
  });
});
