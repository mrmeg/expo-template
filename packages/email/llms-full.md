# @mrmeg/email Full Reference

Package-owned: the brand and its checks (https origins, colour contrast),
blocks, the HTML and plain-text layout (product and letter modes, the dark
layer, the phone rule, the footer), the refusals, thirteen default templates
with their English words and sample data, the two Cognito templates, the SES
v2 `SendEmail` input, and the `mrmeg-email` bin. App-owned: the brand's values,
the logo files and the origin that serves them, the transport and its
credentials, retries, suppression lists, any log of what was sent, the
unsubscribe endpoint, and translations.

Entrypoint: `.` only; bin `mrmeg-email`. The root imports no Node built-in, no
DOM and no React; only the bin (`dist/cli.js`) touches the file system.

## Brand

`defineEmailBrand(input: EmailBrandInput): EmailBrand`. Input: `name`
(single line), `url` (absolute https origin, trailing slash dropped), `logo?`
(`{ url, darkUrl?, width, height, alt? }`: https URLs, whole px, width 1–520 and height 1–600, `alt`
defaults to the name), `colors?` (`{ light?, dark? }` partial `EmailColors`,
`#rgb` or `#rrggbb`), `fonts?` (`{ sans?, heading?, mono? }` family names;
`heading` defaults to `sans`; system fallbacks appended, nothing loaded),
`radius?` (0–40, default 14; inset `round(r·6/7)`, button `round(r·5/7)`),
`from?` (`{ name?, email }`, name defaults to the brand name), `replyTo?`
(default `support.email`), `support?` (`{ email?, url? }`), `legalName?`,
`address?` (one line; required for bulk mail).

`EmailColors`: `page`, `card`, `border`, `heading`, `text`, `muted`, `accent`,
`accentText`, `link`, `inset`, `insetBorder`. `DEFAULT_EMAIL_COLORS` equals the
`@mrmeg/expo-ui` default light and dark tokens (`surfaceSunken`, `card`,
`border`, `foreground`, `textDim`, `mutedForeground`, `primary`,
`primaryForeground`, `link`, `muted`, `borderStrong`). Throws when
`accentText`/`accent`, `text`/`card`, `heading`/`card`, `muted`/`card`,
`muted`/`page` or `link`/`card` is under 4.5:1 in either scheme (`contrastRatio`, `relativeLuminance`, `MIN_CONTRAST`). The
result carries `callouts.{light,dark}[tone]` (`{ background, border, text }`),
tinted from the brand and stepped until the text reads at 4.5:1.

## Blocks

Inline: a string, `bold(text)`, `link(label, url)` (https or `mailto:`).
Blocks: `heading(text)`, `paragraph(...inline)`, `list(items, { ordered? })`
(an item is inline or an array of inline), `divider()`, `finePrint(...inline)`,
`callout(tone, ...inline)` (`info | success | warning | danger`),
`button(label, url)` (https only), `code(value)`, `details(rows, total?)` (rows
`{ label, value, quantity? }`; total `{ label, value }`), `quote(text, cite?)`,
`image({ url, alt, width, height })`, `signature({ name, role? })`,
`trustedHtml(html, text)`.

## Render

`renderEmail({ brand, mode, kind, subject, preheader, blocks, unsubscribe?,
footerNote?, lang?, dir?, footerCopy?, allowInsecureUrls? }): RenderedEmail`.
`dir` is `ltr` or `rtl`, by default `rtl` for an `ar`, `he`, `fa` or `ur` `lang`.

- `mode`: `product` (page background, logo or name, a 520 px card, centred
  footer) or `letter` (no card, 16 px left-aligned text up to 560 px, buttons
  as text links, a rule and a left-aligned footer).
- `kind`: `transactional` or `bulk` (needs `unsubscribe.url` and
  `brand.address`).
- `unsubscribe`: `{ url, preferencesUrl?, mailto? }`; adds footer links and the
  `List-Unsubscribe` / `List-Unsubscribe-Post` headers.
- `RenderedEmail`: `{ subject, html, text, headers, from, replyTo }`. `from` is
  `"Name" <address>` or RFC 2047 encoded words of at most 75 characters;
  `undefined` without `brand.from`. In `text`, whitespace in a one-line field
  (heading, paragraph, list item, details, button, image alt, signature)
  collapses to one space; a quote keeps its lines.

Layout: nested `role="presentation"` tables, inline light styles, an MSO
fixed-width wrapper and 96 DPI `OfficeDocumentSettings`, `color-scheme` metas, a
hidden preheader, `lang` and `dir` on `<html>`, and two `<style>` blocks: the
600 px phone rules, then the `prefers-color-scheme: dark` layer (class-based,
`!important`). Buttons are a filled table cell with `bgcolor` and
`mso-padding-alt`. A code email leaves the postal address out of its footer
unless it is bulk.

Refusals (thrown, block and field named): a link, button or image not https on
a public host, or with a user before the host (loopback, `127.x.x.x`,
`localhost` or `[::1]`, only with `allowInsecureUrls`); a `mailto:` button; an
empty code; an unknown callout tone; `trustedHtml` with `<script>`, `<link>`,
`<style>`, `<iframe>`, `<object>`, `<embed>` or `<form>`; an unfilled `{{` in
any string but a quote; an empty or over-140-character subject; a `lang` that
is not a language tag; bulk without unsubscribe or address; HTML over 100 KB
(`MAX_HTML_BYTES`).

## Templates

`(brand, data, options?) => RenderedEmail`; `options` is `{ copy?,
footerCopy?, lang?, dir?, allowInsecureUrls? }`. Each exports `<name>Copy` and
`<name>Sample`.

- `verificationCode({ code, purpose? })`: purpose `signUp | signIn |
  emailChange | passwordReset` picks subject, heading and the sentence after
  the code; generic without it. Code has no whitespace.
- `magicLink({ url })`, `passwordReset({ url })`.
- `invite({ inviterName, groupName, groupKind?, url?, joinCode?, note? })`:
  `household | team | workspace` (default team); needs a url or a join code.
- `welcome({ name?, steps?, url? })`: up to three steps, numbered; a step is a
  string or `{ label, url }`; the button opens `url` or the brand origin.
- `receipt({ items, rows?, total, url, reference?, date?, paymentMethod? })`:
  items `{ label, amount, quantity? }`.
- `subscriptionNotice({ kind, plan, url, date?, amount? })`: `trialEnding |
  renewed | paymentFailed | canceled`; `paymentFailed` leads with a warning
  callout.
- `accountDeletion({ stage, date?, cancelUrl? })`: `scheduled` (needs both,
  warning callout, "Keep my account" button) or `finalized`.
- `notification({ title, body, action?, subject?, preheader?, footerNote?,
  kind?, unsubscribe? })`: `body` is a string, a block, or a list of either.
- `contactFormRelay({ name, email, message, topic?, page?, fields? })`: Reply-To
  is the visitor; the name is cut to fit the subject.
- `contactFormReceipt()`: no data; repeats nothing the visitor typed.
- `opsAlert({ service, summary, details?, url?, at?, environment? })`.
- `letter({ subject, body, signature, greetingName?, action?, preheader?,
  footerNote?, kind?, unsubscribe? })`: letter mode.

Text from outside the app (the relay's name, topic, page and fields; opsAlert's
service, summary and details; invite names) has control characters dropped and
`{{` split by a zero-width space. A quote (the relay's message, an invite note)
is kept exactly as typed.

## Cognito

`cognitoTemplates(brand, { copy?: { verification?, invite? }, footerCopy?,
lang?, dir? })` returns `{ verification: { subject, html }, invite: { subject, html }
}`. The verification body is `verificationCode` with `{####}` and generic
words; the invite shows `{username}` and `{####}` as details and a sign-in
button to the brand origin. `assertCognitoTemplates` checks each placeholder
appears exactly once (the verification preheader leaves the code out), bodies at
most 20,000 characters, subjects at most 140 with no `<` or `>`, and every
character against Cognito's pattern `[\p{L}\p{M}\p{S}\p{N}\p{P}\s*]*`, naming the
first that fails.

## SES

`toSesV2Input(rendered, { to, from?, replyTo?, configurationSet? })`:
`{ FromEmailAddress, Destination: { ToAddresses }, ReplyToAddresses?,
Content: { Simple: { Subject, Body: { Html, Text }, Headers? } },
ConfigurationSetName? }`, every content part `{ Data, Charset: "UTF-8" }`,
headers as `{ Name, Value }`. Throws without a From, on a From that is not an
address or `Name <address>`, on a malformed or non-ASCII address (punycode
domains, ASCII local parts), and on more than one `to` when the email carries
`List-Unsubscribe`. Every `to` address is shown to every recipient.

## CLI

`mrmeg-email preview [--brand <module>] --out <dir>`: `<template>.html`,
`<template>.txt` (starting `Subject: …`) for every template with its sample
data, and `index.html`. `mrmeg-email cognito [--brand <module>] --out <dir>`:
`verification-code.html`, `verification-code.subject.txt`, `invite.html`,
`invite.subject.txt`. `--brand`'s default export is an `EmailBrand` or its
input; the default is the sample brand, Acme. Exit 2 on a usage error, 1 on any
other.
