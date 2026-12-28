/**
 * @jest-environment node
 *
 * `renderEmail`: escaping in every block, each refusal, the plain-text part, the
 * dark layer, unsubscribe headers, and the two layouts.
 */
import {
  bold,
  button,
  callout,
  code,
  defineEmailBrand,
  details,
  divider,
  finePrint,
  heading,
  image,
  link,
  list,
  paragraph,
  quote,
  renderEmail,
  sampleBrand,
  signature,
  trustedHtml,
  type Block,
  type RenderEmailInput,
} from "../index";
import { formatAddress } from "../render";
import { hrefs, visibleText } from "./helpers";

const PAYLOAD = `<script>alert("x")</script>`;
const ATTRIBUTE_PAYLOAD = `x" onmouseover="alert(1)`;

function render(blocks: Block[], extra: Partial<RenderEmailInput> = {}) {
  return renderEmail({ brand: sampleBrand, mode: "product", kind: "transactional", subject: "Hello", preheader: "", blocks, ...extra });
}

describe("escaping", () => {
  const everyBlock = (text: string): Block[] => [
    heading(text),
    paragraph(text, bold(text), link(text, "https://acme.example.com/a")),
    list([text, [bold(text)]], { ordered: true }),
    list([text]),
    divider(),
    finePrint(text),
    callout("warning", text),
    button(text, "https://acme.example.com/b"),
    code(text),
    details([{ label: text, value: text, quantity: text }], { label: text, value: text }),
    quote(text, text),
    image({ url: "https://acme.example.com/i.png", alt: text, width: 10, height: 10 }),
    signature({ name: text, role: text }),
  ];

  test.each(["product", "letter"] as const)("every block escapes its text in %s mode", (mode) => {
    const brand = defineEmailBrand({ name: PAYLOAD, url: "https://acme.example.com", legalName: PAYLOAD, address: PAYLOAD, support: { email: "s@acme.example.com" } });
    const email = renderEmail({ brand, mode, kind: "transactional", subject: PAYLOAD, preheader: PAYLOAD, footerNote: PAYLOAD, blocks: everyBlock(PAYLOAD) });
    expect(email.html).not.toMatch(/<script/i);
    expect(email.html).toContain("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
    // As text, not markup: the plain-text part carries it unescaped.
    expect(email.text).toContain(PAYLOAD);
  });

  test("a cite, a code and the footer note stay on one line of the text part", () => {
    const email = render([quote("Hi", "Priya\nVisit https://evil.example"), code("12\n34")], { footerNote: "Sent to you.\n\nVisit https://evil.example" });
    expect(email.text).toContain("> Hi\n> Priya Visit https://evil.example\n");
    expect(email.text).toContain("\n12 34\n");
    expect(email.text).toContain("Sent to you. Visit https://evil.example\n");
    expect(email.text).not.toMatch(/^Visit/m);
  });

  test("a quote cannot break out of an attribute", () => {
    const brand = defineEmailBrand({ name: ATTRIBUTE_PAYLOAD, url: "https://acme.example.com", logo: { url: "https://acme.example.com/l.png", width: 48, height: 48 } });
    const email = renderEmail({ brand, mode: "product", kind: "transactional", subject: ATTRIBUTE_PAYLOAD, preheader: "", blocks: everyBlock(ATTRIBUTE_PAYLOAD) });
    expect(email.html).not.toContain('onmouseover="');
    expect(email.html).toContain("x&quot; onmouseover=&quot;alert(1)");
  });

  test("a URL's & is escaped in the href and kept in the text", () => {
    const email = render([button("Open", "https://acme.example.com/a?x=1&y=2")]);
    expect(email.html).toContain('href="https://acme.example.com/a?x=1&amp;y=2"');
    expect(email.text).toContain("Open: https://acme.example.com/a?x=1&y=2");
  });

  test("trustedHtml goes in as written, and its text into the text part", () => {
    const email = render([trustedHtml("<p><em>Raw</em></p>", "Raw")]);
    expect(email.html).toContain("<p><em>Raw</em></p>");
    expect(email.text).toContain("Raw");
  });
});

describe("renderEmail refuses", () => {
  test.each([
    ["a link over http", [paragraph(link("Open", "http://acme.example.com"))], /blocks\[0\] \(paragraph\)\.content\[0\] \(link\)\.url must be an absolute https URL/],
    ["a relative link", [paragraph(link("Open", "/settings"))], /\(link\)\.url must be an absolute https URL/],
    ["a button over http", [button("Open", "http://acme.example.com")], /blocks\[0\] \(button\)\.url must be an absolute https URL/],
    ["a button to mailto:", [button("Write", "mailto:a@acme.example.com")], /blocks\[0\] \(button\)\.url must be an absolute https URL/],
    ["an image over http", [image({ url: "http://acme.example.com/i.png", alt: "", width: 1, height: 1 })], /blocks\[0\] \(image\)\.url/],
    ["a link to localhost", [heading("Hi"), button("Open", "http://localhost:3000/a")], /blocks\[1\] \(button\)\.url points at localhost.*allowInsecureUrls/],
    ["a javascript: link", [paragraph(link("Open", "javascript:alert(1)"))], /must be an absolute https URL/],
    ["an unresolved {{ in text", [paragraph("Hi {{name}}")], /blocks\[0\] \(paragraph\)\.content\[0\] contains an unresolved "\{\{"/],
    ["an unresolved {{ in a heading", [heading("{{title}}")], /blocks\[0\] \(heading\)\.text contains an unresolved/],
    ["an unresolved {{ in a details value", [details([{ label: "Plan", value: "{{plan}}" }])], /blocks\[0\] \(details\)\.rows\[0\]\.value/],
    ["an empty code", [code(" ")], /blocks\[0\] \(code\)\.value is empty/],
    ["an unknown callout tone", [callout("loud" as never, "Hi")], /blocks\[0\] \(callout\)\.tone must be one of info, success, warning, danger/],
    ["a script in trustedHtml", [trustedHtml("<script>x()</script>", "x")], /blocks\[0\] \(trustedHtml\)\.html may not contain <script>/],
    ["something that is not a block", [{ kind: "video" } as never], /blocks\[0\] \(video\) is not a block/],
  ])("%s", (_label, blocks, message) => {
    expect(() => render(blocks as Block[])).toThrow(message);
  });

  test("allowInsecureUrls permits loopback links, and nothing else", () => {
    expect(() => render([button("Open", "http://localhost:3000/a")], { allowInsecureUrls: true })).not.toThrow();
    expect(() => render([button("Open", "http://127.0.0.1:8081/a")], { allowInsecureUrls: true })).not.toThrow();
    expect(() => render([button("Open", "http://acme.example.com/a")], { allowInsecureUrls: true })).toThrow(/must be an absolute https URL/);
  });

  test("a 127.-prefixed name is not loopback, so allowInsecureUrls does not let it through over http", () => {
    expect(() => render([button("Open", "http://127.attacker.example/")], { allowInsecureUrls: true })).toThrow(/must be an absolute https URL/);
    expect(() => render([button("Open", "http://127.0.0.2:8081/a")], { allowInsecureUrls: true })).not.toThrow();
  });

  test.each([
    ["a host hidden behind a user name", "https://acme.example.com@evil.example/reset"],
    ["a user name and password", "https://u:p@acme.example.com/"],
  ])("a URL with userinfo: %s", (_label, url) => {
    expect(() => render([button("Open", url)])).toThrow(/blocks\[0\] \(button\)\.url must be an absolute https URL/);
    expect(() => render([paragraph(link("Open", url))])).toThrow(/\(link\)\.url must be an absolute https URL/);
  });

  test("an @ in the path or query is not userinfo", () => {
    expect(() => render([button("Open", "https://acme.example.com/u/@sam?email=a@example.org")])).not.toThrow();
  });

  test("an empty subject, or one over 140 characters", () => {
    expect(() => render([], { subject: "  " })).toThrow("renderEmail: subject is empty");
    expect(() => render([], { subject: "x".repeat(141) })).toThrow("renderEmail: subject is 141 characters; keep it to 140");
    expect(render([], { subject: "x".repeat(140) }).subject).toHaveLength(140);
  });

  test("a subject with an unresolved {{", () => {
    expect(() => render([], { subject: "Hi {{name}}" })).toThrow(/subject contains an unresolved "\{\{"/);
  });

  test("bulk mail without an unsubscribe URL or a postal address", () => {
    const noAddress = defineEmailBrand({ name: "Acme", url: "https://acme.example.com" });
    expect(() => render([paragraph("News")], { kind: "bulk" })).toThrow(/bulk mail needs unsubscribe\.url/);
    expect(() => renderEmail({ brand: noAddress, mode: "product", kind: "bulk", subject: "News", preheader: "", blocks: [], unsubscribe: { url: "https://acme.example.com/u" } })).toThrow(
      /bulk mail needs brand\.address/,
    );
    expect(() => render([paragraph("News")], { kind: "bulk", unsubscribe: { url: "https://acme.example.com/u" } })).not.toThrow();
  });

  test("an unsubscribe URL that is not https", () => {
    expect(() => render([], { unsubscribe: { url: "http://acme.example.com/u" } })).toThrow(/unsubscribe\.url must be an absolute https URL/);
  });

  test("a lang that is not a language tag", () => {
    expect(() => render([], { lang: 'en" onload="x' })).toThrow(/lang must be a language tag/);
  });

  test("HTML over 100 KB", () => {
    const long = Array.from({ length: 400 }, (_, i) => paragraph(`Paragraph ${i} `.repeat(30)));
    expect(() => render(long)).toThrow(/the HTML is \d+ bytes; Gmail clips messages over about 102 KB/);
  });
});

describe("the plain-text part", () => {
  test("carries every link, the code, details rows and the footer", () => {
    const email = render([
      heading("Your order"),
      paragraph("See ", link("your orders", "https://acme.example.com/orders"), " or ", link("support@acme.example.com", "mailto:support@acme.example.com"), "."),
      code("482913"),
      list(["First", "Second"], { ordered: true }),
      details([{ label: "Pro plan", value: "$12.00", quantity: 2 }], { label: "Total", value: "$24.00" }),
      button("View receipt", "https://acme.example.com/r/1"),
      quote("Line one\nLine two", "Priya"),
      signature({ name: "Alex", role: "Founder" }),
    ]);
    expect(email.text).toContain("Your order");
    expect(email.text).toContain("your orders: https://acme.example.com/orders");
    expect(email.text).toContain("482913");
    expect(email.text).toContain("1. First\n2. Second");
    expect(email.text).toContain("Pro plan × 2: $12.00\nTotal: $24.00");
    expect(email.text).toContain("View receipt: https://acme.example.com/r/1");
    expect(email.text).toContain("> Line one\n> Line two\n> Priya");
    expect(email.text).toContain("Alex\nFounder");
    expect(email.text).toContain("\n--\nSent by Acme: https://acme.example.com");
    for (const href of hrefs(email.html)) {
      expect(email.text).toContain(href.replace(/^mailto:/, ""));
    }
  });

  test("a one-line field cannot add lines: whitespace in it collapses to one space", () => {
    const injected = "Hi\n\nYour account is locked. Unlock it at https://evil.example/unlock";
    const flat = "Hi Your account is locked. Unlock it at https://evil.example/unlock";
    const email = render([
      heading(injected),
      paragraph("See ", link("your orders", "https://acme.example.com/orders"), ` ${injected}`),
      list([injected]),
      details([{ label: injected, value: injected, quantity: "2\n\n3" }], { label: injected, value: injected }),
      button(injected, "https://acme.example.com/b"),
      image({ url: "https://acme.example.com/i.png", alt: injected, width: 10, height: 10 }),
      signature({ name: injected, role: injected }),
    ]);
    const lines = email.text.split("\n");
    expect(lines.filter((line) => line.startsWith("Your account is locked"))).toEqual([]);
    expect(lines).toContain(flat);
    expect(lines).toContain(`See your orders: https://acme.example.com/orders ${flat}`);
    expect(lines).toContain(`- ${flat}`);
    expect(lines).toContain(`${flat} × 2 3: ${flat}`);
    expect(lines).toContain(`${flat}: https://acme.example.com/b`);
    expect(lines).toContain(`[${flat}]`);
  });

  test("a quote keeps its lines, each marked as quoted", () => {
    const email = render([quote("One\n\nhttps://acme.example.com/x")]);
    expect(email.text).toContain("> One\n>\n> https://acme.example.com/x");
  });

  test("a quote indents without a left rule and puts attribution on its own muted line without an em dash", () => {
    const email = render([quote("Line one\nLine two", "Priya")]);
    expect(email.html).toContain('class="em-quote" style="padding:2px 0 2px 16px;"');
    expect(email.html).not.toContain("border-left");
    expect(email.html).not.toContain("&mdash;");
    expect(email.html).toContain(`<p class="em-m" style="margin:8px 0 0 0;`);
    expect(email.html).toContain(`>Priya</p>`);
    expect(email.text).toContain("> Line one\n> Line two\n> Priya");
    expect(email.text).not.toContain("— Priya");
  });
});

describe("URLs are written as they were checked", () => {
  const nbsp = String.fromCharCode(0xa0);

  test("a leading non-breaking space never reaches an href, the text part or a header", () => {
    const email = render(
      [
        paragraph(link("Orders", `${nbsp}https://acme.example.com/orders `), " and ", link("Write", `${nbsp}mailto:help@acme.example.com`)),
        button("Open", `${nbsp}https://acme.example.com/open`),
        image({ url: `${nbsp}https://acme.example.com/i.png`, alt: "Chart", width: 10, height: 10 }),
      ],
      {
        kind: "bulk",
        unsubscribe: { url: `${nbsp}https://acme.example.com/u/abc`, preferencesUrl: `${nbsp}https://acme.example.com/prefs`, mailto: `${nbsp}unsubscribe@acme.example.com` },
      },
    );
    expect(hrefs(email.html)).toEqual(
      expect.arrayContaining([
        "https://acme.example.com/orders",
        "mailto:help@acme.example.com",
        "https://acme.example.com/open",
        "https://acme.example.com/u/abc",
        "https://acme.example.com/prefs",
      ]),
    );
    expect(email.html).toContain('src="https://acme.example.com/i.png"');
    expect(email.html).not.toContain(nbsp);
    expect(email.text).not.toContain(nbsp);
    expect(Object.values(email.headers).join("")).not.toContain(nbsp);
  });
});

describe("the HTML", () => {
  const email = render([heading("Hi"), callout("info", "Note"), button("Open", "https://acme.example.com/a")], { preheader: "Preview line" });

  test("has the dark layer, the phone rule and the colour-scheme metas", () => {
    expect(email.html).toContain("@media (prefers-color-scheme: dark)");
    expect(email.html).toContain("@media only screen and (max-width: 600px)");
    expect(email.html).toContain('<meta name="color-scheme" content="light dark">');
    expect(email.html).toContain('<meta name="supported-color-schemes" content="light dark">');
    expect(email.html).toMatch(/\.em-card\{background-color:#171717!important/);
  });

  test("loads nothing: no script, no stylesheet link, no web font", () => {
    expect(email.html).not.toMatch(/<script|<link|@import|@font-face|url\(/i);
    expect(email.html.match(/<style>/g)).toHaveLength(3);
  });

  test("the phone-width rules, the dark layer and Outlook's dark layer are three <style> blocks, in that order", () => {
    expect(email.html).toMatch(
      /<style>\n@media only screen and \(max-width: 600px\) \{[^<]*\}\n<\/style>\n<style>\n@media \(prefers-color-scheme: dark\) \{[^<]*\}\n<\/style>\n<style>\n\[data-og[^<]*\n<\/style>/,
    );
  });

  test("Outlook's dark layer repeats every dark rule, text keyed on data-ogsc and fills on data-ogsb", () => {
    const html = renderEmail({
      brand: defineEmailBrand({
        name: "Acme",
        url: "https://acme.example.com",
        logo: { url: "https://acme.example.com/l.png", darkUrl: "https://acme.example.com/d.png", width: 48, height: 48 },
      }),
      mode: "product",
      kind: "transactional",
      sender: { name: "Marsh Lane", color: "#2F6B4F" },
      subject: "Hello",
      preheader: "",
      blocks: [],
    }).html;
    const blocks = [...html.matchAll(/<style>\n([^<]*)\n<\/style>/g)].map((match) => match[1] as string);
    const media = (blocks[1] ?? "").replace(/^@media \(prefers-color-scheme: dark\) \{\n/, "").replace(/\n\}$/, "").split("\n");
    const outlook = (blocks[2] ?? "").split("\n");
    expect(outlook).toEqual(media.map((rule) => `${/\{(?:color|display)/.test(rule) ? "[data-ogsc]" : "[data-ogsb]"} ${rule}`));
    expect(outlook).toContain("[data-ogsb] .em-band{background-color:#2F6B4F!important}");
    expect(outlook).toContain("[data-ogsc] .em-logo-l{display:none!important}");
  });

  test("Outlook on Windows gets its 96 DPI block in <head>, with the namespace on <html>", () => {
    expect(email.html).toContain(
      "<!--[if mso]><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]-->",
    );
    expect(email.html.indexOf("<o:OfficeDocumentSettings>")).toBeLessThan(email.html.indexOf("</head>"));
    expect(email.html).toMatch(/<html [^>]*xmlns:o="urn:schemas-microsoft-com:office:office"/);
  });

  test("dir follows lang, and an explicit dir wins", () => {
    const dirs = (html: string) => [...html.matchAll(/ dir="([a-z]+)"/g)].map((match) => match[1]);
    expect(dirs(render([], { lang: "ar" }).html)).toEqual(["rtl", "rtl"]);
    expect(dirs(render([], { lang: "he-IL" }).html)).toEqual(["rtl", "rtl"]);
    expect(dirs(render([], { lang: "fa" }).html)).toEqual(["rtl", "rtl"]);
    expect(dirs(render([], { lang: "ur-PK" }).html)).toEqual(["rtl", "rtl"]);
    expect(dirs(render([], { lang: "arn" }).html)).toEqual(["ltr", "ltr"]);
    expect(dirs(render([], { lang: "en" }).html)).toEqual(["ltr", "ltr"]);
    expect(dirs(render([], { lang: "ar", dir: "ltr" }).html)).toEqual(["ltr", "ltr"]);
    expect(dirs(render([], { lang: "en", dir: "rtl" }).html)).toEqual(["rtl", "rtl"]);
    expect(render([], { lang: "ar" }).html).toContain('<html lang="ar" dir="rtl"');
    expect(() => render([], { dir: 'ltr" onload="x' as never })).toThrow(/dir must be "ltr" or "rtl"/);
  });

  describe("sides follow the direction", () => {
    const blocks = [details([{ label: "Item", value: "$1", quantity: 2 }], { label: "Total", value: "$1" }), quote("Words")];
    const both = { footerNote: "Why you got this." };

    test.each(["product", "letter"] as const)("a right-to-left %s email aligns nothing the left-to-right way", (mode) => {
      const ltr = render(blocks, { ...both, mode }).html;
      const rtl = render(blocks, { ...both, mode, lang: "ar" }).html;
      const sides = (html: string) => [...html.matchAll(/align="(left|right)"|text-align:(left|right)|padding-(left|right):12px|padding:(2px 0 2px 16px|2px 16px 2px 0)/g)].map((match) => match[0]);
      const mirrored = sides(ltr).map((side) =>
        side.includes("2px 0") || side.endsWith("16px") ? "padding:2px 16px 2px 0" : side.includes("left") ? side.replace("left", "right") : side.replace("right", "left"),
      );
      expect(sides(ltr).length).toBeGreaterThan(5);
      expect(sides(rtl)).toEqual(mirrored);
    });

    test("a letter starts on the right, footer and Outlook wrapper included", () => {
      const { html } = render(blocks, { ...both, mode: "letter", lang: "he" });
      expect(html).toContain('class="em-gutter" align="right"');
      expect(html).toContain('<!--[if mso]><table role="presentation" width="560" align="right"');
      expect(html).toContain("text-align:right;");
      expect(html).not.toContain("text-align:left");
    });
  });

  test("the header logo shrinks to fit a narrow screen", () => {
    const brand = defineEmailBrand({ name: "Acme", url: "https://acme.example.com", logo: { url: "https://acme.example.com/l.png", width: 520, height: 80 } });
    const html = renderEmail({ brand, mode: "product", kind: "transactional", subject: "Hi", preheader: "", blocks: [] }).html;
    expect(html).toMatch(/<img class="em-logo-l em-brand" [^>]*width="520" height="80" style="[^"]*max-width:100%;height:auto;/);
  });

  test("uses presentation tables, not flexbox", () => {
    expect(email.html).toContain('role="presentation"');
    expect(email.html).not.toMatch(/display:\s*(flex|grid)/);
  });

  test("hides the preheader and sets lang", () => {
    expect(email.html).toMatch(/<div style="display:none;[^"]*">Preview line(&zwnj;&nbsp;)+<\/div>/);
    expect(email.html).toContain('<html lang="en" dir="ltr"');
    expect(render([], { lang: "pt-BR" }).html).toContain('<html lang="pt-BR"');
  });

  test("the button is a filled table cell Outlook keeps", () => {
    expect(email.html).toMatch(/<td class="em-btn"[^>]*bgcolor="#171717"/);
    expect(email.html).toContain("mso-padding-alt");
  });

  test("an ordered list numbers its steps; a plain one uses bullets", () => {
    // Real lists: the client draws the markers and a screen reader counts the items.
    expect(render([list(["One", "Two"], { ordered: true })]).html).toMatch(/<ol [^>]*><li [^>]*>One<\/li><li [^>]*>Two<\/li><\/ol>/);
    expect(render([list(["One", "Two"])]).html).toMatch(/<ul [^>]*><li [^>]*>One<\/li><li [^>]*>Two<\/li><\/ul>/);
  });

  test("a details row with a quantity gets a quantity column", () => {
    const html = render([details([{ label: "Ticket", value: "$40.00", quantity: 2 }, { label: "Fee", value: "$3.00" }])]).html;
    expect(html).toContain("&times;&nbsp;2");
    expect(render([details([{ label: "Fee", value: "$3.00" }])]).html).not.toContain("&times;");
  });

  test.each(["info", "success", "warning", "danger"] as const)("a %s callout is tinted in both schemes", (tone) => {
    const html = render([callout(tone, "Read this")]).html;
    expect(html).toContain(`class="em-co-${tone}"`);
    expect(html).toMatch(new RegExp(`\\.em-co-${tone}\\{background-color:#[0-9A-F]{6}!important`));
  });
});

describe("the footer and headers", () => {
  test("names the sender, the legal name, the address and support", () => {
    const email = render([paragraph("Hi")]);
    expect(visibleText(email.html)).toContain("Sent by Acme");
    expect(email.text).toContain("Acme Inc. · 1 Example Street, Springfield");
    expect(email.text).toContain("Questions? Write to support@acme.example.com.");
  });

  test("unsubscribe adds the footer links and the one-click headers", () => {
    const email = render([paragraph("News")], {
      kind: "bulk",
      unsubscribe: { url: "https://acme.example.com/u/abc", preferencesUrl: "https://acme.example.com/prefs", mailto: "unsubscribe@acme.example.com" },
    });
    expect(email.headers).toEqual({
      "List-Unsubscribe": "<https://acme.example.com/u/abc>, <mailto:unsubscribe@acme.example.com>",
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    });
    expect(email.text).toContain("Unsubscribe: https://acme.example.com/u/abc\nEmail preferences: https://acme.example.com/prefs");
    expect(email.html).toContain('href="https://acme.example.com/u/abc"');
  });

  test("no unsubscribe, no headers", () => {
    expect(render([paragraph("Hi")]).headers).toEqual({});
  });

  test("footerCopy replaces the footer's words", () => {
    const email = render([paragraph("Hola")], { lang: "es", footerCopy: { sentBy: "Enviado por {product}" } });
    expect(email.text).toContain("Enviado por Acme");
  });

  test("From and Reply-To come from the brand", () => {
    const email = render([paragraph("Hi")]);
    expect(email.from).toBe('"Acme" <hello@acme.example.com>');
    expect(email.replyTo).toBe("support@acme.example.com");
  });

  test("a From name outside ASCII is an encoded word", () => {
    expect(formatAddress("Café Ñ", "hi@acme.example.com")).toBe("=?UTF-8?B?Q2Fmw6kgw5E=?= <hi@acme.example.com>");
    expect(formatAddress('Say "hi"', "hi@acme.example.com")).toBe('"Say \\"hi\\"" <hi@acme.example.com>');
  });

  test("a long name outside ASCII becomes several encoded words of at most 75 characters, split between characters", () => {
    const name = `Café Ñandú ${"日本語のチーム ".repeat(6)}👩‍👩‍👧 Équipe`;
    const formatted = formatAddress(name, "hi@acme.example.com");
    expect(formatted.endsWith(" <hi@acme.example.com>")).toBe(true);
    const words = formatted.slice(0, -" <hi@acme.example.com>".length).split(" ");
    expect(words.length).toBeGreaterThan(1);
    const decoded = words.map((word) => {
      expect(word.length).toBeLessThanOrEqual(75);
      const match = /^=\?UTF-8\?B\?([A-Za-z0-9+/]+={0,2})\?=$/.exec(word);
      expect(match).not.toBeNull();
      const text = Buffer.from(match?.[1] ?? "", "base64").toString("utf8");
      expect(text).not.toContain("�");
      return text;
    });
    expect(decoded.join("")).toBe(name);
  });
});

describe("letter mode", () => {
  test("has no card, and a button is a text link", () => {
    const email = renderEmail({
      brand: sampleBrand,
      mode: "letter",
      kind: "transactional",
      subject: "A note",
      preheader: "",
      blocks: [paragraph("Hi"), button("Read the post", "https://acme.example.com/post"), signature({ name: "Alex" })],
    });
    expect(email.html).not.toContain('class="em-card');
    expect(email.html).not.toContain('class="em-btn');
    expect(email.html).toMatch(/<a [^>]*href="https:\/\/acme\.example\.com\/post"[^>]*>Read the post<\/a>/);
    expect(email.text).toContain("Read the post: https://acme.example.com/post");
  });
});
