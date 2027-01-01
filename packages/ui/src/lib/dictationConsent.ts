/**
 * Whether the person agreed that a speech service gets their voice, per
 * service, on this device. `TextInput`'s `dictation` asks before the first
 * time; `resetDictationConsent()` makes it ask again (a privacy setting, or
 * signing out of a shared device).
 */
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "expo-ui-dictation-consent";

/** For a browser without storage, and for a write that failed: it holds until the app closes. */
let remembered: Record<string, boolean> = {};

async function read(): Promise<Record<string, boolean>> {
  try {
    const raw = Platform.OS === "web" ? globalThis.localStorage?.getItem(KEY) : await AsyncStorage.getItem(KEY);
    const saved: unknown = JSON.parse(raw ?? "{}");
    return { ...(saved && typeof saved === "object" ? (saved as Record<string, boolean>) : null), ...remembered };
  } catch {
    return remembered;
  }
}

/** True or false once answered, undefined before. */
export async function readDictationConsent(service: string): Promise<boolean | undefined> {
  const answers = await read();
  const answer = Object.hasOwn(answers, service) ? answers[service] : undefined;
  return typeof answer === "boolean" ? answer : undefined;
}

export async function saveDictationConsent(service: string, allowed: boolean): Promise<void> {
  const answers = { ...(await read()), [service]: allowed };
  remembered = { ...remembered, [service]: allowed };
  try {
    const raw = JSON.stringify(answers);
    if (Platform.OS === "web") globalThis.localStorage?.setItem(KEY, raw);
    else await AsyncStorage.setItem(KEY, raw);
  } catch {
    // Kept in `remembered`.
  }
}

/** Forget every answer: dictation asks again before a voice leaves the device. */
export async function resetDictationConsent(): Promise<void> {
  remembered = {};
  try {
    if (Platform.OS === "web") globalThis.localStorage?.removeItem(KEY);
    else await AsyncStorage.removeItem(KEY);
  } catch {
    // Nothing was stored.
  }
}
