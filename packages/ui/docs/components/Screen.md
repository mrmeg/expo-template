---
components: [Screen]
use-for: "Page container with required safe-area `edges`, one horizontal inset, optional scroll"
instead-of: "Hand-rolled `useSafeAreaInsets` padding, `SafeAreaView` per screen"
---

# Screen

Every screen root is a `Screen`; the rules for `edges`, `scroll`, `padded` and the one 16 pt inset are under Screen layout in `LLM_USAGE.md`, and a complete screen is the example in [`Item.md`](Item.md#minimal-examples).

- Under `<UIProvider webDocumentScroll>`, `scroll` on web renders a page the browser scrolls instead of a scroll view, so mobile toolbars collapse. `scrollProps` and `scrollComponent` then apply on native only; listen on `window` for web scroll. Inside `WebDocumentScrollOff` (every kit overlay's content) it stays a `ScrollView`.
- With `scroll`, a button works on the first tap while the keyboard is up, and a tap beside one closes the keyboard (`keyboardShouldPersistTaps="handled"`). Pass another value in `scrollProps` to change it.
- A screen with its own scroller (a `FlatList`, a scroll view inside a keyboard-avoiding view) leaves `"bottom"` out of `edges` and adds `useWindowInsets().bottom` to the scroller's `contentContainerStyle`. With `"bottom"` on the non-scrolling frame the list stops 34 pt above the screen edge and its rows are cut off there instead of passing under the home indicator.
- Under a navigator with a transparent header (through `ScreenChromeContext`), `Screen` adds the header's height to its top padding when `"top"` is not in `edges`. Pass `headerInset="none"` when an inner `FlatList` applies that inset to its own content, so rows scroll under the header instead of starting below it.
