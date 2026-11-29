/**
 * The client's address, from the production server to the routes behind it.
 *
 * `server/http/createHandler.ts` (what `server.bun.ts` serves) resolves the
 * address its rate limiters key on (the direct peer, or the `TRUST_PROXY` hop
 * in `X-Forwarded-For`) and hands every request to Expo Server with that
 * address in {@link CLIENT_ADDRESS_HEADER}, after deleting any copy the
 * client sent. Routes read it with {@link clientAddressOf}; the `/api/ops`
 * route passes it to `createHttpHandler` as `clientIp`, so a definition's
 * `rateLimit: { per: "ip" }` counts real clients.
 *
 * Only a process whose handler strips the header may trust it: `createHandler`
 * marks the process when it is built ({@link trustClientAddressHeader}).
 * Anywhere else (Expo's dev server, `expo serve`) nothing strips it, a client
 * could choose its own value, and `clientAddressOf` answers null: no address,
 * so `per: "ip"` limits count nothing there.
 *
 * Relative imports only: the Bun entry loads this file directly as well as
 * through Metro's route bundles, which share the process (and `globalThis`).
 */

/** Set by the production server on every request it hands to Expo Server; never trusted from a client. */
export const CLIENT_ADDRESS_HEADER = "x-template-client-address";

const TRUSTED = Symbol.for("template.clientAddressHeader");

type Holder = { [TRUSTED]?: boolean };

/** Mark this process as one whose front handler strips and sets the header (`createHandler`). */
export function trustClientAddressHeader(): void {
  (globalThis as Holder)[TRUSTED] = true;
}

/** Tests only: forget the mark. */
export function resetClientAddressTrust(): void {
  delete (globalThis as Holder)[TRUSTED];
}

/**
 * The request with the client's address in {@link CLIENT_ADDRESS_HEADER}, any
 * copy the client sent removed. An unknown address leaves the header unset.
 */
export function withClientAddress(request: Request, address: string | null): Request {
  const headers = new Headers(request.headers);
  headers.delete(CLIENT_ADDRESS_HEADER);
  if (address && address !== "unknown") headers.set(CLIENT_ADDRESS_HEADER, address);
  return new Request(request, { headers });
}

/** The address the production server recorded, or null outside it (or when it had none). */
export function clientAddressOf(request: { readonly headers: { get(name: string): string | null } }): string | null {
  if ((globalThis as Holder)[TRUSTED] !== true) return null;
  const value = request.headers.get(CLIENT_ADDRESS_HEADER)?.trim();
  return value ? value : null;
}
