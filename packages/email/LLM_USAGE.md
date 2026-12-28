# LLM Usage: @mrmeg/email

## Imports

Everything is on the root entry, `@mrmeg/email`:

| Group | Names |
|---|---|
| Brand | `defineEmailBrand`, `DEFAULT_EMAIL_COLORS`, `contrastRatio`, `readableInk`, `CALLOUT_TONES`; types `EmailBrand`, `EmailBrandInput`, `EmailColors` |
| Blocks | `heading`, `paragraph`, `list`, `divider`, `finePrint`, `callout`, `button`, `code`, `details`, `ruled`, `quote`, `image`, `signature`, `trustedHtml`; inline `bold`, `link` |
| Render | `renderEmail`, `footerCopy`, `MAX_SUBJECT_LENGTH`, `MAX_HTML_BYTES`; types `RenderEmailInput`, `RenderedEmail`, `EmailSender`, `EmailUnsubscribe` |
| Templates | `verificationCode`, `magicLink`, `passwordReset`, `invite`, `welcome`, `receipt`, `subscriptionNotice`, `accountDeletion`, `notification`, `contactFormRelay`, `contactFormReceipt`, `opsAlert`, `letter`; each with `*Copy` (its words) and `*Sample` (preview data) |
| Cognito | `cognitoTemplates`, `assertCognitoTemplates`, `COGNITO_CODE_PLACEHOLDER` (`{####}`), `COGNITO_USERNAME_PLACEHOLDER` (`{username}`) |
| Sending | `toSesV2Input` |
| Sample | `sampleBrand` (Acme) |
| Bin | `mrmeg-email preview\|cognito [--brand <module>] --out <dir>` |

No dependencies, no peers. The root entry uses no Node built-in, no DOM and no
React: it runs in Node, Bun, Convex, Cloudflare Workers and Lambda.

## Setup

1. One module defines the brand, and every email imports it:
   `export const emailBrand = defineEmailBrand({ name, url, logo?, from, replyTo?, support?, legalName?, address? })`.
   `url` is the public https origin; the logo is an https PNG served at twice
   its display size.
   Give it the app's own shape, not only its colours: `layout: "open"` (no
   card), `codeLook` (`box`, `line`, `highlight`), a `fonts.heading` list of
   faces readers have, `radius: { card, inset, button }`, `scheme: "dark"`.
2. Render: a default template (`receipt(emailBrand, data)`) or
   `renderEmail({ brand, mode, kind, subject, preheader, blocks, footerNote? })`.
3. Send what comes back: `toSesV2Input(email, { to })` for SES v2
   (`new SendEmailCommand(input)`, or the JSON body of a signed `fetch`); other
   transports take `subject`, `html`, `text`, `from`, `replyTo`, `headers`.
4. Look at `mrmeg-email preview --brand <module> --out <dir>` at phone and
   desktop width, light and dark, before shipping a brand change.

## Rules

- Never hand-write email HTML or build it with template strings: use the
  blocks, so every string is escaped once and the layout holds in Outlook and
  Gmail. `trustedHtml(html, text)` is the one escape hatch; keep it rare.
- Never build a link from a URL that can fall back to `localhost`: links,
  buttons and images must be absolute `https` on a public host or the render
  throws. `allowInsecureUrls: true` is for local development only.
- Bulk mail (`kind: "bulk"`, a newsletter or digest) needs
  `unsubscribe: { url }` (a POST-able one-click endpoint) and `brand.address`;
  the render throws without them and adds the List-Unsubscribe headers with them.
- An email sent for another business (a shop, a contractor) passes
  `sender: { name, color }`, so that business leads and the product stays in the
  footer. The default words still name the product, so override `copy` (such as
  `ignore` and `footerNote` in `receipt`) and `footerCopy`. Set From and
  Reply-To for the business where you send.
- One action per email: at most one `button`. Say what happens if the reader
  does nothing. Sentence case, no exclamation marks, no "click here", no
  "Success"/"Error" as a message. Subjects name the product and the thing.
- A code email (`verificationCode`, Cognito) keeps the code the only run of
  digits and "verification code is" right before it: no "expires in 10
  minutes", no numbers in the copy.
- Change words with `options.copy` (per field, `{placeholders}` filled) and
  translate with `copy`, `footerCopy` and `lang`; an unknown field or an
  unfilled `{placeholder}` throws.
- Contact forms: relay the visitor's message to the owner with
  `contactFormRelay` (Reply-To is the visitor) and acknowledge with
  `contactFormReceipt`, which takes no data. Never mail a visitor a copy of
  what they typed: that makes the form an open relay.
- Amounts and dates are preformatted strings in the reader's locale.
- The package sends nothing and keeps no log: retries, suppression and storage
  belong to the app's transport.
