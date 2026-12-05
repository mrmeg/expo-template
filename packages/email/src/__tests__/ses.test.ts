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
  expect(toSesV2Input(email, { to: ["a@example.org", "b@example.org"] }).Content.Simple.Headers).toEqual([
    { Name: "List-Unsubscribe", Value: "<https://acme.example.com/u/abc>" },
    { Name: "List-Unsubscribe-Post", Value: "List-Unsubscribe=One-Click" },
  ]);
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
