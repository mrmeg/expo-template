# @mrmeg/email

Branded HTML and plain-text email, as pure functions over strings. Define the
brand once (name, origin, logo, colours, footer), build an email from a handful
of blocks or take one of thirteen default templates, and get back the subject,
the HTML, the text part, the From and Reply-To, and the unsubscribe headers. The
HTML is the kind every client renders: nested presentation tables, inline light
styles, one dark-mode layer, no web fonts, no scripts.

It sends nothing. Hand the result to SES (`toSesV2Input` builds the `SendEmail`
input), Resend, Postmark or any other transport.

**Status:** not on npm yet. Its first release is pending, so the command below
does not resolve today. This repo uses it as a workspace package
(`"@mrmeg/email": "workspace:*"`) for its Cognito emails (`bun run auth:emails`)
and its previews (`bun run email:preview`).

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
  radius: 14,                                 // card; inset 12, button 10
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
- Text from outside the app that looks like a template (`{{name}}` in an error,
  a visitor's name or topic) is split with a zero-width space in `opsAlert`,
  `contactFormRelay` and `invite`, so it reads the same and is not taken for an
  unfilled placeholder. A quoted message or note is kept exactly as typed.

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
| `details(rows, total?)` | label and value rows in an inset panel; a row's `quantity` adds a column, so an order reads item, quantity, amount |
| `ruled(rows)` | a form's cells between 2 px lines in `colors.rule`, like a job ticket: each row holds one or two `{ label, value, note? }` cells |
| `quote(text, cite?)` | someone else's words, line breaks kept |
| `image({ url, alt, width, height })` | an https image at a fixed size |
| `signature({ name, role? })` | a name and role |
| `trustedHtml(html, text)` | the one escape hatch: HTML inserted as written (no `<script>`, `<style>`, `<link>`, `<iframe>`, `<object>`, `<embed>`, `<form>`), and its text for the text part. Named so a reviewer can find every use |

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

## What it refuses

`renderEmail`, and so every template, throws with the block and field named
(`renderEmail: blocks[3] (button).url must be an absolute https URL, got
"http://…"`) when:

- a link, button or image is not absolute `https` on a public host, or names a
  user before the host (`https://acme.com@evil.example/`); `mailto:` is fine in a
  `link`. `allowInsecureUrls: true` lets loopback hosts through for local
  development; nothing else ever passes. The trimmed URL that passed is the one
  written into the email.
- `kind: "bulk"` has no `unsubscribe.url` or the brand no `address`;
- the subject is empty or over 140 characters (line breaks become spaces);
- any string has an unfilled `{{` (a template engine's leftover); quotes are
  exempt, since they are someone else's words;
- the HTML passes 100 KB (Gmail clips a message at about 102 KB).

Templates also refuse their own missing data, and a `copy` override that names
a word the template does not have or a `{placeholder}` it cannot fill.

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

Every address in `to` is shown to every recipient. To keep recipients from
seeing each other, send one email per address. An email with `List-Unsubscribe`
(bulk mail) must go one recipient per send, each with their own unsubscribe
URL, so `toSesV2Input` refuses a `to` list for it.

## Cognito

A Cognito user pool sends its own code emails from two stored templates:
`VerificationMessageTemplate` (every code email: sign-up confirmation,
email-code sign-in, password reset, attribute verification) and
`AdminCreateUserConfig.InviteMessageTemplate` (the invitation for admin-created
users). `cognitoTemplates(brand)` renders both through the same layout:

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
  light styles and the two `<style>` blocks. Images must be absolute `https`
  URLs.

Cognito sends one verification template for every kind of code, so its words
stay generic ("Your Acme verification code"). It does not fill `{####}` in a
subject, so the code cannot go there. To vary the words per event or language,
use Cognito's CustomMessage Lambda trigger with `verificationCode` and its
`purpose`.

Store the templates with Terraform or by hand from files:

```bash
bunx mrmeg-email cognito --brand ./email-brand.mjs --out cognito-email
```

In the Expo template, `bun run auth:emails` renders them with the starter's
brand and updates the pool (`--dry-run` to only render and check).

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
