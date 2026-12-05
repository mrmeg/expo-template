/**
 * The SES v2 `SendEmail` input for a rendered email, as a plain object: pass it
 * to `new SendEmailCommand(input)` from `@aws-sdk/client-sesv2`, or JSON-encode it
 * as the body of a signed `POST /v2/email/outbound-emails`. Nothing is sent here.
 */
import type { RenderedEmail } from "./render";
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
  /** One address or several. */
  to: string | readonly string[];
  /** Overrides `rendered.from`; an address or `"Name" <address>`. */
  from?: string;
  /** Overrides `rendered.replyTo`. */
  replyTo?: string | readonly string[];
  /** SES configuration set, for event publishing and suppression. */
  configurationSet?: string;
}

const utf8 = (data: string): SesContent => ({ Data: data, Charset: "UTF-8" });

/** Builds the SES v2 `SendEmail` input. Throws when no From is available or an address is malformed. */
export function toSesV2Input(rendered: RenderedEmail, options: ToSesV2Options): SesV2SendEmailInput {
  const from = options.from ?? rendered.from;
  if (!from || from.trim() === "") {
    throw new Error("toSesV2Input: no From address; set brand.from in defineEmailBrand or pass options.from");
  }
  assertPlainLine(from, "toSesV2Input: from");

  const toList = typeof options.to === "string" ? [options.to] : [...(options.to ?? [])];
  if (toList.length === 0) throw new Error("toSesV2Input: options.to needs at least one address");
  const to = toList.map((address, index) => assertEmailAddress(address, `toSesV2Input: options.to[${index}]`));

  const replySource = options.replyTo ?? rendered.replyTo;
  const replyTo =
    replySource === undefined
      ? []
      : (typeof replySource === "string" ? [replySource] : [...replySource]).map((address, index) =>
          assertEmailAddress(address, `toSesV2Input: replyTo[${index}]`),
        );

  const headers = Object.entries(rendered.headers).map(([Name, Value]) => {
    assertPlainLine(Value, `toSesV2Input: header ${Name}`);
    return { Name, Value };
  });

  const input: SesV2SendEmailInput = {
    FromEmailAddress: from.trim(),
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
