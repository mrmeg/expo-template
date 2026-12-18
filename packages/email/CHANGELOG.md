# Changelog

All notable changes to `@mrmeg/email` are documented here. This project adheres
to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- `quote` blocks now indent without a left rule and render attribution on its own muted line without an em dash.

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
