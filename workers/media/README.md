# @mrmeg/media-worker

Cloudflare Worker that serves the shared media API at
`<your media host>/api/media/*` (the route in `wrangler.jsonc`) so consumer apps call one
endpoint instead of each bundling their own Expo API routes.

Private package — never published to npm — and deliberately **not** in the root
Bun workspace, so a fresh template `bun install` does not pull in `wrangler` and
the Workers types. It has its own `package.json` and committed `bun.lock`, and
depends on the **published** `@mrmeg/expo-media` (a semver range, not
`workspace:*`). All routing, validation, and error contracts come from
`@mrmeg/expo-media/worker`; `src/index.ts` is only deployment wiring (R2
coordinates from `env`, KV bearer-token auth, CORS).

Because the Worker resolves `@mrmeg/expo-media` from npm, a change to
`packages/media` reaches it only after that package is released
(`bun run pkg media release`) and the range here is bumped (`bun update
@mrmeg/expo-media` in this directory, then commit `bun.lock`). Do not deploy
against source that npm does not have yet.

## URL Contract

Identical to the template's `app/api/media/[action]+api.ts`:

| Route | Methods |
|---|---|
| `/api/media/list` | `GET` (`?mediaType=`, `?prefix=`, `?limit=`, `?cursor=`) |
| `/api/media/getUploadUrl` | `POST` `{ mediaType, contentType, size?, customFilename?, metadata? }` |
| `/api/media/getSignedUrls` | `POST` `{ keys: string[], path? }` |
| `/api/media/delete` | `DELETE` `?key=` (single), `POST` `{ keys: string[] }` (batch) |

`OPTIONS` is answered for known actions. Unknown action → `404 not-found`;
known action with an unsupported method → `405 method-not-allowed`. Every
request needs `Authorization: Bearer <token>`; anything else is
`401 unauthorized`. Missing R2 config returns `503 media-disabled` without
signing anything.

Media types are `avatars` (`users/avatars`), `videos`, `thumbnails`, and
`uploads`, with the same content-type allowlists and size caps as the template's
`server/media/config.ts`.

## Configuration

| Name | Kind | Purpose |
|---|---|---|
| `MEDIA_AUTH` | KV namespace | `token:<token>` → `{"app":"<name>"}` |
| `R2_BUCKET` | var (`wrangler.jsonc`) | R2 bucket name |
| `R2_JURISDICTION_SPECIFIC_URL` | var (`wrangler.jsonc`) | R2 S3 endpoint |
| `R2_ACCESS_KEY_ID` | secret | R2 access key |
| `R2_SECRET_ACCESS_KEY` | secret | R2 secret key |

Neither secrets nor account ids are committed. `wrangler.example.jsonc` is the
tracked config, with placeholders; `wrangler.jsonc`, which git ignores, is your copy
with the real values, and every `wrangler` command here reads it.

## Deploy Runbook

Run from `workers/media/`. Deployment is manual and owner-run; there is no CI
deploy.

1. Install the Worker's own dependencies (separate from the root install), and
   copy the config unless you already have one:

   ```sh
   cd workers/media && bun install
   cp -n wrangler.example.jsonc wrangler.jsonc
   ```

2. Create the auth KV namespace and paste the printed id into
   `wrangler.jsonc` (`kv_namespaces[0].id`):

   ```sh
   bunx wrangler kv namespace create MEDIA_AUTH
   ```

3. Fill in the route's `pattern` and `zone_name` and the two vars (`R2_BUCKET`,
   `R2_JURISDICTION_SPECIFIC_URL`) in `wrangler.jsonc`, then set the secrets:

   ```sh
   bunx wrangler secret put R2_ACCESS_KEY_ID
   bunx wrangler secret put R2_SECRET_ACCESS_KEY
   ```

4. Provision a per-app token (repeat per consumer app; save the token in that
   app's own secret store — it is not recoverable from KV). `--remote` is
   required: without it wrangler writes to the local KV emulator and the
   deployed Worker never sees the token. Allow up to a minute of KV edge
   propagation before the first request succeeds:

   ```sh
   TOKEN="$(openssl rand -hex 32)"
   bunx wrangler kv key put --binding MEDIA_AUTH "token:$TOKEN" '{"app":"myapp"}' --remote
   echo "$TOKEN"
   ```

5. Verify the bundle, then deploy:

   ```sh
   bunx wrangler deploy --dry-run --outdir=dist-check
   bun run deploy
   ```

6. Smoke the live route:

   ```sh
   MEDIA_HOST="cdn.example.com" # the host in wrangler.jsonc

   # no token -> 401 {"code":"unauthorized",...}
   curl -i "https://$MEDIA_HOST/api/media/list?mediaType=avatars"

   # valid token -> 200 {"items":[...],"totalCount":n}
   curl -i -H "Authorization: Bearer $TOKEN" \
     "https://$MEDIA_HOST/api/media/list?mediaType=avatars"

   # unknown action -> 404 {"code":"not-found",...}
   curl -i -H "Authorization: Bearer $TOKEN" "https://$MEDIA_HOST/api/media/nope"
   ```

The route is path-scoped to `/api/media/*` on that host, so anything else
already serving that hostname keeps working.

## Token Operations

```sh
# list issued tokens (keys only; values hold the app metadata)
bunx wrangler kv key list --binding MEDIA_AUTH

# revoke
bunx wrangler kv key delete --binding MEDIA_AUTH "token:<token>"
```

Rotation is manual: add the new token, migrate the consumer app, delete the old
key.

## Local Development

```sh
bun run dev        # wrangler dev (needs the vars/secrets in .dev.vars)
bun run typecheck  # tsc --noEmit against @cloudflare/workers-types
```

`wrangler dev` reads local values from `.dev.vars`, which this directory's
`.gitignore` excludes. Production values only ever go through
`bunx wrangler secret put`.

## Migration

The shared media Worker contract and the checklist for moving an app onto it
live in [`docs/media-worker-migration.md`](../../docs/media-worker-migration.md).
