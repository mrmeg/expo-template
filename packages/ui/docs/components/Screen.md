---
components: [Screen]
use-for: "Page container with required safe-area `edges`, one horizontal inset, optional scroll"
instead-of: "Hand-rolled `useSafeAreaInsets` padding, `SafeAreaView` per screen"
---

# Screen

The `Screen` rules (explicit `edges`, `scroll`, `padded`, the one 16 pt horizontal inset) are in [`LLM_USAGE.md`](../../LLM_USAGE.md#screen-layout), Screen Layout. A complete screen is the Minimal Example in [`Item.md`](Item.md#minimal-examples).

`scrollComponent` swaps the `ScrollView` for another scroller with the same props (`KeyboardAwareScrollView`, `Animated.ScrollView`). Under `<UIProvider webDocumentScroll>`, `scroll` on web renders a page the browser scrolls instead of a scroll view, so mobile toolbars collapse; `scrollProps` and `scrollComponent` then apply on native only. Inside `WebDocumentScrollOff` (every kit overlay's content) it stays a `ScrollView` ([README](../../README.md#web-document-scrolling)).

`backdrop` renders an optional full-bleed layer behind the screen's content (inheriting `<UIProvider screenBackdrop={...}>` when omitted; pass `backdrop={null}` to opt out). Under web document scrolling, the backdrop sits in the outer frame so `maxWidth` content columns never clip it.

`ScreenChromeContext` (`useScreenChrome`, `useScreenScrollHandler` in `@mrmeg/expo-ui/state`) lets a navigator with an overlaying transparent/auto-hiding header supply `headerInset` and an `onScroll` listener. `Screen` adds `headerInset` to top padding automatically when `"top"` is not in `edges` (pass `headerInset="none"` when an inner `FlatList` pads itself instead) and forwards vertical scroll metrics from `Screen scroll`.
