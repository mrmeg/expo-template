/**
 * Column widths for the gallery pages.
 *
 * On a phone a page is the screen's width inside the 16 pt gutter. On a wide
 * window the content keeps to a column so a line of text, a code block or a
 * stage never runs the width of a monitor.
 */

/** Grids of cards: wide enough for three cards across. */
export const GALLERY_COLUMN_MAX_WIDTH = 1120;

/** A component's or block's own page: a reading width with room for a stage and its controls. */
export const DETAIL_COLUMN_MAX_WIDTH = 920;

/**
 * Past this font scale a layout made for standard text stops fitting: 1.35 is
 * iOS's largest standard size, and every accessibility size is above it. The
 * kit's `Item` and the screen templates switch layout at the same value.
 */
export const LARGE_TEXT_SCALE = 1.35;
