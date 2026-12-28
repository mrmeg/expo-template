---
components: [BottomSheet, BottomSheetTrigger, BottomSheetContent, BottomSheetHandle, BottomSheetHeader, BottomSheetBody, BottomSheetFooter, BottomSheetClose]
use-for: "Mobile-first modal sheets"
instead-of: "Custom absolute-position sheets"
---

# BottomSheet

The platform's own sheet through `@expo/ui` (SwiftUI `.sheet()` on iOS, Material 3 `ModalBottomSheet` on Android, HTML `<dialog>` on web). The platform owns gestures and keyboard avoidance, so `swipeEnabled`, `avoidKeyboard` and `dismissKeyboardOnDrag` are accepted and ignored.

- Keyboard: the sheet lifts or shrinks its content so `Footer` ends at the keyboard. Do not nest a `KeyboardAvoidingView` inside. On Android this needs the app built against `expo-modules-core` 57.0.4 or later (expo/expo#47778); below that `Footer` sits under the keyboard and the sheet warns once in dev. The fix is `npx expo install --fix` and a rebuild, not padding in app code, which would be wrong once the app is rebuilt.
- Taps: `BottomSheet.Content` owns tap-away dismissal and `Body` sets `keyboardShouldPersistTaps="always"` for it, so do not pass `"never"`. Sheet content stays in the screen's React tree although it draws in another window, so a `ScrollView` around the `BottomSheet` with the default `"never"` takes the first tap on any sheet control while a sheet field is focused and blurs the field. With `"handled"` the control fires, but the first tap on the screen is lost after a Back swipe hid the keyboard and the sheet closed. Give such scroll views `"always"`, or use `Screen scroll` or `DismissKeyboard`.
- Opening the next modal: do it from `onDismissed`, which fires once the sheet is fully gone on every platform. On iOS the sheet is still dismissing when `onOpenChange(false)` fires, and a `Modal` presented then is rejected; a timer only guesses.
- Custom chrome: `BottomSheet.Content` paints the native surface with the card color. For a glass backdrop or other chrome to show through, pass `backgroundStyle={{ backgroundColor: "transparent" }}` and a `style` that clears the content column's fill.
- Close & Handle: `BottomSheet.Close` gives its default `Pressable` `accessibilityRole="button"` and a translated `"Close"` label (`sheet.close`), so an icon-only close is announced by screen readers without extra props; pass `accessibilityLabel` to name it yourself. With `asChild`, the child keeps any role or label it sets itself (and a `Button` keeps its visible `text`/`tx` label) and gets the button role and label only when it has none. `BottomSheet.Handle` uses `sheet.changeHeight` and `sheet.changeHeightHint` and accepts `accessibilityLabel` / `accessibilityHint` overrides. The X the sheet adds itself (when the body scrolls or `closeOnBackdropPress` is `false`) is named by `sheet.close` too; pass `closeLabel` to `BottomSheet` to name it yourself.
- Stacked sheets on web: with a sheet open over another sheet, `@expo/ui` before 58.0.30 closes both on one Escape or one drag down; 58.0.30 and later close only the top one. The fix is `npx expo install --fix`.
