/**
 * Unit tests for web-app's media upload intake (`fileToPickedAsset`) and
 * same-origin FFmpeg worker contract.
 */
import { describe, expect, test } from 'bun:test'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'

import { needsConversion } from '@mrmeg/expo-media/processing/video-conversion'

import { fileToPickedAsset } from '../src/features/media/fileAssets'

const repo = resolve(import.meta.dir, '../..')

describe('fileToPickedAsset', () => {
  test('maps image files with declared MIME type', () => {
    const file = new File([new Uint8Array([1, 2, 3])], 'photo.jpg', { type: 'image/jpeg' })
    const asset = fileToPickedAsset(file, 0)
    expect(asset.kind).toBe('image')
    expect(asset.contentType).toBe('image/jpeg')
    expect(asset.fileName).toBe('photo.jpg')
    expect(asset.size).toBe(3)
    expect(asset.blob).toBe(file)
    if (asset.uri.startsWith('blob:')) URL.revokeObjectURL(asset.uri)
  })

  test('leaves HEIC with blank MIME type for byte sniffing while keeping image kind', () => {
    const file = new File([new Uint8Array([1, 2, 3])], 'IMG_0001.HEIC', { type: '' })
    const asset = fileToPickedAsset(file, 0)
    expect(asset.kind).toBe('image')
    expect(asset.contentType).toBeNull()
    if (asset.uri.startsWith('blob:')) URL.revokeObjectURL(asset.uri)
  })

  test('recognizes WebM and convertible video extensions even with blank MIME type', () => {
    for (const [name, expectedType] of [
      ['clip.webm', null],
      ['clip.mkv', null],
      ['clip.avi', null],
      ['clip.ogv', 'video/ogv'],
      ['clip.wmv', 'video/wmv'],
      ['clip.flv', 'video/x-flv'],
      ['clip.3gp', 'video/3gp'],
    ] as const) {
      const file = new File([new Uint8Array([1, 2, 3])], name, { type: '' })
      const asset = fileToPickedAsset(file, 0)
      expect(asset.kind).toBe('video')
      expect(asset.contentType).toBe(expectedType)
      if (expectedType !== null) expect(needsConversion(expectedType)).toBe(true)
      if (asset.uri.startsWith('blob:')) URL.revokeObjectURL(asset.uri)
    }
  })

  test('leaves kind undefined for opaque unknown files so processAsset can sniff leading bytes', () => {
    const file = new File([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3])], 'upload.bin', { type: 'application/octet-stream' })
    const asset = fileToPickedAsset(file, 0)
    expect(asset.kind).toBeUndefined()
    expect(asset.contentType).toBeNull()
    if (asset.uri.startsWith('blob:')) URL.revokeObjectURL(asset.uri)
  })

  test('assigns a fallback filename when the File name is empty', () => {
    const file = new File([new Uint8Array([1])], '', { type: 'image/png' })
    const asset = fileToPickedAsset(file, 2)
    expect(asset.fileName).toBe('file-3')
    if (asset.uri.startsWith('blob:')) URL.revokeObjectURL(asset.uri)
  })
})

describe('FFmpeg worker asset', () => {
  test('resolves and loads the shared FFmpeg worker from the repo root', () => {
    const req = createRequire(import.meta.url)
    const { FFMPEG_WORKER_URL, loadFfmpegWorker } = req('../../server/ffmpegWorker.js') as {
      FFMPEG_WORKER_URL: string
      loadFfmpegWorker: (baseDir: string) => { absolutePath: string; contents: string } | null
    }
    expect(FFMPEG_WORKER_URL).toBe('/_expo/static/js/web/ffmpeg-worker.js')
    const worker = loadFfmpegWorker(repo)
    expect(worker).not.toBeNull()
    expect(worker?.contents).toContain('FFMessageType')
  })
})
