# Changelog

All notable changes to `@mrmeg/email` are documented here. This project adheres
to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.2.0]

To upgrade from 0.1.0, search the app for these and change what turns up:

- **Blocks, links or brands that went through JSON.** They are refused. Store the
  data and the brand's input, and call the functions where the email renders.
  `trustedHtml` is refused after a copy (`{ ...block }`) as well.
- **A brand changed after `defineEmailBrand`.** It is frozen, and a changed copy
  is checked on every render. Pass the change to `defineEmailBrand`.
- **`toSesV2Input` with several `to` addresses.** Pass `multipleRecipients: true`,
  or send one email each.
- **A custom palette.** Text on the code box and the details panel is checked too;
  the error names the pair. Darken or lighten that colour.
- **`invite` with a `joinCode` that has spaces or other characters.** It throws;
  use letters, digits, hyphens or underscores.
- **Whole `*Copy` translations.** Add the new words listed under Added.
- **Tests that match the HTML or an `invite` subject.** Both changed.

Then look at `mrmeg-email preview` and store the Cognito templates again
(`mrmeg-email cognito`, or `bun run auth:emails` in the Expo template).

### Added

- `emailThemeFromKit`, and `spacing`, `fontSizes`, `tones` and per-corner
  `radius` on the brand.
- Copying: `copyable` details rows, `brand.copyPage` and `copyCodeUrl`,
  `codeDetectionWarnings`, Copy buttons and every variant in the preview.
- `unlinkUserText`; `literalText` and `noTracking` on `renderEmail`.
- `cognitoMessage(brand, purpose?)`: a checked message for a CustomMessage
  Lambda trigger, with `{####}` exactly once.
- Copy for the new cases: `invite` `someone` and `unnamedGroup`, `receipt`
  `moreItems`, `opsAlert` `summaryMissing` and `linkLabel`, `contactFormRelay`
  `replyHintNoAddress`. A translation typed as a whole `*Copy` needs them.
- `mrmeg-email --brand` takes a module whose default export is a function that
  returns the brand, for a brand built on use.
- Brand fields that change an email's shape: `layout: "open"` (no card),
  `codeLook` (`box`, `line`, `highlight`), `scheme: "dark"`, a radius per corner,
  a whole font stack as a list, and the colours `buttonBorder`, `highlight`,
  `highlightText` and `rule`.
- `sender: { name, color }` on `renderEmail` and every product-mode template: the
  business an email is sent for leads it, in its own colour with readable ink.
- `ruled` block: one or two labelled cells a row, between firm lines.
- `readableInk(color)`.
- `emailThemeFromKit(tokens, { layout, scheme })` fits the colours to an open
  layout or a dark-only product.
- A copy of the dark layer for Outlook.com and the Outlook apps, so they show the
  brand's dark colours instead of their own recolouring.

### Security

- **Breaking:** every block and link must be built by its function, and a brand
  by `defineEmailBrand`; parsed JSON shaped like one is refused. So is any copy of
  a `trustedHtml` block.
- **Breaking:** a brand is frozen, and every render checks each field that reaches
  a style, an attribute or a header.
- `toSesV2Input` refuses a header name with a line break, a space or a colon.
- **Breaking:** `toSesV2Input` takes more than one `to` only with
  `multipleRecipients: true`, and only dot-atom addresses.
- Encoded words (`=?…?=`) are defused in subjects and sender names.
- `mailto:` links take one address and at most a subject and body;
  `support.email` cannot carry recipients.
- Errors no longer echo tokens, codes or unbounded input.
- Two quadratic patterns are linear, and URLs stop at 8,000 characters.
- Hosts with invisible characters, internal suffixes and 6to4 are refused.
- U+001F and a bad stored locale can no longer stop an email, and padding can no
  longer cut out the sentence beside it.
- `invite.joinCode` must be a code: up to 32 letters, digits, hyphens or
  underscores, at most 8 of them digits.
- Token links opt out of SES click tracking (`noTracking`).
- The code email says not to share the code.
- The CLI does not write through symbolic links.
- `invite`'s inviter, group and note, and the names in `welcome` and `letter`,
  can no longer carry a link, and are capped.
- Links to private, link-local and reserved addresses, shorthand IPv4,
  `*.localhost` and `localhost.` are refused.
- A line or paragraph separator in a quote can no longer start an unquoted line
  of the text part.
- `contactFormRelay` only sets Reply-To to an address that can safely be one.

### Changed

- `invite`'s subject is "Invitation to {product} from {inviter}".
- Lists are `ul` and `ol`, details labels are row headers, long words wrap, the
  header name always reads on the page, and a second heading is 18 px (was 17).
- A quote's attribution is `> `-prefixed in the text part.
- An unknown `footerCopy` word or placeholder throws; an undefined one keeps the
  default.
- Templates no longer throw for their data's words or length: `{{` is text (no
  zero-width space is inserted any more), long text is cut, and a receipt shows
  50 items and "And N more". A `{{` in `options.copy` now throws.
- `contactFormRelay` no longer throws on a malformed address, nor `opsAlert` on
  an empty summary or a url no button can carry.
- `toSesV2Input` refuses over 50 recipients and header values SES would reject.
- `defineEmailBrand` also refuses `heading`, `text` or `muted` under 4.5:1 on
  `inset`, the fill of the code box and the details panel, and a callout's tint
  leaves room for links as well as text.
- `assertCognitoTemplates` counts only ASCII spaces and line breaks as
  whitespace. `cognitoTemplates` writes a no-break space as `&#160;`, so copy
  that uses one still passes.
- The footer, fine print and a quote's `cite` are 14 px (they were 12 and 13).
- `quote` blocks now indent without a left rule and render attribution on its own muted line without an em dash.

### Fixed

- `toSesV2Input` encodes a From name outside ASCII given in `options.from`, as it
  always did for the brand's.
- Under `dir="rtl"`, a letter, its footer, the values in `details` and the quote's
  indent sit on the right sides.
- A quote's `cite`, a `code` value and `footerNote` stay on one line of the
  plain-text part.

## [0.1.0]

First release.

### Added

- `defineEmailBrand`: name, https origin, light and dark logo, colours (the
  `@mrmeg/expo-ui` defaults, checked at 4.5:1), fonts with system fallbacks,
  radius, From, Reply-To, support, legal name and postal address.
- Blocks: `heading`, `paragraph`, `list` (ordered or not), `divider`,
  `finePrint`, `callout` (`info`, `success`, `warning`, `danger`), `button`,
  `code`, `details` (with an optional quantity column and total), `quote`,
  `image`, `signature`, `trustedHtml`; inline `bold` and `link`.
- `renderEmail`: product and letter layouts as presentation tables with inline
  light styles, a dark-mode layer and a phone rule; a real plain-text part;
  List-Unsubscribe headers; refusals for non-https links, bulk mail without an
  unsubscribe URL or postal address, bad subjects, unfilled `{{` and HTML over
  100 KB.
- Default templates: `verificationCode`, `magicLink`, `passwordReset`,
  `invite`, `welcome`, `receipt`, `subscriptionNotice`, `accountDeletion`,
  `notification`, `contactFormRelay`, `contactFormReceipt`, `opsAlert`,
  `letter`, each with overridable words and sample data.
- `cognitoTemplates` and `assertCognitoTemplates` for a Cognito user pool.
- `toSesV2Input` for SES v2 `SendEmail`.
- The `mrmeg-email` bin: `preview` and `cognito`.
