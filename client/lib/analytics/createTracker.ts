import AsyncStorage from "@react-native-async-storage/async-storage";
import { createNativeTracker } from "@mrmeg/expo-analytics/native";

import type { ClientEvents } from "@/core/analytics/events";

import type { AppTracker } from "./lazyTracker";
import { trackerOptions } from "./transport";

/**
 * Sessions follow the app's foreground; events not sent yet survive a relaunch.
 * Routes are reported as patterns (`trackRoute`), so no address is read here.
 */
export function createAppTracker(): AppTracker {
  const tracker = createNativeTracker<ClientEvents>({
    ...trackerOptions(() => tracker.setEnabled(false)),
    storage: AsyncStorage,
  });
  return tracker;
}
