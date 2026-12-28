# Media Worker: Contract and Migration

The shared media Worker serves `https://<your media host>/api/media/*` and fronts
a shared R2 bucket. Auth is a static per-app bearer token in the `MEDIA_AUTH`
Workers KV namespace. Deployment and token provisioning:
[`workers/media/README.md`](../workers/media/README.md).

The Worker is outside the root Bun workspace with its own `bun.lock`:
`cd workers/media && bun install && bun run deploy`, with your own
`wrangler.jsonc` copied from `wrangler.example.jsonc`. It depends on the
**published** `@mrmeg/expo-media`, so an unreleased `packages/media` change must
be released to npm (and the Worker's range bumped) before it can ship in the
Worker.

## The contract

Base URL: `https://<your media host>/api/media`, the route in the Worker's `wrangler.jsonc`

| Route | Method | Request | Response |
|---|---|---|---|
| `/list` | GET | `?mediaType=` (required), `?prefix=`, `?limit=`, `?cursor=` | `{ items: [{ key, size, lastModified }], totalCount, nextCursor? }` |
| `/getUploadUrl` | POST | `{ mediaType, contentType, size?, customFilename?, metadata? }` | `{ key, uploadUrl, expiresAt, headers }` — PUT the bytes to `uploadUrl` with the same `Content-Type` |
| `/getSignedUrls` | POST | `{ keys: string[], path? }` | `{ urls: { [key]: signedUrl } }` (24 h expiry) |
| `/delete` | DELETE | `?key=` | `{ success, key }` |
| `/delete` (batch) | POST | `{ keys: string[] }` | `{ success, deleted: string[], errors? }` |

- Every request needs `Authorization: Bearer <token>`; anything else is
  `401 {"code":"unauthorized"}`.
- Unknown action → `404 {"code":"not-found"}`. Known action with an unsupported
  method → `405 {"code":"method-not-allowed"}`. `OPTIONS` is answered for known
  actions.
- Media types: `avatars` (`users/avatars/`), `videos` (`videos/`), `thumbnails`
  (`thumbnails/`), `uploads` (`uploads/`) — same content-type allowlists and size
  caps as the template's `server/media/config.ts`.
- Freshly provisioned tokens take up to a minute to reach every edge location.
  Intermittent 401s right after `wrangler kv key put` are propagation, not a bad
  token.

Worked example — runs as written against the live Worker with your app's token:

```sh
TOKEN="<your app token>"
MEDIA_HOST="cdn.example.com" # your media host
BASE="https://$MEDIA_HOST/api/media"

# 1. Sign an upload
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"mediaType":"uploads","contentType":"image/jpeg"}' "$BASE/getUploadUrl"
# → { "uploadUrl": "https://…r2.cloudflarestorage.com/…", "key": "uploads/01ABC….jpg", … }

# 2. PUT the bytes to uploadUrl (no bearer token — the URL is presigned)
curl -s -X PUT -H "Content-Type: image/jpeg" --data-binary @photo.jpg "$UPLOAD_URL"

# 3. List
curl -s -H "Authorization: Bearer $TOKEN" "$BASE/list?mediaType=uploads&limit=10"

# 4. Sign reads
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"keys":["01ABC….jpg"],"path":"uploads"}' "$BASE/getSignedUrls"

# 5. Delete
curl -s -X DELETE -H "Authorization: Bearer $TOKEN" "$BASE/delete?key=uploads/01ABC….jpg"
```

## Consuming it from an Expo app

`createMediaClient` from `@mrmeg/expo-media/client` has no token option; inject
auth through a custom `fetcher`:

```ts
import { createMediaClient } from "@mrmeg/expo-media/client";

const media = createMediaClient({
  basePath: `https://${process.env.EXPO_PUBLIC_MEDIA_HOST}/api/media`,
  fetcher: (url, init) =>
    fetch(url, {
      ...init,
      headers: {
        ...init?.headers,
        Authorization: `Bearer ${process.env.MEDIA_WORKER_TOKEN!}`,
      },
    }),
});
// media.getUploadUrl / media.upload / media.list / media.getSignedUrls /
// media.deleteOne / media.deleteMany
```

The token is app-level, not user-level — treat it like an API key. It belongs on
**your server**, not in the JS bundle: proxy the calls through your own API route
that attaches the token, unless the app is fully trusted (internal tooling).

Raw `fetch` works the same way; only `getUploadUrl` → `PUT` takes two steps.

## Switching a project onto the Worker

Steps 1 and 2 are independent; both are usually wanted.

**1. Upgrade to `@mrmeg/expo-media` >= 0.5.0.**

```sh
bun add @mrmeg/expo-media@^0.5.0
```

0.5.0 rebuilt the client image pipeline and is **breaking** for anything older —
apps on `^0.2.1` will not compile untouched.

- Removed: `keepOriginalIfLarger`, `getMimeType()`, `shouldUseProcessedFile()`,
  `shouldUseCompressedImage()`, `reduceQuality()`, `shouldContinueCompression()`,
  the cleanup subsystem, `configureMediaDebugLogger()`.
- Changed: `CompressionConfig` is ladder-shaped
  (`{ rungs, quality, byteBudget, passthroughBytes, format }`), and `format: null`
  now means "the upload policy decides" (PNG stays PNG) rather than "default to
  JPEG".
- Migration: call `processAsset()` from `@mrmeg/expo-media/processing` instead of
  `compressImage` plus a per-branch content type. It returns one frozen
  `ProcessedUpload` whose `contentType` is guaranteed to be in the allowlist you
  passed, or throws `MediaProcessingError`.
- Full list: [`packages/media/CHANGELOG.md`](../packages/media/CHANGELOG.md).

Worth doing even self-hosted: it fixes rejected HEIF uploads, PNG alpha loss, and
rotated-photo distortion.

**2. Check the storage precondition.** The Worker fronts a single shared R2
bucket, and every valid token sees that whole bucket. An app with its own bucket
must either copy its objects across (`rclone` / `wrangler r2 object`) or wait for
per-app bucket/prefix scoping (`MediaTokenAuth.app` in
`packages/media/src/worker/index.ts` is the extension point). Do not point half
an app at each bucket.

**3. Provision a token** (from `workers/media/`; `--remote` is required or
wrangler writes to the *local* KV emulator and the deployed Worker never sees the
token):

```sh
TOKEN="$(openssl rand -hex 32)"
bunx wrangler kv key put --binding MEDIA_AUTH "token:$TOKEN" '{"app":"myapp"}' --remote
echo "$TOKEN"
```

Store it in that app's own server secret store — it is not recoverable from KV.

**4. Wire the client** as above, keeping the token server-side: replace the app's
own `/api/media/*` route bodies with proxied calls to the Worker.

**5. Verify** before deleting anything: upload → list → signed read → delete
round-trip from the app, then confirm the objects land under the expected
`mediaType` prefix.

## Gaps that get their own specs

- **Public serving + HLS path** on the shared Worker — for apps that need public
  `GET` media URLs or HLS playlist rewriting.
- **Per-app storage scoping** — `MediaTokenAuth.app` is the extension point;
  today every token sees the whole shared bucket.
