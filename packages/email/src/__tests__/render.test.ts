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
    expect(email.text).toContain("> Line one\n> Line two\n— Priya");
    expect(email.text).toContain("Alex\nFounder");
    expect(email.text).toContain("\n--\nSent by Acme: https://acme.example.com");
    for (const href of hrefs(email.html)) {
      expect(email.text).toContain(href.replace(/^mailto:/, ""));
    }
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
    expect(email.html.match(/<style>/g)).toHaveLength(1);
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
    expect(visibleText(render([list(["One", "Two"], { ordered: true })]).html)).toMatch(/1\.\s*One\s*2\.\s*Two/);
    expect(visibleText(render([list(["One", "Two"])]).html)).toMatch(/•\s*One\s*•\s*Two/);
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
