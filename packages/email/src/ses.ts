/**
 * The SES v2 `SendEmail` input for a rendered email, as a plain object: pass it
 * to `new SendEmailCommand(input)` from `@aws-sdk/client-sesv2`, or JSON-encode it
 * as the body of a signed `POST /v2/email/outbound-emails`. Nothing is sent here.
 */
import { formatAddress, type RenderedEmail } from "./render";
import { assertEmailAddress, assertPlainLine } from "./validate";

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
  /** Overrides `rendered.from`; an address, `Name <address>` or `"Name" <address>`. A name outside ASCII is encoded. */
  from?: string;
  /** Overrides `rendered.replyTo`. */
  replyTo?: string | readonly string[];
  /** SES configuration set, for event publishing and suppression. */
  configurationSet?: string;
}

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
    throw new Error(`${context} must be ASCII: write the domain in punycode (xn--…) and use an ASCII local part, got ${JSON.stringify(value)}`);
  }
  return address;
}

// `Name <address>`: a quoted name (escapes allowed), or an unquoted one without the
// characters that would make it a list or a second address. RFC 2047 encoded
// words, which `formatAddress` writes, are unquoted names.
const NAMED_ADDRESS = /^(?:"((?:[^"\\]|\\.)*)"|([^"<>@,;:\\()[\]]*?))\s*<([^<>]*)>$/;

/**
 * A From that is an address or `Name <address>`, ready for the header: as it was
 * given, unless the name is outside ASCII, which a header holds only encoded.
 * Throws on any other shape.
 */
function fromHeader(from: string): string {
  const value = from.trim();
  if (!/[\s<>"]/.test(value)) return asciiAddress(value, "toSesV2Input: from");
  const named = NAMED_ADDRESS.exec(value);
  if (!named) throw new Error(`toSesV2Input: from must be an address or Name <address>, got ${JSON.stringify(from)}`);
  const address = asciiAddress(named[3], "toSesV2Input: from");
  const name = named[1] === undefined ? (named[2] ?? "") : named[1].replace(/\\(.)/g, "$1");
  // eslint-disable-next-line no-control-regex -- ASCII test
  return /[^\x00-\x7F]/.test(name) ? formatAddress(name, address) : value;
}

/** Builds the SES v2 `SendEmail` input. Throws when no From is available or an address is malformed. */
export function toSesV2Input(rendered: RenderedEmail, options: ToSesV2Options): SesV2SendEmailInput {
  const from = options.from ?? rendered.from;
  if (!from || from.trim() === "") {
    throw new Error("toSesV2Input: no From address; set brand.from in defineEmailBrand or pass options.from");
  }
  assertPlainLine(from, "toSesV2Input: from");
  const fromEmailAddress = fromHeader(from);

  const toList = typeof options.to === "string" ? [options.to] : [...(options.to ?? [])];
  if (toList.length === 0) throw new Error("toSesV2Input: options.to needs at least one address");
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
    assertPlainLine(Value, `toSesV2Input: header ${Name}`);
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
