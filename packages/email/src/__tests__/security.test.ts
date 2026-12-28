/**
 * @jest-environment node
 *
 * Attacks found auditing the package. Each worked once.
 */
import {
  button,
  cognitoMessage,
  contactFormRelay,
  defineEmailBrand,
  image,
  invite,
  letter,
  link,
  magicLink,
  notification,
  opsAlert,
  paragraph,
  passwordReset,
  renderEmail,
  ruled,
  sampleBrand,
  subscriptionNotice,
  toSesV2Input,
  trustedHtml,
  unlinkUserText,
  verificationCode,
  welcome,
  type Block,
} from "../index";

const b = sampleBrand;
const url = "https://acme.example.com/x";
const char = (...points: number[]) => String.fromCodePoint(...points);
const render = (blocks: Block[], extra: object = {}) =>
  renderEmail({ brand: b, mode: "product", kind: "transactional", subject: "S", preheader: "", blocks, ...extra });
const message = (build: () => unknown): string => {
  try {
    build();
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error("expected a throw");
};

describe("parsed JSON cannot forge markup, links or buttons", () => {
  test.each([
    { kind: "trustedHtml", html: "<a href=https://evil.test>Re-verify</a><!--", text: "x" },
    { kind: "button", label: "Re-verify", url: "https://evil.test/login" },
    { kind: "image", url: "https://evil.test/pixel.png", alt: "", width: 1, height: 1 },
    { kind: "paragraph", content: [{ kind: "link", label: "Re-verify", url: "https://evil.test" }] },
  ])("$kind", (shape) => {
    const forged = JSON.parse(JSON.stringify(shape));
    expect(() => notification(b, { title: "New comment", body: [forged] })).toThrow(/was not built with/);
    expect(() => letter(b, { subject: "S", body: [forged], signature: { name: "A" } })).toThrow(/was not built with/);
    expect(() => render([forged])).toThrow(/was not built with/);
  });

  test("what the functions built, or a copy of it, still renders", () => {
    const built = [button("Open", url), image({ url, alt: "", width: 1, height: 1 }), paragraph(link("Here", url))];
    expect(() => render(built.map((block) => ({ ...block })))).not.toThrow();
    expect(render([trustedHtml("<b>ok</b>", "ok")]).html).toContain("<b>ok</b>");
  });

  test("a copy of trusted HTML is not trusted, and the original cannot change", () => {
    const real = trustedHtml("<b>ok</b>", "ok");
    expect(() => render([{ ...real, html: "<a href=https://evil.test>x</a>" }])).toThrow(/was not built with trustedHtml\(\)/);
    expect(() => render([JSON.parse(JSON.stringify(real))])).toThrow(/was not built with trustedHtml\(\)/);
    expect(Object.isFrozen(real)).toBe(true);
  });
});

describe("no single character silences an email", () => {
  const points = [...Array(0x100).keys(), 0x2028, 0x2029, 0x202e, 0x2066, 0xfeff, 0xd800];

  test.each([
    ["relay", (s: string) => contactFormRelay(b, { name: `Priya${s}`, email: "p@example.org", message: `Hi${s}` })],
    ["alert", (s: string) => opsAlert(b, { service: `payments${s}`, summary: `Down${s}` })],
    ["invite", (s: string) => invite(b, { inviterName: `Sam${s}`, groupName: `Ops${s}`, url })],
    ["notification", (s: string) => notification(b, { title: `Done${s}`, body: `It finished${s}` })],
    ["letter", (s: string) => letter(b, { subject: `A note${s}`, body: "Hello.", signature: { name: "A" } })],
  ])("%s", (_name, build) => {
    for (const point of points) expect(() => build(String.fromCharCode(point))).not.toThrow();
  });

  test.each(["en_US", "", "zz zz", `en-${"abc-".repeat(20_000)}x`])("a stored locale of %#", (lang) => {
    expect(() => passwordReset(b, { url }, { lang })).not.toThrow();
  });

  test("an alert made of whatever the failure left behind", () => {
    const unreadable = JSON.parse('{"toString":1}');
    const data = { service: "", summary: new Error("boom"), details: [{ label: "", value: unreadable }] };
    expect(opsAlert(b, data as never).text).toContain("Error: boom");
  });

  test("a subject that cleans to nothing", () => {
    expect(notification(b, { title: "T", subject: char(7), body: "x" }).subject).toBe("Acme");
  });

  test("700,000 body items", () => {
    expect(() => letter(b, { subject: "S", body: new Array(700_000).fill("x"), signature: { name: "A" } })).not.toThrow();
  });

  test("literalText lets an address someone typed into a built email", () => {
    expect(() => render([paragraph("Your email was changed to {{x}}@evil.test")], { literalText: true })).not.toThrow();
  });
});

describe("padding cannot delete the warning beside it", () => {
  const warning = "If this wasn't you, reset your password.";

  test("in the same paragraph", () => {
    expect(notification(b, { title: "New sign-in", body: `New sign-in from ${"'".repeat(60_000)}. ${warning}` }).text).toContain(warning);
  });

  test("in spans", () => {
    const body = paragraph("From ", { kind: "bold", text: "x".repeat(90_000) }, `. ${warning}`);
    expect(notification(b, { title: "New sign-in", body }).text).toContain(warning);
  });

  test("in blocks", () => {
    expect(notification(b, { title: "T", body: [...new Array(600).fill("line"), warning, "a", "b", "c", "d"] }).text).toContain(warning);
  });

  test("in a copy value", () => {
    expect(subscriptionNotice(b, { kind: "paymentFailed", plan: "P".repeat(50_000), url }).text).toContain("Update it to keep your subscription");
  });
});

describe("headers", () => {
  test("a subject cannot carry an encoded word", () => {
    const word = "=?utf-8?q?go_evil=2Etest?=";
    expect(invite(b, { inviterName: word, groupName: "Ops", url }).subject).not.toContain("=?");
    expect(notification(b, { title: word, body: "x" }).subject).not.toContain("=?");
    expect(render([], { subject: word }).subject).not.toContain("=?");
  });

  test("a From name cannot carry one", () => {
    const from = "=?utf-8?q?Bank_=3Cceo=40bank.com=3E?= via Acme <hello@acme.example.com>";
    expect(toSesV2Input(magicLink(b, { url }), { to: "a@example.org", from }).FromEmailAddress).toMatch(/^=\?UTF-8\?B\?/);
    const branded = defineEmailBrand({ name: "=?utf-8?q?Bank?=", url: "https://t.example.com", from: { email: "a@t.example.com" } });
    expect(magicLink(branded, { url }).from).toMatch(/^=\?UTF-8\?B\?/);
  });

  test.each(["=?utf-8?q?x=40evil.test?=@corp.com", "victim@acme.com?bcc=x%40evil.com", "a..b@example.com"])("%s is not a recipient", (to) => {
    expect(() => toSesV2Input(magicLink(b, { url }), { to })).toThrow();
  });

  test("an array never adds a second recipient unnoticed", () => {
    const to = JSON.parse('["victim@corp.com","attacker@evil.test"]');
    expect(() => toSesV2Input(verificationCode(b, { code: "482913" }), { to })).toThrow(/multipleRecipients/);
  });

  test.each(["victim@acme.com?bcc=x%40evil.com", "all%2Cx@acme.com", "a@acme.com?subject=Hi&cc=x@evil.com", "a@acme.com?subject=%0A\u0085"])("mailto:%s is refused", (target) => {
    expect(() => render([paragraph(link("Reply", `mailto:${target}`))])).toThrow();
  });

  test("a mailto with a subject and body passes", () => {
    expect(() => render([paragraph(link("Reply", "mailto:a@acme.com?subject=Hello&body=Hi"))])).not.toThrow();
  });

  test("a support address cannot carry recipients", () => {
    expect(() => defineEmailBrand({ name: "T", url: "https://t.com", support: { email: "x%40evil.test?cc=a@t.com" } })).toThrow();
  });
});

describe("tokens stay out of logs and click tracking", () => {
  test.each([
    "https://localhost/reset?token=SECRET",
    "http://acme.com/reset?token=SECRET",
    "https://acme.com/reset?token=SECRET&next= x",
    "https://user:SECRET@acme.com/",
    "/reset?token=SECRET",
    "mailto-SECRET:thing",
  ])("%s", (secret) => {
    expect(message(() => passwordReset(b, { url: secret }))).not.toMatch(/token=|:SECRET|next=/);
  });

  test("a placeholder error does not echo the text", () => {
    expect(message(() => render([paragraph("code 482913 {{x}}")]))).not.toContain("482913");
  });

  test("an error stays short", () => {
    expect(message(() => magicLink(b, { url: `http://${"a".repeat(5_000_000)}` })).length).toBeLessThan(500);
  });

  test("token links opt out of SES click tracking", () => {
    for (const email of [magicLink(b, { url }), passwordReset(b, { url }), invite(b, { inviterName: "S", groupName: "G", url })]) {
      expect(email.html).toContain(`href="${url}" ses:no-track`);
    }
  });
});

describe("hosts a browser reads differently", () => {
  test.each([
    `127.0.0.1${char(0xfe0f)}`,
    `app.localh${char(0xfe00)}ost`,
    "localhost.localdomain",
    "metadata.google.internal",
    "[2002:7f00:1::]",
    "[2000:::::]",
    "acme.com:99999",
  ])("%s", (host) => {
    expect(() => magicLink(b, { url: `https://${host}/r` })).toThrow();
  });
});

describe("unlinkUserText", () => {
  test.each([
    "Sign in at 203.0.113.9x://",
    "Go-to-your-login-page-at-:::203.0.113.999999999999",
    "www.3405803785",
    "www.0313.0.0161.9",
    `evil.${char(0xfe0f)}com`,
    "evil.\u001fcom",
    `evil.${char(0x217d)}o${char(0x217f)}`,
    `evil${char(0xff0e, 0xff43, 0xff4f, 0xff4d)}`,
    `evil${char(0x3002, 0x4e2d, 0x56fd)}`,
    "https:3405803785",
    "//evil.test",
    "\\\\0xCB007109\\share",
    "tel:+18885550199",
    "Call +1 (888) 555-0199",
    "admin@evil.test",
  ])("%s", (bait) => {
    const out = unlinkUserText(bait, 40);
    const linkable = /:\/|\/\/|\\\\|\d\.\d+\.\d+\.\d|www\.\S|\.\p{L}\p{L}|\u3002\S|[a-z]:\S|555.?0199/iu;
    // Booleans: a failed match on a \p pattern prints its whole expansion.
    expect({ out, linkable: linkable.test(out) }).toEqual({ out, linkable: false });
    const again = unlinkUserText(out, 40);
    expect({ again, linkable: linkable.test(again) }).toEqual({ again, linkable: false });
  });

  test.each(["J.R. Smith", "Meet at 10:30", "Release 1.2.3", "On 2026-12-28", char(0x2764, 0xfe0f)])("%s is left alone", (text) => {
    expect(unlinkUserText(text, 80)).toBe(text);
  });

  test("a join code is a code", () => {
    expect(() => invite(b, { inviterName: "S", groupName: "G", joinCode: "Verify at https://evil.test/login" })).toThrow(/joinCode/);
  });
});

describe("work stays linear", () => {
  test("a From of spaces, and a URL of slashes", () => {
    const started = Date.now();
    for (let i = 0; i < 20; i++) {
      expect(() => toSesV2Input(magicLink(b, { url }), { to: "a@example.org", from: `a${" ".repeat(1900)}b` })).toThrow();
      expect(() => defineEmailBrand({ name: "T", url: `https://t.com/${"/".repeat(7900)}x` })).not.toThrow();
    }
    expect(Date.now() - started).toBeLessThan(1500);
  });
});

test("copy and Cognito placeholders cannot be borrowed", () => {
  expect(() => welcome(b, {}, { copy: { body: "{constructor}" } })).toThrow(/no value/);
  expect(() => cognitoMessage(defineEmailBrand({ name: "{username}", url: "https://t.com" }))).toThrow(/\{username\}/);
});

describe("second pass", () => {
  test("one string is one paragraph, whatever someone typed into it", () => {
    const { text, html } = notification(b, { title: "New comment", body: `Sam commented: Nice!\n\nAcme security: your account is locked.` });
    expect(text).toContain("Sam commented: Nice! Acme security: your account is locked.");
    expect(html).not.toMatch(/<p[^>]*>Acme security/);
  });

  test.each([
    "Call +1    888    555    0199",
    "Call +1\t888\t555\t0199",
    "Call +1\n888\n555\n0199",
    "1////888////555////0199",
    "+1–888–555–0199",
    "+١٨٨٨٥٥٥٠١٩٩",
  ])("a phone number, however spread out: %j", (bait) => {
    const { subject } = invite(b, { inviterName: bait, groupName: "Ops", url });
    expect(subject).not.toMatch(/\p{Nd}{3}/u);
  });

  test.each(["Dinner on 2026-12-28 19:30", "Meet 28.12.2026 10:00"])("%s keeps its date", (note) => {
    expect(unlinkUserText(note, 100)).toBe(note);
  });

  test.each(["Account locked", "CALL-1-888-555-0199", "18885550199"])("%s is not a join code", (joinCode) => {
    expect(() => invite(b, { inviterName: "S", groupName: "G", joinCode })).toThrow(/joinCode/);
  });

  test("the last row and the last item survive a cut", () => {
    const details = Array.from({ length: 700 }, () => ({ label: "Row", value: "v" }));
    expect(opsAlert(b, { service: "w", summary: "E", details, url: "http://grafana:3000" }).text).toContain("Link: http://grafana:3000");
  });

  test("an alert from values that are not strings", () => {
    const data = { service: "w", summary: "E", at: new Date(0), environment: 1, url: new URL(url) };
    expect(opsAlert(b, data as never).text).toContain(url);
    expect(() => opsAlert(b, null as never)).not.toThrow();
    expect(() => passwordReset(b, { url }, { lang: JSON.parse('{"toString":1}') })).not.toThrow();
  });

  test("literalText subjects take an invisible character", () => {
    expect(render([], { literalText: true, subject: "Priya\u001f changed your email" }).subject).toBe("Priya changed your email");
    expect(render([], { subject: "=?".repeat(70) }).subject.length).toBeLessThanOrEqual(140);
  });

  test("a built block cannot be turned into another kind, nor any block forged", () => {
    const turned = { ...button("Open", url), ...JSON.parse('{"kind":"trustedHtml","html":"<a>x</a><!--","text":"x"}') };
    expect(() => render([turned])).toThrow(/was not built with/);
    expect(() => render([JSON.parse('{"kind":"callout","tone":"danger","content":["Call us"]}')])).toThrow(/was not built with/);
  });

  test("a relative URL's token stays out of the error", () => {
    expect(message(() => passwordReset(b, { url: "/reset?token=SECRET&next=https://acme.com/home" }))).not.toMatch(/SECRET/);
  });

  test("a brand that came back from JSON is refused", () => {
    expect(() => magicLink(JSON.parse(JSON.stringify(b)), { url })).toThrow(/defineEmailBrand/);
    expect(() => magicLink({ ...b }, { url })).not.toThrow();
  });

  test("notification can opt out of click tracking", () => {
    const email = notification(b, { title: "T", body: "x", action: { label: "Open", url } }, { noTracking: true });
    expect(email.html).toContain("ses:no-track");
  });

  test("a run of combining marks is linear", () => {
    const started = Date.now();
    unlinkUserText(`a${"̖́".repeat(100_000)}`, 200_000);
    expect(Date.now() - started).toBeLessThan(1000);
  });
});

describe("third pass", () => {
  test("a long run of digits is linear", () => {
    const started = Date.now();
    for (let i = 0; i < 20; i++) unlinkUserText("1".repeat(20_000), 5000);
    expect(Date.now() - started).toBeLessThan(1500);
  });

  test("no character stops a literalText subject", () => {
    for (const point of [...Array(0x100).keys(), 0x2028, 0x2029, 0x202e, 0xfeff]) {
      expect(() => render([], { literalText: true, subject: `Priya${String.fromCharCode(point)} changed your email` })).not.toThrow();
    }
  });
});

describe("a brand is checked where it is used", () => {
  type Loose = Record<string, any>;

  test("defineEmailBrand returns a brand frozen all the way down", () => {
    const brand = defineEmailBrand({ name: "Acme", url: "https://acme.example.com", support: { email: "s@acme.example.com" } }) as Loose;
    for (const part of [brand, brand.fonts, brand.colors, brand.colors.light, brand.callouts.dark.info, brand.radius, brand.spacing, brand.support]) {
      expect(Object.isFrozen(part)).toBe(true);
    }
  });

  test.each<[string, (brand: Loose) => Loose, RegExp]>([
    ["a font that leaves the style attribute", (x) => ({ fonts: { ...x.fonts, sans: 'Arial;" onmouseover="alert(1)' } }), /brand\.fonts\.sans/],
    ["a colour that closes the style block", (x) => ({ colors: { ...x.colors, dark: { ...x.colors.dark, link: "red}</style><img src=x>" } } }), /brand\.colors\.dark\.link/],
    ["a highlight that is not a colour", (x) => ({ colors: { ...x.colors, light: { ...x.colors.light, highlight: "url(https://evil.test)" } } }), /brand\.colors\.light\.highlight/],
    ["callouts that are not colours", () => ({ callouts: undefined }), /brand\.callouts\.light\.info/],
    ["a corner that is not a number", (x) => ({ radius: { ...x.radius, card: "0;background:url(x)" } }), /brand\.radius\.card/],
    ["a space that is not a number", (x) => ({ spacing: { ...x.spacing, xl: "0;x" } }), /brand\.spacing\.xl/],
    ["a type size that is not a number", (x) => ({ fontSizes: { ...x.fontSizes, body: "1px;x" } }), /brand\.fontSizes\.body/],
    ["an unknown layout", () => ({ layout: "wide" }), /brand\.layout/],
    ["a javascript: origin", () => ({ url: "javascript:alert(1)" }), /brand\.url/],
    ["a support URL that is not https", () => ({ support: { url: "javascript:alert(1)" } }), /brand\.support\.url/],
    ["a logo width that leaves its attribute", () => ({ logo: { url: "https://acme.example.com/l.png", width: '1" onerror="x', height: 1, alt: "A" } }), /brand\.logo\.width/],
    ["a From name with a line break", () => ({ from: { name: "A\r\nBcc: v@evil.test", email: "a@acme.example.com" } }), /brand\.from\.name/],
  ])("a copy with %s is refused", (_label, change, message) => {
    const copy = { ...b, ...change(b) } as typeof b;
    expect(() => renderEmail({ brand: copy, mode: "product", kind: "transactional", subject: "S", preheader: "", blocks: [] })).toThrow(message);
  });

  test("a harmless copy renders", () => {
    expect(() => notification({ ...b, name: "Acme Two" }, { title: "Hi", body: "Hello" })).not.toThrow();
  });
});

describe("header names", () => {
  const email = render([paragraph("x")]);

  test.each(["X-A\r\nBcc: v@evil.test", "X A", "X:A", "", "X-\u00E9"])("%j is refused", (name) => {
    expect(() => toSesV2Input({ ...email, headers: { [name]: "1" } }, { to: "a@example.org" })).toThrow(/header name/);
  });

  test("a normal one is kept", () => {
    const headers = toSesV2Input({ ...email, headers: { "X-Entity-Ref-ID": "1" } }, { to: "a@example.org" }).Content.Simple.Headers;
    expect(headers).toEqual([{ Name: "X-Entity-Ref-ID", Value: "1" }]);
  });
});

describe("a sender named by its owner", () => {
  test("cannot stop a template, and one with nothing to show leaves the brand's header", () => {
    const send = (name: string) => notification(b, { title: "Hi", body: "Hello" }, { sender: { name, color: "#2F6B4F" } });
    expect(send("{{shop}}").html).toContain("{{shop}}");
    expect(send(`Marsh${"x".repeat(5000)}`).html.length).toBeLessThan(20_000);
    expect(send("\u200B").html).not.toContain('class="em-band"');
  });
});

describe("a ruled block in a template", () => {
  test("takes any text and is refused when forged", () => {
    const body = ruled([[{ label: "Job {{1}}", value: "y".repeat(200_000), note: "n" }]]);
    expect(notification(b, { title: "Hi", body }).html).toContain("Job {{1}}");
    expect(() => render([JSON.parse(JSON.stringify(body))])).toThrow(/was not built with ruled\(\)/);
  });
});
