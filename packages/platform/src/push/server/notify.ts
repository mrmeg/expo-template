import { consoleLogger, defineEffect, PermanentEffectError, type Logger, type OpsAdapter } from "@mrmeg/ops/server";
import * as z from "zod";
import { categoryIdFor, DEFAULT_ANDROID_CHANNEL, notificationTag, PASSIVE_ANDROID_CHANNEL } from "../channels";
import { renderNotification, renderPush, type NotificationKind, type NotificationUrgency } from "../kinds";
import type { PushPlatform, QuietHours } from "../operations";
import { effectQueries, type Query } from "./database";
import { expoTicketId, expoTransport, MixedExpoProjectsError } from "./expo";
import type { tableNames } from "./install";
import { inQuietHours } from "./quietHours";

const BATCH_SIZE = 100;
const RECEIPT_DELAY_SECONDS = 900;
const DEFAULT_TTL_SECONDS = 24 * 60 * 60;
const DEFAULT_STALE_AFTER_DAYS = 90;
const identifier = z.string().min(1).max(256);
const dataSchema = z.record(z.string(), z.json());
const notifyInput = z.object({
  kind: z.string().min(1).max(80),
  to: z.union([identifier, z.array(identifier).min(1).max(1000)]),
  data: dataSchema,
  exceptDeviceId: z.string().min(1).max(128).optional(),
});
export type NotifyInput = z.input<typeof notifyInput>;

type Tables = ReturnType<typeof tableNames>;
type Target = { id: string; generation: string };
/** A target as one registration had it: signing in again on the same phone raises the revision. */
type Registered = Target & { revision: number };
type Device = Target & { user_id: string; platform: PushPlatform; locale: string | null; device_id: string };
type Recipient = {
  user_id: string;
  locale: string | null;
  enabled: boolean | null;
  hours: string | null;
};
const targetReference = z.object({ id: z.uuid(), generation: z.uuid() });
const message = targetReference.extend({
  userId: identifier,
  title: z.string(),
  body: z.string(),
  urgency: z.enum(["passive", "active", "time-sensitive"]),
  channelId: z.string().optional(),
  collapseId: z.string().optional(),
  categoryId: z.string().optional(),
  deliveryId: z.uuid(),
});
const receiptTarget = targetReference.extend({ revision: z.number().int(), ticketId: expoTicketId });

function urgencyFor(definition: NotificationKind, at: Date, hours: QuietHours | null): NotificationUrgency {
  const urgency = definition.urgency ?? "active";
  if (urgency === "time-sensitive" && definition.mutable === false) return urgency;
  return inQuietHours(at, hours) ? "passive" : urgency;
}

export interface ExpoOptions {
  fetch?: typeof fetch;
  accessToken?: string;
  now?: () => Date;
  /** A device that has not registered for this long gets nothing until it does: its app may be gone. Default 90. */
  staleAfterDays?: number;
  logger?: Pick<Logger, "warn">;
}

export function notifyEffects<Db>(
  adapter: OpsAdapter<Db>,
  tables: Tables,
  kinds: ReadonlyMap<string, NotificationKind>,
  { fetch: fetcher = globalThis.fetch, accessToken, now = () => new Date(), logger = consoleLogger, staleAfterDays = DEFAULT_STALE_AFTER_DAYS }: ExpoOptions,
) {
  const expo = expoTransport(fetcher, accessToken);
  const database = effectQueries(adapter);
  /** Expo's codes say what to fix: `InvalidCredentials` is a project without its Apple or Google key. */
  const warn = (phase: string, declined: readonly { details?: { error?: string } }[]) => {
    if (!declined.length) return;
    const errors = [...new Set(declined.map(({ details }) => details?.error ?? "unknown"))].map((code) => /^\w{1,64}$/.test(code) ? code : "unknown");
    logger.warn("Expo declined individual notifications", { count: declined.length, phase, errors });
  };
  // Expo's answer is about the registration it was sent to. One made since, by
  // the same person or the next, stays.
  const revoke = (targets: readonly Registered[]) => database(async (query) => {
    for (const { id, generation, revision } of targets) {
      await query(
        `delete from ${tables.tokens} where id = $1::uuid and generation = $2::uuid and revision = $3::bigint`,
        [id, generation, revision],
      );
    }
  });

  const checkReceipts = defineEffect({
    name: "push.checkReceipts",
    input: z.object({ tickets: z.array(receiptTarget).min(1).max(BATCH_SIZE), poll: z.number().int().min(0).max(3) }),
    handler: async ({ tickets, poll }, meta) => {
      const receipts = await expo.receipts(tickets.map(({ ticketId }) => ticketId));
      const missing = tickets.filter(({ ticketId }) => !Object.hasOwn(receipts, ticketId));
      const rejected = tickets.filter(({ ticketId }) => receipts[ticketId]?.status === "error");
      const unregistered = rejected.filter(({ ticketId }) => {
        const result = receipts[ticketId];
        return result?.status === "error" && result.details?.error === "DeviceNotRegistered";
      });
      if (unregistered.length) await revoke(unregistered);
      warn("receipt", rejected.flatMap(({ ticketId }) => {
        const result = receipts[ticketId];
        return result?.status === "error" ? [result] : [];
      }));
      if (missing.length && poll < 3) meta.enqueue(checkReceipts, { tickets: missing, poll: poll + 1 }, { delaySeconds: RECEIPT_DELAY_SECONDS });
      if (missing.length && poll === 3) logger.warn("Expo receipts are missing", { count: missing.length });
    },
  });

  const deliverExpo = defineEffect({
    name: "push.deliverExpo",
    input: z.object({ kind: z.string(), data: dataSchema, messages: z.array(message).min(1).max(BATCH_SIZE) }),
    handler: async ({ kind, data, messages }, meta) => {
      const rows = await database((query) => query<Registered & { token: string; user_id: string; platform: PushPlatform }>(
        `select id, generation, revision::float8 as revision, token, user_id, platform from ${tables.tokens}
          where id in (select value::uuid from jsonb_array_elements_text($1::text::jsonb)) and provider = 'expo'`,
        [JSON.stringify(messages.map(({ id }) => id))],
      ));
      const current = new Map(rows.map((row) => [row.id, row]));
      const valid = messages.flatMap((msg) => {
        const row = current.get(msg.id);
        return row?.user_id === msg.userId && row.generation === msg.generation ? [{ msg, row }] : [];
      });
      if (!valid.length) return;
      // No transaction is open here. A phone that changes hands from now on can
      // still receive this: see `push` in the kind for what it may then show.
      let tickets;
      try {
        tickets = await expo.send(valid.map(({ msg, row }) => ({
          to: row.token,
          title: msg.title,
          body: msg.body,
          data: { platformPush: { kind, data, recipientId: msg.userId, deliveryId: msg.deliveryId } },
          ttl: kinds.get(kind)?.ttlSeconds ?? DEFAULT_TTL_SECONDS,
          priority: msg.urgency === "passive" ? "normal" : "high",
          interruptionLevel: msg.urgency,
          ...(msg.urgency !== "passive" ? { sound: "default" } : {}),
          channelId: msg.channelId,
          categoryId: msg.categoryId,
          // Android replaces a notification already shown by its tag; iOS does by
          // collapseId. Without a key of its own, a delivery replaces itself, so
          // one that had to be sent twice shows once.
          collapseId: msg.collapseId ?? (row.platform === "ios" ? msg.deliveryId : undefined),
          tag: notificationTag(msg.userId, msg.collapseId ?? msg.deliveryId),
        })));
      } catch (error) {
        if (!(error instanceof MixedExpoProjectsError)) throw error;
        // Nothing was sent. One delivery per project, so a stray token costs only its own.
        const projectOf = new Map(error.tokensByProject.flatMap((tokens, project) => tokens.map((token) => [token, project] as const)));
        const groups = Map.groupBy(valid, ({ row }) => projectOf.get(row.token) ?? -1);
        if (groups.size < 2) throw error;
        logger.warn("Expo push tokens belong to more than one project", { count: groups.size });
        for (const group of groups.values()) meta.enqueue(deliverExpo, { kind, data, messages: group.map(({ msg }) => msg) });
        return;
      }
      const receipts: z.input<typeof receiptTarget>[] = [];
      const unregistered: Registered[] = [];
      for (const [i, ticket] of tickets.entries()) {
        const { id, generation, revision } = valid[i]!.row;
        if (ticket.status === "ok") receipts.push({ id, generation, revision, ticketId: ticket.id });
        else if (ticket.details?.error === "DeviceNotRegistered") unregistered.push({ id, generation, revision });
      }
      warn("ticket", tickets.filter((ticket) => ticket.status === "error"));
      if (receipts.length) meta.enqueue(checkReceipts, { tickets: receipts, poll: 0 }, { delaySeconds: RECEIPT_DELAY_SECONDS });
      // The messages are out: failing here would send them again, and the next send finds the same dead tokens.
      if (unregistered.length) await revoke(unregistered).catch(() => logger.warn("Could not remove unregistered push tokens", { count: unregistered.length }));
    },
  });

  const notify = defineEffect({
    name: "push.notify",
    input: notifyInput,
    handler: async ({ kind, to, data, exceptDeviceId }, meta) => {
      const definition = kinds.get(kind);
      if (!definition) throw new PermanentEffectError("Notification kind is not declared");
      if (Buffer.byteLength(JSON.stringify(data)) > 2048) throw new PermanentEffectError("Notification data exceeds 2048 bytes");
      const users = JSON.stringify(typeof to === "string" ? [to] : [...new Set(to)]);
      const at = now();
      let collapseId: string | undefined;
      try {
        const value = definition.collapseKey?.(data);
        if (value && Buffer.byteLength(value) <= 64) collapseId = value;
      } catch {
        throw new PermanentEffectError("Notification collapse key could not be computed");
      }
      let pushData: z.output<typeof dataSchema> = data;
      try {
        if (typeof definition.push === "object" && definition.push.data) pushData = dataSchema.parse(definition.push.data(data));
      } catch {
        throw new PermanentEffectError("Notification push data could not be computed");
      }
      const registeredSince = new Date(at.getTime() - staleAfterDays * 86_400_000).toISOString();
      const messages = await database(async (query) => {
        const recipients = await query<Recipient>(
          `select r.user_id, preferred.locale, p.enabled,
                  case when q.user_id is not null then
                    json_build_object('start', q.start_time, 'end', q.end_time, 'timeZone', q.time_zone)::text
                  end as hours
             from jsonb_array_elements_text($1::text::jsonb) as r(user_id)
             left join lateral (
               select locale from ${tables.tokens} t where t.user_id = r.user_id and t.locale is not null
               order by t.updated_at desc, t.id limit 1
             ) preferred on true
             left join ${tables.preferences} p on p.user_id = r.user_id and p.kind = $2
             left join ${tables.quietHours} q on q.user_id = r.user_id`,
          [users, kind],
        );
        const eligible = new Map(recipients.filter(({ enabled }) =>
          (definition.mutable === false ? undefined : enabled) ?? definition.defaultOn ?? true,
        ).map((row) => [row.user_id, row]));
        if (!eligible.size) return [];
        if (definition.inbox) {
          for (const [userId, { locale }] of eligible) {
            const { title, body } = renderNotification(definition, data, locale);
            await query(
              `insert into ${tables.inbox} (id, outbox_id, user_id, kind, title, body, data)
                 values ($1::uuid, $2::uuid, $3, $4, $5, $6, $7::text::jsonb)
                 on conflict (outbox_id, user_id) do nothing`,
              [crypto.randomUUID(), meta.id, userId, kind, title, body, JSON.stringify(data)],
            );
          }
        }
        const devices = await query<Device>(
          `select id, generation, user_id, platform, locale, device_id from ${tables.tokens}
            where user_id in (select jsonb_array_elements_text($1::text::jsonb))
              and provider = 'expo' and device_id is distinct from $2 and updated_at >= $3::timestamptz order by id`,
          [JSON.stringify([...eligible.keys()]), exceptDeviceId ?? null, registeredSince],
        );
        return devices.map((device) => {
          const recipient = eligible.get(device.user_id)!;
          const hours = recipient.hours ? JSON.parse(recipient.hours) as QuietHours : null;
          const urgency = urgencyFor(definition, at, hours);
          return {
            id: device.id,
            generation: device.generation,
            userId: device.user_id,
            ...renderPush(definition, data, device.locale ?? recipient.locale),
            urgency,
            channelId: device.platform === "android"
              ? urgency === "passive" ? PASSIVE_ANDROID_CHANNEL : definition.androidChannel?.id ?? DEFAULT_ANDROID_CHANNEL
              : undefined,
            categoryId: definition.actions?.length ? categoryIdFor(kind) : undefined,
            collapseId,
            deliveryId: crypto.randomUUID(),
          };
        });
      });
      for (let offset = 0; offset < messages.length; offset += BATCH_SIZE) {
        meta.enqueue(deliverExpo, { kind, data: pushData, messages: messages.slice(offset, offset + BATCH_SIZE) });
      }
    },
  });

  return { notify, deliverExpo, checkReceipts };
}
