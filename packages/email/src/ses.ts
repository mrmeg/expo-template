/**
 * The SES v2 `SendEmail` input for a rendered email, as a plain object: pass it
 * to `new SendEmailCommand(input)` from `@aws-sdk/client-sesv2`, or JSON-encode it
 * as the body of a signed `POST /v2/email/outbound-emails`. Nothing is sent here.
 */
import { formatAddress, type RenderedEmail } from "./render";
import { assertEmailAddress, assertPlainLine, isSafeAddress, shown } from "./validate";

interface SesContent {
  Data: string;
  Charset: "UTF-8";
}

export interface SesV2SendEmailInput {
  FromEmailAddress: string;
  Destination: { ToAddresses: string[] };
  ReplyToAddresses?: string[];
  Content: {
    Simple: {
      Subject: SesContent;
      Body: { Html: SesContent; Text: SesContent };
      Headers?: { Name: string; Value: string }[];
    };
  };
  ConfigurationSetName?: string;
}

export interface ToSesV2Options {
  /**
   * One address or several. Every recipient sees every address in `to`; send one
   * email per recipient unless they should see each other. An email with
   * `List-Unsubscribe` takes exactly one.
   */
  to: string | readonly string[];
  /**
   * Required for more than one `to`. Without it, a recipient taken from a request
   * body could be an array, and send someone's code or reset link to a second person.
   */
  multipleRecipients?: boolean;
  /** Overrides `rendered.from`; an address, `Name <address>` or `"Name" <address>`. A name outside ASCII is encoded. */
  from?: string;
  /** Overrides `rendered.replyTo`. */
  replyTo?: string | readonly string[];
  /** SES configuration set, for event publishing and suppression. */
  configurationSet?: string;
}

/** SES v2's own limits. */
const MAX_RECIPIENTS = 50;
const MAX_HEADER_VALUE_LENGTH = 995;

const utf8 = (data: string): SesContent => ({ Data: data, Charset: "UTF-8" });

/**
 * A checked address that SES can put in a header as it is. Internationalized
 * addresses need SMTPUTF8, which this input cannot ask for, so the domain must be
 * punycode and the local part ASCII.
 */
function asciiAddress(value: unknown, context: string): string {
  const address = assertEmailAddress(value, context);
  // eslint-disable-next-line no-control-regex -- ASCII test
  if (/[^\x00-\x7F]/.test(address)) {
    throw new Error(`${context} must be ASCII: write the domain in punycode (xn--…) and use an ASCII local part, got ${shown(value)}`);
  }
  if (!isSafeAddress(address)) {
    throw new Error(`${context} must be a plain email address that every mail parser reads alike (dot-atom, no encoded words), got ${shown(value)}`);
  }
  return address;
}

// `Name <address>`: a quoted name (escapes allowed), or an unquoted one without the
// characters that would make it a list or a second address. RFC 2047 encoded
// words, which `formatAddress` writes, are unquoted names.
// The unquoted name takes its trailing spaces, so no two parts compete for one (quadratic).
const NAMED_ADDRESS = /^(?:"((?:[^"\\]|\\.)*)"\s*|([^"<>@,;:\\()[\]]*))<([^<>]*)>$/;
const MAX_FROM_LENGTH = 2000;
/** An RFC 5322 field name: printable ASCII, no space, no colon. */
const HEADER_NAME = /^[!-9;-~]+$/;

/**
 * A From that is an address or `Name <address>`, ready for the header: as it was
 * given, unless the name is outside ASCII, which a header holds only encoded.
 * Throws on any other shape.
 */
function fromHeader(from: string, rendered: string | undefined): string {
  if (from.length > MAX_FROM_LENGTH) throw new Error(`toSesV2Input: from is ${from.length} characters; keep it to ${MAX_FROM_LENGTH}`);
  const value = from.trim();
  if (!/[\s<>"]/.test(value)) return asciiAddress(value, "toSesV2Input: from");
  const named = NAMED_ADDRESS.exec(value);
  if (!named) throw new Error(`toSesV2Input: from must be an address or Name <address>, got ${shown(from)}`);
  const address = asciiAddress(named[3], "toSesV2Input: from");
  const name = named[1] === undefined ? (named[2] ?? "").trimEnd() : named[1].replace(/\\(.)/g, "$1");
  // eslint-disable-next-line no-control-regex -- ASCII test
  return /[^\x00-\x7F]/.test(name) || (name.includes("=?") && from !== rendered) ? formatAddress(name, address) : value;
}

/** Builds the SES v2 `SendEmail` input. Throws when no From is available or an address is malformed. */
export function toSesV2Input(rendered: RenderedEmail, options: ToSesV2Options): SesV2SendEmailInput {
  const from = options.from ?? rendered.from;
  if (!from || from.trim() === "") {
    throw new Error("toSesV2Input: no From address; set brand.from in defineEmailBrand or pass options.from");
  }
  assertPlainLine(from, "toSesV2Input: from");
  const fromEmailAddress = fromHeader(from, rendered.from);

  const toList = typeof options.to === "string" ? [options.to] : [...(options.to ?? [])];
  if (toList.length === 0) throw new Error("toSesV2Input: options.to needs at least one address");
  if (toList.length > 1 && options.multipleRecipients !== true) {
    throw new Error(
      `toSesV2Input: options.to has ${toList.length} addresses; each would see the others and get the same code or link. Pass multipleRecipients: true if that is intended`,
    );
  }
  if (toList.length > MAX_RECIPIENTS) {
    throw new Error(`toSesV2Input: options.to has ${toList.length} addresses; SES takes at most ${MAX_RECIPIENTS} per send`);
  }
  const to = toList.map((address, index) => asciiAddress(address, `toSesV2Input: options.to[${index}]`));
  if (to.length > 1 && Object.keys(rendered.headers).some((name) => name.toLowerCase() === "list-unsubscribe")) {
    throw new Error(
      `toSesV2Input: this email carries List-Unsubscribe, so it goes to one recipient per send; options.to has ${to.length}. Render and send it once per address, each with that recipient's unsubscribe URL`,
    );
  }

  const replySource = options.replyTo ?? rendered.replyTo;
  const replyTo =
    replySource === undefined
      ? []
      : (typeof replySource === "string" ? [replySource] : [...replySource]).map((address, index) =>
          asciiAddress(address, `toSesV2Input: replyTo[${index}]`),
        );

  const headers = Object.entries(rendered.headers).map(([Name, Value]) => {
    if (!HEADER_NAME.test(Name)) {
      throw new Error(`toSesV2Input: header name ${shown(Name)} must be printable ASCII with no spaces or colons`);
    }
    assertPlainLine(Value, `toSesV2Input: header ${Name}`);
    if (!/^[ -~]*$/.test(Value)) {
      throw new Error(`toSesV2Input: header ${Name} must be printable ASCII: percent-encode the URL's path and query, and write its domain in punycode`);
    }
    if (Value.length > MAX_HEADER_VALUE_LENGTH) {
      throw new Error(`toSesV2Input: header ${Name} is ${Value.length} characters; SES allows ${MAX_HEADER_VALUE_LENGTH}`);
    }
    return { Name, Value };
  });

  const input: SesV2SendEmailInput = {
    FromEmailAddress: fromEmailAddress,
    Destination: { ToAddresses: to },
    Content: {
      Simple: {
        Subject: utf8(rendered.subject),
        Body: { Html: utf8(rendered.html), Text: utf8(rendered.text) },
      },
    },
  };
  if (headers.length > 0) input.Content.Simple.Headers = headers;
  if (replyTo.length > 0) input.ReplyToAddresses = replyTo;
  if (options.configurationSet !== undefined && options.configurationSet.trim() !== "") {
    input.ConfigurationSetName = options.configurationSet.trim();
  }
  return input;
}
