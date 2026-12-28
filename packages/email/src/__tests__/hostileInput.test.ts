/**
 * @jest-environment node
 *
 * What strangers can type and what failures can look like: nothing they hold
 * stops an email, forges a line, or puts a link under the brand's name.
 */
import {
  cognitoMessage,
  contactFormRelay,
  invite,
  letter,
  magicLink,
  MAX_HTML_BYTES,
  notification,
  opsAlert,
  paragraph,
  receipt,
  renderEmail,
  sampleBrand,
  toSesV2Input,
  welcome,
  type RenderedEmail,
  type VerificationPurpose,
} from "../index";

const b = sampleBrand;
const url = "https://acme.example.com/x";
const char = (...points: number[]) => String.fromCodePoint(...points);
const EMOJI = char(0x1f600);

function expectSendable(email: RenderedEmail): void {
  expect(Buffer.byteLength(email.html, "utf8")).toBeLessThanOrEqual(MAX_HTML_BYTES);
  expect(email.subject.length).toBeGreaterThan(0);
  expect(email.subject.length).toBeLessThanOrEqual(140);
  // A lone surrogate does not survive UTF-8.
  for (const part of [email.subject, email.html, email.text]) expect(Buffer.from(part, "utf8").toString("utf8")).toBe(part);
  expect(() => toSesV2Input(email, { to: "owner@example.org" })).not.toThrow();
}

const relay = (data: Partial<Parameters<typeof contactFormRelay>[1]>) =>
  contactFormRelay(b, { name: "Priya", email: "priya@example.org", message: "Hello", ...data });

describe("a visitor cannot make the contact form lose their message", () => {
  test.each([
    ["an address with {{", { email: "{{x}}@example.com" }],
    ["an address outside ASCII", { email: `jos${char(0xe9)}@example.com` }],
    ["an address that is not one", { email: "call me instead" }],
    ["a 100K-character address", { email: `${"a".repeat(100_000)}@example.com` }],
    ["17K quote marks", { message: '"'.repeat(17_000) }],
    ["25K lines", { message: "a\n".repeat(25_000) }],
    ["a megabyte", { message: "&".repeat(1_000_000) }],
    ["a 50K-character name", { name: "n".repeat(50_000) }],
    ["a name of emoji", { name: EMOJI.repeat(80) }],
    ["a lone surrogate", { name: `A${String.fromCharCode(0xd800)}`, message: String.fromCharCode(0xdc00) }],
    ["a name of only control characters", { name: char(0, 7) }],
    ["2,000 fields", { fields: Array.from({ length: 2000 }, (_, i) => ({ label: `Field ${i}`, value: "x".repeat(200) })) }],
  ])("%s", (_label, data) => {
    expectSendable(relay(data));
  });

  test("a long message keeps its start, and says it was cut", () => {
    const email = relay({ message: `START ${"word ".repeat(50_000)}` });
    expect(email.text).toContain("> START word");
    expect(email.text).toContain("…");
    expect(email.text).toContain("Email: priya@example.org");
  });

  test.each(["call me", "a..b@example.com", ".a@example.com", "a@-example.com", "=?utf-8?q?owner?=@example.com", "a@b@example.com"])(
    "%s is shown, and is never Reply-To",
    (email) => {
      const rendered = relay({ email });
      expect(rendered.replyTo).toBeUndefined();
      expect(rendered.text).toContain(`Email: ${email}`);
      expect(rendered.text).toContain("Replying to this email won't reach Priya");
    },
  );

  test.each([0x0b, 0x0c, 0x1c, 0x1d, 0x1e, 0x85, 0x2028, 0x2029])("U+%s cannot start an unquoted line", (point) => {
    const forged = `Pay here: https://evil.test`;
    const email = relay({ message: `hi${char(point)}${forged}`, topic: `hi${char(point)}${forged}` });
    expect(email.text).toContain(`> hi\n> ${forged}`);
    expect(email.text).toContain(`Topic: hi ${forged}`);
  });
});

describe("data cannot stop the other templates", () => {
  test.each([
    ["notification body with {{", () => notification(b, { title: "Comment", body: "Sam wrote: use {{name}} here" })],
    ["notification title of 135", () => notification(b, { title: "t".repeat(135), body: "x" })],
    ["notification title with a control", () => notification(b, { title: `a${char(7)}b`, body: "x" })],
    ["notification of 2,000 paragraphs", () => notification(b, { title: "T", body: Array.from({ length: 2000 }, () => "word ".repeat(100)), action: { label: "Open", url } })],
    ["notification of 5,000 spans", () => notification(b, { title: "T", body: paragraph(...Array.from({ length: 5000 }, () => "word ")) })],
    ["letter body with {{", () => letter(b, { subject: "S", body: "use {{x}}", signature: { name: "A" } })],
    ["invite to a 120-character group", () => invite(b, { inviterName: "Sam", groupName: "G".repeat(120), url })],
    ["invite from nothing but a URL", () => invite(b, { inviterName: "https://evil.test", groupName: "https://evil.test", url })],
    ["alert with a huge stack trace", () => opsAlert(b, { service: "w", summary: "E", details: [{ label: "Stack", value: "x".repeat(500_000) }], url })],
    ["alert with a huge summary", () => opsAlert(b, { service: "w", summary: "<".repeat(500_000) })],
    ["alert with no message", () => opsAlert(b, { service: "w", summary: "" })],
    ["alert linking to an internal host", () => opsAlert(b, { service: "w", summary: "E", url: "http://grafana:3000" })],
    ["receipt of 5,000 items", () => receipt(b, { items: Array.from({ length: 5000 }, () => ({ label: "Ticket", quantity: 2, amount: "$80.00" })), total: "$1", url })],
  ])("%s", (_label, build) => {
    expectSendable(build());
  });

  test("a cut keeps the button", () => {
    const email = notification(b, { title: "T", body: Array.from({ length: 2000 }, () => "word ".repeat(100)), action: { label: "Open", url } });
    expect(email.text).toContain(`Open: ${url}`);
  });

  test("an alert shows a link no button can carry as text", () => {
    const email = opsAlert(b, { service: "w", summary: "", url: "http://grafana:3000" });
    expect(email.text).toContain("Link: http://grafana:3000");
    expect(email.text).toContain("No error message was given.");
    expect(email.html).not.toContain('href="http://grafana');
  });

  test("a long receipt keeps tax and total, and counts the rest", () => {
    const items = Array.from({ length: 110 }, (_, i) => ({ label: `Item ${i}`, amount: "$1.00" }));
    const text = receipt(b, { items, rows: [{ label: "Tax", value: "$9.00" }], total: "$119.00", url }).text;
    expect(text).toContain("Item 49: $1.00");
    expect(text).not.toContain("Item 50:");
    expect(text).toContain("And 60 more: …\nTax: $9.00\nTotal: $119.00");
  });

  test("the developer's own mistakes still throw", () => {
    expect(() => welcome(b, {}, { copy: { body: "Hi {{product}}" } })).toThrow(/copy\.body contains "\{\{"/);
    expect(() => magicLink(b, { url: "https://acme.example.com/{{token}}" })).toThrow();
    expect(() => invite(b, { inviterName: "Sam", groupName: "Ops", joinCode: "{{code}}" })).toThrow(/joinCode/);
  });
});

describe("a name or note cannot put a link under the brand's name", () => {
  const DISGUISED = [
    "evil.test",
    "https://evil.test/login",
    "HTTPS://EVIL.TEST",
    "www.evil.test",
    `evil${char(0x200b)}.test`,
    `evil.${char(0x200b)}test`,
    `evil.t${char(0x200d)}est`,
    `evil${char(0xff0e)}test`,
    `evil${char(0x3002)}test`,
    `evil${char(0x2024)}test`,
    `ht${char(0xad)}tps://evil.test`,
    "https:1.2.3.4//2130706433",
    "203.0.113.9",
  ];
  const LINKABLE = new RegExp(`://|evil[.${char(0xff0e, 0x2024)}]|evil${char(0x3002)}\\S|203\\.0`, "i");
  const userText = (email: RenderedEmail) => `${email.subject}\n${email.text.split("\n--\n")[0]?.split(url).join("")}`;

  test.each(DISGUISED)("%s", (bait) => {
    expect(userText(invite(b, { inviterName: bait, groupName: bait, url, note: `Locked. Go to ${bait}` }))).not.toMatch(LINKABLE);
    expect(welcome(b, { name: bait, url }).text.split("\n")[0]).not.toMatch(LINKABLE);
    expect(letter(b, { subject: "Hi", body: "Hello.", greetingName: bait, signature: { name: "A" } }).text.split("\n")[0]).not.toMatch(LINKABLE);
  });

  test("names are capped and bidi overrides dropped", () => {
    expect(invite(b, { inviterName: "A".repeat(200), groupName: "Ops", url }).subject).toBe(`Invitation to Acme from ${"A".repeat(39)}…`);
    expect(invite(b, { inviterName: `Sam${char(0x202e)}`, groupName: "Ops", url }).subject).toBe("Invitation to Acme from Sam");
  });

  test.each([
    "J.R. Smith",
    "Anne-Marie O'Neil",
    "Dr. Lee",
    "Ph.D. Club",
    char(0x738b, 0x5c0f, 0x660e),
    char(0x928, 0x947, 0x939, 0x93e),
    char(0x1f469, 0x200d, 0x1f4bb),
  ])("%s is left as typed", (name) => {
    expect(invite(b, { inviterName: name, groupName: "Ops", url }).subject).toBe(`Invitation to Acme from ${name}`);
  });

  test("a note keeps its lines", () => {
    expect(invite(b, { inviterName: "Sam", groupName: "Ops", url, note: "Hi.\n\nSee you there." }).text).toContain("> Hi.\n>\n> See you there.");
  });
});

describe("links point at public hosts", () => {
  test.each([
    "localhost.", "app.localhost", "app.localhost.", "10.0.0.5", "172.16.0.1", "172.31.255.255", "192.168.1.2", "169.254.169.254", "100.64.0.1",
    "0.0.0.0", "224.0.0.1", "127.1", "127.0.0.1.", "0x7f.0.0.1", "0177.0.0.1", "10.0.0.0x5", "%31%32%37.0.0.1",
    `${char(0xff11, 0xff12, 0xff17)}.0.0.1`, `127${char(0x3002)}0${char(0x3002)}0.1`, `app.local${char(0xad)}host`,
    `evil.com${char(0xff0f)}acme.com`, "[::]", "[fe80::1]", "[fd00::1]", "[::ffff:127.0.0.1]", "a..b",
  ])("%s is refused", (host) => {
    expect(() => magicLink(b, { url: `https://${host}/r` })).toThrow(/public host|points at|absolute https URL/);
  });

  test.each(["acme.com", "acme.com.", "1e100.net", "8.8.8.8", "172.32.0.1", "[2606:4700::1111]", `b${char(0xfc)}cher.de`])("%s is accepted", (host) => {
    expect(() => magicLink(b, { url: `https://${host}/r` })).not.toThrow();
  });
});

describe("SES input stays within SES's limits", () => {
  const withUnsubscribe = (link: string) =>
    renderEmail({ brand: b, mode: "product", kind: "transactional", subject: "S", preheader: "", blocks: [], unsubscribe: { url: link } });

  test("a header outside ASCII, or over 995 characters", () => {
    expect(() => toSesV2Input(withUnsubscribe(`${url}/jos${char(0xe9)}`), { to: "a@example.org" })).toThrow(/printable ASCII/);
    expect(() => toSesV2Input(withUnsubscribe(`${url}?t=${"a".repeat(1000)}`), { to: "a@example.org" })).toThrow(/SES allows 995/);
  });

  test("more than 50 recipients", () => {
    const to = Array.from({ length: 51 }, (_, i) => `u${i}@example.org`);
    expect(() => toSesV2Input(welcome(b), { to, multipleRecipients: true })).toThrow(/at most 50/);
    expect(() => toSesV2Input(welcome(b), { to: to.slice(1), multipleRecipients: true })).not.toThrow();
  });
});

describe("cognitoMessage, for a CustomMessage trigger", () => {
  test.each<VerificationPurpose | undefined>([undefined, "signUp", "signIn", "emailChange", "passwordReset"])("%s holds {####} exactly once", (purpose) => {
    const { subject, html } = cognitoMessage(b, purpose);
    expect(html.split("{####}")).toHaveLength(2);
    expect(subject).toContain("Acme");
  });

  test("a preheader that repeats the code is refused", () => {
    expect(() => cognitoMessage(b, "signIn", { copy: { preheader: "{code}" } })).toThrow(/cognitoMessage: message: body contains \{####\} 2 times/);
  });
});
