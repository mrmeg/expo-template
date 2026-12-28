import { closeOpenOverlays } from "./floatingOverlayRegistry";

export interface CloseFloatingOverlaysOptions {
  /**
   * Also close `Dialog` and `AlertDialog`. Off by default, because a dialog can
   * hold input the user has not saved.
   * @default false
   */
  dialogs?: boolean;
}

/**
 * Closes every open `DropdownMenu`, `Popover`, `Select` and `Tooltip`, and with
 * `dialogs` every open `Dialog` and `AlertDialog`.
 *
 * They are drawn above the whole app, not inside the screen that opened them,
 * and a navigator keeps that screen mounted under the next one. So a menu left
 * open when a link, a notification or browser Back changes the screen floats
 * over the new one. The kit knows no router: call this from the root layout
 * when the pathname changes.
 *
 * ```tsx
 * // Its own component, rendered once in the root layout, before the navigator.
 * function CloseOverlaysOnNavigate() {
 *   const pathname = usePathname();
 *   useEffect(() => closeFloatingOverlays({ dialogs: true }), [pathname]);
 *   return null;
 * }
 * ```
 *
 * Each closes as if the user had: it animates out and calls `onOpenChange`. So a
 * dialog that must outlive the screen stays if its app keeps `open` true. Leave
 * `dialogs` out if a dialog's text must survive a change of screen. `Drawer` and
 * `BottomSheet` always stay open: close those from the screen that owns them.
 */
export function closeFloatingOverlays({ dialogs = false }: CloseFloatingOverlaysOptions = {}): void {
  closeOpenOverlays("popup");
  if (dialogs) closeOpenOverlays("dialog");
}
