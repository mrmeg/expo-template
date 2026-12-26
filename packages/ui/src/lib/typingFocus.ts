/** Text fields, by what they are not: every other `<input>` type takes typing. */
const TEXT_FIELD =
  "textarea, [contenteditable='']," +
  "[contenteditable='true'], [contenteditable='plaintext-only']," +
  "input:not([type='button']):not([type='checkbox']):not([type='color']):not([type='file'])" +
  ":not([type='image']):not([type='radio']):not([type='range']):not([type='reset']):not([type='submit'])";

/** Web: whether `container` holds a text field. */
export function hasTextField(container: Element | null): boolean {
  return !!container?.querySelector(TEXT_FIELD);
}

/** Web: whether the user is in an editable text field inside `container`. */
export function isTypingInside(container: Element | null): boolean {
  if (!container) return false;
  const active = container.ownerDocument.activeElement;
  return !!active && container.contains(active) && active.matches(TEXT_FIELD) &&
    !(active as HTMLInputElement).readOnly;
}

/**
 * Web, for a popup's `onCloseAutoFocus`: Radix gives the focus back to the
 * trigger as the popup leaves. If something outside the popup already has it (a
 * heading on the screen a menu item opened), it stays there.
 */
export function keepMovedFocus(event: Event): void {
  const content = event.currentTarget as Element;
  const active = content.ownerDocument.activeElement;
  if (active && active !== content.ownerDocument.body && !content.contains(active)) event.preventDefault();
}
