---
components: [InputOTP]
use-for: "Verification code entry"
instead-of: "Several manually managed text inputs"
---

# InputOTP

One component for the whole code, in place of a row of separate inputs.

The hidden input and digit cells read their accessible names through `configureExpoUiI18n` (`otp.input` and `otp.digit`); pass `accessibilityLabel` to name the input yourself, and `cellLabel={(position, total) => …}` to name the cells.

Cells draw their edge in `input`, like `TextInput`. `cellStyle` styles every cell (`borderColor`, `borderWidth`, `borderRadius`, `backgroundColor`) and `focusedStyle`, the name `TextInput` uses, is merged over it on the cell that takes the next digit while the code is focused; the error color still wins over a `borderColor` you set.
