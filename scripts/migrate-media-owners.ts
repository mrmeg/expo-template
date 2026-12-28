#!/usr/bin/env bun
/**
 * Move files uploaded before media had owners into their owner's directory
 * (`uploads/a.jpg` to `uploads/<userId>/a.jpg`), in the bucket the app's env names.
 *
 * Storage never recorded who uploaded a file, so the owners come from the app's
 * own database, as lines of `key,userId`:
 *
 *   bun run media:migrate                                     the files that have no owner
 *   bun run media:migrate --owners owners.csv                 what would happen
 *   bun run media:migrate --owners owners.csv --apply         copy them
 *   bun run media:migrate --owners owners.csv --delete-originals
 *
 * Order: copy, deploy ownership, copy again for what arrived in between, update
 * the keys the database stores, then delete the originals. stdout is only CSV
 * (`oldKey,newKey` for files that are in place), so it can be piped into that
 * update; the report is on stderr.
 *
 * It guesses one thing: a thumbnail has its video's owner. A key two users claim
 * is left alone, as is a destination that holds different bytes. A file nobody
 * claims stays where it is, where no user can reach it. Each copy leaves an empty
 * marker under `.media-owners/`, outside what the app serves, so a rerun never
 * restores a file its owner deleted since, and its original can still be deleted.
 * Keep the markers until the originals are gone. Check where the owner
 * column comes from: if a client could write it, so could someone claiming
 * another person's file.
 */
import { createHash } from "node:crypto";
import * as fs from "node:fs";

import { AwsClient } from "aws4fetch";

import { getBucketConfig, normalizeMediaPrefix, type MediaBucketConfig, type MediaConfig } from "../packages/media/src/config";
import { isSafeObjectKey, isValidMediaOwner, joinMediaKey, mediaTypeForKey } from "../packages/media/src/keys";
import { videoThumbnailKey } from "../packages/media/src/thumbnails";
import { ensureSourceCondition } from "./lib/sourceCondition";

// Loaded on use: both import `@mrmeg/expo-media`, which Bun resolves in this repo
// only once `main` has turned the source condition on.
const appMedia = () => require("../shared/media") as typeof import("../shared/media");
const appConfig = () => require("../server/media/config") as typeof import("../server/media/config");

/** Outside every media prefix, so no handler reads, lists or deletes it. */
export const MARKER_PREFIX = ".media-owners/";

export interface Move {
  from: string;
  to: string;
}

export interface Plan {
  moves: Move[];
  /** Files with no owner directory and no claim. */
  unclaimed: string[];
  /** Keys claimed by more than one user. */
  disputed: string[];
}

export function parseOwners(csv: string): Map<string, Set<string>> {
  const owners = new Map<string, Set<string>>();
  csv.split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trim();
    if (!line || line === "key,userId") return;
    // A user id has no comma and a key may, so the last comma separates them.
    const at = line.lastIndexOf(",");
    const unquote = (value: string) => value.trim().replace(/^"(.*)"$/, "$1");
    const key = unquote(line.slice(0, at));
    const owner = unquote(line.slice(at + 1));
    if (at < 1 || !isSafeObjectKey(key) || !isValidMediaOwner(owner)) {
      throw new Error(`Line ${index + 1} is not "key,userId" with a usable key and id: ${JSON.stringify(line)}`);
    }
    owners.set(key, (owners.get(key) ?? new Set<string>()).add(owner));
  });
  return owners;
}

/**
 * `keys` is what storage lists. A key only the CSV names is planned too, so a
 * rerun after the originals are gone still prints the whole mapping.
 */
export function planMoves(config: MediaConfig, keys: readonly string[], claimed: Map<string, Set<string>>): Plan {
  const { VIDEO_THUMBNAIL_PAIRING, isVideoKey } = appMedia();
  const owners = new Map([...claimed].map(([key, ids]) => [key, new Set(ids)]));
  const thumbnailOwners = new Map<string, Set<string>>();
  for (const [key, ids] of claimed) {
    if (!isVideoKey(key)) continue;
    const thumbnail = videoThumbnailKey(key, VIDEO_THUMBNAIL_PAIRING);
    thumbnailOwners.set(thumbnail, new Set([...(thumbnailOwners.get(thumbnail) ?? []), ...ids]));
  }
  const listed = new Set(keys);
  for (const [thumbnail, ids] of thumbnailOwners) {
    if (owners.has(thumbnail)) continue;
    const type = mediaTypeForKey(config, thumbnail);
    if (!type) continue;
    const prefix = normalizeMediaPrefix(config.mediaTypes[type]!.prefix);
    const name = thumbnail.slice(prefix.length + 1);
    // There, or already moved: a video need not have a thumbnail.
    if (listed.has(thumbnail) || [...ids].some((id) => listed.has(`${prefix}/${id}/${name}`))) {
      owners.set(thumbnail, ids);
    }
  }

  const plan: Plan = { moves: [], unclaimed: [], disputed: [] };
  for (const key of new Set([...keys, ...owners.keys()])) {
    const type = mediaTypeForKey(config, key);
    if (!type) continue;
    const prefix = normalizeMediaPrefix(config.mediaTypes[type]!.prefix);
    const rest = key.slice(prefix.length + 1);
    if (!rest) continue;
    const ids = owners.get(key);
    if (!ids) {
      // Handlers only ever wrote flat keys before owners, so a directory is an owner's.
      if (!rest.includes("/")) plan.unclaimed.push(key);
      continue;
    }
    if (ids.size > 1) {
      plan.disputed.push(key);
      continue;
    }
    const owner = [...ids][0]!;
    if (rest.startsWith(`${owner}/`)) continue;
    // Someone's directory already: a claim never takes a file out of it.
    if (rest.includes("/")) {
      plan.disputed.push(key);
      continue;
    }
    plan.moves.push({ from: key, to: joinMediaKey(`${prefix}/${owner}`, rest) });
  }
  return plan;
}

interface StoredObject {
  size: string | null;
  etag: string | null;
}

function storage(bucket: MediaBucketConfig) {
  const client = new AwsClient({
    accessKeyId: bucket.credentials.accessKeyId!,
    secretAccessKey: bucket.credentials.secretAccessKey!,
    service: "s3",
    region: bucket.region!,
    retries: 3,
  });
  const endpoint = new URL(bucket.endpoint ?? `https://s3.${bucket.region}.amazonaws.com`);
  const base =
    bucket.forcePathStyle ?? bucket.provider === "r2"
      ? `${endpoint.origin}${endpoint.pathname.replace(/\/+$/, "")}/${bucket.bucket}`
      : `${endpoint.protocol}//${bucket.bucket}.${endpoint.host}`;
  const encode = (key: string) => key.split("/").map(encodeURIComponent).join("/");

  return {
    async list(prefix: string): Promise<string[]> {
      const keys: string[] = [];
      let cursor: string | undefined;
      do {
        const query = new URLSearchParams({ "list-type": "2", prefix: `${prefix}/`, "encoding-type": "url" });
        if (cursor) query.set("continuation-token", cursor);
        const response = await client.fetch(`${base}?${query}`);
        const xml = await response.text();
        if (!response.ok) throw new Error(`Listing ${prefix}/ failed with ${response.status}: ${xml.slice(0, 300)}`);
        for (const [, key] of xml.matchAll(/<Key>([^<]+)<\/Key>/g)) {
          keys.push(decodeURIComponent(key!.replace(/\+/g, " ")));
        }
        cursor = /<NextContinuationToken>([^<]+)</.exec(xml)?.[1]?.replace(/&amp;/g, "&");
      } while (cursor);
      return keys;
    },
    async head(key: string): Promise<StoredObject | null> {
      const response = await client.fetch(`${base}/${encode(key)}`, { method: "HEAD" });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`Reading ${key} failed with ${response.status}`);
      return { size: response.headers.get("content-length"), etag: response.headers.get("etag") };
    },
    async mark(to: string): Promise<void> {
      const response = await client.fetch(`${base}/${encode(MARKER_PREFIX + to)}`, { method: "PUT", body: "" });
      if (!response.ok) throw new Error(`Recording the copy to ${to} failed with ${response.status}`);
    },
    /** Of the whole object, read as a stream: videos can be hundreds of MB. */
    async digest(key: string): Promise<string> {
      const response = await client.fetch(`${base}/${encode(key)}`);
      if (!response.ok || !response.body) throw new Error(`Reading ${key} failed with ${response.status}`);
      const hash = createHash("sha256");
      const reader = response.body.getReader();
      for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) hash.update(chunk.value);
      return hash.digest("hex");
    },
    async copy(from: string, to: string): Promise<void> {
      const response = await client.fetch(`${base}/${encode(to)}`, {
        method: "PUT",
        headers: { "x-amz-copy-source": `/${bucket.bucket}/${encode(from)}` },
      });
      const body = await response.text();
      // S3 can answer 200 and put the error in the body.
      if (!response.ok || body.includes("<Error>")) throw new Error(`Copying ${from} failed: ${body.slice(0, 300)}`);
    },
    async remove(key: string): Promise<void> {
      const response = await client.fetch(`${base}/${encode(key)}`, { method: "DELETE" });
      if (!response.ok) throw new Error(`Deleting ${key} failed with ${response.status}`);
    },
  };
}

/**
 * `read` when only the bytes can tell: a copy of a multipart upload gets a new
 * ETag, so for those neither the ETag nor the size proves anything.
 */
export function compareObjects(source: StoredObject, copy: StoredObject): "same" | "different" | "read" {
  if (source.size !== copy.size) return "different";
  if (source.etag !== null && source.etag === copy.etag) return "same";
  return source.etag?.includes("-") || copy.etag?.includes("-") ? "read" : "different";
}

async function main(args: string[]): Promise<number> {
  let ownersFile: string | undefined;
  let apply = false;
  let remove = false;
  for (let index = 0; index < args.length; index += 1) {
    const flag = args[index];
    if (flag === "--owners" && args[index + 1]) ownersFile = args[++index];
    else if (flag === "--apply") apply = true;
    else if (flag === "--delete-originals") remove = true;
    else throw new Error(`Unknown or incomplete option: ${flag}`);
  }
  if ((apply || remove) && !ownersFile) throw new Error("--apply and --delete-originals need --owners <file>.");
  if (apply && remove) throw new Error("Copy with --apply, update the database, then run --delete-originals by itself.");

  const config = appConfig().getTemplateMediaConfig();
  if (config.disabled) throw new Error(`Media storage is not configured: ${config.disabled.missing?.join(", ")}`);
  const stores = new Map(
    Object.keys(config.mediaTypes).map((type) => [type, storage(getBucketConfig(config, type)!)] as const),
  );
  const storeOf = (key: string) => stores.get(mediaTypeForKey(config, key)!)!;

  const keys = new Set<string>();
  for (const [type, settings] of Object.entries(config.mediaTypes)) {
    for (const key of await stores.get(type)!.list(normalizeMediaPrefix(settings.prefix))) keys.add(key);
  }
  const claimed = ownersFile ? parseOwners(fs.readFileSync(ownersFile, "utf8")) : new Map<string, Set<string>>();
  const plan = planMoves(config, [...keys], claimed);

  if (!ownersFile) {
    plan.unclaimed.forEach((key) => console.log(key));
    console.error(`${plan.unclaimed.length} files have no owner. Pass --owners <key,userId CSV> to plan the copy.`);
    return 0;
  }

  const count = { inPlace: 0, toCopy: 0, removed: 0, conflict: 0, missing: 0, failed: 0 };
  for (const { from, to } of plan.moves) {
    const store = storeOf(from);
    try {
      const source = await store.head(from);
      let copy = await store.head(to);
      // Copied by an earlier run. What happened to the copy since is its owner's doing.
      let copied = (await store.head(MARKER_PREFIX + to)) !== null;
      if (!source) {
        if (copy || copied) {
          count.inPlace += 1;
          console.log(`${from},${to}`);
        } else {
          count.missing += 1;
          console.error(`missing   ${from}`);
        }
        continue;
      }
      if (!copied) {
        if (!copy && apply) {
          await store.copy(from, to);
          copy = await store.head(to);
          copied = copy !== null;
        }
        if (!copy) {
          count.toCopy += 1;
          continue;
        }
        if (!copied) {
          let verdict = compareObjects(source, copy);
          if (verdict === "read") verdict = (await store.digest(from)) === (await store.digest(to)) ? "same" : "different";
          if (verdict === "different") {
            count.conflict += 1;
            console.error(`conflict  ${from}: ${to} exists with other content`);
            continue;
          }
        }
        if (apply || remove) await store.mark(to);
      }
      if (remove) {
        await store.remove(from);
        count.removed += 1;
      }
      count.inPlace += 1;
      console.log(`${from},${to}`);
    } catch (error) {
      count.failed += 1;
      console.error(`failed    ${from}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  plan.disputed.forEach((key) => console.error(`disputed  ${key}`));
  plan.unclaimed.forEach((key) => console.error(`unclaimed ${key}`));
  console.error(
    [
      `${count.inPlace} in place`,
      `${count.toCopy} to copy${apply ? "" : " (--apply copies them)"}`,
      `${count.removed} originals deleted`,
      `${count.conflict} conflicts`,
      `${plan.disputed.length} disputed`,
      `${plan.unclaimed.length} unclaimed`,
      `${count.missing} missing`,
      `${count.failed} failed`,
    ].join(", "),
  );
  return count.failed || count.conflict || plan.disputed.length ? 1 : 0;
}

if (require.main === module) {
  ensureSourceCondition();
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (error) => {
      console.error(error instanceof Error ? error.message : error);
      process.exitCode = 1;
    },
  );
}
