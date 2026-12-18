/**
 * `expo-server`'s request scope. It exists only inside the web server; the
 * template's readers call it in a `try` and fall back when it throws, as it
 * does on every device.
 */
export function requestHeaders(): Headers {
  throw new Error('requestHeaders() needs a server request scope.')
}

export function setResponseHeaders(): void {
  throw new Error('setResponseHeaders() needs a server request scope.')
}
