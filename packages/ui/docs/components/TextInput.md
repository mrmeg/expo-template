---
components: [TextInput]
use-for: "Text entry with label, helper/error text, clear, password reveal"
instead-of: "Raw `TextInput` plus repeated label/error code"
---

# TextInput

Inline slots (`leftElement`, `rightElement`, `clearable`, `showSecureEntryToggle`) sit beside the text inside the field on every platform, so text never runs under them; the automatic error icon is web-only. On web, `inputMode="numeric"` drops any change that is not all digits.

On web the focus ring follows the field's corners: a `borderRadius` or a single corner in `style` or `focusedStyle` shapes both.

On iOS and Android the field is a native host (`@expo/ui`), which shapes what reaches it:

- `style` and `focusedStyle`: only keys that map to the native field apply: `color`, `fontSize`, `fontFamily`, `fontWeight`, `lineHeight`, `letterSpacing`, `textAlign`; width, height, margin, `alignSelf` and flex keys; numeric padding; background, border and `opacity`. The rest are ignored without a warning, such as `fontStyle`, `textTransform`, `textDecoration*`, `fontVariant`, `textShadow*`, `textAlignVertical`, `writingDirection`, `includeFontPadding`, `transform` and shadows. Error border color and disabled opacity win over yours. On a multiline field `rows` / `numberOfLines` win over `style.minHeight` and `style.height`, and the `textAlign` prop over `style.textAlign`; iOS ignores `textAlign: "justify"`. The field's edge moves to `ring` while it has focus, as on web, with no change of width; your `style` or `focusedStyle` `borderColor` replaces it, so an app that passed one for focus keeps its look and can drop it.
- Fonts: iOS resolves `fontFamily` by the font's PostScript name (such as `"AlloSharp-Regular"`), not the `expo-font` alias. The bundled Allo presets supply theirs; an app with its own font adds them once in `setFonts`, for example `setFonts({ families: { sansSerif: { regular: "BrandSans_400Regular", postScript: { regular: "BrandSans-Regular" } } } })`. Font Book's info panel or `fc-scan --format '%{postscriptname}\n' font.ttf` shows the name.
- Accessibility: the visible label and `helperText` are hidden from assistive tech, because the native field's name and hint carry them; `errorText` stays its own element and is announced when it changes. Native tests that query the label or helper text by text need `{ includeHiddenElements: true }`. Built-in control names (clear button, password toggle, web error icon, and native `requiredHint`) go through `configureExpoUiI18n` (`input.*`). A field's own `clearLabel`, `showPasswordLabel`, `hidePasswordLabel`, `errorLabel` (the web error icon) or `requiredHint` wins over the key, for a name that fits the field, such as `clearLabel="Clear search"`.
- Announcements: a `required` field adds `requiredHint` (default `input.required`, read as ", required") to the hint. When a submit fails several fields, their errors are read one after another; `InputOTP` announces its `errorText` the same way. Web names the field with `aria-label`, describes it with `aria-describedby` and marks it `aria-required`; `editable={false}` is `aria-disabled` and `readonly`, so the field keeps its Tab stop and its text can be copied.
- Passwords: iOS uses SwiftUI's `SecureField`. On Android (a package field on `@expo/ui/jetpack-compose`'s `BasicTextField`) `secureTextEntry` declares a password keyboard (`textPassword`, or `numberPassword` for numeric keyboards) masked and revealed, with autocorrect off by default; the placeholder takes the field's font but keeps `placeholderTextColor`.
- `onBlur` on Android fires only after a real focus (the package drops the native field's first-composition blur), so validate on blur directly; a touched-fields guard is unnecessary.

```tsx
<TextInput
  label="Email"
  placeholder="you@example.com"
  autoCapitalize="none"
  keyboardType="email-address"
  errorText={emailError}
/>
```
