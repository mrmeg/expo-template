# Static trial Worker

The template's web build on Cloudflare, to feel what prerendered pages are like on a real
phone. A trial: no release deploys it, and nothing depends on it.

Live at https://expo-template-static-trial.mrmegenhardt.workers.dev (anyone with the link
can open it; search engines are told not to list it).

| Request | Answered by |
|---|---|
| A prerendered page | A file, phone or desktop, picked by the `mrmeg-vw` cookie or the User-Agent |
| `/tasks`, `/server-alpha`, `/api/*`, an address with a query, an unknown address | Expo Server, inside the same Worker (`expo-server/adapter/workerd`) |
| Scripts, fonts, images | Files, cached for a year when the name carries a hash |

The `X-Served-By` header says `file` or `server`. Add `?x=1` to an address to get the same
page from the server. The Worker has no variables or secrets, so sign-in, billing, media
and the database show their not-configured states.

## Deploy

From the repo root:

```sh
bun run build && bun run prerender
bun workers/static-trial/stage.ts
cd workers/static-trial
bunx wrangler@4 dev      # try it here first
bunx wrangler@4 deploy
```

## Remove

```sh
cd workers/static-trial && bunx wrangler@4 delete
```

## What Cloudflare needed

- `html_handling: "none"`: the default redirects a page file to its address without `.html`,
  which would show visitors where the files are kept.
- Our own brotli copies: compressed by Cloudflare per request, `entry` is a fifth larger.
- `no-transform` on pages: without it Cloudflare compresses them again and drops the `ETag`,
  so every repeat visit downloads the page.
- `run_worker_first: true`: files Cloudflare serves alone give a missing chunk the one-year
  lifetime set in `_headers`.

Not carried over from `server/http/createHandler.ts`: rate limits, `X-Request-ID` and the
access log.
