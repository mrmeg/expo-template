/**
 * `expo/fetch`. Delegates standard requests to the runtime's `fetch`, and streams
 * `expo-file-system` `File` bodies straight from disk through `Modules/Host`'s
 * `FileSystem.upload` with progress reporting and `AbortSignal` cancellation.
 */
import { FileSystem, type FileUploadProgress } from '@mrmeg/nitro-host'
import { isExpoFile } from '../expo-file-system'

let nextUploadId = 1

type FetchInput = Parameters<typeof globalThis.fetch>[0]
type FetchInit = NonNullable<Parameters<typeof globalThis.fetch>[1]>
type FetchResponse = Awaited<ReturnType<typeof globalThis.fetch>>

export type ExpoFetchInit = FetchInit & {
  onUploadProgress?: (progress: FileUploadProgress) => void
}

function normalizeHeaders(headers: FetchInit['headers']): Record<string, string> {
  const result: Record<string, string> = {}
  if (!headers) return result
  if (typeof Headers !== 'undefined' && headers instanceof Headers) {
    headers.forEach((value, key) => {
      result[key] = value
    })
    return result
  }
  if (Array.isArray(headers)) {
    for (const [key, value] of headers) {
      result[key] = value
    }
    return result
  }
  for (const [key, value] of Object.entries(headers)) {
    if (value !== undefined) result[key] = String(value)
  }
  return result
}

function statusTextFor(status: number): string {
  if (status >= 200 && status < 300) return 'OK'
  if (status === 400) return 'Bad Request'
  if (status === 401) return 'Unauthorized'
  if (status === 403) return 'Forbidden'
  if (status === 404) return 'Not Found'
  if (status === 413) return 'Payload Too Large'
  if (status >= 500) return 'Internal Server Error'
  return ''
}

function makeAbortError(): Error {
  const err = new Error('The operation was aborted.')
  err.name = 'AbortError'
  return err
}

function buildResponse(status: number, ok: boolean, body: string): FetchResponse {
  const text = async () => body
  const json = async () => JSON.parse(body) as unknown
  const arrayBuffer = async () => {
    if (typeof TextEncoder !== 'undefined') {
      const encoded = new TextEncoder().encode(body)
      return encoded.buffer.slice(encoded.byteOffset, encoded.byteOffset + encoded.byteLength)
    }
    const bytes = new Uint8Array(body.length)
    for (let i = 0; i < body.length; i++) bytes[i] = body.charCodeAt(i) & 0xff
    return bytes.buffer
  }
  return {
    ok,
    status,
    statusText: statusTextFor(status),
    headers: typeof Headers !== 'undefined' ? new Headers() : ({} as Headers),
    redirected: false,
    type: 'default',
    url: '',
    body: null,
    bodyUsed: false,
    clone: () => buildResponse(status, ok, body),
    text,
    json,
    arrayBuffer,
    blob: async () => {
      const BlobCtor = (globalThis as unknown as { Blob?: new (parts: unknown[]) => unknown }).Blob
      if (BlobCtor) return new BlobCtor([body])
      throw new Error('Blob is not available in this runtime.')
    },
    bytes: async () => new Uint8Array(await arrayBuffer()),
    formData: async () => {
      throw new Error('formData() is not supported on native upload responses.')
    },
  } as unknown as FetchResponse
}

export async function fetch(input: FetchInput, init?: ExpoFetchInit): Promise<FetchResponse> {
  const body = init?.body as unknown
  if (!isExpoFile(body)) {
    return globalThis.fetch(input, init)
  }

  const signal = init?.signal
  if (signal?.aborted) {
    throw makeAbortError()
  }

  const url =
    typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.toString()
        : 'href' in (input as object)
          ? String((input as { href: string }).href)
          : String((input as unknown as { url: string }).url)
  const headers = normalizeHeaders(init?.headers)
  const contentTypeKey = Object.keys(headers).find(k => k.toLowerCase() === 'content-type')
  const contentType = contentTypeKey ? (headers[contentTypeKey] as string) : 'application/octet-stream'
  const method = String(init?.method ?? 'PUT').toUpperCase()
  const taskId = `upload-${nextUploadId++}`

  const onAbort = () => {
    FileSystem.cancelUpload(taskId)
  }
  signal?.addEventListener('abort', onAbort)

  try {
    const result = await FileSystem.upload(
      taskId,
      {
        url,
        fileUri: body.uri,
        method,
        contentType,
        headersJson: Object.keys(headers).length > 0 ? JSON.stringify(headers) : undefined,
      },
      init?.onUploadProgress,
    )
    if (signal?.aborted) {
      throw makeAbortError()
    }
    return buildResponse(result.status, result.ok, result.body)
  } catch (error) {
    if (signal?.aborted) {
      throw makeAbortError()
    }
    throw error
  } finally {
    signal?.removeEventListener('abort', onAbort)
  }
}
