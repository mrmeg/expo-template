/** Each block as plain text. */
import type { Block, Inline } from "../blocks";
import { LINE_BREAK, oneLine } from "../text";

export function inlineText(content: readonly Inline[]): string {
  return content
    .map((item) => {
      if (typeof item === "string") return item;
      if (item.kind === "bold") return item.text;
      return linkText(item.label, item.url);
    })
    .join("");
}

export function linkText(label: string, url: string): string {
  const shown = url.replace(/^mailto:/i, "");
  return label.trim() === shown || label.trim() === url ? shown : `${label}: ${shown}`;
}

export function blockText(block: Block): string {
  switch (block.kind) {
    case "heading":
      return oneLine(block.text);
    case "paragraph":
    case "finePrint":
    case "callout":
      return oneLine(inlineText(block.content));
    case "list":
      return block.items.map((item, index) => `${block.ordered ? `${index + 1}.` : "-"} ${oneLine(inlineText(item))}`).join("\n");
    case "divider":
      return "----";
    case "button":
      return oneLine(linkText(block.label, block.url));
    case "code":
      return oneLine(block.value);
    case "details": {
      const lines = block.rows.map((row) => {
        const quantity = row.quantity !== undefined && String(row.quantity) !== "" ? ` × ${oneLine(String(row.quantity))}` : "";
        return `${oneLine(row.label)}${quantity}: ${oneLine(row.value)}`;
      });
      if (block.total) lines.push(`${oneLine(block.total.label)}: ${oneLine(block.total.value)}`);
      return lines.join("\n");
    }
    case "ruled":
      return block.rows
        .flat()
        .map((cell) => {
          const note = cell.note !== undefined && cell.note.trim() !== "" ? ` (${oneLine(cell.note)})` : "";
          return `${oneLine(cell.label)}: ${oneLine(cell.value)}${note}`;
        })
        .join("\n");
    case "quote": {
      // Several lines on purpose; each is marked as quoted.
      const lines = block.text.split(LINE_BREAK).map((line) => `> ${line}`.trimEnd());
      if (block.cite !== undefined && block.cite.trim() !== "") lines.push(`> ${oneLine(block.cite)}`);
      return lines.join("\n");
    }
    case "image":
      return block.alt.trim() === "" ? "" : `[${oneLine(block.alt)}]`;
    case "signature": {
      const name = oneLine(block.name);
      return block.role !== undefined && block.role.trim() !== "" ? `${name}\n${oneLine(block.role)}` : name;
    }
    case "trustedHtml":
      return block.text;
  }
}
