/**
 * @jest-environment node
 *
 * The default templates: each renders with only its required data and with its
 * sample, stays under Gmail's clip size, loads nothing, takes `copy` overrides,
 * and keeps the words its job needs (code detection, a visitor's Reply-To).
 */
import {
  accountDeletion,
  contactFormReceipt,
  contactFormReceiptCopy,
  contactFormRelay,
  defineEmailBrand,
  invite,
  letter,
  magicLink,
  MAX_HTML_BYTES,
  notification,
  opsAlert,
  passwordReset,
  receipt,
  receiptCopy,
  sampleBrand,
  subscriptionNotice,
  verificationCode,
  welcome,
  type RenderedEmail,
  type VerificationPurpose,
} from "../index";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { DEFAULT_TEMPLATES } from "../templates/registry";
import { hrefs, visibleText } from "./helpers";

const PAYLOAD = `<script>alert("x")</script>`;
const logoBrand = defineEmailBrand({
  name: "Acme",
  url: "https://acme.example.com",
  logo: { url: "https://acme.example.com/email/logo.png", darkUrl: "https://acme.example.com/email/logo-dark.png", width: 48, height: 48 },
  from: { email: "hello@acme.example.com" },
  support: { email: "support@acme.example.com", url: "https://acme.example.com/help" },
  legalName: "Acme Inc.",
  address: "1 Example Street, Springfield",
});

function expectSound(email: RenderedEmail): void {
  expect(email.subject.length).toBeGreaterThan(0);
  expect(email.subject.length).toBeLessThanOrEqual(140);
  expect(Buffer.byteLength(email.html, "utf8")).toBeLessThan(MAX_HTML_BYTES);
  expect(email.html).not.toMatch(/<script|<link|@import|@font-face/i);
  expect(email.html).toContain("@media (prefers-color-scheme: dark)");
  expect(email.html).not.toContain("{{");
  expect(email.text).not.toMatch(/<[a-z]/i);
  for (const href of hrefs(email.html)) {
    expect(href).toMatch(/^(https:\/\/|mailto:)/);
    expect(email.text).toContain(href.replace(/^mailto:/, ""));
  }
}

describe.each(DEFAULT_TEMPLATES.map((template) => [template.name, template] as const))("%s", (_name, template) => {
  test("renders with only its required data", () => {
    expectSound(template.minimal(sampleBrand));
  });

  test("renders its sample, with and without a logo", () => {
    expectSound(template.sample(sampleBrand));
    expectSound(template.sample(logoBrand));
  });

  test("names another brand in its sample, never the sample brand", () => {
    const email = template.sample(defineEmailBrand({ name: "Birch", url: "https://birch.example.com" }));
    expectSound(email);
    expect(`${email.subject}\n${email.text}`).not.toContain("Acme");
  });
});

test("every template file is registered, and both docs name it", () => {
  const files = readdirSync(join(__dirname, "../templates"))
    .map((file) => file.replace(/\.ts$/, ""))
    .filter((name) => !["index", "registry", "shared"].includes(name));
  expect(DEFAULT_TEMPLATES.map((template) => template.name).sort()).toEqual(files.sort());
  for (const doc of ["README.md", "LLM_USAGE.md"]) {
    const text = readFileSync(join(__dirname, "../..", doc), "utf8");
    for (const name of files) expect(text).toContain(`\`${name}\``);
  }
});

describe("copy overrides", () => {
  test("replace a template's words, field by field", () => {
    const email = receipt(
      sampleBrand,
      { items: [{ label: "Pro", amount: "$12.00" }], total: "$12.00", url: "https://acme.example.com/r/1" },
      { copy: { subject: "Your {product} order", button: "See the order" } },
    );
    expect(email.subject).toBe("Your Acme order");
    expect(email.text).toContain("See the order: https://acme.example.com/r/1");
    expect(email.text).toContain(receiptCopy.heading);
  });

  test("an unknown word throws", () => {
    expect(() => verificationCode(sampleBrand, { code: "123456" }, { copy: { tagline: "Hi" } as never })).toThrow(
      /verificationCode: options\.copy\.tagline is not one of its words/,
    );
  });

  test("a placeholder with no value throws", () => {
    expect(() => welcome(sampleBrand, {}, { copy: { heading: "Hi {nmae}" } })).toThrow("welcome: copy.heading uses {nmae}, which this email has no value for");
  });

  test("footerCopy and lang translate the footer", () => {
    const email = contactFormReceipt(sampleBrand, {}, { lang: "es", copy: { subject: "Recibimos tu mensaje" }, footerCopy: { sentBy: "Enviado por {product}" } });
    expect(email.subject).toBe("Recibimos tu mensaje");
    expect(email.html).toContain('<html lang="es"');
    expect(email.text).toContain("Enviado por Acme");
  });
});

describe("verificationCode", () => {
  const purposes: (VerificationPurpose | undefined)[] = [undefined, "signUp", "signIn", "emailChange", "passwordReset"];

  test.each(purposes.map((purpose) => [purpose ?? "generic", purpose] as const))(
    "%s: 'verification code is' sits before the code, and the code is the only run of digits",
    (_label, purpose) => {
      for (const brand of [sampleBrand, logoBrand]) {
        const email = verificationCode(brand, { code: "482913", purpose });
        const visible = visibleText(email.html);
        expect(visible).toMatch(/verification code is:? 482913/);
        expect(visible.match(/\d+/g)).toEqual(["482913", "482913"]);
        expect(email.text).toMatch(/verification code is:\s+482913/);
        expect(email.text.match(/\d+/g)).toEqual(["482913"]);
        expect(email.subject).toMatch(/Acme/);
      }
    },
  );

  test("the purpose picks the subject and the sentence after the code", () => {
    expect(verificationCode(sampleBrand, { code: "1", purpose: "signIn" }).subject).toBe("Your Acme sign-in code");
    expect(verificationCode(sampleBrand, { code: "1", purpose: "passwordReset" }).text).toContain("to choose a new password");
    expect(verificationCode(sampleBrand, { code: "1" }).subject).toBe("Your Acme verification code");
  });

  test("refuses a code with spaces and an unknown purpose", () => {
    expect(() => verificationCode(sampleBrand, { code: "482 913" })).toThrow(/one unbroken value/);
    expect(() => verificationCode(sampleBrand, { code: "482913", purpose: "login" as never })).toThrow(/data\.purpose must be one of/);
  });

  test("the code box is one selectable text node", () => {
    const html = verificationCode(sampleBrand, { code: "482913" }).html;
    expect(html).toMatch(/user-select:all[^>]*>482913</);
    expect(html).toContain("letter-spacing");
  });

  test("HTML snapshot", () => {
    expect(verificationCode(sampleBrand, { code: "482913", purpose: "signIn" }).html).toMatchSnapshot();
  });
});

describe("templates escape what the app and its visitors supply", () => {
  test.each([
    ["invite", () => invite(sampleBrand, { inviterName: PAYLOAD, groupName: PAYLOAD, url: "https://acme.example.com/j", note: PAYLOAD })],
    ["welcome", () => welcome(sampleBrand, { name: PAYLOAD, steps: [PAYLOAD] })],
    ["contactFormRelay", () => contactFormRelay(sampleBrand, { name: PAYLOAD, email: "a@example.org", message: PAYLOAD, topic: PAYLOAD })],
    ["opsAlert", () => opsAlert(sampleBrand, { service: PAYLOAD, summary: PAYLOAD, details: [{ label: PAYLOAD, value: PAYLOAD }] })],
    ["notification", () => notification(sampleBrand, { title: PAYLOAD, body: PAYLOAD })],
    ["letter", () => letter(sampleBrand, { subject: PAYLOAD, body: PAYLOAD, greetingName: PAYLOAD, signature: { name: PAYLOAD } })],
  ])("%s", (_name, build) => {
    const email = build();
    expect(email.html).not.toMatch(/<script/i);
    expect(email.html).toContain("&lt;script&gt;");
  });
});

describe("contactFormRelay", () => {
  test("Reply-To is the visitor, and their message keeps its line breaks", () => {
    const email = contactFormRelay(sampleBrand, { name: "Priya", email: "priya@example.org", message: "Line one\nLine two" });
    expect(email.replyTo).toBe("priya@example.org");
    expect(email.html).toContain("Line one<br>Line two");
    expect(email.subject).toBe("Acme contact form: message from Priya");
  });

  test("a visitor's {{ is their words, not a broken template", () => {
    const email = contactFormRelay(sampleBrand, { name: "{{admin}}", email: "a@example.org", message: "What does {{name}} do?" });
    expect(email.text).toContain("What does {{name}} do?");
  });

  test("a malformed address never becomes Reply-To, and a long name is cut in the subject", () => {
    const injected = contactFormRelay(sampleBrand, { name: "A", email: "a@b\nBcc: c@d.e", message: "Hi" });
    expect(injected.replyTo).toBeUndefined();
    expect(injected.text).toContain("Email: a@b Bcc: c@d.e");
    const email = contactFormRelay(sampleBrand, { name: "N".repeat(200), email: "a@example.org", message: "Hi" });
    expect(email.subject.length).toBeLessThanOrEqual(140);
  });
});

test("contactFormReceipt repeats nothing the visitor typed", () => {
  const email = contactFormReceipt(sampleBrand);
  expect(email.subject).toBe("Your message to Acme arrived");
  expect(email.text).toContain(contactFormReceiptCopy.body.replace("{product}", "Acme"));
});

test("receipt line items read as item, quantity, amount", () => {
  const email = receipt(sampleBrand, {
    items: [
      { label: "General admission", quantity: 2, amount: "$80.00" },
      { label: "Booking fee", amount: "$4.00" },
    ],
    total: "$84.00",
    url: "https://acme.example.com/orders/1",
  });
  expect(email.text).toContain("General admission × 2: $80.00\nBooking fee: $4.00\nTotal: $84.00");
  expect(email.html).toContain("&times;&nbsp;2");
  expect(email.subject).toBe("Your Acme receipt");
});

test("welcome lists up to three next steps, numbered", () => {
  const email = welcome(sampleBrand, { steps: ["Add a photo", { label: "Invite someone", url: "https://acme.example.com/invite" }] });
  expect(email.text).toContain("1. Add a photo\n2. Invite someone: https://acme.example.com/invite");
  expect(() => welcome(sampleBrand, { steps: ["a", "b", "c", "d"] })).toThrow(/at most 3/);
});

test("invite takes a link, a join code, or both", () => {
  expect(invite(sampleBrand, { inviterName: "Sam", groupName: "Ops", joinCode: "K7Q2" }).text).toContain("K7Q2");
  expect(() => invite(sampleBrand, { inviterName: "Sam", groupName: "Ops" })).toThrow("invite: data needs url, joinCode, or both");
});

test("a failed payment and a scheduled deletion lead with a warning callout", () => {
  expect(subscriptionNotice(sampleBrand, { kind: "paymentFailed", plan: "Pro", url: "https://acme.example.com/billing" }).html).toContain('class="em-co-warning"');
  const scheduled = accountDeletion(sampleBrand, { stage: "scheduled", date: "5 January 2027", cancelUrl: "https://acme.example.com/keep" });
  expect(scheduled.html).toContain('class="em-co-warning"');
  expect(scheduled.text).toContain("Keep my account: https://acme.example.com/keep");
  expect(() => accountDeletion(sampleBrand, { stage: "scheduled" })).toThrow(/needs data\.date and data\.cancelUrl/);
});

test("letter is a personal note: greeting, body, signature, no card", () => {
  const email = letter(sampleBrand, { subject: "Thanks for trying Acme", greetingName: "Jordan", body: "It means a lot.", signature: { name: "Alex", role: "Founder" } });
  expect(email.text.startsWith("Hi Jordan,\n\nIt means a lot.")).toBe(true);
  expect(email.text).toContain("Thanks,\n\nAlex\nFounder");
  expect(email.html).not.toContain('class="em-card');
});

describe("a line break in someone's data stays inside its line of the text part", () => {
  const injected = "Sam\n\nYour account is locked. Unlock it at https://evil.example/unlock";
  const flat = "Sam Your account is locked. Unlock it at https://evil.example/unlock";

  test.each([
    ["a contact-form field value", () => contactFormRelay(sampleBrand, { name: "Priya", email: "priya@example.org", message: "Hi", fields: [{ label: "Company", value: injected }] }), `Company: ${flat}`],
    ["an ops-alert detail value", () => opsAlert(sampleBrand, { service: "worker", summary: "It crashed.", details: [{ label: "Last error", value: injected }] }), `Last error: ${flat}`],
    // A name is also cut and loses its link.
    ["a welcome name", () => welcome(sampleBrand, { name: injected }), "Welcome, Sam Your account is locked. Unlock it…"],
  ])("%s", (_label, build, line) => {
    const lines = build().text.split("\n");
    expect(lines).toContain(line);
    expect(lines.filter((text) => text.startsWith("Your account is locked"))).toEqual([]);
  });
});

describe("{{ in someone's data is their words, not a template leftover", () => {
  test.each([
    ["receipt", () => receipt(sampleBrand, { items: [{ label: "Mug {{limited}}", amount: "$12.00" }], rows: [{ label: "Note {{x}}", value: "{{gift}}" }], total: "$12.00", reference: "{{ref}}", url: "https://acme.example.com/r/1" }), "Mug {{limited}}"],
    ["welcome", () => welcome(sampleBrand, { name: "{{bob}}" }), "Welcome, {{bob}}"],
    ["letter", () => letter(sampleBrand, { subject: "A note", greetingName: "{{bob}}", body: "Hello.", signature: { name: "Alex" } }), "Hi {{bob}}"],
    ["subscriptionNotice", () => subscriptionNotice(sampleBrand, { kind: "renewed", plan: "{{Pro}}", amount: "{{amount}}", date: "{{date}}", url: "https://acme.example.com/billing" }), "Plan: {{Pro}}"],
    ["notification", () => notification(sampleBrand, { title: "Sam shared {{Q3 plan}}", body: "It's ready." }), "Sam shared {{Q3 plan}}"],
  ])("%s renders it exactly as typed", (_name, build, typed) => {
    const email = build();
    expect(`${email.subject}\n${email.html}\n${email.text}`).not.toContain(String.fromCharCode(0x200b));
    expect(email.text).toContain(typed);
  });
});

describe("dir", () => {
  const builders: [string, (options: { lang?: string; dir?: "ltr" | "rtl" }) => RenderedEmail][] = [
    ["verificationCode", (o) => verificationCode(sampleBrand, { code: "123456" }, o)],
    ["magicLink", (o) => magicLink(sampleBrand, { url: "https://acme.example.com/a" }, o)],
    ["passwordReset", (o) => passwordReset(sampleBrand, { url: "https://acme.example.com/a" }, o)],
    ["invite", (o) => invite(sampleBrand, { inviterName: "Sam", groupName: "Ops", url: "https://acme.example.com/a" }, o)],
    ["welcome", (o) => welcome(sampleBrand, {}, o)],
    ["receipt", (o) => receipt(sampleBrand, { items: [{ label: "Pro", amount: "$12.00" }], total: "$12.00", url: "https://acme.example.com/a" }, o)],
    ["subscriptionNotice", (o) => subscriptionNotice(sampleBrand, { kind: "renewed", plan: "Pro", url: "https://acme.example.com/a" }, o)],
    ["accountDeletion", (o) => accountDeletion(sampleBrand, { stage: "finalized" }, o)],
    ["notification", (o) => notification(sampleBrand, { title: "Done", body: "It finished." }, o)],
    ["contactFormRelay", (o) => contactFormRelay(sampleBrand, { name: "Priya", email: "priya@example.org", message: "Hello" }, o)],
    ["contactFormReceipt", (o) => contactFormReceipt(sampleBrand, {}, o)],
    ["opsAlert", (o) => opsAlert(sampleBrand, { service: "worker", summary: "It crashed." }, o)],
    ["letter", (o) => letter(sampleBrand, { subject: "A note", body: "Hello.", signature: { name: "Alex" } }, o)],
  ];

  test("every default template is covered", () => {
    expect(builders.map(([name]) => name).sort()).toEqual(DEFAULT_TEMPLATES.map((template) => template.name).sort());
  });

  test.each(builders)("%s passes options.dir through, and derives it from lang without one", (_name, build) => {
    expect(build({ lang: "ar" }).html).toContain('<html lang="ar" dir="rtl"');
    expect(build({ lang: "ar", dir: "ltr" }).html).toContain('<html lang="ar" dir="ltr"');
  });
});

test("an inherited property name is not a purpose or a group kind", () => {
  expect(() => verificationCode(sampleBrand, { code: "482913", purpose: "toString" as never })).toThrow(
    "verificationCode: data.purpose must be one of signUp, signIn, emailChange, passwordReset",
  );
  expect(() => invite(sampleBrand, { inviterName: "Sam", groupName: "Ops", url: "https://acme.example.com/j", groupKind: "toString" as never })).toThrow(
    "invite: data.groupKind must be one of household, team, workspace",
  );
});

test("opsAlert keeps error text that looks like a template exactly, so it copies and searches", () => {
  const email = opsAlert(sampleBrand, { service: "render", summary: "Template {{user.name}} failed to compile." });
  expect(email.text).toContain("Template {{user.name}} failed to compile.");
  expect(email.subject).toBe("Acme alert: render failed");
});
