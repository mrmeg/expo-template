/** Each block as HTML, and the space between two blocks. A new block starts here, in `plainText.ts` and in `check.ts`. */
import type { Block, DetailsBlock, RuledBlock } from "../blocks";
import type { EmailSpacing } from "../brand";
import { escapeHtml } from "../validate";
import { box, BUTTON_LINE, buttonPadding, codeLine, CODE_TRACKING, fontStyle, inlineHtml, linkHtml, textStyle, type Theme } from "./layout";

export function detailsHtml(block: DetailsBlock, theme: Theme): string {
  const c = theme.light;
  const hasQuantity = block.rows.some((row) => row.quantity !== undefined && String(row.quantity) !== "");
  const { size, line } = theme.type.details;
  const { space } = theme;
  const rowLine = theme.open ? c.border : c.insetBorder;
  const cell = (first: boolean) => `padding:${space.rowPaddingY}px 0;${first ? "" : `border-top:1px solid ${rowLine};`}`;
  const rowClass = (first: boolean) => (first ? "" : theme.open ? " em-rule" : " em-row");
  const gap = `padding-${theme.end}:${space.smd}px;`;
  // A row header, so a screen reader says which row a value belongs to. Labels wrap between words only.
  const label = "font-weight:400;word-break:normal;overflow-wrap:normal;";
  const rows = block.rows.map((row, index) => {
    const first = index === 0;
    const quantity =
      row.quantity !== undefined && String(row.quantity) !== "" ? `&times;&nbsp;${escapeHtml(String(row.quantity))}` : "";
    return [
      "<tr>",
      `<th scope="row" class="em-t${rowClass(first)}" valign="top" align="${theme.start}" style="${cell(first)}${gap}${label}${fontStyle(theme, size, line, c.text)}">${escapeHtml(row.label)}</th>`,
      hasQuantity
        ? `<td class="em-m${rowClass(first)}" valign="top" align="${theme.end}" style="${cell(first)}${gap}white-space:nowrap;${fontStyle(theme, size, line, c.muted)}">${quantity}</td>`
        : "",
      `<td class="em-h${rowClass(first)}" valign="top" align="${theme.end}" style="${cell(first)}word-break:break-word;${fontStyle(theme, size, line, c.heading, row.copyable ? `font-family:${theme.brand.fonts.mono};-webkit-user-select:all;user-select:all;` : "")}">${escapeHtml(row.value)}</td>`,
      "</tr>",
    ].join("");
  });
  if (block.total) {
    const first = block.rows.length === 0;
    const strong = "font-weight:600;";
    rows.push(
      [
        "<tr>",
        `<th scope="row" class="em-h${rowClass(first)}" valign="top" align="${theme.start}" style="${cell(first)}${gap}${fontStyle(theme, size, line, c.heading, strong)}">${escapeHtml(block.total.label)}</th>`,
        hasQuantity ? `<td${first ? "" : ` class="${rowClass(first).trim()}"`} style="${cell(first)}"></td>` : "",
        `<td class="em-h${rowClass(first)}" valign="top" align="${theme.end}" style="${cell(first)}${fontStyle(theme, size, line, c.heading, strong)}">${escapeHtml(block.total.value)}</td>`,
        "</tr>",
      ].join(""),
    );
  }
  const table = `<table width="100%" cellpadding="0" cellspacing="0" border="0">${rows.join("")}</table>`;
  // An open layout has no panels: the rows sit on the page.
  if (theme.open) return table;
  return box(
    `class="em-inset" style="padding:${space.xs}px ${space.md}px;background-color:${c.inset};border:1px solid ${c.insetBorder};border-radius:${theme.brand.radius.inset}px;"`,
    table,
  );
}

/** Two columns of label, value and note between firm lines. */
function ruledHtml(block: RuledBlock, theme: Theme): string {
  const c = theme.light;
  const { space, type } = theme;
  const line = `2px solid ${c.rule}`;
  const rows = block.rows.map((cells, rowIndex) => {
    const last = rowIndex === block.rows.length - 1;
    const single = cells.length === 1;
    const tds = cells.map((cell, index) => {
      const note =
        cell.note !== undefined && cell.note.trim() !== ""
          ? `<p class="em-m" style="${textStyle(theme, type.label.size, type.label.line, c.muted)}">${escapeHtml(cell.note)}</p>`
          : "";
      const side =
        index === 1 ? `border-${theme.start}:${line};padding-${theme.start}:${space.md}px;` : single ? "" : `padding-${theme.end}:${space.smd}px;`;
      return [
        `<td class="em-line" valign="top" ${single ? 'colspan="2"' : 'width="50%"'} style="padding-top:${space.smd}px;padding-bottom:${space.smd}px;border-top:${line};${last ? `border-bottom:${line};` : ""}${side}word-break:break-word;">`,
        `<p class="em-m" style="${textStyle(theme, type.label.size, type.label.line, c.muted)}">${escapeHtml(cell.label)}</p>`,
        `<p class="em-h" style="${textStyle(theme, type.section.size, type.section.line, c.heading, "font-weight:700;")}">${escapeHtml(cell.value)}</p>`,
        note,
        "</td>",
      ].join("");
    });
    return `<tr>${tds.join("")}</tr>`;
  });
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;">${rows.join("")}</table>`;
}

function codeHtml(value: string, theme: Theme): string {
  const c = theme.light;
  const { brand, space } = theme;
  // One text node, no whitespace around it: what mail clients detect and copy.
  const text = escapeHtml(value);
  const select = "-webkit-user-select:all;user-select:all;";
  if (brand.codeLook === "box") {
    return box(
      `class="em-inset em-h em-code" align="center" style="padding:${space.md}px ${space.md}px ${space.md}px ${space.md + CODE_TRACKING}px;background-color:${c.inset};border:1px solid ${c.insetBorder};border-radius:${brand.radius.inset}px;font-family:${brand.fonts.mono};font-size:${brand.fontSizes.body * 2}px;line-height:${Math.round(brand.fontSizes.body * 2.4)}px;font-weight:700;letter-spacing:${CODE_TRACKING}px;color:${c.heading};${select}"`,
      text,
    );
  }
  const { size, line } = codeLine(brand);
  const tracking = CODE_TRACKING / 2;
  const type = `font-family:${brand.fonts.mono};font-size:${size}px;line-height:${line}px;font-weight:700;letter-spacing:${tracking}px;`;
  if (brand.codeLook === "line") {
    return box(`class="em-h em-code-l" align="${theme.start}" style="${type}color:${c.heading};${select}"`, text);
  }
  const [y, x] = [space.xs + space.xxs, space.smd + space.xxs];
  // The table is as wide as the code, so the mark hugs it.
  return [
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;"><tr>`,
    `<td class="em-hl em-code-l" bgcolor="${c.highlight}" style="padding:${y}px ${x}px ${y}px ${x + tracking}px;background-color:${c.highlight};border-radius:${brand.radius.inset}px;${type}color:${c.highlightText};${select}">${text}</td>`,
    `</tr></table>`,
  ].join("");
}

export function blockHtml(block: Block, theme: Theme, headingIndex: number): string {
  const c = theme.light;
  const { brand } = theme;
  const letter = theme.mode === "letter";
  const { space, type } = theme;
  switch (block.kind) {
    case "heading": {
      const first = headingIndex === 0;
      const { size, line } = first ? type.title : type.section;
      const tag = first ? "h1" : "h2";
      return `<${tag} class="em-h" style="margin:0;font-family:${brand.fonts.heading};font-size:${size}px;line-height:${line}px;font-weight:600;letter-spacing:-0.01em;color:${c.heading};">${escapeHtml(block.text)}</${tag}>`;
    }
    case "paragraph":
      return `<p class="em-t" style="${textStyle(theme, theme.body.size, theme.body.line, c.text)}">${inlineHtml(block.content, theme)}</p>`;
    case "finePrint":
      return `<p class="em-m" style="${textStyle(theme, type.small.size, type.small.line, c.muted)}">${inlineHtml(block.content, theme, "em-m", c.muted)}</p>`;
    case "callout": {
      const tone = brand.callouts.light[block.tone];
      return box(
        `class="em-co-${block.tone}" style="padding:${Math.max(0, space.md - space.xxs)}px ${space.md}px;background-color:${tone.background};border:1px solid ${tone.border};border-radius:${brand.radius.inset}px;"`,
        `<p class="em-h" style="${textStyle(theme, theme.body.size, theme.body.line, tone.text)}">${inlineHtml(block.content, theme)}</p>`,
      );
    }
    case "list": {
      // A real list, so screen readers count it. The indent is a margin: Outlook on Windows drops list padding.
      const tag = block.ordered ? "ol" : "ul";
      const items = block.items.map((item, index) => {
        const gap = index === block.items.length - 1 ? 0 : space.sm;
        return `<li class="em-t" style="margin:0 0 ${gap}px 0;${fontStyle(theme, theme.body.size, theme.body.line, c.text)}">${inlineHtml(item, theme)}</li>`;
      });
      return `<${tag} style="margin:0;margin-${theme.start}:${space.lg}px;padding:0;">${items.join("")}</${tag}>`;
    }
    case "divider":
      return box(`class="em-rule" style="border-top:1px solid ${c.border};font-size:1px;line-height:1px;height:1px;"`, "&nbsp;");
    case "button": {
      if (letter) {
        return `<p class="em-t" style="${textStyle(theme, theme.body.size, theme.body.line, c.text)}">${linkHtml(block.label, block.url, "em-a", c.link, theme.noTrack)}</p>`;
      }
      const radius = brand.radius.button;
      const { fill, label, edge } = theme.button.light;
      // The dark layer may draw an edge the light scheme has none of: both keep its width.
      const edged = edge !== fill || theme.button.dark.edge !== theme.button.dark.fill;
      const padding = `${buttonPadding(space)}px ${space.lg}px`;
      return [
        `<table role="presentation" class="em-btn-wrap" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;">`,
        `<tr><td class="em-btn" align="center" bgcolor="${fill}" style="background-color:${fill};${edged ? `border:2px solid ${edge};` : ""}border-radius:${radius}px;mso-padding-alt:${padding};">`,
        `<a href="${escapeHtml(block.url)}"${theme.noTrack} target="_blank" class="em-btn-t" style="display:inline-block;padding:${padding};font-family:${brand.fonts.sans};font-size:${brand.fontSizes.body}px;line-height:${BUTTON_LINE}px;font-weight:600;color:${label};text-decoration:none;border-radius:${radius}px;">${escapeHtml(block.label)}</a>`,
        `</td></tr></table>`,
      ].join("");
    }
    case "code":
      return codeHtml(block.value, theme);
    case "details":
      return detailsHtml(block, theme);
    case "ruled":
      return ruledHtml(block, theme);
    case "quote": {
      const lines = escapeHtml(block.text.replace(/\r\n?/g, "\n")).split("\n").join("<br>");
      const cite =
        block.cite !== undefined && block.cite.trim() !== ""
          ? `<p class="em-m" style="margin:${space.sm}px 0 0 0;${fontStyle(theme, type.small.size, type.small.line, c.muted)}">${escapeHtml(block.cite)}</p>`
          : "";
      return box(
        `class="em-quote" style="padding:${theme.start === "left" ? `${space.xxs}px 0 ${space.xxs}px ${space.md}px` : `${space.xxs}px ${space.md}px ${space.xxs}px 0`};"`,
        `<blockquote style="margin:0;padding:0;"><p class="em-h" dir="auto" style="${textStyle(theme, theme.body.size, theme.body.line, c.heading)}">${lines}</p></blockquote>${cite}`,
      );
    }
    case "image": {
      const width = Math.min(block.width, theme.contentWidth);
      const height = Math.max(1, Math.round((block.height * width) / block.width));
      return `<img src="${escapeHtml(block.url)}" alt="${escapeHtml(block.alt)}" width="${width}" height="${height}" style="display:block;width:100%;max-width:${width}px;height:auto;border:0;outline:none;text-decoration:none;border-radius:${brand.radius.inset}px;">`;
    }
    case "signature": {
      const role =
        block.role !== undefined && block.role.trim() !== ""
          ? `<p class="em-m" style="${textStyle(theme, type.label.size, type.label.line, c.muted)}">${escapeHtml(block.role)}</p>`
          : "";
      return `<p class="em-h" style="${textStyle(theme, theme.body.size, Math.round(theme.body.size * 1.375), c.heading, "font-weight:600;")}">${escapeHtml(block.name)}</p>${role}`;
    }
    case "trustedHtml":
      return block.html;
  }
}

/** Space above a block, in px, from what came before it. */
export function gapBefore(block: Block, previous: Block | undefined, space: EmailSpacing): number {
  if (!previous) return 0;
  if (previous.kind === "heading") return block.kind === "heading" ? space.sm : space.smd;
  if (block.kind === "heading") return space.lg + space.xs;
  if (previous.kind === "button" || block.kind === "button") return space.lg;
  if (previous.kind === "divider" || block.kind === "divider") return space.lg;
  // A signature sits under its sign-off line ("Thanks,").
  if (block.kind === "signature") return space.sm;
  if (block.kind === "finePrint") return space.mdl;
  return space.md;
}
