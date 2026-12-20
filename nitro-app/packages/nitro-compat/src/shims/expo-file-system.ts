/**
 * `expo-file-system` backed by `Modules/Host` (`FileOps`).
 * Provides synchronous `exists`/`size` stat, async byte/text reads and writes,
 * file deletion, and `Paths.cache` / `Paths.document`.
 */
import { FileSystem } from '@mrmeg/nitro-host'

const FILE_BRAND = Symbol.for('nitro-app.expo-file-system.File')

function joinParts(parts: readonly (string | { uri: string })[]): string {
  const segments: string[] = []
  for (const part of parts) {
    const raw = typeof part === 'string' ? part : part.uri
    if (!raw) continue
    if (segments.length === 0) {
      segments.push(raw.replace(/\/+$/, ''))
    } else {
      segments.push(raw.replace(/^\/+/, '').replace(/\/+$/, ''))
    }
  }
  return segments.join('/')
}

function decodeUtf8(bytes: Uint8Array): string {
  if (typeof TextDecoder !== 'undefined') {
    return new TextDecoder('utf-8').decode(bytes)
  }
  let out = ''
  for (let i = 0; i < bytes.length; i++) {
    out += String.fromCharCode(bytes[i] as number)
  }
  return out
}

function encodeUtf8(text: string): ArrayBuffer {
  if (typeof TextEncoder !== 'undefined') {
    const encoded = new TextEncoder().encode(text)
    return encoded.buffer.slice(encoded.byteOffset, encoded.byteOffset + encoded.byteLength)
  }
  const bytes = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i++) {
    bytes[i] = text.charCodeAt(i) & 0xff
  }
  return bytes.buffer
}

export class Directory {
  readonly uri: string

  constructor(...parts: (string | { uri: string })[]) {
    this.uri = joinParts(parts)
  }

  get exists(): boolean {
    const stat = FileSystem.stat(this.uri)
    return stat.exists && stat.isDirectory
  }
}

export class File {
  readonly [FILE_BRAND] = true
  readonly uri: string

  constructor(...parts: (string | { uri: string })[]) {
    this.uri = joinParts(parts)
  }

  get exists(): boolean {
    const stat = FileSystem.stat(this.uri)
    return stat.exists && !stat.isDirectory
  }

  get size(): number {
    const stat = FileSystem.stat(this.uri)
    return stat.exists && !stat.isDirectory ? stat.size : 0
  }

  async arrayBuffer(): Promise<ArrayBuffer> {
    return FileSystem.readBytes(this.uri)
  }

  async bytes(): Promise<Uint8Array> {
    const buffer = await FileSystem.readBytes(this.uri)
    return new Uint8Array(buffer)
  }

  async text(): Promise<string> {
    const data = await this.bytes()
    return decodeUtf8(data)
  }

  async write(content: string | Uint8Array | ArrayBuffer): Promise<void> {
    if (typeof content === 'string') {
      await FileSystem.writeBytes(this.uri, encodeUtf8(content))
      return
    }
    if (content instanceof ArrayBuffer) {
      await FileSystem.writeBytes(this.uri, content)
      return
    }
    const sliced = content.buffer.slice(content.byteOffset, content.byteOffset + content.byteLength) as ArrayBuffer
    await FileSystem.writeBytes(this.uri, sliced)
  }

  delete(): void {
    FileSystem.delete(this.uri)
  }
}

export function isExpoFile(value: unknown): value is File {
  return typeof value === 'object' && value !== null && FILE_BRAND in value
}

export const Paths = {
  get cache(): Directory {
    return new Directory(FileSystem.cacheDirectory)
  },
  get document(): Directory {
    return new Directory(FileSystem.documentDirectory)
  },
}
