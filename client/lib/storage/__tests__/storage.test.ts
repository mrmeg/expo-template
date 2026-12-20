import AsyncStorage from "@react-native-async-storage/async-storage";
import { clear, getAllKeys, load, loadString } from "../index";

describe("client/lib/storage", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it("reads raw string values without JSON parsing via loadString", async () => {
    await AsyncStorage.setItem("user-theme-preference", "dark");
    await AsyncStorage.setItem("json-key", JSON.stringify({ count: 2 }));

    expect(await loadString("user-theme-preference")).toBe("dark");
    expect(await loadString("json-key")).toBe('{"count":2}');
    expect(await loadString("missing")).toBeNull();
  });

  it("parses JSON values via load and returns null for non-JSON strings", async () => {
    await AsyncStorage.setItem("user-theme-preference", "dark");
    await AsyncStorage.setItem("json-key", JSON.stringify({ count: 2 }));

    expect(await load("user-theme-preference")).toBeNull();
    expect(await load<{ count: number }>("json-key")).toEqual({ count: 2 });
  });

  it("lists keys and clears storage", async () => {
    await AsyncStorage.setItem("a", "1");
    await AsyncStorage.setItem("b", "2");

    expect([...(await getAllKeys())].sort()).toEqual(["a", "b"]);
    await clear();
    expect(await getAllKeys()).toEqual([]);
  });
});
