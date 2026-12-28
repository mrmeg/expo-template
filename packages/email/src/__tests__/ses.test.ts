/**
 * @jest-environment node
 *
 * `toSesV2Input`: the SES v2 `SendEmail` shape, from a rendered email.
 */
import { defineEmailBrand, notification, sampleBrand, toSesV2Input, verificationCode } from "../index";

test("builds the SendEmail input from a rendered email", () => {
  const email = verificationCode(sampleBrand, { code: "482913" });
  expect(toSesV2Input(email, { to: "jordan@example.org", configurationSet: "transactional" })).toEqual({
    FromEmailAddress: '"Acme" <hello@acme.example.com>',
    Destination: { ToAddresses: ["jordan@example.org"] },
    ReplyToAddresses: ["support@acme.example.com"],
    Content: {
      Simple: {
        Subject: { Data: "Your Acme verification code", Charset: "UTF-8" },
        Body: { Html: { Data: email.html, Charset: "UTF-8" }, Text: { Data: email.text, Charset: "UTF-8" } },
      },
    },
    ConfigurationSetName: "transactional",
  });
});

test("carries the unsubscribe headers as SES header objects", () => {
  const email = notification(sampleBrand, {
    title: "Weekly summary",
    body: "Here's your week.",
    kind: "bulk",
    unsubscribe: { url: "https://acme.example.com/u/abc" },
  });
  expect(toSesV2Input(email, { to: ["a@example.org"] }).Content.Simple.Headers).toEqual([
    { Name: "List-Unsubscribe", Value: "<https://acme.example.com/u/abc>" },
    { Name: "List-Unsubscribe-Post", Value: "List-Unsubscribe=One-Click" },
  ]);
});

test("an email with List-Unsubscribe goes to one recipient per send", () => {
  const email = notification(sampleBrand, { title: "Weekly summary", body: "Here's your week.", kind: "bulk", unsubscribe: { url: "https://acme.example.com/u/abc" } });
  expect(() => toSesV2Input(email, { to: ["a@example.org", "b@example.org"], multipleRecipients: true })).toThrow(
    /toSesV2Input: this email carries List-Unsubscribe, so it goes to one recipient per send; options\.to has 2/,
  );
  expect(() => toSesV2Input(verificationCode(sampleBrand, { code: "1" }), { to: ["a@example.org", "b@example.org"], multipleRecipients: true })).not.toThrow();
});

describe("From", () => {
  const email = verificationCode(sampleBrand, { code: "1" });

  test.each(["billing@acme.example.com", "Acme Billing <billing@acme.example.com>", '"Acme, Billing" <billing@acme.example.com>', "<billing@acme.example.com>"])(
    "accepts %s",
    (from) => {
      expect(toSesV2Input(email, { to: "a@example.org", from }).FromEmailAddress).toBe(from);
    },
  );

  test.each([
    "Acme Billing",
    "billing@acme.example.com, other@acme.example.com",
    "Acme <billing@acme.example.com> extra",
    "Acme, Billing <billing@acme.example.com>",
    "Acme <billing@acme.example.com",
    "Acme <not-an-address>",
  ])("refuses %s", (from) => {
    expect(() => toSesV2Input(email, { to: "a@example.org", from })).toThrow(/^toSesV2Input: from must be an (address or Name <address>|email address), got /);
  });

  test("refuses a shape that is not an address or Name <address>, with the shape named", () => {
    expect(() => toSesV2Input(email, { to: "a@example.org", from: "Acme Billing" })).toThrow('toSesV2Input: from must be an address or Name <address>, got "Acme Billing"');
  });

  test.each([
    ["Café Ñ <hi@acme.example.com>", "=?UTF-8?B?Q2Fmw6kgw5E=?= <hi@acme.example.com>"],
    ['"Café Ñ" <hi@acme.example.com>', "=?UTF-8?B?Q2Fmw6kgw5E=?= <hi@acme.example.com>"],
    // The quotes and escapes are header syntax, not part of the name.
    ['"Ñ \\"x\\", y" <hi@acme.example.com>', `=?UTF-8?B?${Buffer.from('Ñ "x", y').toString("base64")}?= <hi@acme.example.com>`],
  ])("encodes a name outside ASCII in the override: %s", (from, header) => {
    expect(toSesV2Input(email, { to: "a@example.org", from }).FromEmailAddress).toBe(header);
  });

  test("a brand name outside ASCII, encoded in several words, is a valid From", () => {
    const brand = defineEmailBrand({ name: "Équipe 日本語のチーム ".repeat(4).trim(), url: "https://acme.example.com", from: { email: "hello@acme.example.com" } });
    const rendered = verificationCode(brand, { code: "1" });
    expect(toSesV2Input(rendered, { to: "a@example.org" }).FromEmailAddress).toBe(rendered.from);
  });
});

test.each([
  ["to", { to: "josé@example.org" }],
  ["to", { to: "a@bücher.example" }],
  ["from", { to: "a@example.org", from: "Acme <hello@bücher.example>" }],
  ["replyTo", { to: "a@example.org", replyTo: "hilfe@bücher.example" }],
])("refuses a %s address outside ASCII, pointing at punycode", (_field, options) => {
  expect(() => toSesV2Input(verificationCode(sampleBrand, { code: "1" }), options)).toThrow(
    /must be ASCII: write the domain in punycode \(xn--…\) and use an ASCII local part/,
  );
});

test("options override From and Reply-To", () => {
  const input = toSesV2Input(verificationCode(sampleBrand, { code: "1" }), { to: "a@example.org", from: "Acme Billing <billing@acme.example.com>", replyTo: ["x@acme.example.com"] });
  expect(input.FromEmailAddress).toBe("Acme Billing <billing@acme.example.com>");
  expect(input.ReplyToAddresses).toEqual(["x@acme.example.com"]);
  expect(input.ConfigurationSetName).toBeUndefined();
  expect(input.Content.Simple.Headers).toBeUndefined();
});

test("throws with no From, no recipient, or a malformed address", () => {
  const brand = defineEmailBrand({ name: "Acme", url: "https://acme.example.com" });
  const email = verificationCode(brand, { code: "1" });
  expect(() => toSesV2Input(email, { to: "a@example.org" })).toThrow(/no From address/);
  expect(() => toSesV2Input(email, { to: [], from: "a@acme.example.com" })).toThrow(/at least one address/);
  expect(() => toSesV2Input(email, { to: "a@example.org\nBcc: b@example.org", from: "a@acme.example.com" })).toThrow(/options\.to\[0\]/);
  expect(() => toSesV2Input(email, { to: "a@example.org", from: "a@acme.example.com\r\nBcc: b@example.org" })).toThrow(/from must be one line/);
});
