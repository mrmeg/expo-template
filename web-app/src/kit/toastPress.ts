/** The attribute on the toast's host element (`Notifications.tsx`). */
export const TOAST_HOST = 'data-toast-host'

/**
 * Whether a press landed on the toast. The toast floats above every overlay,
 * so to a dialog a press on it is a press outside, and dismissing a toast
 * would close the dialog under it. Overlays ask this first and stay open.
 */
export function isToastPress(event: Event): boolean {
  const target = event.target
  return target instanceof Element && target.closest(`[${TOAST_HOST}]`) !== null
}
