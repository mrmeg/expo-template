/**
 * Loads `address` (path, query and hash) as a new document in this history
 * entry. Not `location.replace(address)`, which only scrolls when the address
 * differs from the current one by nothing but its hash. Its own module so tests
 * can stand in for it: jsdom has no navigation.
 */
export function reloadPageAt(address: string): void {
  try {
    window.history.replaceState(window.history.state, "", address);
  } catch {
    // An address the browser refuses: reload where it is.
  }
  window.location.reload();
}
