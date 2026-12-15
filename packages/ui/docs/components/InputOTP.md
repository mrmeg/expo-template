---
components: [InputOTP]
use-for: "Verification code entry"
instead-of: "Several manually managed text inputs"
---

# InputOTP

One component for the whole code, in place of a row of separate inputs.

The hidden input and digit cells read their accessible names through `configureExpoUiI18n` (`otp.input` and `otp.digit`); pass `accessibilityLabel` to name the input yourself.
