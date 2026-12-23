import { useCallback, type RefObject } from "react";
import { Platform } from "react-native";
import { useFocusEffect } from "expo-router";
import { create } from "zustand";

/**
 * The web sidebar's "Search…" opens Explore's search field. The sidebar and
 * the screen share no parent state, and the press may come while Explore is
 * already open, where no navigation happens, so the request waits here until
 * the Explore screen on top takes it.
 */
const useSearchRequest = create<{ pending: boolean }>(() => ({ pending: false }));

/** Ask Explore to focus its search field, now or as soon as it is open. */
export function requestExploreSearch(): void {
  useSearchRequest.setState({ pending: true });
}

/** Explore's half: focuses `field` when a request is waiting and the screen is on top. */
export function useExploreSearchRequest(field: RefObject<{ focus: () => void } | null>): void {
  const pending = useSearchRequest((state) => state.pending);
  useFocusEffect(
    useCallback(() => {
      if (!pending) return;
      useSearchRequest.setState({ pending: false });
      // The document scrolls on web: go to the top first, or the browser
      // brings the field up only as far as under the sticky top bar.
      if (Platform.OS === "web") window.scrollTo(0, 0);
      field.current?.focus();
    }, [pending, field]),
  );
}
