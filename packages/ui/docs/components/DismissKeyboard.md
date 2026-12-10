---
components: [DismissKeyboard]
use-for: "Tap-away keyboard dismissal"
instead-of: "Screen-level keyboard handling"
---

# DismissKeyboard

It owns tap-away dismissal: a tap on dead space hides the keyboard on release, and a drag or a second finger cancels. A `ScrollView` of your own inside it needs `keyboardShouldPersistTaps="always"`, or React Native blurs a focused field on its own after a drag that does not scroll. Scrolling keeps the platform's dismissal, and a submit handler calls `dismissKeyboard()` itself.
