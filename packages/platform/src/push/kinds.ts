import type { AnyOperation, InputOf } from "@mrmeg/ops";

export type NotificationUrgency = "passive" | "active" | "time-sensitive";
export type NotificationData = Record<string, unknown>;
export type NotificationStrings = { title: string; body: string };

export interface NotificationAction<Data> {
  readonly id: string;
  readonly title: string;
  readonly foreground?: boolean;
  readonly operation: AnyOperation;
  input(data: Data): unknown;
}

export function notificationAction<Data, Operation extends AnyOperation>(
  action: NotificationAction<Data> & { operation: Operation; input(data: Data): InputOf<Operation> },
): NotificationAction<Data> {
  return action;
}

export interface NotificationKind<Data = NotificationData> {
  readonly kind: string;
  readonly strings: Readonly<Record<string, NotificationStrings>>;
  readonly route?: (data: Data) => string | null;
  readonly actions?: readonly NotificationAction<Data>[];
  readonly urgency?: NotificationUrgency;
  readonly collapseKey?: (data: Data) => string | undefined;
  readonly defaultOn?: boolean;
  readonly mutable?: boolean;
  /** How long the provider keeps trying a phone it cannot reach. Default one day, at most 28. */
  readonly ttlSeconds?: number;
  readonly androidChannel?: { id: string; name: string };
  readonly inbox?: boolean;
}

// A registry can contain disparate data shapes. Runtime payloads are untrusted;
// route and action functions must tolerate stale or malformed data.
export type AnyNotification = NotificationKind<never>;

export function defineNotification<Data = NotificationData>(definition: NotificationKind<Data>): NotificationKind<Data> {
  if (!/^[a-zA-Z][\w.-]{0,79}$/.test(definition.kind)) throw new Error("Invalid notification kind");
  if (Object.keys(definition.strings).length === 0) throw new Error("A notification kind needs localized strings");
  const ttl = definition.ttlSeconds;
  if (ttl !== undefined && !(Number.isInteger(ttl) && ttl >= 0 && ttl <= 28 * 86_400)) throw new Error("ttlSeconds must be 0 to 28 days");
  return Object.freeze(definition);
}

export function notificationKinds(definitions: readonly AnyNotification[]): ReadonlyMap<string, NotificationKind> {
  const kinds = new Map<string, NotificationKind>();
  for (const definition of definitions) {
    if (kinds.has(definition.kind)) throw new Error("Duplicate notification kind");
    kinds.set(definition.kind, definition as NotificationKind);
  }
  return kinds;
}

export function renderNotification(
  { strings }: Pick<NotificationKind, "strings">,
  data: NotificationData,
  locale?: string | null,
): NotificationStrings {
  const exact = locale?.toLowerCase();
  const language = exact?.split("-")[0];
  const translations = new Map(Object.entries(strings).map(([key, value]) => [key.toLowerCase(), value]));
  const selected = (exact && translations.get(exact))
    || (language && translations.get(language))
    || translations.get("en")
    || Object.values(strings)[0]!;
  const render = (text: string) => text.replace(/\{([a-zA-Z0-9_]+)\}/g, (_match, key: string) => {
    const value = Object.hasOwn(data, key) ? data[key] : undefined;
    return typeof value === "string" || typeof value === "number" || typeof value === "boolean" ? String(value) : "";
  });
  return { title: render(selected.title), body: render(selected.body) };
}

export function isInAppPath(path: unknown): path is string {
  // eslint-disable-next-line no-control-regex -- Routers can strip controls before interpreting a URL.
  if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//") || /[\\\s\x00-\x1f\x7f]/u.test(path)) return false;
  try {
    const pathname = path.split(/[?#]/, 1)[0]!;
    const decoded = decodeURIComponent(pathname);
    // eslint-disable-next-line no-control-regex -- Check controls again after decoding the path.
    return !decoded.startsWith("//") && !/[\\\x00-\x1f\x7f]/u.test(decoded);
  } catch {
    return false;
  }
}
