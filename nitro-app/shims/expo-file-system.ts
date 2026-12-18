/**
 * `expo-file-system`. NitroUI 0.6.1 has no file API. The media package reads
 * a picked file through this, and nothing can be picked here
 * (`expo-image-picker`), so these are reached only if a caller invents a path.
 */
const UNAVAILABLE = 'The file system is not available on NitroUI.'

export class File {
  uri: string
  exists = false
  size = 0
  constructor(...parts: string[]) {
    this.uri = parts.join('/')
  }
  bytes(): Promise<Uint8Array> {
    return Promise.reject(new Error(UNAVAILABLE))
  }
  arrayBuffer(): Promise<ArrayBuffer> {
    return Promise.reject(new Error(UNAVAILABLE))
  }
  text(): Promise<string> {
    return Promise.reject(new Error(UNAVAILABLE))
  }
  delete(): void {}
}

export class Directory {
  uri: string
  exists = false
  constructor(...parts: string[]) {
    this.uri = parts.join('/')
  }
}

export const Paths = { cache: new Directory('cache'), document: new Directory('document') }
