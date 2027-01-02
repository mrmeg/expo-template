/** The sums behind `CardLayout` and `FooterLayout`, apart from any layout so a test can do them. */

/** The least height the part that scrolls may have: about two lines of the largest text. */
const MIN_REGION = 120;

export interface CardHeights {
  /** What the card may take of the window, without its border. */
  available: number;
  /** The whole column, from padding to padding. */
  column: number;
  /** The part of it that scrolls, as tall as it is drawn. */
  region: number;
  /** All there is to scroll in that part. */
  content: number;
}

/**
 * Whether the title and the buttons leave the part between them too little
 * room, so the card has to scroll as a whole. `column - region` is the height
 * of the title and the buttons in both modes, so the answer does not change
 * with the mode it leads to.
 */
export function scrollsAsOne({ available, column, region, content }: CardHeights): boolean {
  return available < column - region + Math.min(content, MIN_REGION);
}

/** What `naturalWidth` reads of a view: the DOM's names, which React Native's own views have too. */
export interface MeasuredNode {
  offsetWidth?: number;
  children?: ArrayLike<MeasuredNode>;
}

/** A view's width; for one that has no box of its own (`display: "contents"`), what its children take. */
function naturalWidth(node: MeasuredNode): number {
  return node.offsetWidth || sumOfWidths(node);
}

function sumOfWidths({ children }: MeasuredNode): number {
  return Array.from(children ?? []).reduce((sum, child) => sum + naturalWidth(child), 0);
}

/**
 * The width a row's children ask for together, which can be more than the row
 * has: a child in a row does not shrink by itself. `undefined` where the view
 * cannot be measured.
 */
export function rowWidths(row: MeasuredNode | null, gap: number, padding: number) {
  if (!row?.offsetWidth || !row.children) return undefined;
  return {
    needed: sumOfWidths(row) + gap * Math.max(0, row.children.length - 1),
    available: row.offsetWidth - padding,
  };
}
