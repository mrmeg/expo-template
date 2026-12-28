import { ulid } from "ulid";
import {
  getBucketConfig,
  getMediaTypeConfig,
  getMediaTypeNames,
  isAllowedContentType,
  normalizeMediaPrefix,
  validateMediaConfig,
  type MediaBucketConfig,
  type MediaConfig,
} from "../config";
import {
  buildMediaKey,
  isSafeObjectKey,
  isValidMediaOwner,
  mediaTypeForKey,
  ownerMediaPrefix,
  resolveRequestedKey,
} from "../keys";
import {
  deleteObject,
  getBucketClientCacheKey,
  listObjects,
  presignGetUrl,
  presignPutUrl,
} from "./storage";

export { resetMediaStorageForTests } from "./storage";

type MaybePromise<T> = T | Promise<T>;

export interface MediaPolicyDecision {
  allowed: boolean;
  reason?: string;
  code?: string;
  allowCustomFilename?: boolean;
}

export type MediaPolicyResult = boolean | MediaPolicyDecision | undefined | null;

export interface MediaPolicyCallbacks<TAuth> {
  canUpload?: (context: {
    request: Request;
    auth: TAuth;
    mediaType: string;
    contentType: string;
    size?: number;
    customFilename?: string;
    metadata?: unknown;
  }) => MaybePromise<MediaPolicyResult>;
  canRead?: (context: {
    request: Request;
    auth: TAuth;
    keys: string[];
    mediaTypes: string[];
  }) => MaybePromise<MediaPolicyResult>;
  canList?: (context: {
    request: Request;
    auth: TAuth;
    mediaType?: string;
    prefix?: string;
  }) => MaybePromise<MediaPolicyResult>;
  canDelete?: (context: {
    request: Request;
    auth: TAuth;
    keys: string[];
    mediaTypes: string[];
  }) => MaybePromise<MediaPolicyResult>;
}

export interface MediaEventCallbacks<TAuth> {
  onUploadSigned?: (context: {
    request: Request;
    auth: TAuth;
    key: string;
    mediaType: string;
    contentType: string;
    metadata?: unknown;
  }) => MaybePromise<void>;
  onDeleted?: (context: {
    request: Request;
    auth: TAuth;
    keys: string[];
  }) => MaybePromise<void>;
}

export interface MediaCorsCallbacks {
  getHeaders?: (request: Request) => Record<string, string>;
  getPreflightHeaders?: (request: Request) => Record<string, string>;
}

export interface CreateMediaHandlersOptions<TAuth = unknown> {
  config: MediaConfig | (() => MediaConfig);
  authorize?: (request: Request) => MaybePromise<TAuth | null | undefined>;
  policy?: MediaPolicyCallbacks<TAuth>;
  events?: MediaEventCallbacks<TAuth>;
  cors?: MediaCorsCallbacks;
  idFactory?: () => string;
  /**
   * Who owns what the caller uploads, and so all the caller can reach: usually
   * `(auth) => auth.userId`. With it set, keys are `<type prefix>/<owner>/<file>`.
   * Uploads are written there, a read, list or delete outside it is 403, and
   * `policy` runs afterward, so it can narrow access but never widen it. An id
   * that is not 1 to 128 of `A-Za-z0-9_-` (or null) is refused.
   *
   * Without it every caller `policy` allows reaches every key under the
   * configured prefixes, which is only right for media that all of them share.
   */
  owner?: (auth: TAuth) => MaybePromise<string | null | undefined>;
  /**
   * Objects to delete along with a requested key, e.g. a video's thumbnail
   * (`videoThumbnailDeleteCompanions`). Called once per requested key on
   * `deleteOne` and `deleteMany`.
   *
   * Companions are held to the same rules as requested keys: they must be safe
   * object keys that resolve to a configured media type, and `policy.canDelete`
   * sees them in `keys` and `mediaTypes` next to the requested ones. One that
   * does not resolve, is outside the caller's `owner` directory, or whose
   * callback throws is dropped silently.
   *
   * They are best effort. A companion is only deleted once the key that named it
   * was, a missing one counts as deleted, and a failure never fails the request:
   * it is reported as `companionErrors`, not in `errors`, and `success` ignores it.
   * Deleted companions are added to `deleted` (`deleteMany`) and to
   * `events.onDeleted` keys.
   */
  deleteCompanions?: (key: string) => readonly string[];
}

export interface MediaHandlers {
  options: (request: Request) => Promise<Response>;
  getUploadUrl: (request: Request) => Promise<Response>;
  getSignedUrls: (request: Request) => Promise<Response>;
  list: (request: Request) => Promise<Response>;
  deleteOne: (request: Request) => Promise<Response>;
  deleteMany: (request: Request) => Promise<Response>;
}

interface UploadUrlRequestBody {
  mediaType?: unknown;
  contentType?: unknown;
  size?: unknown;
  customFilename?: unknown;
  metadata?: unknown;
}

interface DeleteBucketGroup {
  bucket: MediaBucketConfig;
  keys: string[];
}

interface DeleteTask {
  bucket: MediaBucketConfig;
  key: string;
}

/** A companion that passed the same checks as a requested key. */
interface DeleteCompanion extends DeleteTask {
  mediaType: string;
  /** The requested keys that named it. */
  owners: string[];
}

interface DeleteFailure {
  key?: string;
  message?: string;
}

const DELETE_CONCURRENCY = 10;

export function createMediaHandlers<TAuth = unknown>(
  options: CreateMediaHandlersOptions<TAuth>,
): MediaHandlers {
  const idFactory = options.idFactory ?? ulid;

  const getConfig = (): MediaConfig =>
    typeof options.config === "function" ? options.config() : options.config;

  async function optionsHandler(request: Request): Promise<Response> {
    return new Response(null, {
      status: 200,
      headers: options.cors?.getPreflightHeaders?.(request) ?? {},
    });
  }

  async function getUploadUrl(request: Request): Promise<Response> {
    const ready = getReadyConfig(request, getConfig(), options.cors);
    if (ready instanceof Response) return ready;
    const { config } = ready;

    const authOrResponse = await authorize(request, options);
    if (authOrResponse instanceof Response) return authOrResponse;
    const auth = authOrResponse;

    let body: UploadUrlRequestBody;
    try {
      body = await request.json();
    } catch {
      return problem(request, options.cors, 400, "bad-request", "Request body must be JSON.");
    }

    if (typeof body.mediaType !== "string") {
      return problem(request, options.cors, 400, "invalid-media-type", "Missing or invalid mediaType.", {
        validTypes: getMediaTypeNames(config),
      });
    }
    if (typeof body.contentType !== "string" || body.contentType.trim() === "") {
      return problem(request, options.cors, 400, "invalid-content-type", "Missing or invalid contentType.");
    }

    const mediaTypeConfig = getMediaTypeConfig(config, body.mediaType);
    if (!mediaTypeConfig) {
      return problem(request, options.cors, 400, "invalid-media-type", "Unknown mediaType.", {
        validTypes: getMediaTypeNames(config),
      });
    }

    if (!isAllowedContentType(mediaTypeConfig, body.contentType)) {
      return problem(request, options.cors, 400, "invalid-content-type", "Content type is not allowed for this media type.");
    }

    if (body.size !== undefined && !(Number.isSafeInteger(body.size) && (body.size as number) >= 0)) {
      return problem(request, options.cors, 400, "invalid-size", "size must be a whole number of bytes.");
    }
    const size = body.size as number | undefined;
    if (size === undefined && mediaTypeConfig.requireSize) {
      return problem(request, options.cors, 400, "size-required", "This media type needs the upload's size in bytes.");
    }
    if (size !== undefined && mediaTypeConfig.maxBytes !== undefined && size > mediaTypeConfig.maxBytes) {
      return problem(request, options.cors, 400, "oversized-file", "File exceeds this media type's maximum size.", {
        maxBytes: mediaTypeConfig.maxBytes,
      });
    }

    const owner = await resolveOwner(request, auth, options);
    if (owner instanceof Response) return owner;

    const customFilename =
      typeof body.customFilename === "string" && body.customFilename.trim() !== ""
        ? body.customFilename
        : undefined;

    const policy = normalizePolicyDecision(
      await options.policy?.canUpload?.({
        request,
        auth,
        mediaType: body.mediaType,
        contentType: body.contentType,
        size,
        customFilename,
        metadata: body.metadata,
      }),
    );
    if (!policy.allowed) {
      return problem(request, options.cors, 403, policy.code ?? "forbidden", policy.reason ?? "Upload is not allowed.");
    }
    if (customFilename && !policy.allowCustomFilename) {
      return problem(request, options.cors, 403, "custom-filename-forbidden", "Custom filenames are not allowed by policy.");
    }

    const keyConfig = owner
      ? { ...mediaTypeConfig, prefix: ownerMediaPrefix(mediaTypeConfig, owner) }
      : mediaTypeConfig;
    const key = buildMediaKey(keyConfig, {
      mediaType: body.mediaType,
      contentType: body.contentType,
      id: idFactory(),
      customFilename,
    });
    if (!key) {
      return problem(request, options.cors, 400, "bad-key", "Could not build a safe storage key for this upload.");
    }

    const bucket = getBucketConfig(config, body.mediaType);
    if (!bucket) {
      return problem(request, options.cors, 503, "media-disabled", "Media storage is not configured.");
    }

    const expiresIn = mediaTypeConfig.uploadExpiresInSeconds ?? 300;
    try {
      const uploadUrl = await presignPutUrl({
        bucket,
        key,
        contentType: body.contentType,
        contentLength: size,
        expiresIn,
      });
      await options.events?.onUploadSigned?.({
        request,
        auth,
        key,
        mediaType: body.mediaType,
        contentType: body.contentType,
        metadata: body.metadata,
      });

      return json(request, options.cors, 200, {
        uploadUrl,
        key,
        expiresAt: new Date(Date.now() + expiresIn * 1000).toISOString(),
        headers: {
          "Content-Type": body.contentType,
        },
      });
    } catch (error) {
      return storageFailure(request, options.cors, "Failed to create upload URL.", error);
    }
  }

  async function getSignedUrls(request: Request): Promise<Response> {
    const ready = getReadyConfig(request, getConfig(), options.cors);
    if (ready instanceof Response) return ready;
    const { config } = ready;

    const authOrResponse = await authorize(request, options);
    if (authOrResponse instanceof Response) return authOrResponse;
    const auth = authOrResponse;

    const body = await request.json().catch(() => ({} as Record<string, unknown>));
    const keys = Array.isArray(body.keys)
      ? body.keys.filter((key): key is string => typeof key === "string" && key.trim() !== "")
      : [];
    const path = typeof body.path === "string" && body.path.trim() !== "" ? body.path : undefined;
    if (keys.length === 0) {
      return problem(request, options.cors, 400, "bad-request", "Missing or invalid keys.");
    }

    const resolved = resolveKeys(config, keys, path);
    if (!resolved) {
      return problem(request, options.cors, 400, "bad-key", "One or more keys are outside configured media prefixes.");
    }

    const owner = await resolveOwner(request, auth, options);
    if (owner instanceof Response) return owner;
    if (owner && !ownsEveryKey(config, owner, resolved)) {
      return notOwner(request, options.cors);
    }

    const policy = normalizePolicyDecision(
      await options.policy?.canRead?.({
        request,
        auth,
        keys: resolved.keys,
        mediaTypes: resolved.mediaTypes,
      }),
    );
    if (!policy.allowed) {
      return problem(request, options.cors, 403, policy.code ?? "forbidden", policy.reason ?? "Read is not allowed.");
    }

    const urls: Record<string, string> = {};
    try {
      const urlEntries = await Promise.all(
        resolved.keys.map(async (key, index) => {
          const mediaType = resolved.mediaTypes[index]!;
          const bucket = getBucketConfig(config, mediaType);
          const mediaTypeConfig = getMediaTypeConfig(config, mediaType)!;
          if (!bucket) throw new Error(`Missing bucket for ${mediaType}`);
          const url = await presignGetUrl({
            bucket,
            key,
            expiresIn: mediaTypeConfig.readExpiresInSeconds ?? 86400,
          });
          return [keys[index]!, url] as const;
        })
      );
      Object.assign(urls, Object.fromEntries(urlEntries));
      return json(request, options.cors, 200, { urls });
    } catch (error) {
      return storageFailure(request, options.cors, "Failed to create signed URLs.", error);
    }
  }

  async function list(request: Request): Promise<Response> {
    const ready = getReadyConfig(request, getConfig(), options.cors);
    if (ready instanceof Response) return ready;
    const { config } = ready;

    const authOrResponse = await authorize(request, options);
    if (authOrResponse instanceof Response) return authOrResponse;
    const auth = authOrResponse;

    const url = new URL(request.url);
    const requestedPrefix = url.searchParams.get("prefix");
    const cursor = url.searchParams.get("cursor") || undefined;
    const requestedLimit = Number.parseInt(url.searchParams.get("limit") || "100", 10);
    const limit = Number.isFinite(requestedLimit) ? Math.min(requestedLimit, 1000) : 100;
    const mediaType = url.searchParams.get("mediaType") || undefined;

    const requestedScope = resolveListScope(config, mediaType, requestedPrefix, request, options.cors);
    if (requestedScope instanceof Response) return requestedScope;

    const owner = await resolveOwner(request, auth, options);
    if (owner instanceof Response) return owner;
    const scope = owner ? ownerListScope(config, owner, requestedScope) : requestedScope;
    if (!scope) return notOwner(request, options.cors);

    const policy = normalizePolicyDecision(
      await options.policy?.canList?.({
        request,
        auth,
        mediaType: scope.mediaType,
        prefix: scope.prefix,
      }),
    );
    if (!policy.allowed) {
      return problem(request, options.cors, 403, policy.code ?? "forbidden", policy.reason ?? "List is not allowed.");
    }

    const bucket = getBucketConfig(config, scope.mediaType);
    if (!bucket) return problem(request, options.cors, 503, "media-disabled", "Media storage is not configured.");

    try {
      const result = await listObjects({
        bucket,
        // S3 prefixes are plain strings: without the slash, owner user_1 would list user_12's files.
        prefix: owner ? `${scope.prefix}/` : scope.prefix,
        maxKeys: limit,
        continuationToken: cursor,
      });
      const items = owner ? result.items.filter((item) => ownsKey(config, owner, item.key)) : result.items;
      return json(request, options.cors, 200, {
        items,
        totalCount: items.length,
        nextCursor: result.nextContinuationToken,
      });
    } catch (error) {
      return storageFailure(request, options.cors, "Failed to list media.", error);
    }
  }

  async function deleteOne(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const key = url.searchParams.get("key");
    if (!key) {
      return problem(request, options.cors, 400, "bad-request", "Missing key parameter.");
    }
    return deleteKeys(request, [key], false);
  }

  async function deleteMany(request: Request): Promise<Response> {
    const body = await request.json().catch(() => ({} as Record<string, unknown>));
    if (!Array.isArray(body.keys) || body.keys.length === 0) {
      return problem(request, options.cors, 400, "bad-request", "Missing or invalid keys array.");
    }
    if (body.keys.length > 1000) {
      return problem(request, options.cors, 400, "bad-request", "Maximum 1000 keys per request.");
    }
    const keys = body.keys.filter((key): key is string => typeof key === "string" && key.trim() !== "");
    if (keys.length !== body.keys.length) {
      return problem(request, options.cors, 400, "bad-request", "Keys must be non-empty strings.");
    }
    return deleteKeys(request, keys, true);
  }

  async function deleteKeys(
    request: Request,
    keys: string[],
    batch: boolean,
  ): Promise<Response> {
    const ready = getReadyConfig(request, getConfig(), options.cors);
    if (ready instanceof Response) return ready;
    const { config } = ready;

    const authOrResponse = await authorize(request, options);
    if (authOrResponse instanceof Response) return authOrResponse;
    const auth = authOrResponse;

    const resolved = resolveKeys(config, keys);
    if (!resolved) {
      return problem(request, options.cors, 400, "bad-key", "One or more keys are outside configured media prefixes.");
    }

    const owner = await resolveOwner(request, auth, options);
    if (owner instanceof Response) return owner;
    if (owner && !ownsEveryKey(config, owner, resolved)) {
      return notOwner(request, options.cors);
    }

    const companions = resolveDeleteCompanions(config, resolved.keys, options.deleteCompanions).filter(
      (companion) => !owner || ownsKey(config, owner, companion.key),
    );
    const policy = normalizePolicyDecision(
      await options.policy?.canDelete?.({
        request,
        auth,
        keys: [...resolved.keys, ...companions.map((companion) => companion.key)],
        mediaTypes: [...resolved.mediaTypes, ...companions.map((companion) => companion.mediaType)],
      }),
    );
    if (!policy.allowed) {
      return problem(request, options.cors, 403, policy.code ?? "forbidden", policy.reason ?? "Delete is not allowed.");
    }

    const deleteGroups = groupDeleteKeysByBucket(config, resolved.keys, resolved.mediaTypes);
    if (!deleteGroups) {
      return problem(request, options.cors, 503, "media-disabled", "Media storage is not configured.");
    }

    try {
      if (!batch) {
        const bucket = deleteGroups[0]?.bucket;
        if (!bucket) return problem(request, options.cors, 503, "media-disabled", "Media storage is not configured.");
        await deleteObject({ bucket, key: resolved.keys[0]! });
        const companionResult = await deleteCompanionObjects(companions);
        await options.events?.onDeleted?.({
          request,
          auth,
          keys: [...resolved.keys, ...companionResult.deleted],
        });
        return json(request, options.cors, 200, {
          success: true,
          key: resolved.keys[0],
          ...(companionResult.errors.length > 0 ? { companionErrors: companionResult.errors } : {}),
        });
      }

      const tasks: DeleteTask[] = deleteGroups.flatMap((group) =>
        group.keys.map((key) => ({ bucket: group.bucket, key })),
      );
      const settled = await settleWithConcurrency(tasks, DELETE_CONCURRENCY, (task) =>
        deleteObject({ bucket: task.bucket, key: task.key }),
      );
      const deleted: string[] = [];
      const errors: DeleteFailure[] = [];

      for (let index = 0; index < settled.length; index += 1) {
        const taskResult = settled[index]!;
        const key = tasks[index]!.key;
        if (taskResult.status === "fulfilled") {
          deleted.push(key);
          continue;
        }
        errors.push({ key, message: getErrorMessage(taskResult.reason) });
      }

      // A thumbnail outlives its video only when the video delete failed.
      const deletedRequested = new Set(deleted);
      const companionResult = await deleteCompanionObjects(
        companions.filter((companion) => companion.owners.some((owner) => deletedRequested.has(owner))),
      );
      deleted.push(...companionResult.deleted);

      if (deleted.length > 0) {
        await options.events?.onDeleted?.({ request, auth, keys: deleted });
      }
      return json(request, options.cors, 200, {
        success: errors.length === 0,
        deleted,
        errors,
        ...(companionResult.errors.length > 0 ? { companionErrors: companionResult.errors } : {}),
      });
    } catch (error) {
      return storageFailure(
        request,
        options.cors,
        batch ? "Failed to delete files." : "Failed to delete file.",
        error,
      );
    }
  }

  return {
    options: optionsHandler,
    getUploadUrl,
    getSignedUrls,
    list,
    deleteOne,
    deleteMany,
  };
}

/**
 * What `deleteCompanions` adds to the requested keys: each candidate resolved
 * like a requested key, deduped, and never a key that was requested itself. A
 * candidate that does not resolve, has no bucket, or comes from a throwing
 * callback is dropped, because a companion must never turn a good delete into an
 * error.
 */
function resolveDeleteCompanions(
  config: MediaConfig,
  requestedKeys: string[],
  deleteCompanions: CreateMediaHandlersOptions["deleteCompanions"],
): DeleteCompanion[] {
  if (!deleteCompanions) return [];

  const requested = new Set(requestedKeys);
  const companions = new Map<string, DeleteCompanion>();
  for (const owner of requestedKeys) {
    let candidates: readonly string[];
    try {
      candidates = deleteCompanions(owner) ?? [];
    } catch {
      continue;
    }

    for (const candidate of candidates) {
      if (typeof candidate !== "string" || requested.has(candidate)) continue;
      const known = companions.get(candidate);
      if (known) {
        if (!known.owners.includes(owner)) known.owners.push(owner);
        continue;
      }

      const resolved = resolveRequestedKey(config, candidate);
      const bucket = resolved && getBucketConfig(config, resolved.mediaType);
      if (!resolved || !bucket || requested.has(resolved.key)) continue;
      companions.set(resolved.key, {
        key: resolved.key,
        mediaType: resolved.mediaType,
        bucket,
        owners: [owner],
      });
    }
  }
  return [...companions.values()];
}

/** Best effort: nothing in here throws, and a missing object counts as deleted. */
async function deleteCompanionObjects(
  companions: DeleteCompanion[],
): Promise<{ deleted: string[]; errors: DeleteFailure[] }> {
  const settled = await settleWithConcurrency(companions, DELETE_CONCURRENCY, (companion) =>
    deleteObject({ bucket: companion.bucket, key: companion.key, missingOk: true }),
  );
  const deleted: string[] = [];
  const errors: DeleteFailure[] = [];
  settled.forEach((result, index) => {
    const key = companions[index]!.key;
    if (result.status === "fulfilled") deleted.push(key);
    else errors.push({ key, message: getErrorMessage(result.reason) });
  });
  return { deleted, errors };
}

function resolveListScope(
  config: MediaConfig,
  mediaType: string | undefined,
  requestedPrefix: string | null,
  request: Request,
  cors?: MediaCorsCallbacks,
): { mediaType: string; prefix: string } | Response {
  if (mediaType) {
    const mediaTypeConfig = getMediaTypeConfig(config, mediaType);
    if (!mediaTypeConfig) {
      return problem(request, cors, 400, "invalid-media-type", "Unknown mediaType.", {
        validTypes: getMediaTypeNames(config),
      });
    }

    const mediaTypePrefix = normalizeMediaPrefix(mediaTypeConfig.prefix);
    if (requestedPrefix === null) {
      return { mediaType, prefix: mediaTypePrefix };
    }

    const prefix = normalizeRequestedListPrefix(requestedPrefix);
    if (!prefix || !isPrefixInside(prefix, mediaTypePrefix)) {
      return problem(request, cors, 400, "bad-key", "Prefix is outside this media type.");
    }

    return { mediaType, prefix };
  }

  if (requestedPrefix === null) {
    return problem(request, cors, 400, "bad-request", "List requires mediaType or a configured prefix.");
  }

  const prefix = normalizeRequestedListPrefix(requestedPrefix);
  if (!prefix) {
    return problem(request, cors, 400, "bad-key", "Prefix is outside configured media prefixes.");
  }

  const resolvedMediaType = mediaTypeForKey(config, prefix);
  if (!resolvedMediaType) {
    return problem(request, cors, 400, "bad-key", "Prefix is outside configured media prefixes.");
  }

  return { mediaType: resolvedMediaType, prefix };
}

function groupDeleteKeysByBucket(
  config: MediaConfig,
  keys: string[],
  mediaTypes: string[],
): DeleteBucketGroup[] | null {
  const groups = new Map<string, DeleteBucketGroup>();

  for (let index = 0; index < keys.length; index += 1) {
    const mediaType = mediaTypes[index]!;
    const bucket = getBucketConfig(config, mediaType);
    if (!bucket) return null;

    const groupKey = getBucketClientCacheKey(bucket);
    const existing = groups.get(groupKey);
    if (existing) {
      existing.keys.push(keys[index]!);
    } else {
      groups.set(groupKey, { bucket, keys: [keys[index]!] });
    }
  }

  return [...groups.values()];
}

function normalizeRequestedListPrefix(prefix: string): string | null {
  const trimmed = prefix.trim();
  if (!trimmed || trimmed.startsWith("/") || trimmed.includes("\\") || trimmed.includes("\0")) {
    return null;
  }

  const normalized = normalizeMediaPrefix(trimmed);
  return normalized && isSafeObjectKey(normalized) ? normalized : null;
}

function isPrefixInside(prefix: string, mediaTypePrefix: string): boolean {
  return prefix === mediaTypePrefix || prefix.startsWith(`${mediaTypePrefix}/`);
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function getReadyConfig(
  request: Request,
  config: MediaConfig,
  cors?: MediaCorsCallbacks,
): { config: MediaConfig } | Response {
  const validation = validateMediaConfig(config);
  if (!validation.valid) {
    return problem(
      request,
      cors,
      503,
      "media-disabled",
      "Media storage is not configured. Set the missing S3/R2 config values to enable uploads, listing, and signed URLs.",
      { missing: validation.missing, details: validation.errors },
    );
  }
  return { config };
}

async function authorize<TAuth>(
  request: Request,
  options: CreateMediaHandlersOptions<TAuth>,
): Promise<TAuth | Response> {
  if (!options.authorize) return null as TAuth;
  const auth = await options.authorize(request);
  if (!auth) {
    return problem(request, options.cors, 401, "unauthorized", "Missing or invalid credentials.");
  }
  return auth;
}

/** The caller's owner directory name, null when ownership is off, or the refusal. */
async function resolveOwner<TAuth>(
  request: Request,
  auth: TAuth,
  options: CreateMediaHandlersOptions<TAuth>,
): Promise<string | null | Response> {
  if (!options.owner) return null;
  // `authorize` is optional, so `auth` can be null here.
  const owner = auth ? await options.owner(auth) : null;
  return isValidMediaOwner(owner) ? owner : notOwner(request, options.cors);
}

function notOwner(request: Request, cors: MediaCorsCallbacks | undefined): Response {
  return problem(request, cors, 403, "forbidden", "That media belongs to someone else.");
}

function ownsKey(config: MediaConfig, owner: string, key: string): boolean {
  const mediaType = mediaTypeForKey(config, key);
  const mediaTypeConfig = mediaType ? getMediaTypeConfig(config, mediaType) : null;
  return Boolean(mediaTypeConfig && key.startsWith(`${ownerMediaPrefix(mediaTypeConfig, owner)}/`));
}

function ownsEveryKey(config: MediaConfig, owner: string, resolved: { keys: string[] }): boolean {
  return resolved.keys.every((key) => ownsKey(config, owner, key));
}

/** A type's root means the caller's directory in it; any other prefix must already be inside that. */
function ownerListScope(
  config: MediaConfig,
  owner: string,
  scope: { mediaType: string; prefix: string },
): { mediaType: string; prefix: string } | null {
  const mediaTypeConfig = getMediaTypeConfig(config, scope.mediaType)!;
  const own = ownerMediaPrefix(mediaTypeConfig, owner);
  if (scope.prefix === normalizeMediaPrefix(mediaTypeConfig.prefix)) return { ...scope, prefix: own };
  return isPrefixInside(scope.prefix, own) ? scope : null;
}

function normalizePolicyDecision(result: MediaPolicyResult): MediaPolicyDecision {
  if (result === undefined || result === null) return { allowed: true };
  if (typeof result === "boolean") return { allowed: result };
  return result;
}

function resolveKeys(
  config: MediaConfig,
  keys: string[],
  path?: string,
): { keys: string[]; mediaTypes: string[] } | null {
  const resolvedKeys: string[] = [];
  const mediaTypes: string[] = [];
  for (const key of keys) {
    const resolved = resolveRequestedKey(config, key, path);
    if (!resolved) return null;
    resolvedKeys.push(resolved.key);
    mediaTypes.push(resolved.mediaType);
  }
  return { keys: resolvedKeys, mediaTypes };
}

async function settleWithConcurrency<TItem, TResult>(
  items: TItem[],
  limit: number,
  run: (item: TItem) => Promise<TResult>,
): Promise<PromiseSettledResult<TResult>[]> {
  const results: PromiseSettledResult<TResult>[] = [];
  for (let start = 0; start < items.length; start += limit) {
    results.push(...(await Promise.allSettled(items.slice(start, start + limit).map(run))));
  }
  return results;
}

function json(
  request: Request,
  cors: MediaCorsCallbacks | undefined,
  status: number,
  body: unknown,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...(cors?.getHeaders?.(request) ?? {}) },
  });
}

function problem(
  request: Request,
  cors: MediaCorsCallbacks | undefined,
  status: number,
  code: string,
  message: string,
  extra?: Record<string, unknown>,
): Response {
  return json(request, cors, status, { code, message, ...(extra ?? {}) });
}

/**
 * `process` does not exist on Cloudflare Workers without the `nodejs_compat`
 * flag, so reading `process.env` directly would throw `ReferenceError` there.
 * An undefined NODE_ENV means "log the failure and include error details",
 * matching non-production Node behavior.
 */
function getNodeEnv(): string | undefined {
  return typeof process !== "undefined" ? process.env?.NODE_ENV : undefined;
}

function storageFailure(
  request: Request,
  cors: MediaCorsCallbacks | undefined,
  message: string,
  error: unknown,
): Response {
  const nodeEnv = getNodeEnv();
  if (nodeEnv !== "test") {
    console.error(message, error);
  }
  return problem(request, cors, 500, "storage-failure", message, {
    ...(nodeEnv !== "production"
      ? { details: error instanceof Error ? error.message : String(error) }
      : {}),
  });
}
