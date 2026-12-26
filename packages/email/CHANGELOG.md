# Changelog

All notable changes to `@mrmeg/email` are documented here. This project adheres
to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- `mrmeg-email --brand` takes a module whose default export is a function that
  returns the brand, for a brand built on use.

### Changed

- `defineEmailBrand` also refuses `heading`, `text` or `muted` under 4.5:1 on
  `inset`, the fill of the code box and the details panel, and a callout's tint
  leaves room for links as well as text.
- `assertCognitoTemplates` counts only ASCII spaces and line breaks as
  whitespace. `cognitoTemplates` writes a no-break space as `&#160;`, so copy
  that uses one still passes.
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
