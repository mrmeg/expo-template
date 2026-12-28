import { useEffect, useRef } from "react";

/**
 * Reports a state the component keeps itself to the app's `on…Change`, as it is
 * committed: two requests to close in one batch (a native sheet asks twice) are
 * one change, and the first value is none. A controlled component is told by its
 * own handler, so it reports nothing here. Internal (the exports map blocks it).
 */
export function useReportUncontrolled<T>(value: T, controlled: boolean, onChange?: (value: T) => void) {
  const reported = useRef(value);
  useEffect(() => {
    if (reported.current === value) return;
    reported.current = value;
    if (!controlled) onChange?.(value);
  }, [value, controlled, onChange]);
}
