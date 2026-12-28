/**
 * The email half of the Claude design system producer (`bun run
 * design-system:email`). A card is cut out of the package's rendered HTML, so a
 * change to that HTML can break the cut without failing anything else: the
 * script this replaced had stopped working by the time anyone ran it.
 */
import { DEFAULT_TEMPLATES } from "../../packages/email/src/templates/registry";
import { emailCard, emailFiles, followPageTheme } from "../design-system/email";
import { EMAIL_CARDS } from "../design-system/emailCards";

const files = emailFiles();
const cards = [...files].filter(([file]) => file.endsWith("/preview.html"));

describe("design-system:email", () => {
  it("writes a card and a README for every default template", () => {
    expect(cards).toHaveLength(DEFAULT_TEMPLATES.length);
    for (const { name } of DEFAULT_TEMPLATES) {
      const { component } = EMAIL_CARDS[name]!;
      expect(files.has(`components/${component}/preview.html`)).toBe(true);
      expect(files.get(`components/${component}/README.md`)).toContain(`import { ${name} } from "@mrmeg/email";`);
    }
  });

  it.each(cards)("%s is a card that follows the page's theme", (_file, html) => {
    expect(html.split("\n", 1)[0]).toMatch(/^<!-- @dsCard group="Email" height=640 width=640 subtitle="[^"]+" -->$/);
    expect(html).toContain("html[data-theme^=\"dark\"] .em-body{");
    expect(html).toContain("html[data-theme^=\"dark\"] .em-bg{");
    expect(html).not.toContain("[data-og");
    expect(html).not.toContain("prefers-color-scheme");
    // Both of the email's style blocks: dark colors, and the narrow layout.
    expect(html).toContain("@media only screen and (max-width: 600px)");
    expect(html).toContain("<div class=\"em-body\" style=\"margin:0;");
    expect(html).not.toMatch(/<(html|head|body|script|iframe)\b/i);
  });

  it("puts every selector of a dark rule under the page's dark theme", () => {
    const css = ".a{color:red}\n@media (prefers-color-scheme: dark) {\n.a,.b{color:blue!important}\n}\n";
    expect(followPageTheme(css)).toBe(
      ".a{color:red}\nhtml[data-theme^=\"dark\"] .a,html[data-theme^=\"dark\"] .b{color:blue!important}\n",
    );
  });

  it("stops at an email it cannot read instead of writing a card without its dark colors", () => {
    expect(() => followPageTheme(".a{color:red}\n")).toThrow("no prefers-color-scheme: dark block");
    expect(() => followPageTheme("@media (prefers-color-scheme: dark) {\n.a{color:red}\n}\n@media (prefers-color-scheme:dark){.b{color:red}}\n")).toThrow(
      "in a form this does not read",
    );
  });

  it("refuses a body with a script in it", () => {
    const html = "<style>\n@media (prefers-color-scheme: dark) {\n.a{color:red}\n}\n</style><body class=\"em-body\" style=\"margin:0\"><script>1</script></body>";
    expect(() => emailCard({ html, subject: "Hi" })).toThrow("a tag a card may not");
  });
});
