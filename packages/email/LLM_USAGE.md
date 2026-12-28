# LLM Usage: @mrmeg/email

## Imports

Everything is on the root entry, `@mrmeg/email`:

| Group | Names |
|---|---|
| Brand | `defineEmailBrand`, `emailThemeFromKit` (design tokens to brand fields), `DEFAULT_EMAIL_COLORS`, `contrastRatio`, `readableInk`, `CALLOUT_TONES`; types `EmailBrand`, `EmailBrandInput`, `EmailColors` |
| Blocks | `heading`, `paragraph`, `list`, `divider`, `finePrint`, `callout`, `button`, `code`, `details`, `ruled`, `quote`, `image`, `signature`, `trustedHtml`; inline `bold`, `link` |
| Render | `renderEmail`, `footerCopy`, `MAX_SUBJECT_LENGTH`, `MAX_HTML_BYTES`; types `RenderEmailInput`, `RenderedEmail`, `EmailSender`, `EmailUnsubscribe` |
| Templates | `verificationCode`, `magicLink`, `passwordReset`, `invite`, `welcome`, `receipt`, `subscriptionNotice`, `accountDeletion`, `notification`, `contactFormRelay`, `contactFormReceipt`, `opsAlert`, `letter`; each with `*Copy` (its words) and `*Sample` (preview data) |
| Cognito | `cognitoTemplates`, `cognitoMessage` (CustomMessage trigger), `assertCognitoTemplates`, `COGNITO_CODE_PLACEHOLDER` (`{####}`), `COGNITO_USERNAME_PLACEHOLDER` (`{username}`) |
| Sending | `toSesV2Input` |
| Copying and user text | `copyCodeUrl`, `codeDetectionWarnings`, `unlinkUserText` |
| Sample | `sampleBrand` (Acme) |
| Bin | `mrmeg-email preview\|cognito [--brand <module>] --out <dir>` |

No dependencies, no peers. The root entry uses no Node built-in, no DOM and no
React: it runs in Node, Bun, Convex, Cloudflare Workers and Lambda.

## Where things are

| To change | Edit in `packages/email/src` |
|---|---|
| A template's words or blocks | `templates/<name>.ts` (its `*Copy` is at the top) |
| A new template | `templates/<name>.ts`, then `templates/index.ts`, `templates/registry.ts`, `scripts/design-system/emailCards.ts`, and a row in the README; tests fail until each is done |
| A new block | `blocks.ts`, then `render/check.ts`, `render/blocksHtml.ts`, `render/plainText.ts` |
| Padding, gaps, type | `render/layout.ts` and `render/blocksHtml.ts`; values come from the brand's tokens, never literals |
| Header, card, dark mode, phone rules | `render/document.ts` |
| The footer | `render/footer.ts` |
| What user text may hold | `text.ts`; template data rules in `renderTemplate.ts` |
| Which URLs and addresses pass | `validate.ts` |
| The app's design in email | not here: `shared/config/brandTheme.ts` |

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
- Template data is never refused for its words or length: `{{` is text and
  long text is cut. Pass what users typed as it is, without trimming it to fit
  or splitting braces. Prefer a template or `quote()` for users' text:
  `renderEmail` itself still throws on `{{` and on size.
- `invite`, and the `welcome` and `letter` names, remove links from what users
  typed. No other field does: filter it when another user wrote it.
- Cognito sign-in codes (email OTP) do not use the verification template. Never
  add `EmailMfaConfiguration` to brand them (it enables a second factor); use
  `cognitoMessage` in a CustomMessage trigger. Never pass `{####}` to
  `verificationCode`.
- Build links from a configured origin, never a request header. Look `to` up on
  the server. Never put user text in `options.copy` or `trustedHtml`.
- In `renderEmail`, pass `literalText: true` when blocks hold user text and
  `noTracking: true` when a link carries a token.
- Build every block and link with its function and every brand with
  `defineEmailBrand`; object literals and parsed JSON are refused.
- A string in a `body` is one paragraph; pass an array for more. Put each value
  someone typed in its own `bold()` span or details row, not inside your
  sentence: padding in it could push the sentence out.
- Do not write colours, spacing or radii into a brand: spread
  `emailThemeFromKit(tokens)`.
- Something to copy: `code()` for a sign-in code, `copyable: true` on a details
  row, `copyCodeUrl` for a coupon or join code. There are no buttons with
  scripts in email.
- Contact forms: relay the visitor's message to the owner with
  `contactFormRelay` (Reply-To is the visitor) and acknowledge with
  `contactFormReceipt`, which takes no data. Never mail a visitor a copy of
  what they typed: that makes the form an open relay.
- Amounts and dates are preformatted strings in the reader's locale.
- The package sends nothing and keeps no log: retries, suppression and storage
  belong to the app's transport.
