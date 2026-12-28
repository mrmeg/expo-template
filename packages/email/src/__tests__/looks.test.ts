/**
 * @jest-environment node
 *
 * What lets two brands look like two products: the open layout, code looks,
 * font stacks, separate corners, the dark-only scheme, a leading sender, and
 * the ruled block.
 */
import {
  button,
  code,
  contrastRatio,
  defineEmailBrand,
  details,
  heading,
  letter,
  letterSample,
  paragraph,
  readableInk,
  receipt,
  receiptSample,
  renderEmail,
  ruled,
  verificationCode,
  type Block,
  type EmailBrandInput,
  type RenderEmailInput,
} from "../index";
import { visibleText } from "./helpers";

const base = { name: "Acme", url: "https://acme.example.com" };

function render(brand: Partial<EmailBrandInput>, blocks: Block[], extra: Partial<RenderEmailInput> = {}) {
  return renderEmail({
    brand: defineEmailBrand({ ...base, ...brand }),
    mode: "product",
    kind: "transactional",
    subject: "Hello",
    preheader: "",
    blocks,
    ...extra,
  });
}

const cellWith = (html: string, className: string): string => new RegExp(`<[a-z]+ [^>]*class="[^"]*${className}[^"]*"[^>]*>`).exec(html)?.[0] ?? "";

describe("the open layout", () => {
  const blocks = [heading("Hi"), details([{ label: "Item", value: "$1" }, { label: "Tax", value: "$2" }])];

  test("draws no card and no panel, and starts every line at the start", () => {
    const { html } = render({ layout: "open" }, blocks);
    expect(html).not.toMatch(/class="[^"]*em-(card|inset)/);
    expect(html).not.toContain("text-align:center");
    expect(html).toContain('class="em-gutter" align="center"');
    expect(html).toContain('<td align="left"><table');
    expect(render({ layout: "open" }, blocks, { dir: "rtl" }).html).toContain('<td align="right"><table');
  });

  test("needs body text to read on the page, which the card layout does not", () => {
    const colors = { light: { page: "#2F6B4F", muted: "#FFFFFF", card: "#000000", heading: "#FFFFFF", text: "#FFFFFF", link: "#2FAF7F", inset: "#000000" } };
    expect(() => defineEmailBrand({ ...base, colors })).not.toThrow();
    expect(() => defineEmailBrand({ ...base, layout: "open", colors })).toThrow(/colors\.light\.link .* on colors\.light\.page/);
  });
});

describe("the code's look", () => {
  test.each(["box", "line", "highlight"] as const)("%s keeps the code one text node that selects whole", (codeLook) => {
    const { html } = verificationCode(defineEmailBrand({ ...base, codeLook }), { code: "482916" });
    expect(html.match(/user-select:all;">482916<\/td>/g)).toHaveLength(1);
    expect(visibleText(html).match(/\d+/g)?.every((digits) => digits === "482916")).toBe(true);
    expect(html.includes('class="em-inset em-h em-code"')).toBe(codeLook === "box");
    expect(html.includes('bgcolor="#F5F5F5"')).toBe(codeLook === "highlight");
  });

  test("the highlight takes its own colours in both schemes, checked for contrast", () => {
    const marked = { highlight: "#FFD84A", highlightText: "#1B2340" };
    const { html } = render({ codeLook: "highlight", colors: { light: marked, dark: marked } }, [code("482916")]);
    expect(cellWith(html, "em-hl")).toContain("background-color:#FFD84A");
    expect(cellWith(html, "em-hl")).toContain("color:#1B2340");
    expect(html).toContain(".em-hl{background-color:#FFD84A!important}\n.em-hl{color:#1B2340!important}");
    expect(() => defineEmailBrand({ ...base, colors: { dark: { highlight: "#FFD84A" } } })).toThrow(/colors\.dark\.highlightText/);
  });
});

describe("fonts", () => {
  test("a list is the whole stack", () => {
    const brand = defineEmailBrand({ ...base, fonts: { heading: ["Georgia", "Times New Roman", "serif"], sans: ["-apple-system", "Arial", "sans-serif"] } });
    expect(brand.fonts.heading).toBe("Georgia,'Times New Roman',serif");
    expect(brand.fonts.sans).toBe("-apple-system,Arial,sans-serif");
  });

  test.each([
    ["no generic family at the end", ["Georgia"], /must end in serif/],
    ["an empty list", [], /must list family names/],
    ["a name that breaks out of the style", ["Georgia;color:red", "serif"], /must list family names/],
    ["a name with a quote", ["Bad'Name", "serif"], /must list family names/],
  ])("refuses %s", (_name, stack, message) => {
    expect(() => defineEmailBrand({ ...base, fonts: { heading: stack } })).toThrow(message);
  });
});

describe("corners and the button's edge", () => {
  test("each corner can be set, and an unset one follows the card", () => {
    expect(defineEmailBrand({ ...base, radius: { card: 0, button: 26 } }).radius).toEqual({ card: 0, inset: 0, button: 26 });
    expect(defineEmailBrand({ ...base, radius: { button: 0 } }).radius).toEqual({ card: 14, inset: 12, button: 0 });
    expect(() => defineEmailBrand({ ...base, radius: { button: 41 } })).toThrow(/radius\.button/);
  });

  test("an edge shows only when it differs from the fill, and keeps its width in both schemes", () => {
    const blocks = [button("Pay", "https://acme.example.com/pay")];
    expect(cellWith(render({}, blocks).html, "em-btn")).not.toContain("border:");
    const one = render({ colors: { dark: { buttonBorder: "#FF0000" } } }, blocks).html;
    expect(one).toContain("background-color:#171717;border:2px solid #171717;");
    expect(one).toContain("border-color:#FF0000!important");
  });

  test("a changed accent takes the edge with it", () => {
    expect(defineEmailBrand({ ...base, colors: { light: { accent: "#0F766E" } } }).colors.light.buttonBorder).toBe("#0F766E");
  });
});

describe("a dark-only brand", () => {
  const brand = defineEmailBrand({
    ...base,
    scheme: "dark",
    colors: { dark: { page: "#0B0E13" } },
    logo: { url: "https://acme.example.com/l.png", darkUrl: "https://acme.example.com/d.png", width: 40, height: 40 },
  });

  test("sends the dark colours inline, says so, and shows the dark logo", () => {
    const { html } = verificationCode(brand, { code: "482916" });
    expect(html).toContain('<meta name="color-scheme" content="dark">');
    expect(html).toContain('<meta name="supported-color-schemes" content="dark">');
    expect(cellWith(html, "em-body")).toContain("background-color:#0B0E13");
    expect(html).toContain("d.png");
    expect(html).not.toContain("l.png");
    expect(brand.callouts.light).toEqual(brand.callouts.dark);
  });

  test("refuses light colours it would never send", () => {
    expect(() => defineEmailBrand({ ...base, scheme: "dark", colors: { light: { page: "#FFFFFF" } } })).toThrow(/remove colors\.light/);
  });
});

describe("a sender the product sends for", () => {
  const sender = { name: "Marsh <Lane> Flowers", color: "#2f6b4f" };

  test("leads with its name on its colour, and the product stays in the footer", () => {
    const { html } = receipt(defineEmailBrand(base), receiptSample, { sender });
    const words = visibleText(html);
    expect(words.indexOf("Marsh <Lane> Flowers")).toBeLessThan(words.indexOf("Your receipt"));
    expect(html).toContain("Marsh &lt;Lane&gt; Flowers");
    expect(words).toMatch(/Sent by Acme/);
    expect(cellWith(html, "em-band")).toContain('bgcolor="#2F6B4F"');
    expect(cellWith(html, "em-btn")).not.toBe("");
    expect(html).toMatch(/class="em-btn" align="center" bgcolor="#2F6B4F"/);
  });

  test("the ink reads on every colour a shop can pick", () => {
    for (let step = 0; step < 4096; step += 1) {
      const color = `#${step.toString(16).padStart(3, "0").replace(/./g, (c) => c + c).toUpperCase()}`;
      expect(contrastRatio(readableInk(color), color)).toBeGreaterThanOrEqual(4.5);
    }
  });

  test("a colour that vanishes into the page gives way to the brand's button, per scheme", () => {
    const { html } = render({ layout: "open" }, [button("Open", "https://acme.example.com/a")], { sender: { name: "Shop", color: "#111111" } });
    expect(html).toMatch(/class="em-btn" align="center" bgcolor="#111111"/);
    expect(html).toContain(".em-btn{background-color:#E5E5E5!important");
    expect(html).toContain(".em-band{background-color:#E5E5E5!important}");
  });

  test("refuses a bad colour, an empty name, and a letter", () => {
    expect(() => render({}, [], { sender: { name: "Shop", color: "red" } })).toThrow(/renderEmail: sender\.color/);
    expect(() => render({}, [], { sender: { name: "  ", color: "#fff" } })).toThrow(/sender\.name is empty/);
    expect(() => letter(defineEmailBrand(base), letterSample, { sender })).toThrow(/sender needs product mode/);
  });
});

describe("the ruled block", () => {
  const rows = [[{ label: "Invoice", value: "FN-204" }, { label: "Work done", value: "Thu, Dec 24" }], [{ label: "Work", value: "Grind <three> stumps", note: "3 at $180.00" }]];

  test("draws its lines in the rule colour and escapes every cell", () => {
    const { html } = render({ colors: { light: { rule: "#111111" }, dark: { rule: "#8C8C87" } } }, [ruled(rows)]);
    expect(html.match(/class="em-line"/g)).toHaveLength(3);
    expect(cellWith(html, "em-line")).toContain("border-top:2px solid #111111");
    expect(html).toContain(".em-line{border-color:#8C8C87!important}");
    expect(html).toContain("Grind &lt;three&gt; stumps");
  });

  test("the text part has one line a cell", () => {
    expect(render({}, [paragraph("Hi"), ruled(rows)]).text).toContain("Invoice: FN-204\nWork done: Thu, Dec 24\nWork: Grind <three> stumps (3 at $180.00)");
  });

  test("refuses an empty table and a third cell", () => {
    const cell = { label: "A", value: "B" };
    expect(() => render({}, [ruled([])])).toThrow(/rows needs at least one row/);
    expect(() => render({}, [ruled([[cell, cell, cell]])])).toThrow(/one or two cells/);
  });
});
