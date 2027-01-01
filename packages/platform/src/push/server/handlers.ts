import { opsFor, type OpsIdentity } from "@mrmeg/ops/server";
import type { NotificationKind } from "../kinds";
import { inbox, markRead, preferences, registerToken, setPreference, setQuietHours, unregisterToken } from "../operations";
import type { Query } from "./database";
import type { tableNames } from "./install";

type InboxRow = {
  id: string;
  kind: string;
  title: string;
  body: string;
  data: string;
  read: boolean;
  created_at: number;
};

export function pushHandlers<Db, Id extends OpsIdentity>(
  tables: ReturnType<typeof tableNames>,
  kinds: ReadonlyMap<string, NotificationKind>,
) {
  const { implement } = opsFor<Db, Id>();
  const ack = { ok: true } as const;
  /** Only what was registered before `revision`: a late release leaves a newer sign-in alone. */
  const releaseApple = (query: Query, userId: string, deviceId: string, revision: number, at: Date) => query(
    `update ${tables.tokens} set user_id = null, generation = gen_random_uuid(), updated_at = $3::timestamptz,
        revision = greatest(revision, $4::bigint)
      where provider <> 'expo' and user_id = $1 and device_id = $2 and revision < $4::bigint`,
    [userId, deviceId, at.toISOString(), revision],
  );
  return [
    implement(registerToken, async (input, ctx) => {
      // A push token is the bearer credential for association. Any owner
      // change invalidates pending delivery references to this token.
      const token = input.provider === "expo" ? input.token : input.token.toLowerCase();
      const owner = ctx.identity?.subject ?? null;
      const [before] = await ctx.query<{ user_id: string | null; device_id: string }>(
        `select user_id, device_id from ${tables.tokens} where token = $1 for update`, [token],
      );
      // An Apple token that arrives after its phone was released, or taken by
      // someone else, has no row that says so: the phone's Expo token has.
      const [registered] = await ctx.query(
        `insert into ${tables.tokens} as current
          (id, generation, token, provider, platform, user_id, device_id, locale, app_version, updated_at, revision)
          select $1::uuid, $2::uuid, $3, $4, $5, $6, $7, $8, $9, $10::timestamptz, $11::bigint
          where $4 = 'expo' or not exists (
            select 1 from (
              select user_id, revision from ${tables.tokens} where provider = 'expo' and device_id = $7
                order by revision desc limit 1
            ) as phone where phone.revision > $11::bigint and phone.user_id is distinct from $6)
        on conflict (token) do update set
          generation = case when (current.user_id, current.device_id, current.provider)
              is distinct from (excluded.user_id, excluded.device_id, excluded.provider)
            then excluded.generation else current.generation end,
          provider = excluded.provider, platform = excluded.platform, user_id = excluded.user_id,
          device_id = excluded.device_id, locale = excluded.locale, app_version = excluded.app_version,
          updated_at = excluded.updated_at, revision = excluded.revision
          where current.device_id <> excluded.device_id or current.revision < excluded.revision
        returning id`,
        [
          crypto.randomUUID(), crypto.randomUUID(), token,
          input.provider, input.platform, owner, input.deviceId, input.locale ?? null,
          input.appVersion ?? null, ctx.now().toISOString(), input.revision,
        ],
      );
      // The last person's Live Activity and widget tokens go with the phone.
      if (registered && input.provider === "expo" && before?.user_id && before.user_id !== owner) {
        await releaseApple(ctx.query, before.user_id, before.device_id, input.revision, ctx.now());
      }
      return ack;
    }),
    implement(unregisterToken, async (input, ctx) => {
      const token = input.provider === "expo" ? input.token : input.token.toLowerCase();
      const [released] = await ctx.query<{ id: string; user_id: string; device_id: string }>(
        `select id, user_id, device_id from ${tables.tokens}
          where token = $1 and provider = $2 and user_id is not null and ($3::text is null or user_id = $3)
            and device_id = $4 and revision < $5::bigint for update`,
        [token, input.provider, ctx.identity?.subject ?? null, input.deviceId, input.revision],
      );
      if (!released) {
        // Remembered although there is nothing to release: the registration it
        // follows may still be on its way, and must not attach the phone again.
        await ctx.query(
          `insert into ${tables.tokens} as current
            (id, generation, token, provider, platform, user_id, device_id, updated_at, revision)
            values ($1::uuid, $2::uuid, $3, $4, $5, null, $6, $7::timestamptz, $8::bigint)
          on conflict (token) do update set revision = excluded.revision
            where current.user_id is null and current.device_id = excluded.device_id and current.revision < excluded.revision`,
          [
            crypto.randomUUID(), crypto.randomUUID(), token, input.provider, input.platform, input.deviceId,
            ctx.now().toISOString(), input.revision,
          ],
        );
        // The same for this person's Apple tokens, which may have arrived before
        // it. Not for a caller without a session: a `deviceId` is no credential.
        if (input.provider === "expo" && ctx.identity) {
          await releaseApple(ctx.query, ctx.identity.subject, input.deviceId, input.revision, ctx.now());
        }
        return ack;
      }
      // The phone's Expo token speaks for the phone: its Live Activity and
      // widget tokens stop belonging to this person with it.
      await ctx.query(
        `update ${tables.tokens} set user_id = null, generation = gen_random_uuid(), updated_at = $2::timestamptz,
            revision = $3::bigint
          where id = $1::uuid`,
        [released.id, ctx.now().toISOString(), input.revision],
      );
      if (input.provider === "expo") {
        await releaseApple(ctx.query, released.user_id, released.device_id, input.revision, ctx.now());
      }
      return ack;
    }),
    implement(preferences, async (_input, ctx) => {
      const rows = await ctx.query<{ kind: string; enabled: boolean }>(
        `select kind, enabled from ${tables.preferences} where user_id = $1`, [ctx.identity.subject],
      );
      const saved = new Map(rows.map(({ kind, enabled }) => [kind, enabled]));
      const [quietHours] = await ctx.query<{ start: string; end: string; timeZone: string }>(
        `select start_time as start, end_time as end, time_zone as "timeZone" from ${tables.quietHours} where user_id = $1`,
        [ctx.identity.subject],
      );
      return {
        kinds: [...kinds.values()].filter((kind) => kind.mutable !== false)
          .map(({ kind, defaultOn }) => ({ kind, enabled: saved.get(kind) ?? defaultOn ?? true })),
        quietHours: quietHours ?? null,
      };
    }),
    implement(setPreference, async ({ kind, enabled }, ctx) => {
      const definition = kinds.get(kind);
      if (!definition || definition.mutable === false) throw ctx.refuse("invalid_input");
      await ctx.query(
        `insert into ${tables.preferences} (user_id, kind, enabled) values ($1, $2, $3)
         on conflict (user_id, kind) do update set enabled = excluded.enabled`,
        [ctx.identity.subject, kind, enabled],
      );
      return ack;
    }),
    implement(setQuietHours, async ({ quietHours }, ctx) => {
      if (quietHours) {
        await ctx.query(
          `insert into ${tables.quietHours} (user_id, start_time, end_time, time_zone) values ($1, $2, $3, $4)
           on conflict (user_id) do update set start_time = excluded.start_time, end_time = excluded.end_time,
             time_zone = excluded.time_zone`,
          [ctx.identity.subject, quietHours.start, quietHours.end, quietHours.timeZone],
        );
      } else {
        await ctx.query(`delete from ${tables.quietHours} where user_id = $1`, [ctx.identity.subject]);
      }
      return ack;
    }),
    implement(inbox, async ({ before, limit }, ctx) => {
      const rows = await ctx.query<InboxRow>(
        `select id, kind, title, body, data::text, read_at is not null as read,
            (extract(epoch from created_at) * 1000)::float8 as created_at
           from ${tables.inbox}
          where user_id = $1 and ($2::uuid is null or (created_at, id) < (
            select created_at, id from ${tables.inbox} where id = $2 and user_id = $1
          ))
          order by created_at desc, id desc limit $3`,
        [ctx.identity.subject, before ?? null, limit + 1],
      );
      const items = rows.slice(0, limit).map(({ created_at, data, ...row }) => ({
        ...row,
        createdAt: new Date(created_at).toISOString(),
        data: JSON.parse(data) as Record<string, unknown>,
      }));
      return { items, nextCursor: rows.length > limit ? items.at(-1)!.id : null };
    }),
    implement(markRead, async ({ id }, ctx) => {
      await ctx.query(
        `update ${tables.inbox} set read_at = $3::timestamptz where user_id = $1 and id = $2::uuid and read_at is null`,
        [ctx.identity.subject, id, ctx.now().toISOString()],
      );
      return ack;
    }),
  ] as const;
}
