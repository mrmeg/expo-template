import { onlineManager } from "@tanstack/react-query";
import { addNetworkStateListener, getNetworkStateAsync, type NetworkState } from "expo-network";

// `isConnected`, not `isInternetReachable`: Android says "not reachable" on a
// network where only its own check is blocked. Unknown counts as connected.
const connected = ({ isConnected }: NetworkState) => isConnected !== false;

onlineManager.setEventListener((setOnline) => {
  let heard = false;
  const subscription = addNetworkStateListener((state) => {
    heard = true;
    setOnline(connected(state));
  });
  getNetworkStateAsync()
    .then((state) => {
      if (!heard) setOnline(connected(state));
    })
    .catch(() => undefined);
  return () => subscription.remove();
});

export const isOnline = (): boolean => onlineManager.isOnline();

export const onConnectivityChange = (listener: (online: boolean) => void): (() => void) => onlineManager.subscribe(listener);
