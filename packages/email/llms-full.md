<!-- Generated from LLM_USAGE.md and README.md by `bun run docs:email`. Edit those. -->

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

# @mrmeg/email

Branded HTML and plain-text email, as pure functions over strings. Define the
brand once (name, origin, logo, colours, footer), build an email from a handful
of blocks or take one of the default templates, and get back the subject,
the HTML, the text part, the From and Reply-To, and the unsubscribe headers. The
HTML is the kind every client renders: nested presentation tables, inline light
styles, one dark-mode layer, no web fonts, no scripts.

It sends nothing. Hand the result to SES (`toSesV2Input` builds the `SendEmail`
input), Resend, Postmark or any other transport.

**Status:** on npm.

```bash
bun add @mrmeg/email
```

No dependencies and no peers. The main entry imports no Node built-in, no DOM
and no React, so it runs unchanged in Node, Bun, Convex, Cloudflare Workers and
Lambda. The `mrmeg-email` bin (previews, Cognito files) needs Node 20+ or Bun.

## Contents

- [A first email](#a-first-email)
- [The brand](#the-brand)
- [Default templates](#default-templates)
- [Blocks and `renderEmail`](#blocks-and-renderemail)
- [What it refuses](#what-it-refuses)
- [Sending](#sending)
- [Cognito](#cognito)
- [Previews and the CLI](#previews-and-the-cli)
- [Writing email words](#writing-email-words)
- [Translations](#translations)
- [Developing this package](#developing-this-package)

## A first email

```ts
import { defineEmailBrand, verificationCode } from "@mrmeg/email";

const brand = defineEmailBrand({
  name: "Acme",
  url: "https://acme.com",
  from: { email: "hello@acme.com" },
  support: { email: "support@acme.com" },
});

const email = verificationCode(brand, { code: "482913", purpose: "signIn" });
// email.subject  "Your Acme sign-in code"
// email.html, email.text, email.from ('"Acme" <hello@acme.com>'), email.replyTo, email.headers
```

Define the brand once, in one module, and import it everywhere: every email of
the app then carries the same product name, From name and footer.

## The brand

```ts
defineEmailBrand({
  name: "Acme",                               // header, footer, From name
  url: "https://acme.com",                    // absolute https origin
  logo: {                                     // optional; without it the name is the header
    url: "https://acme.com/email/logo.png",   // serve at twice the display size
    darkUrl: "https://acme.com/email/logo-dark.png",
    width: 48,
    height: 48,
    alt: "Acme",                              // default: the name
  },
  colors: { light: { accent: "#0F766E" }, dark: { accent: "#5EEAD4", accentText: "#042F2E" } },
  fonts: { sans: "Inter", heading: "Inter", mono: "JetBrains Mono" },
  radius: 14,                                 // card; inset 12, button 10. Or { card, inset, button }
  spacing: { xl: 40 },                        // any space step; the layout follows
  fontSizes: { body: 16 },                    // any type step; line heights follow
  tones: { light: { success: "#166534" } },   // callout hues
  copyPage: "https://acme.com/copy",          // optional; see Copying
  from: { email: "hello@acme.com" },          // name defaults to the brand name
  replyTo: "support@acme.com",                // default: support.email
  support: { email: "support@acme.com", url: "https://acme.com/help" },
  legalName: "Acme Inc.",
  address: "1 Example Street, Springfield",   // one line; bulk mail needs it
});
```

It validates and fills defaults, and throws with the field named:

- `url`, `logo.url`, `logo.darkUrl` and `support.url` must be absolute `https`
  on a public host. `http://localhost:3000` is refused: no reader can open it.
- `logo.width` is at most 520 px, the card's width; the logo also shrinks to
  fit a narrower screen.
- Colours are `#rgb` or `#rrggbb`. In both schemes, `accentText` on `accent`,
  `text`, `heading`, `muted` and `link` on `card`, `muted` on `page`, and `text`,
  `heading` and `muted` on `inset` must reach 4.5:1 (WCAG contrast, computed
  here).
- `name`, `legalName`, `address` and `from.name` are single lines; addresses
  are addresses.
- A font is one family name, which goes first in the stack with the system stack
  behind it, or a list that is the whole stack and ends in `serif`, `sans-serif`
  or `monospace`. Nothing is loaded: most readers will not have your app's font,
  so list the faces they do have.

`EmailColors` has `page`, `card`, `border`, `heading`, `text`, `muted`,
`accent`, `accentText`, `link`, `inset` and `insetBorder`. Four more follow
another colour until you set them: `buttonBorder` (`accent`), `highlight`
(`inset`), `highlightText` (`heading`) and `rule` (`insetBorder`). The defaults
(`DEFAULT_EMAIL_COLORS`) are the `@mrmeg/expo-ui` kit's default light and dark
colours, so an email reads like the app's own sign-in screen. Callout tints are
derived from the brand for each scheme and stepped until their text and links
read at 4.5:1.

### Making it look like your app

Two apps with the same card in two colours still look like one template. These
change the shape, and every default template follows them:

| Brand field | What it does |
|---|---|
| `layout: "open"` | no card: the name or logo, the words and the footer all start at the start of the line, on the page; `details` loses its panel. `text`, `heading` and `link` must then read on `page` too |
| `codeLook` | `box` (default), `line` (the code large, with nothing around it) or `highlight` (large, on `colors.highlight`) |
| `fonts.heading: ["Georgia", "Times New Roman", "serif"]` | a serif, condensed or rounded heading from faces readers have |
| `radius: { card: 0, inset: 0, button: 26 }` | each corner by itself; a number scales all three |
| `colors.*.buttonBorder` | a 2 px edge around the button |
| `scheme: "dark"` | sends `colors.dark` to every reader, for a product that is only ever dark. `colors.light` is refused; the logo's `darkUrl` is used |

```ts
defineEmailBrand({
  name: "Acme Field",
  url: "https://field.acme.com",
  layout: "open",
  radius: 0,
  codeLook: "highlight",
  fonts: { heading: ["Helvetica Neue", "Helvetica", "Arial", "sans-serif"] },
  colors: {
    light: { page: "#FFFFFF", highlight: "#FFD100", highlightText: "#111111", rule: "#111111" },
    dark: { highlight: "#FFD100", highlightText: "#111111" },
  },
});
```

A product that sends for other businesses passes `sender` (to `renderEmail`, or
in a template's options). The business's name leads on a band in its own colour,
the button takes that colour, and your product stays in the footer:

```ts
receipt(brand, data, { sender: { name: "Marsh Lane Flowers", color: "#2F6B4F" } });
```

Any colour is safe: the ink on it is black or white, whichever reads at 4.5:1,
and a colour that would vanish into the page gives way to the brand's button
colours. `sender` changes the picture, not the words: the default copy still says
"contact Acme support" and "bought something from Acme", so override `copy` and
`footerCopy` where the reader should turn to the business. Set From ("Marsh Lane Flowers via
Acme") and Reply-To where you send.

### Following the app's design

`emailThemeFromKit` turns design tokens into brand fields, so the brand never
repeats them:

```ts
import { defineEmailBrand, emailThemeFromKit } from "@mrmeg/email";
import { spacing } from "@mrmeg/expo-ui/constants/spacing";

const brand = defineEmailBrand({
  name: "Acme",
  url: "https://acme.com",
  ...emailThemeFromKit({ colors: brandColors, shape: brandShape, fonts: brandFonts, spacing }),
});
```

| Token | In the email |
|---|---|
| `surfaceSunken`, `card`, `muted` | page, card, code box and details panel |
| `foreground`, `textDim`, `mutedForeground` | headings, body, footer and labels |
| `primary`, `primaryForeground`, `link` | button, its label, links |
| `border`, `borderStrong` | card and rules, panel edges |
| `success`, `warning`, `destructive` | callout tints |
| `shape.card`, `shape.button` | corners (up to 40 px) |
| `spacing` `xxs` to `xl`, `rowPaddingY` | every padding and gap; a button stays at least 44 px tall |
| `fontSizes` `xl`, `lg`, `body`, `base` | title, section heading, body, details and footer |
| `fonts` | asked for first; nothing is loaded |

It never throws. A colour that is not hex keeps the default, and a text colour
under 4.5:1 is nudged until it reads, so a theme change cannot stop sign-in mail.

For the open layout or a dark-only product, name it here so the colours are
fitted to it: `emailThemeFromKit(tokens, { layout: "open", scheme: "dark" })`.

In the Expo template this is done: edit `shared/config/brandTheme.ts`, or run
`bun run init --primary "#7C3AED"`, and the app and its emails both follow.

## Default templates

Each is `(brand, data, options?) => RenderedEmail`, built only from the blocks
below. Its words are an exported `*Copy` object; `options.copy` replaces any of
them, field by field. Every template exports `*Sample` data too, which the
previews use.

| Template | Used for | Data |
|---|---|---|
| `verificationCode` | sign-up, sign-in, email change and reset codes | `code`, `purpose?` (`signUp`, `signIn`, `emailChange`, `passwordReset`; without it the words stay generic) |
| `magicLink` | one-tap sign-in link | `url` |
| `passwordReset` | reset by link (by code: `verificationCode`) | `url` |
| `invite` | someone invited you to a household, team or workspace | `inviterName`, `groupName`, `groupKind?`, `url?` and/or `joinCode?`, `note?` |
| `welcome` | first email after sign-up | `name?`, `steps?` (up to three: a string or `{ label, url }`), `url?` |
| `receipt` | a purchase, ticket order or invoice | `items` (`{ label, amount, quantity? }`), `rows?`, `total`, `url`, `reference?`, `date?`, `paymentMethod?` |
| `subscriptionNotice` | `trialEnding`, `renewed`, `paymentFailed`, `canceled` | `kind`, `plan`, `url`, `date?`, `amount?` |
| `accountDeletion` | `scheduled` (with the date and a way to cancel) and `finalized` | `stage`, `date?`, `cancelUrl?` (both required when scheduled) |
| `notification` | a title, paragraphs or blocks, an optional button | `title`, `body`, `action?`, `subject?`, `preheader?`, `footerNote?`, `kind?`, `unsubscribe?` |
| `contactFormRelay` | a site visitor's message to the owner | `name`, `email`, `message`, `topic?`, `page?`, `fields?`; Reply-To is the visitor |
| `contactFormReceipt` | the copy to the visitor saying it arrived | none |
| `opsAlert` | an internal failure alert | `service`, `summary`, `details?`, `url?`, `at?`, `environment?` |
| `letter` | a personal note, signed | `subject`, `body`, `signature`, `greetingName?`, `action?`, `preheader?`, `footerNote?`, `kind?`, `unsubscribe?` |

```ts
import { receipt } from "@mrmeg/email";

const email = receipt(brand, {
  items: [
    { label: "General admission", quantity: 2, amount: "$80.00" },
    { label: "Booking fee", amount: "$4.00" },
  ],
  total: "$84.00",
  reference: "A-1042",
  url: "https://acme.com/orders/A-1042",
});
```

Amounts and dates are strings: format them in the reader's locale and currency
before they reach the template.

Notes on a few of them:

- `verificationCode` is shaped for one-time-code detection (see
  [Cognito](#cognito)): "verification code is" sits directly before the code,
  in the body and the preheader, and the code is the only run of digits in the
  email. So it says "expires shortly", never "in 10 minutes", and the postal
  address stays out of its footer.
- `contactFormRelay` escapes everything the visitor typed, keeps their line
  breaks, cuts a long name to fit the subject, and sets Reply-To to the visitor,
  so a reply goes straight to them.
- `contactFormReceipt` takes no data and repeats nothing the visitor typed. A
  form that mails the sender a copy of their own message is an open relay:
  anyone can type someone else's address and a spam message, and your domain
  delivers it. The receipt only says the message arrived.
- What a template is given is someone's words, so it never stops the email. A
  `{{` in it is text, shown as typed (never feed a rendered email through a
  template engine such as an SES stored template, which would evaluate it).
  Text that is too long is cut with "…", a subject at 140 characters, and a
  receipt shows 50 items and "And N more".
- Words a user picks that reach another inbox under your brand cannot carry a
  link: in `invite` (inviter, group, note) and in the `welcome` and `letter`
  names, URLs are dropped, a dot that would make a link becomes a space
  (`evil.test` reads `evil test`, and so `Node.js` reads `Node js`), and
  invisible formatting goes. Names stop at 40 characters, groups at 60, notes
  at 500. Anything else you pass, such as a notification's body, is shown as
  given: filter it yourself when another user wrote it.
- `contactFormRelay` shows an address that cannot be a Reply-To (not an
  address, or outside ASCII) and leaves Reply-To off, saying so in the email.
- `opsAlert` always renders: an empty summary gets stand-in words and a `url`
  no button can carry (an internal host) is shown as text.

## Blocks and `renderEmail`

For anything the templates do not cover, build the email from blocks. Blocks
are plain data; every string is escaped when the email renders.

```ts
import { button, callout, details, heading, link, list, paragraph, renderEmail } from "@mrmeg/email";

const email = renderEmail({
  brand,
  mode: "product",          // or "letter"
  kind: "transactional",    // or "bulk": needs unsubscribe.url and brand.address
  subject: "Your Acme export is ready",
  preheader: "Download it within seven days.",
  footerNote: "You're getting this because you asked for an export in Acme.",
  blocks: [
    heading("Your export is ready"),
    paragraph("Download it from ", link("your account", "https://acme.com/account"), "."),
    callout("warning", "The link stops working after seven days."),
    list(["Open the file in Numbers or Excel", "Keep it somewhere safe"], { ordered: true }),
    details([{ label: "Rows", value: "1,204" }, { label: "Size", value: "88 KB" }]),
    button("Download export", "https://acme.com/exports/abc"),
  ],
});
```

| Block | Renders |
|---|---|
| `heading(text)` | the first is the title; later ones are section headings |
| `paragraph(...inline)` | body text; inline is a string, `bold(text)` or `link(label, url)` |
| `list(items, { ordered? })` | bullets, or numbered steps when `ordered` |
| `divider()` | a hairline |
| `finePrint(...inline)` | small, muted text |
| `callout(tone, ...inline)` | a tinted box for the one thing the reader must not miss; `tone` is `info`, `success`, `warning` or `danger` |
| `button(label, url)` | one filled button, a table cell Outlook fills too; a text link in letter mode |
| `code(value)` | the one-time code, in the brand's `codeLook`: one unbroken text node, `letter-spacing` for the gaps, `user-select: all`; any string, so `{####}` passes |
| `details(rows, total?)` | label and value rows in an inset panel, labels as row headers; a row's `quantity` adds a column; `copyable: true` makes a value fixed-width and selects it whole on tap |
| `ruled(rows)` | a form's cells between 2 px lines in `colors.rule`, like a job ticket: each row holds one or two `{ label, value, note? }` cells |
| `quote(text, cite?)` | someone else's words, line breaks kept |
| `image({ url, alt, width, height })` | an https image at a fixed size |
| `signature({ name, role? })` | a name and role |
| `trustedHtml(html, text)` | the one escape hatch: HTML inserted as written and **not sanitised**, so never anything a user typed. It refuses a few tags (`<script>`, `<style>`, `<iframe>`…) to catch a mistake; handlers, `javascript:` links and broken markup all pass. Named so a reviewer can find every use |

`product` mode is the product's own voice: the page background, the logo (or
the name), one card up to 520 px, the footer under it. `letter` mode is mail
written as from a person: no card, reading-size text from the start of the
line, buttons as text links, a signature, a quiet footer. Both mirror under
`dir="rtl"`.

`RenderedEmail` is `{ subject, html, text, headers, from, replyTo }`:

- `text` is a real plain-text part: headings as lines, links and buttons as
  `Label: URL`, details as `Label: value`, the same footer.
- `headers` carries `List-Unsubscribe` (`<url>`, and `<mailto:…>` when given)
  and `List-Unsubscribe-Post: List-Unsubscribe=One-Click` when `unsubscribe` is
  set. The one-click URL must accept a POST (RFC 8058).
- `from` is `"Name" <address>` (an RFC 2047 encoded word for a name outside
  ASCII), or `undefined` without `brand.from`.

The footer always names the sender ("Sent by Acme", linked to the origin) and,
when set, the legal name, the address, a support line, and "Unsubscribe" and
"Email preferences".

## Security

What the package enforces:

- Every string is escaped. A block, a link or a brand counts only when this
  package's functions built it, so parsed JSON cannot forge one. Store or queue
  the data and the brand's input, and build from them. A copy of a `trustedHtml`
  block is refused too.
- A brand is frozen, and every render checks each of its fields that reaches a
  style, an attribute or a header, so a changed copy cannot carry markup.
- Subjects and sender names cannot hold encoded words; addresses and `mailto:`
  links cannot smuggle recipients; more than one `to` needs
  `multipleRecipients: true`.
- Errors never echo a URL's path or query, or the text around a bad placeholder.
- The templates with token links opt out of SES click tracking
  (`ses:no-track`). With your own, pass `noTracking: true`.

What stays with the app:

- **Build links from a configured origin, never the request's Host or
  `X-Forwarded-Host`.** A forged header otherwise puts a working reset token in
  a link to the attacker's site, signed by your brand.
- **Look the recipient up on the server.** Never pass `to` from a request body.
- **`copy` is code, not data.** Its placeholders are filled, so user text in it
  could pull the code into a subject.
- **Filter one user's words before they reach another** with
  `unlinkUserText(value, max)`, wherever a template does not already.
- **Pass `literalText: true` to `renderEmail`** when blocks hold what someone
  typed. Otherwise typing `{{` stops that email, a security notice included.
- **Keep each typed value in its own span or row**:
  `paragraph("New sign-in from ", bold(device), ". If this wasn't you, reset your password.")`.
  Inside one string, padding in the value could push your warning out.
- **`welcome` step URLs are links under your brand**: take them from your code,
  never from a request. Receipt labels, plan names and notification titles are
  shown as given, and a mail client may link a domain in them.
- **Pass `noTracking: true`** to `notification` or `letter` when the action's
  link carries a token.
- **Rate-limit every send** by recipient, sender and network. The package keeps
  no state, so it cannot.
- `opsAlert` sends error text as given: strip secrets first.

## Copying

Email runs no scripts, so:

| To copy | What to use |
|---|---|
| A sign-in code | `code(value)`: one tap selects it whole; iOS offers it on the keyboard. |
| A password, id or reference | `details([{ label, value, copyable: true }])` |
| A coupon or join code | `copyCodeUrl(brand, value)`: `paragraph(link("Copy code", url))` opens `brand.copyPage`, a page you build that reads `#code=` and has a Copy button. `invite` adds it by itself |
| An email's HTML, text or subject | the buttons in `index.html` from `mrmeg-email preview` |

`copyCodeUrl` takes only capitals, digits and hyphens with at least one
capital and at most 8 digits, 4 to 32 characters. Hold the page to the same rule,
so no one can link to a sentence or a command shown on your domain, and never put
a sign-in code in a URL.
`codeDetectionWarnings(brand)` names brand fields whose digits compete with a
code for iOS one-tap fill; the preview prints them.

## What it refuses

`renderEmail`, and so every template, throws with the block and field named
(`renderEmail: blocks[3] (button).url must be an absolute https URL, got
"http://…"`) when:

- a link, button or image is not absolute `https` on a public host (private,
  loopback and link-local addresses and `*.localhost` are not), or names a
  user before the host (`https://acme.com@evil.example/`); `mailto:` is fine in a
  `link`. `allowInsecureUrls: true` lets loopback hosts through for local
  development; nothing else ever passes. The trimmed URL that passed is the one
  written into the email.
- `kind: "bulk"` has no `unsubscribe.url` or the brand no `address`;
- the subject is empty or over 140 characters (line breaks become spaces);
- any string has an unfilled `{{` (a template engine's leftover); quotes are
  exempt, since they are someone else's words;
- the HTML passes 100 KB (Gmail clips a message at about 102 KB).

Templates cut or keep their data where `renderEmail` would refuse its subject,
text or size (see [Default templates](#default-templates)); URLs and codes are
checked all the same. They refuse their own missing data, and a `copy` override
that names a word the template does not have, holds a `{{` or has a
`{placeholder}` it cannot fill.

## Sending

With the AWS SDK:

```ts
import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import { toSesV2Input, verificationCode } from "@mrmeg/email";

const ses = new SESv2Client({ region: "us-east-1" });
const email = verificationCode(brand, { code, purpose: "signUp" });
await ses.send(new SendEmailCommand(toSesV2Input(email, { to: user.email, configurationSet: "transactional" })));
```

With `fetch`, where the SDK does not fit (a Worker, a Convex action): the same
object is the JSON body of `POST /v2/email/outbound-emails`, signed with SigV4,
for example by [`aws4fetch`](https://github.com/mhart/aws4fetch):

```ts
import { AwsClient } from "aws4fetch";

const aws = new AwsClient({ accessKeyId, secretAccessKey, region: "us-east-1", service: "ses" });
const response = await aws.fetch("https://email.us-east-1.amazonaws.com/v2/email/outbound-emails", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(toSesV2Input(email, { to: user.email })),
});
if (!response.ok) throw new Error(`SES ${response.status}: ${await response.text()}`);
```

`toSesV2Input(rendered, { to, from?, replyTo?, configurationSet? })` returns
`FromEmailAddress`, `Destination.ToAddresses`, `ReplyToAddresses`,
`Content.Simple` (`Subject`, `Body.Html`, `Body.Text`, all UTF-8, and `Headers`)
and `ConfigurationSetName`. It throws when there is no From (neither
`brand.from` nor `options.from`), when `options.from` is not an address or
`Name <address>`, on a malformed address, and on an address outside ASCII
(write the domain in punycode, `xn--…`, and use an ASCII local part). Other
transports take `subject`, `html`, `text`, `from`, `replyTo` and `headers` as
they are.

`to` is one address unless `multipleRecipients: true` is passed.
Every address in `to` is shown to every recipient. To keep recipients from
seeing each other, send one email per address. An email with `List-Unsubscribe`
(bulk mail) must go one recipient per send, each with their own unsubscribe
URL, so `toSesV2Input` refuses a `to` list for it. It also refuses what SES
would: over 50 recipients, and a header outside printable ASCII or over 995
characters.

## Cognito

A Cognito user pool sends its own code emails from two stored templates:
`VerificationMessageTemplate` (sign-up confirmation, password reset and
attribute verification) and
`AdminCreateUserConfig.InviteMessageTemplate` (the invitation for admin-created
users). `cognitoTemplates(brand)` renders both through the same layout. Both
need the pool to send through SES.

Email-code sign-in and email MFA do not use either: their template is
`EmailMfaConfiguration` in `SetUserPoolMfaConfig`. Cognito refuses it while MFA
is off, and setting it where it is absent turns on email as a second factor, so
set it only where it already exists; otherwise use `cognitoMessage` below.

```ts
import { cognitoTemplates } from "@mrmeg/email";

const { verification, invite } = cognitoTemplates(brand);
// verification.subject, verification.html, invite.subject, invite.html
```

| Placeholder | Filled by Cognito with |
|---|---|
| `{####}` | the code, or the temporary password in the invite |
| `{username}` | the username, invite only |

Cognito's rules, which `cognitoTemplates` checks (`assertCognitoTemplates`):

- The verification body contains `{####}` exactly once; the invite body contains
  `{####}` and `{username}` exactly once each. Cognito fills one, so the
  verification preheader leaves the code out (a `copy.verification.preheader`
  with `{code}` is refused).
- A body is at most 20,000 characters; a subject at most 140, plain text.
- Every character matches Cognito's message pattern
  (`[\p{L}\p{M}\p{S}\p{N}\p{P}\s*]*`); the first one that does not is named
  (a zero-width joiner in a brand name, `U+200D`, is one). Only ASCII spaces
  count as whitespace, so `cognitoTemplates` writes a no-break space as `&#160;`.
- Cognito sends the HTML as it is, so it is the same table layout with inline
  light styles and the three `<style>` blocks. Images must be absolute `https`
  URLs.

One verification template serves several kinds of code, so its words stay
generic ("Your Acme verification code"). Cognito does not fill `{####}` in a
subject, so the code cannot go there. To vary the words per event or language,
and to brand sign-in codes, use Cognito's CustomMessage Lambda trigger with
`cognitoMessage(brand, purpose?, options?)`. Do not call `verificationCode`
with the placeholder there: its preheader repeats the code, and Cognito fills
`{####}` once.

```ts
import { cognitoMessage, type VerificationPurpose } from "@mrmeg/email";

const PURPOSES: Record<string, VerificationPurpose> = {
  CustomMessage_SignUp: "signUp",
  CustomMessage_ResendCode: "signUp",
  CustomMessage_Authentication: "signIn",
  CustomMessage_ForgotPassword: "passwordReset",
  CustomMessage_UpdateUserAttribute: "emailChange",
  CustomMessage_VerifyUserAttribute: "emailChange",
};

export const handler = async (event: { triggerSource: string; response: { emailSubject?: string | null; emailMessage?: string | null } }) => {
  const purpose = PURPOSES[event.triggerSource];
  if (purpose) {
    const { subject, html } = cognitoMessage(brand, purpose);
    event.response.emailSubject = subject;
    event.response.emailMessage = html;
  }
  return event; // anything else (the admin invite) keeps the pool's template
};
```

Store the templates with Terraform or by hand from files:

```bash
bun run mrmeg-email cognito --brand ./email-brand.mjs --out cognito-email
```

Use `bun run`, never a downloading runner: the bin's name is not the package's,
so where the package is not installed those download and run whatever anyone
published as `mrmeg-email`, with your AWS credentials in its environment.

In the Expo template, `bun run auth:emails` renders them with the starter's
brand and updates the pool (`--dry-run` to only render and check). If a step
fails it says which emails were stored, how to finish and how to go back.

The sign-in code email is stored apart from the others, with
`set-user-pool-mfa-config`. Cognito accepts it only on the Essentials or Plus
tier, with the pool's own SES sender, with MFA `OPTIONAL` or `ON`, and with a
recovery route besides `verified_email`. The sender's name is the pool's
`EmailConfiguration.From`, not the brand's.

### Code detection, AutoFill and copying

Email clients run no scripts, so a "copy" button is impossible. What works is
shaping the message so the phone recognises the code:

- **iOS Mail (iOS 17+)** detects one-time codes and offers them on the keyboard
  when an app field is marked `textContentType="oneTimeCode"` /
  `autoComplete="one-time-code"`; detected codes also get tap-to-copy. The
  template keeps detection reliable: "verification code is" directly before the
  code in the body and the preheader (in the Cognito template, the body only:
  Cognito fills one `{####}`); the code as the only run of digits (no
  dates, phone numbers, postal address or "expires in 10 minutes"); the code as
  one unbroken text node with `letter-spacing` for the gaps, so the copied
  value has no spaces; and `user-select: all` on the code cell.
- **Android** has no email-to-app code autofill; its autofill reads SMS only.
  Long-press copy works in every mobile client.

## Previews and the CLI

```bash
mrmeg-email preview [--brand <module>] --out <dir>   # <template>.html and .txt for every template, and index.html
mrmeg-email cognito [--brand <module>] --out <dir>   # verification-code.html, verification-code.subject.txt, invite.html, invite.subject.txt
```

`preview` writes every template, the other forms of those that have several,
Cognito's two, and an `index.html` with Copy buttons for each subject, HTML and
text.

`--brand` is a module whose default export is an `EmailBrand`, the input to
`defineEmailBrand`, or a function that returns either; without it the sample brand, Acme, is used. Where the
sample data names Acme in its words, a preview for another brand shows that
brand's name instead. Open
`index.html` at phone and desktop width, in light and dark, before shipping a
brand change. In the Expo template, `bun run email:preview` writes
`.email-preview/` with the starter's brand.

The CLI is the only file in the package that touches the file system.

## Writing email words

The default templates follow these rules; follow them in your own copy too.

- Sentence case, short sentences, no exclamation marks, no "click here".
- No "Success" or "Error" as a message: say what happened.
- One action per email: at most one button.
- Say what happens if the reader does nothing ("If you didn't ask for this,
  ignore this email; nothing changes").
- The subject names the product and the thing: "Your Acme sign-in code",
  "Your Acme receipt".
- A `footerNote` says in one sentence why the reader got the email.
- A code email names no other number.

## Translations

The package ships English. Translate with `options.copy` (every template's
words, `{placeholders}` included), `options.footerCopy` (`footerCopy`: the
footer's words) and `options.lang` (`lang` on `<html>`):

```ts
contactFormReceipt(brand, {}, {
  lang: "es",
  copy: { subject: "Recibimos tu mensaje", heading: "Recibimos tu mensaje", body: "Gracias por escribir a {product}." },
  footerCopy: { sentBy: "Enviado por {product}" },
});
```

## Developing this package

```bash
bun run docs:email                 # llms-full.md, from LLM_USAGE.md and this file
bun run pkg email typecheck        # src and tests, then the main entry again with no Node, Bun or DOM types
bun run pkg email test
bun run pkg email build
bun run pkg email consumer-smoke   # pack, install in a bare Node project, render, run the bin, typecheck with no Node types
```

Tests pin escaping in every block, each refusal, the text part, the dark layer,
every template at its minimum data and under 100 KB, `copy` overrides, the
Cognito limits, the SES input and the CLI, and a snapshot of the
`verificationCode` HTML so layout changes are deliberate (update it with
`bun run --cwd packages/email test -u` and look at the previews).

## License

MIT
