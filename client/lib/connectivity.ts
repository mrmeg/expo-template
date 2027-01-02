import { onlineManager } from "@tanstack/react-query";

/**
 * Whether the device has a connection at all. Weak signal still says yes, so a
 * request also needs its own time limit. TanStack Query listens to the browser's
 * own events on web; `connectivity.native.ts` gives it the phone's.
 */
export const isOnline = (): boolean => onlineManager.isOnline();

export const onConnectivityChange = (listener: (online: boolean) => void): (() => void) => onlineManager.subscribe(listener);
