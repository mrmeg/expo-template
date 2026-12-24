/** Text fields, by what they are not: every other `<input>` type takes typing. */
const TEXT_FIELD =
  "textarea, [contenteditable='']," +
  "[contenteditable='true'], [contenteditable='plaintext-only']," +
  "input:not([type='button']):not([type='checkbox']):not([type='color']):not([type='file'])" +
  ":not([type='image']):not([type='radio']):not([type='range']):not([type='reset']):not([type='submit'])";

/** Web: whether the user is typing in a text field inside `container`. */
export function isTypingInside(container: Element | null): boolean {
  if (!container) return false;
  const active = container.ownerDocument.activeElement;
  return !!active && container.contains(active) && active.matches(TEXT_FIELD);
}
