---
components: [InputOTP]
use-for: "Verification code entry"
instead-of: "Several manually managed text inputs"
---

# InputOTP

One component for the whole code, in place of a row of separate inputs.

The hidden input and digit cells read their accessible names through `configureExpoUiI18n` (`otp.input` and `otp.digit`); pass `accessibilityLabel` to name the input yourself, and `cellLabel={(position, total) => …}` to name the cells.

Cells draw their edge in `input`, like `TextInput`. `cellStyle` styles every cell (`borderColor`, `borderWidth`, `borderRadius`, `backgroundColor`) and `focusedStyle`, the name `TextInput` uses, is merged over it on the cell that takes the next digit while the code is focused; the error color still wins over a `borderColor` you set.

In a form, pass `fullWidth`: the cells share the container's width at touch-target height, so eight fit a 320 pt phone and six line up with the form's fields and button. The real text field then lies over the cells, so a long press offers Paste, "1234 5678" pastes whole, and a screen reader meets one field in place of a row of buttons (`cellLabel` is not used). `label` draws a label above the cells and names the input; `testID`, `onSubmitEditing` and `returnKeyType` go to the text field.

```tsx
<InputOTP fullWidth label="Sign-in code" length={8} value={code} onChangeText={setCode} onComplete={signIn} />
```
