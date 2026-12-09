---
components: [TextInput]
use-for: "Text entry with label, helper/error text, clear, password reveal"
instead-of: "Raw `TextInput` plus repeated label/error code"
---

# TextInput

Owns label, helper/error text, clear button, password reveal, numeric filtering, left/right elements.

- `TextInput` renders `leftElement`, `rightElement`, `clearable`, and `showSecureEntryToggle` inside the field's surface as siblings of the native host on iOS and Android, as well as on web; only the automatic error icon remains web-only.
- Native `TextInput` honours the mappable subset of `style` and `focusedStyle`: typography (`color`, `fontSize`, `fontFamily`, `fontWeight`, `lineHeight`, `letterSpacing`, `textAlign`), sizing/layout (`minHeight`, `height`, `maxHeight`, `width`, `minWidth`, `maxWidth`, `margin*`, `alignSelf`, `flex*`), numeric padding (`padding*`), and surface properties (`backgroundColor`, `border*`, `opacity`, with error `borderColor` and disabled `opacity` still winning). Positive `rows` / `numberOfLines` win over `style.minHeight` and `style.height` on multiline fields, and the `textAlign` prop wins over `style.textAlign`. Unsupported keys (`fontStyle`, `textTransform`, `textDecoration*`, `fontVariant`, `textShadow*`, `textAlignVertical`, `writingDirection`, `includeFontPadding`, `transform`, shadows, non-numeric padding, and `textAlign: "justify"` on iOS) are ignored on native.
- On iOS, SwiftUI's `Font.custom` resolves `fontFamily` by PostScript name (such as `"Inter-Regular"`), not an `expo-font` alias (such as `"Inter_400Regular"`). Unrecognized aliases silently fall back to the iOS system font; register the font under its PostScript name or pass the PostScript name in `style={{ fontFamily }}`. On Android, both typed text and the placeholder inherit `textStyle` typography while keeping `placeholderTextColor`.
- `TextInput` on iOS/Android hides its visible label and `helperText` from assistive tech (the native field's name and hint carry them), keeps `errorText` as its own element and announces it when it appears or changes, and speaks `required` as `requiredHint` in the hint: pass a translated `requiredHint` (default `"required"`) on required fields. Native tests that `getByText` a hidden `helperText` or label need `{ includeHiddenElements: true }`; `errorText` queries are unchanged. Web uses `aria-label`, `aria-describedby` and `aria-required`.
- `TextInput` `onBlur` fires only after a real focus on Android (the native field's first-composition blur is dropped in the package); validate on blur directly and do not add a touched-fields guard in app code.

## Minimal Examples

```tsx
import { Button, Switch, TextInput } from "@mrmeg/expo-ui/components";

<TextInput
  label="Email"
  placeholder="you@example.com"
  autoCapitalize="none"
  keyboardType="email-address"
  errorText={emailError}
/>

<Switch checked={enabled} onCheckedChange={setEnabled} variant="ios" />

<Button preset="default" size="lg" fullWidth loading={isSubmitting}>
  Continue
</Button>
```
