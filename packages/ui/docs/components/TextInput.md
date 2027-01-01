---
components: [TextInput]
use-for: "Text entry with label, helper/error text, clear, password reveal, dictation"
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

## Dictation

`dictation` adds a microphone button that types what is said, at the caret. Words still being worked out show in a line under the text; only final ones reach `onChangeText`. Press again to stop.

```tsx
<TextInput label="Note" multiline dictation value={note} onChangeText={setNote} />
```

The button appears only where it can work, and never on a secure, disabled or numeric field:

| Where | Needs |
|---|---|
| iOS, Android | `expo-speech-recognition` 58 (Expo SDK 58) in the build |
| Web | A browser with the Web Speech API (Chrome, Edge, Safari), on HTTPS |
| Anywhere else | `transcribe`, and something to record with: `MediaRecorder` on web, `expo-audio` and `expo-file-system` on native |

On web, a server that sends `Permissions-Policy: microphone=()` forbids it for everyone: send `microphone=(self)`. The template's server does.

Without these the field is the plain one, so it is safe to set everywhere. Add the package and its two permission sentences, then build again:

```sh
npx expo install expo-speech-recognition
```

```json
["expo-speech-recognition", {
  "microphonePermission": "Lets you speak instead of typing.",
  "speechRecognitionPermission": "Turns what you say into text with Apple's service when your iPhone can't do it by itself."
}]
```

### Where a voice goes

It stays on the device wherever the device can recognise it, and one dictation never changes from there to a service. Before it goes anywhere else, the person is asked:

| Where | On the device | Otherwise |
|---|---|---|
| iOS | The phone's own language, on phones that support it. Only the microphone is asked for | Apple's service, after iOS's own question |
| Android | Android 13 and later, with the language on the phone. The first time it is missing, the phone is asked to fetch it | The phone's speech service (usually Google), after a sheet that names it |
| Web | Browsers with on-device recognition (`processLocally`) | The browser maker's service, after a sheet that names it |
| `transcribe` | | Your server, after a sheet that names `service` |

A yes is remembered per service, on this device. A no to `transcribe` is too, and takes the button away; a no to the system's service is for that time only. `resetDictationConsent()` from `@mrmeg/expo-ui/lib/dictationConsent` forgets them, for a privacy setting or a shared device. Say in your privacy policy, and in the stores' data forms, which of these your app uses.

It listens until the person stops, the field goes or is disabled, or the app leaves the screen. A screen that opens over the field does not take the field away, so turn it off there, or it goes on with its button out of sight:

```tsx
const focused = useIsFocused(); // expo-router
<TextInput label="Note" dictation={focused} value={note} onChangeText={setNote} />
```

A second press while it is still opening calls it off. The kit keeps no sound: a recording for `transcribe` is a minute at most, and its file is deleted as soon as it has been read or dropped.

### `transcribe`

For a device with no recogniser. The kit records, and your function returns the text:

```tsx
<TextInput
  label="Note"
  dictation
  transcribe={{ service: "OpenAI", transcribe: ({ audio, mimeType, language }) => sendToMyServer(audio, mimeType, language) }}
/>
```

`audio` is base64. `service` is who receives the voice in the end, as the question names them. If your server keeps the text (`@mrmeg/ops` does, 30 days), set `textKeptDays`: the sheet says so. Keep the key on your server, and leave `transcribe` out while the server has none, so nobody is offered what would fail. A recogniser that fails does not fall back to this.

- `locale` is what the person speaks, a BCP 47 tag; the device's language by default.
- `onDictationError` gets a `DictationError` with a `code`. The field already says it in words, so use it for logs, not for a second message.
- The button's names, the question and the errors are `dictation.*` in `configureExpoUiI18n`.
- A test that renders a field with `dictation` shows no button under Jest, where no native module exists.
