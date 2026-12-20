import { mock } from 'bun:test'

type HostMockState = {
  secureStore: {
    getItem: (key: string) => Promise<string | undefined>
    setItem: (key: string, value: string) => Promise<void>
    removeItem: (key: string) => Promise<void>
  }
  pickMedia: (options: unknown) => Promise<{ canceled: boolean; assets: unknown[] }>
  fileSystem: {
    cacheDirectory: () => string
    documentDirectory: () => string
    stat: (uri: string) => { exists: boolean; size: number; isDirectory: boolean }
    readBytes: (uri: string) => Promise<ArrayBuffer>
    writeBytes: (uri: string, data: ArrayBuffer) => Promise<void>
    delete: (uri: string) => void
    upload: (
      taskId: string,
      options: { url: string; fileUri: string; method: string; contentType: string; headersJson?: string },
      onProgress?: (progress: { bytesSent: number; totalBytes: number }) => void,
    ) => Promise<{ status: number; ok: boolean; body: string }>
    cancelUpload: (taskId: string) => void
  }
  mediaProcessing: {
    probeImageDimensions: (uri: string) => Promise<{ width: number; height: number }>
    manipulateImage: (options: {
      uri: string
      resizeWidth?: number
      resizeHeight?: number
      format: string
      compress: number
    }) => Promise<{ uri: string; width: number; height: number }>
    extractVideoThumbnail: (uri: string, timeSeconds: number) => Promise<{ uri: string; width: number; height: number }>
  }
}

export const hostMock: HostMockState = {
  secureStore: {
    getItem: async () => undefined,
    setItem: async () => {},
    removeItem: async () => {},
  },
  pickMedia: async () => ({ canceled: true, assets: [] }),
  fileSystem: {
    cacheDirectory: () => 'file:///tmp',
    documentDirectory: () => 'file:///tmp',
    stat: () => ({ exists: false, size: 0, isDirectory: false }),
    readBytes: async () => new ArrayBuffer(0),
    writeBytes: async () => {},
    delete: () => {},
    upload: async () => ({ status: 200, ok: true, body: '' }),
    cancelUpload: () => {},
  },
  mediaProcessing: {
    probeImageDimensions: async () => ({ width: 0, height: 0 }),
    manipulateImage: async () => ({ uri: '', width: 0, height: 0 }),
    extractVideoThumbnail: async () => ({ uri: '', width: 0, height: 0 }),
  },
}

mock.module('~/rn/unsupported', () => ({ noteUnsupported: () => {} }))

mock.module('@mrmeg/nitro-host', () => ({
  SecureStore: {
    getItem: (key: string) => hostMock.secureStore.getItem(key),
    setItem: (key: string, value: string) => hostMock.secureStore.setItem(key, value),
    removeItem: (key: string) => hostMock.secureStore.removeItem(key),
  },
  pickMedia: (options: unknown) => hostMock.pickMedia(options),
  FileSystem: {
    get cacheDirectory() {
      return hostMock.fileSystem.cacheDirectory()
    },
    get documentDirectory() {
      return hostMock.fileSystem.documentDirectory()
    },
    stat: (uri: string) => hostMock.fileSystem.stat(uri),
    readBytes: (uri: string) => hostMock.fileSystem.readBytes(uri),
    writeBytes: (uri: string, data: ArrayBuffer) => hostMock.fileSystem.writeBytes(uri, data),
    delete: (uri: string) => hostMock.fileSystem.delete(uri),
    upload: (
      taskId: string,
      options: { url: string; fileUri: string; method: string; contentType: string; headersJson?: string },
      onProgress?: (progress: { bytesSent: number; totalBytes: number }) => void,
    ) => hostMock.fileSystem.upload(taskId, options, onProgress),
    cancelUpload: (taskId: string) => hostMock.fileSystem.cancelUpload(taskId),
  },
  MediaProcessing: {
    probeImageDimensions: (uri: string) => hostMock.mediaProcessing.probeImageDimensions(uri),
    manipulateImage: (options: {
      uri: string
      resizeWidth?: number
      resizeHeight?: number
      format: string
      compress: number
    }) => hostMock.mediaProcessing.manipulateImage(options),
    extractVideoThumbnail: (uri: string, timeSeconds: number) => hostMock.mediaProcessing.extractVideoThumbnail(uri, timeSeconds),
  },
}))
