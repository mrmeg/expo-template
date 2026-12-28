---
components: [Dialog, AlertDialog, DialogTrigger, DialogContent, DialogHeader, DialogFooter, DialogTitle, DialogDescription, DialogClose, AlertDialogTrigger, AlertDialogContent, AlertDialogTitle, AlertDialogDescription, AlertDialogAction, AlertDialogCancel]
also: [AlertDialog]
use-for: "Modal decisions and custom modal content"
instead-of: "Custom modal overlays"
---

# Dialog

- On iOS both dialogs present through React Native's `Modal`, so they stack above any screen, native modal or sheet that contains them; `portalHost` applies on Android and web only. The `Modal` stays presented, and blocks touches to the screen, until the exit fade ends.
- On iOS, `Drawer`, `Popover`, `Select`, `DropdownMenu` and `Tooltip` draw in react-native-screens' `FullWindowOverlay`, which has no view controller. There, `@expo/ui` controls (`TextInput`, `Slider`, `SegmentedControl`) render as empty, unfocusable boxes, and a `Dialog` has nothing to present from. Keep those controls out of the overlays, and render the `Dialog` at screen level, opened from the item's `onPress`.
- The dialog owns keyboard avoidance and tap-away dismissal on iOS and Android: its content sits outside the root avoidance, so it brings its own. Another `KeyboardAvoidingView` inside pads twice, and `DismissKeyboard` inside adds nothing.
- On web, `Dialog`, `AlertDialog`, `Popover`, `DropdownMenu`, `Select` and `Tooltip` load their shared engine lazily. A failed fetch logs once to `console.error`, keeps the trigger and page intact, and retries on the next press or state open; call `preloadOverlays()` from `@mrmeg/expo-ui/lib` when idle to fetch the chunk early.
- An open dialog stays open when the screen changes, unless the app calls `closeFloatingOverlays({ dialogs: true })` on a pathname change (`@mrmeg/expo-ui/lib/floatingOverlays`). It then closes as if the user had, so one whose app keeps `open` true stays.
- A `Dialog` with nothing to add under its title takes `aria-describedby={undefined}` on `Dialog.Content`. Without that or a `Dialog.Description` it warns on web in development. An `AlertDialog` always needs its description.
