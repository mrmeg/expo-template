---
components: [StyledText, SerifText, SansSerifText, MonoText, SerifBoldText, SansSerifBoldText, DisplayText, TitleText, HeadingText, SubheadingText, BodyText, CaptionText, LabelText, EyebrowText]
use-for: "Theme-aware typography"
instead-of: "Raw `Text` with hardcoded styles"
---

# StyledText

- Selection: inside an app-owned `Pressable`, pass `selectable={false}` on every platform, since control chrome shows no selection cursor (kit controls already do this). On Android text is not selectable by default, because a selectable `Text` takes input focus and hides the keyboard; pass `selectable` to opt copyable content in, such as a code or an address.
- `EyebrowText` (`semantic="eyebrow"`) labels the data it names, such as a stat's label or a field's caption. Above a heading it repeats or decorates the title, and that kicker is one of the first things that makes a screen read as generated.
- The default sans, Allo, has no italic, so `italic` on it is synthesized. Its contextual alternates turn a typed `->` into an arrow.
- Custom fonts set through `setFonts` also need their PostScript names (`postScript`), because iOS text fields resolve fonts by that name; see [TextInput](TextInput.md).
