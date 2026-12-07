/** Reading rendered HTML the way a reader (or a mail client's detector) sees it. */

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  "#39": "'",
  nbsp: " ",
  zwnj: "",
  bull: "•",
  times: "×",
  mdash: "—",
  middot: "·",
};

export function decodeEntities(value: string): string {
  return value.replace(/&(#?[a-z0-9]+);/gi, (entity, name: string) => ENTITIES[name] ?? entity);
}

/** The text of the body, preheader included, with tags, comments and entities resolved. */
export function visibleText(html: string): string {
  const body = html.replace(/^[\s\S]*?<body[^>]*>/, "").replace(/<\/body>[\s\S]*$/, "");
  return decodeEntities(body.replace(/<!--[\s\S]*?-->/g, " ").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

/** Every `href` in the HTML, decoded. */
export function hrefs(html: string): string[] {
  return [...html.matchAll(/href="([^"]*)"/g)].map((match) => decodeEntities(match[1] ?? ""));
}
