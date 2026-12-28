---
components: [DismissKeyboard]
use-for: "Tap-away keyboard dismissal"
instead-of: "Screen-level keyboard handling"
---

# DismissKeyboard

It owns tap-away dismissal: a tap on dead space hides the keyboard on release, and a drag past 10 points or a second finger cancels. A `ScrollView` of your own inside it (with `scrollable={false}`), or inside an app-level `useKeyboardDismissResponder` boundary, needs `keyboardShouldPersistTaps="always"`, or React Native blurs a focused field on its own after a drag that does not scroll. Scrolling keeps the platform's dismissal (interactive on iOS, on scroll begin on Android), and a submit handler calls `dismissKeyboard()` itself.

Its scroll view centres the content and scrolls when the content is taller than the screen. On a full-screen form, leave the bottom safe-area edge off the frame around it and pass the inset as `contentContainerStyle={{ paddingBottom: insets.bottom }}` (`useWindowInsets()`), so a tall form scrolls under the home indicator. A bottom edge on the frame cuts it off above the indicator.
