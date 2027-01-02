import { defineOperation } from "@mrmeg/ops";
import * as z from "zod";

export const provider = z.enum(["expo", "apns-live-activity", "apns-widget"]);
export const platform = z.enum(["ios", "android"]);
export type PushProvider = z.output<typeof provider>;
export type PushPlatform = z.output<typeof platform>;

const expoToken = z.string().max(256).regex(/^(?:Expo|Exponent)PushToken\[[a-zA-Z0-9_-]+\]$/);
const appleToken = z.string().min(32).max(256).regex(/^(?:[0-9a-fA-F]{2})+$/);
const deviceId = z.string().min(1).max(128).regex(/^[a-zA-Z0-9._:-]+$/);
const locale = z.string().min(2).max(48).regex(/^[a-zA-Z0-9]+(?:-[a-zA-Z0-9]+)*$/);
/**
 * Numbers a device's registrations and releases in the order it made them, so
 * one that arrives late changes nothing. Later is greater: a clock reading in
 * milliseconds, raised above the last one used.
 */
const revision = z.number().int().nonnegative();
const binding = { deviceId, revision };
const ios = z.literal("ios");
const tokenKey = z.discriminatedUnion("provider", [
  z.object({ provider: z.literal("expo"), token: expoToken, platform, ...binding }),
  z.object({ provider: z.literal("apns-live-activity"), token: appleToken, platform: ios, ...binding }),
  z.object({ provider: z.literal("apns-widget"), token: appleToken, platform: ios, ...binding }),
]);
const tokenDetails = {
  ...binding,
  locale: locale.optional(),
  appVersion: z.string().min(1).max(64).optional(),
};

export const quietHoursSchema = z.object({
  start: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  end: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  timeZone: z.string().min(1).max(64).refine((name) => {
    if (!/^[a-zA-Z][a-zA-Z0-9_+/-]*$/.test(name)) return false;
    try {
      new Intl.DateTimeFormat("en", { timeZone: name });
      return true;
    } catch {
      return false;
    }
  }, "Use an IANA time zone"),
});
export type QuietHours = z.output<typeof quietHoursSchema>;

const kindName = z.string().min(1).max(80);
const ack = z.object({ ok: z.literal(true) });
const app = { surfaces: ["app"], openWorld: false } as const;
const publicWrite = { ...app, access: "public", kind: "update", sensitiveInput: true, rateLimit: { per: "ip", limit: 30, windowSeconds: 60 } } as const;
const userRead = { ...app, access: "user", kind: "read" } as const;
const userWrite = { ...app, access: "user", kind: "update" } as const;

export const registerToken = defineOperation({
  ...publicWrite,
  name: "push.registerToken",
  title: "Register a push token",
  input: z.discriminatedUnion("provider", [
    z.object({ provider: z.literal("expo"), token: expoToken, platform, ...tokenDetails }),
    z.object({ provider: z.literal("apns-live-activity"), token: appleToken, platform: ios, ...tokenDetails }),
    z.object({ provider: z.literal("apns-widget"), token: appleToken, platform: ios, ...tokenDetails }),
  ]),
  output: ack,
});

export const unregisterToken = defineOperation({
  ...publicWrite,
  name: "push.unregisterToken",
  title: "Unregister a push token",
  input: tokenKey,
  output: ack,
});

export const preferences = defineOperation({
  ...userRead,
  name: "push.preferences",
  title: "Read notification preferences",
  input: z.object({}),
  output: z.object({
    kinds: z.array(z.object({ kind: kindName, enabled: z.boolean() })),
    quietHours: quietHoursSchema.nullable(),
  }),
});

export const setPreference = defineOperation({
  ...userWrite,
  name: "push.setPreference",
  title: "Set a notification preference",
  input: z.object({ kind: kindName, enabled: z.boolean() }),
  output: ack,
  invalidates: [preferences],
});

export const setQuietHours = defineOperation({
  ...userWrite,
  name: "push.setQuietHours",
  title: "Set quiet hours",
  input: z.object({ quietHours: quietHoursSchema.nullable() }),
  output: ack,
  invalidates: [preferences],
});

const inboxItem = z.object({
  id: z.uuid(),
  kind: kindName,
  title: z.string(),
  body: z.string(),
  data: z.record(z.string(), z.unknown()),
  read: z.boolean(),
  createdAt: z.iso.datetime(),
});
export type InboxItem = z.output<typeof inboxItem>;

export const inbox = defineOperation({
  ...userRead,
  name: "push.inbox",
  title: "Read the notification inbox",
  input: z.object({ limit: z.number().int().min(1).max(100).default(30), before: z.uuid().optional() }),
  output: z.object({ items: z.array(inboxItem), nextCursor: z.uuid().nullable() }),
});

export const markRead = defineOperation({
  ...userWrite,
  name: "push.markRead",
  title: "Mark a notification read",
  input: z.object({ id: z.uuid() }),
  output: ack,
  invalidates: [inbox],
});

export const pushOperations = [registerToken, unregisterToken, preferences, setPreference, setQuietHours, inbox, markRead] as const;
