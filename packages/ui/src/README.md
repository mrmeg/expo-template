# Source map

For working on `@mrmeg/expo-ui`. To use it in an app, read
[`../LLM_USAGE.md`](../LLM_USAGE.md) instead. This file is not published.

## Folders

| Folder | Holds | Public |
| --- | --- | --- |
| `components/` | The components and their props. Most share their doc's name in `../docs/components/`; `Media.md` and `MediaLibrary.md` each cover several files | Yes: `components/<Name>` |
| `hooks/` | Theme, shape, motion and platform hooks | Yes: `hooks/<name>` |
| `state/` | Theme store, looks, scopes, toasts | Yes: `state/<name>` |
| `constants/` | Colors, fonts, spacing, motion tokens | Yes: `constants/<name>` |
| `lib/` | Helpers apps may import, plus private ones | Only what the export map does not set to `null` |
| `internal/` | Parts of the three largest components | No: no export path reaches it |
| `fonts/` | Bundled faces and the opt-in face maps | Yes: `fonts/allo-friendly`, `fonts/allo-round` |
| `icons/` | The Lucide snapshot | Read by `expo-ui-icons` |

## Where to change what

Start at `components/<Name>.tsx`. Three families continue in `internal/`:

| To change | Open |
| --- | --- |
| Drawer API, root state, Trigger, Header, Body, Footer, Close | `components/Drawer.tsx` |
| Drawer as a modal: slide, swipe, backdrop, Escape and Back | `internal/drawer/OverlayContent.tsx` |
| Drawer as a rail: width, hover | `internal/drawer/RailContent.tsx` |
| What the Drawer parts share | `internal/drawer/context.ts` |
| TextInput API, and the iOS and Android field | `components/TextInput.tsx`, then `components/nativeTextField.*` |
| TextInput on web | `internal/textInput/WebTextInput.tsx` |
| Dictation: the button, the line under the text, the question, what ends it | `internal/dictation/DictationTextInput.tsx` |
| Dictation: states, restarts, when a recording is sent | `lib/dictation.ts`, which imports no React |
| Dictation: who recognises, and when sound may leave the device | `internal/dictation/recognizer.native.ts` (iOS, Android), `recognizer.ts` (web) |
| TextInput sizes, styles, colors, and the label and icons both fields draw | `internal/textInput/shared.tsx` |
| How the native field reads `style` | `internal/textInput/nativeValues.ts` |
| MediaViewer API, paging, chrome, keys | `components/MediaViewer.tsx` |
| MediaViewer zoom and pan | `internal/mediaViewer/ImagePage.tsx`, math in `lib/mediaZoom.ts` |
| MediaViewer video page | `internal/mediaViewer/VideoPage.tsx` |
| What the MediaViewer pages share | `internal/mediaViewer/shared.ts` |

Code several components share lives in `lib/`, except the video helpers:

| To change | Open |
| --- | --- |
| The layer a modal overlay draws in, and what TalkBack may not reach behind it | `lib/modalLayer.tsx`; the page's side is in `UIProvider` |
| A Drawer's screen-reader focus on open and close, and `returnFocusRef` on phones | `lib/screenReaderFocus.ts` |
| `returnFocusRef` on web | `lib/webModalFocus.ts` |
| How a menu, select or popover fades and scales, and its touch layers | `lib/floatingMotion.ts` |
| Menu and select rows: fill, padding, disabled look, close on press | `lib/menuItemHighlight.ts` |
| Dialog and AlertDialog together: surface, layers, title, description | The shared parts at the top of `components/Dialog.tsx` |
| What of a dialog scrolls when it is too tall | `internal/dialog/CardLayout.tsx`, its sums in `fit.ts` |
| Buttons as a row or a column, in a dialog's footer and in `ButtonRow` | `internal/dialog/FooterLayout.tsx` |
| The fading controls and screen-reader check of Video and MediaViewer | `components/videoPlayback.tsx` |
| What grows how far with the system text size | `lib/largeText.ts`; text itself in `components/StyledText.tsx` |
| Contrast math | `lib/colorContrast.ts`; `hooks/useTheme.ts` wraps it for apps |

## Near copies: change them together

These repeat each other. A fix in one usually belongs in the other.

| Code | Repeated in |
| --- | --- |
| `DropdownMenuContent` in `components/DropdownMenu.tsx` | `SelectContent` in `components/Select.tsx` |
| `useFloatingMotion` in `lib/floatingMotion.ts` | `components/Tooltip.tsx`, which leaves faster |
| `components/Checkbox.tsx` | `components/RadioGroup.tsx` |
| `components/Toggle.tsx` | `components/ToggleGroup.tsx` |
| Trigger and Content in `components/Accordion.tsx` | `components/Collapsible.tsx` |
| The touch handlers in `components/keyboardDismiss.ts` | The second responder in the same file |
| `parseArgs` and the exit path in `../bin/expo-ui-agents.mjs` | `../bin/expo-ui-icons.mjs` |

## Before merging two of them

They differ in ways the test suite does not check:

- `{children}` and `{children}{null}` are different trees: the second remounts
  children when their shape changes and shifts every `useId` below it.
- `disabled={false}` and `disabled={undefined}` announce differently on a
  `Pressable`. Do not coerce the value.
- A callback handed to apps keeps a block body. `() => close()` returns what
  the app's handler returned, and inside their `useEffect` React calls that.
- An `asChild` primitive clones its direct child, so markup placed there
  cannot become a wrapper component: `Dialog`'s web overlay once lost its
  `z-index` that way.
- Importing a module registers its `StyleSheet.create` styles on web, and a
  plain object stays an inline style. Moving a style can change either.
- An exported type in `components/` must not name a type from `internal/`: a
  consumer's declaration build cannot reach it. `typecheck` and `build` pass.
- An exported function returning React Native style or ref types may need an
  annotation: `typecheck` passes without one and `build` fails (TS2883).
- The React Compiler can stop optimizing a hook whose handlers moved into a
  helper. No test fails.
- A `__DEV__` warning passed to a helper ships its text in production.
- The CLIs are single files: a copied or `--preserve-symlinks-main` bin
  cannot resolve a sibling import.

## Platform files

`name.native.*`, `name.ios.*` and `name.android.*` replace `name.*` on that
platform. TypeScript checks callers against `name.*`, so change the variants
together. A Jest run that only sets `Platform.OS` still loads the iOS files.
On web six overlay primitives (dialog, alert-dialog, popover, tooltip,
dropdown-menu, select) load through one lazy chunk: components import those
through `components/overlayPrimitives/`, never from `@rn-primitives/`.
