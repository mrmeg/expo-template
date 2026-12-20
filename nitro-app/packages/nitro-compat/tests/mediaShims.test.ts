import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { mkdtempSync, readFileSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { hostMock } from './hostMock'

let tempDir = ''
let lastPickerOptions: unknown = undefined
let nextPickerResult: { canceled: boolean; assets: unknown[] } = { canceled: true, assets: [] }
let lastManipulateOptions: unknown = undefined
const cancelledUploadIds: string[] = []
let holdNextUpload = false
let releaseHeldUpload: (() => void) | undefined

function uriToPath(uri: string): string {
  return uri.startsWith('file://') ? new URL(uri).pathname : uri
}

const picker = await import('../src/shims/expo-image-picker')
const fsShim = await import('../src/shims/expo-file-system')
const fetchShim = await import('../src/shims/expo/fetch')
const manipulator = await import('../src/shims/expo-image-manipulator')

beforeAll(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'nitro-media-shims-'))
  hostMock.pickMedia = async options => {
    lastPickerOptions = options
    return nextPickerResult
  }
  hostMock.fileSystem = {
    cacheDirectory: () => `file://${tempDir}`,
    documentDirectory: () => `file://${tempDir}`,
    stat(uri: string) {
      try {
        const st = statSync(uriToPath(uri))
        return { exists: true, size: st.isDirectory() ? 0 : st.size, isDirectory: st.isDirectory() }
      } catch {
        return { exists: false, size: 0, isDirectory: false }
      }
    },
    async readBytes(uri: string) {
      const buf = readFileSync(uriToPath(uri))
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
    },
    async writeBytes(uri: string, data: ArrayBuffer) {
      writeFileSync(uriToPath(uri), new Uint8Array(data))
    },
    delete(uri: string) {
      try {
        unlinkSync(uriToPath(uri))
      } catch {
        // ignore missing
      }
    },
    async upload(taskId, options, onProgress) {
      const data = readFileSync(uriToPath(options.fileUri))
      if (holdNextUpload) {
        holdNextUpload = false
        await new Promise<void>(resolve => {
          releaseHeldUpload = resolve
        })
        if (cancelledUploadIds.includes(taskId)) {
          throw new Error('Upload cancelled.')
        }
      }
      onProgress?.({ bytesSent: Math.floor(data.byteLength / 2), totalBytes: data.byteLength })
      const headers: Record<string, string> = options.headersJson ? (JSON.parse(options.headersJson) as Record<string, string>) : {}
      headers['Content-Type'] = options.contentType
      const res = await globalThis.fetch(options.url, { method: options.method, headers, body: data })
      onProgress?.({ bytesSent: data.byteLength, totalBytes: data.byteLength })
      return { status: res.status, ok: res.ok, body: await res.text() }
    },
    cancelUpload(taskId: string) {
      cancelledUploadIds.push(taskId)
      releaseHeldUpload?.()
    },
  }
  hostMock.mediaProcessing = {
    async probeImageDimensions() {
      return { width: 1600, height: 900 }
    },
    async manipulateImage(options) {
      lastManipulateOptions = options
      const outPath = join(tempDir, `encoded.${options.format === 'png' ? 'png' : 'jpg'}`)
      writeFileSync(outPath, new Uint8Array([0xff, 0xd8, 0xff, 0xd9]))
      return {
        uri: `file://${outPath}`,
        width: options.resizeWidth ?? 1600,
        height: options.resizeHeight ?? 900,
      }
    },
    async extractVideoThumbnail() {
      const outPath = join(tempDir, 'thumb.jpg')
      writeFileSync(outPath, new Uint8Array([0xff, 0xd8, 0xff, 0xd9]))
      return { uri: `file://${outPath}`, width: 640, height: 360 }
    },
  }
})

afterAll(() => {
  if (tempDir) rmSync(tempDir, { recursive: true, force: true })
})

describe('expo-image-picker shim', () => {
  test('normalizes mediaTypes options', () => {
    expect(picker.normalizePickerMediaTypes(undefined)).toBe('images')
    expect(picker.normalizePickerMediaTypes(['images'])).toBe('images')
    expect(picker.normalizePickerMediaTypes(['videos'])).toBe('videos')
    expect(picker.normalizePickerMediaTypes(['images', 'videos'])).toBe('all')
    expect(picker.normalizePickerMediaTypes(picker.MediaTypeOptions.All)).toBe('all')
    expect(picker.normalizePickerMediaTypes(picker.MediaTypeOptions.Videos)).toBe('videos')
  })

  test('passes options through and parses picked image/video metadata and EXIF', async () => {
    nextPickerResult = {
      canceled: false,
      assets: [
        {
          uri: 'file:///cache/photo.jpg',
          type: 'image',
          fileName: 'photo.jpg',
          mimeType: 'image/jpeg',
          fileSize: 12345,
          width: 1600,
          height: 900,
          exifJson: JSON.stringify({ Orientation: 1, DateTimeOriginal: '2026:12:20 10:00:00' }),
        },
        {
          uri: 'file:///cache/clip.mp4',
          type: 'video',
          fileName: 'clip.mp4',
          mimeType: 'video/mp4',
          fileSize: 54321,
          width: 640,
          height: 360,
          duration: 10000,
        },
      ],
    }

    const res = await picker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      allowsMultipleSelection: true,
      selectionLimit: 5,
      orderedSelection: true,
      exif: true,
    })

    expect(lastPickerOptions).toEqual({
      mediaTypes: 'all',
      allowsMultipleSelection: true,
      selectionLimit: 5,
      orderedSelection: true,
    })
    expect(res.canceled).toBe(false)
    if (!res.canceled) {
      expect(res.assets).toHaveLength(2)
      expect(res.assets[0]).toMatchObject({
        uri: 'file:///cache/photo.jpg',
        type: 'image',
        fileName: 'photo.jpg',
        mimeType: 'image/jpeg',
        fileSize: 12345,
        width: 1600,
        height: 900,
        exif: { Orientation: 1, DateTimeOriginal: '2026:12:20 10:00:00' },
      })
      expect(res.assets[1]).toMatchObject({
        uri: 'file:///cache/clip.mp4',
        type: 'video',
        duration: 10000,
      })
    }
  })

  test('reports library permission granted for system photo picker', async () => {
    const perm = await picker.getMediaLibraryPermissionsAsync()
    expect(perm.granted).toBe(true)
    expect(perm.status).toBe('granted')
  })
})

describe('expo-file-system & expo/fetch upload shims', () => {
  test('File reads, writes, stats, deletes and streams PUT with progress to local server', async () => {
    let receivedMethod = ''
    let receivedType = ''
    let receivedBytes = new Uint8Array()
    const server = Bun.serve({
      port: 0,
      async fetch(req) {
        receivedMethod = req.method
        receivedType = req.headers.get('content-type') ?? ''
        receivedBytes = new Uint8Array(await req.arrayBuffer())
        return new Response('uploaded', { status: 200 })
      },
    })

    try {
      const file = new fsShim.File(fsShim.Paths.cache, 'upload-payload.txt')
      await file.write('hello nitro media upload')
      expect(file.exists).toBe(true)
      expect(file.size).toBe(24)
      expect(await file.text()).toBe('hello nitro media upload')

      const progressEvents: { bytesSent: number; totalBytes: number }[] = []
      const response = await fetchShim.fetch(`http://127.0.0.1:${server.port}/presigned`, {
        method: 'PUT',
        headers: { 'Content-Type': 'text/plain' },
        body: file as unknown as never,
        onUploadProgress: p => progressEvents.push(p),
      })

      expect(response.ok).toBe(true)
      expect(response.status).toBe(200)
      expect(await response.text()).toBe('uploaded')
      expect(receivedMethod).toBe('PUT')
      expect(receivedType).toBe('text/plain')
      expect(new TextDecoder().decode(receivedBytes)).toBe('hello nitro media upload')
      expect(progressEvents.length).toBeGreaterThanOrEqual(2)
      expect(progressEvents[progressEvents.length - 1]).toEqual({ bytesSent: 24, totalBytes: 24 })

      file.delete()
      expect(file.exists).toBe(false)
    } finally {
      server.stop(true)
    }
  })

  test('expo/fetch aborts an in-flight File upload via AbortSignal', async () => {
    const file = new fsShim.File(fsShim.Paths.cache, 'abort-test.bin')
    await file.write(new Uint8Array([1, 2, 3, 4]))
    holdNextUpload = true
    const controller = new AbortController()
    const uploadPromise = fetchShim.fetch('http://127.0.0.1:9/presigned', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: file as unknown as never,
      signal: controller.signal as unknown as never,
    })
    controller.abort()
    let caught: Error | undefined
    try {
      await uploadPromise
    } catch (err) {
      caught = err as Error
    }
    expect(caught?.name).toBe('AbortError')
    expect(cancelledUploadIds.length).toBeGreaterThan(0)
    file.delete()
  })
})

describe('expo-image-manipulator shim', () => {
  test('probes, resizes and saves JPEG via MediaProcessing', async () => {
    const ctx = manipulator.ImageManipulator.manipulate('file:///cache/photo.heic')
    ctx.resize({ width: 800 })
    const ref = await ctx.renderAsync()
    expect(ref.width).toBe(800)
    expect(ref.height).toBe(450)
    const saved = await ref.saveAsync({ format: manipulator.SaveFormat.JPEG, compress: 0.8 })
    expect(saved.width).toBe(800)
    expect(saved.uri.endsWith('.jpg')).toBe(true)
    expect(lastManipulateOptions).toEqual({
      uri: 'file:///cache/photo.heic',
      resizeWidth: 800,
      resizeHeight: undefined,
      format: 'jpeg',
      compress: 0.8,
    })
    ref.release()
    ctx.release()
  })
})
