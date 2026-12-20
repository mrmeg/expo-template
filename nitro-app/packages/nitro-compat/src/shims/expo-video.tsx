/**
 * `expo-video` backed by `Modules/Host` (`MediaPlayer` + `VideoSurfaceView`:
 * AVPlayer/AVPlayerLayer/AVPlayerViewController on iOS, Media3 ExoPlayer/PlayerView on Android).
 */
import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react'
import { FileSystem, MediaPlayer, MediaProcessing, VideoSurfaceView, type MediaPlayerState } from '@mrmeg/nitro-host'
import { assetFor } from '~/rn/assets'
import { hostStyle } from '~/rn/style'

export type VideoSource =
  | string
  | number
  | { uri?: string; headers?: Record<string, string>; metadata?: Record<string, unknown>; [key: string]: unknown }
  | null
  | undefined

export type VideoPlayerStatus = 'idle' | 'loading' | 'readyToPlay' | 'error'

export interface SubtitleTrack {
  id: string
  language: string
  label: string
}

export interface VideoTrack {
  id: string
  size: { width: number; height: number }
}

export interface VideoThumbnail {
  uri: string
  width: number
  height: number
  requestedTime: number
  actualTime: number
  release(): void
}

type Listener = (payload: never) => void

const EMPTY_STATE: MediaPlayerState = {
  status: 'idle',
  playing: false,
  isBuffering: false,
  muted: false,
  loop: false,
  volume: 1,
  playbackRate: 1,
  currentTime: 0,
  duration: 0,
  bufferedPosition: 0,
  isLive: false,
  didJustFinish: false,
  videoWidth: 0,
  videoHeight: 0,
  hasVideoTrack: false,
  errorMessage: undefined,
  subtitleTracksJson: undefined,
  selectedSubtitleTrackId: undefined,
}

function resolveVideoSource(source: VideoSource): { uri: string; headersJson: string | undefined } {
  if (source === null || source === undefined) return { uri: '', headersJson: undefined }
  if (typeof source === 'string') return { uri: source, headersJson: undefined }
  if (typeof source === 'number') {
    const asset = assetFor(source)
    return { uri: typeof asset === 'string' ? asset : '', headersJson: undefined }
  }
  if (typeof (source as { default?: unknown }).default === 'string') {
    return { uri: (source as { default: string }).default, headersJson: undefined }
  }
  const uri = typeof source.uri === 'string' ? source.uri : ''
  const headersJson = source.headers && Object.keys(source.headers).length > 0 ? JSON.stringify(source.headers) : undefined
  return { uri, headersJson }
}

function parseSubtitleTracks(json: string | undefined): SubtitleTrack[] {
  if (!json) return []
  try {
    const parsed = JSON.parse(json) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((entry): entry is Record<string, unknown> => typeof entry === 'object' && entry !== null)
      .map(entry => ({
        id: String(entry.id ?? ''),
        language: String(entry.language ?? ''),
        label: String(entry.label ?? ''),
      }))
  } catch {
    return []
  }
}

export class VideoPlayer {
  readonly _native: MediaPlayer
  staysActiveInBackground = false
  showNowPlayingNotification = false
  allowsExternalPlayback = false

  private listeners = new Map<string, Set<Listener>>()
  private state: MediaPlayerState = EMPTY_STATE
  private currentSource: VideoSource = null
  private sourceUri = ''
  private _timeUpdateInterval = 0
  private emittedSourceLoad = false
  private lastVideoSizeKey = ''
  private lastSubtitlesJson: string | undefined = undefined
  private released = false

  constructor(source: VideoSource = null) {
    this._native = new MediaPlayer()
    this._native.setOnStateChange(next => this.handleState(next))
    this.replace(source)
  }

  get status(): VideoPlayerStatus {
    const s = this.state.status
    if (s === 'loading' || s === 'readyToPlay' || s === 'error') return s
    return 'idle'
  }

  get playing(): boolean {
    return this.state.playing
  }

  get muted(): boolean {
    return this.state.muted
  }

  set muted(value: boolean) {
    if (this.released) return
    this.state = { ...this.state, muted: Boolean(value) }
    this._native.setMuted(Boolean(value))
  }

  get loop(): boolean {
    return this.state.loop
  }

  set loop(value: boolean) {
    if (this.released) return
    this.state = { ...this.state, loop: Boolean(value) }
    this._native.setLoop(Boolean(value))
  }

  get volume(): number {
    return this.state.volume
  }

  set volume(value: number) {
    if (this.released) return
    const clamped = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 1))
    this.state = { ...this.state, volume: clamped }
    this._native.setVolume(clamped)
  }

  get playbackRate(): number {
    return this.state.playbackRate
  }

  set playbackRate(value: number) {
    if (this.released) return
    const safe = Number.isFinite(value) && value > 0 ? value : 1
    this.state = { ...this.state, playbackRate: safe }
    this._native.setPlaybackRate(safe, true)
  }

  get currentTime(): number {
    return this.state.currentTime
  }

  set currentTime(seconds: number) {
    if (this.released) return
    const clamped = Number.isFinite(seconds) ? Math.max(0, seconds) : 0
    this.state = { ...this.state, currentTime: clamped }
    void this._native.seekTo(clamped)
  }

  get duration(): number {
    if (this.state.isLive) return Number.POSITIVE_INFINITY
    return this.state.duration
  }

  get isLive(): boolean {
    return this.state.isLive
  }

  get bufferedPosition(): number {
    return this.state.bufferedPosition
  }

  get timeUpdateEventInterval(): number {
    return this._timeUpdateInterval
  }

  set timeUpdateEventInterval(seconds: number) {
    if (this.released) return
    const next = Number.isFinite(seconds) && seconds > 0 ? seconds : 0
    this._timeUpdateInterval = next
    this._native.setTimeUpdateInterval(next)
  }

  get videoTrack(): VideoTrack | null {
    if (!this.state.hasVideoTrack || this.state.videoWidth <= 0 || this.state.videoHeight <= 0) return null
    return {
      id: '0',
      size: { width: this.state.videoWidth, height: this.state.videoHeight },
    }
  }

  get availableSubtitleTracks(): SubtitleTrack[] {
    return parseSubtitleTracks(this.state.subtitleTracksJson)
  }

  get subtitleTrack(): SubtitleTrack | null {
    const id = this.state.selectedSubtitleTrackId
    if (!id) return null
    return this.availableSubtitleTracks.find(track => track.id === id) ?? null
  }

  set subtitleTrack(track: SubtitleTrack | null) {
    if (this.released) return
    this._native.selectSubtitleTrack(track?.id)
  }

  play(): void {
    if (this.released) return
    this._native.play()
  }

  pause(): void {
    if (this.released) return
    this._native.pause()
  }

  replay(): void {
    if (this.released) return
    void this._native.seekTo(0)
    this._native.play()
  }

  seekBy(seconds: number): void {
    if (this.released) return
    const target = Math.max(0, this.currentTime + (Number.isFinite(seconds) ? seconds : 0))
    void this._native.seekTo(target)
  }

  replace(source: VideoSource): void {
    if (this.released) return
    this.currentSource = source
    this.emittedSourceLoad = false
    this.lastVideoSizeKey = ''
    this.lastSubtitlesJson = undefined
    const resolved = resolveVideoSource(source)
    this.sourceUri = resolved.uri
    this._native.load(resolved.uri, resolved.headersJson)
  }

  async replaceAsync(source: VideoSource): Promise<void> {
    this.replace(source)
  }

  release(): void {
    if (this.released) return
    this.released = true
    this.listeners.clear()
    this._native.setOnStateChange(undefined)
    this._native.release()
  }

  async generateThumbnailsAsync(times: number | number[] = 0): Promise<VideoThumbnail[]> {
    if (this.released || !this.sourceUri) return []
    const list = Array.isArray(times) ? times : [times]
    const results: VideoThumbnail[] = []
    for (const t of list) {
      try {
        const extracted = await MediaProcessing.extractVideoThumbnail(this.sourceUri, Number.isFinite(t) ? Math.max(0, t) : 0)
        results.push({
          uri: extracted.uri,
          width: extracted.width,
          height: extracted.height,
          requestedTime: t,
          actualTime: t,
          release: () => FileSystem.delete(extracted.uri),
        })
      } catch {
        // Match expo-video behavior: skip frames that cannot be extracted at a timestamp.
      }
    }
    return results
  }

  addListener(name: string, listener: Listener): { remove(): void } {
    let set = this.listeners.get(name)
    if (set === undefined) {
      set = new Set()
      this.listeners.set(name, set)
    }
    set.add(listener)
    return { remove: () => set.delete(listener) }
  }

  removeListener(name: string, listener: Listener): void {
    this.listeners.get(name)?.delete(listener)
  }

  removeAllListeners(name?: string): void {
    if (name === undefined) this.listeners.clear()
    else this.listeners.delete(name)
  }

  private emit(name: string, payload: unknown): void {
    const set = this.listeners.get(name)
    if (!set || set.size === 0) return
    for (const listener of [...set]) {
      listener(payload as never)
    }
  }

  private handleState(next: MediaPlayerState): void {
    if (this.released) return
    const prev = this.state
    this.state = next

    if (next.status !== prev.status || (next.status === 'error' && next.errorMessage !== prev.errorMessage)) {
      this.emit('statusChange', {
        status: this.status,
        oldStatus: prev.status,
        error: next.status === 'error' ? { message: next.errorMessage ?? 'Video failed to load' } : undefined,
      })
    }

    if (next.status === 'readyToPlay' && !this.emittedSourceLoad) {
      this.emittedSourceLoad = true
      const videoTrack = this.videoTrack
      this.emit('sourceLoad', {
        videoSource: this.currentSource,
        duration: this.duration,
        availableVideoTracks: videoTrack ? [videoTrack] : [],
        availableSubtitleTracks: this.availableSubtitleTracks,
        availableAudioTracks: [],
      })
    }

    if (next.hasVideoTrack && next.videoWidth > 0 && next.videoHeight > 0) {
      const key = `${next.videoWidth}x${next.videoHeight}`
      if (key !== this.lastVideoSizeKey) {
        this.lastVideoSizeKey = key
        this.emit('videoTrackChange', { videoTrack: this.videoTrack })
      }
    }

    if (next.playing !== prev.playing) {
      this.emit('playingChange', { isPlaying: next.playing, oldIsPlaying: prev.playing })
    }

    if (next.muted !== prev.muted) {
      this.emit('mutedChange', { muted: next.muted, oldMuted: prev.muted })
    }

    if (next.subtitleTracksJson !== this.lastSubtitlesJson) {
      this.lastSubtitlesJson = next.subtitleTracksJson
      this.emit('availableSubtitleTracksChange', { availableSubtitleTracks: this.availableSubtitleTracks })
    }

    if (next.selectedSubtitleTrackId !== prev.selectedSubtitleTrackId) {
      this.emit('subtitleTrackChange', { subtitleTrack: this.subtitleTrack })
    }

    if (next.didJustFinish && !prev.didJustFinish) {
      this.emit('playToEnd', {})
    }

    if (this._timeUpdateInterval > 0 && (next.currentTime !== prev.currentTime || next.bufferedPosition !== prev.bufferedPosition || next.playing)) {
      this.emit('timeUpdate', {
        currentTime: next.currentTime,
        bufferedPosition: next.bufferedPosition,
        currentLiveTimestamp: null,
        currentOffsetFromLive: null,
      })
    }
  }
}

function sourceKey(source: VideoSource): string {
  const { uri, headersJson } = resolveVideoSource(source)
  return `${uri}\0${headersJson ?? ''}`
}

export function useVideoPlayer(source: VideoSource, setup?: (player: VideoPlayer) => void): VideoPlayer {
  const [player] = useState(() => {
    const created = new VideoPlayer(source)
    setup?.(created)
    return created
  })

  const key = sourceKey(source)
  const lastKey = useRef(key)
  useEffect(() => {
    if (lastKey.current !== key) {
      lastKey.current = key
      player.replace(source)
    }
  }, [key, player, source])

  useEffect(() => () => player.release(), [player])

  return player
}

export function createVideoPlayer(source: VideoSource = null): VideoPlayer {
  return new VideoPlayer(source)
}

export interface VideoViewHandle {
  enterFullscreen(): Promise<void>
  exitFullscreen(): Promise<void>
  startPictureInPicture(): Promise<void>
  stopPictureInPicture(): Promise<void>
}

export interface VideoViewProps {
  player?: VideoPlayer
  style?: unknown
  contentFit?: 'contain' | 'cover' | 'fill'
  nativeControls?: boolean
  onFirstFrameRender?: () => void
  onFullscreenEnter?: () => void
  onFullscreenExit?: () => void
  children?: ReactNode
  ref?: Ref<VideoViewHandle>
  [prop: string]: unknown
}

export function VideoView({
  player,
  style,
  contentFit = 'contain',
  nativeControls = false,
  onFirstFrameRender,
  children,
  ref,
}: VideoViewProps) {
  const host = hostStyle([{ backgroundColor: '#000000' }, style])

  useImperativeHandle(
    ref,
    () => ({
      enterFullscreen: async () => {},
      exitFullscreen: async () => {},
      startPictureInPicture: async () => {},
      stopPictureInPicture: async () => {},
    }),
    [],
  )

  return (
    <VideoSurfaceView
      layout={{ ...host.layout, overflow: 'hidden' }}
      style={host.style as never}
      rn={host.extras}
      player={player?._native}
      contentFit={contentFit}
      nativeControls={nativeControls}
      onFirstFrameRender={onFirstFrameRender}
      isUserInteractionEnabled={nativeControls}
    >
      {children}
    </VideoSurfaceView>
  )
}

export function isPictureInPictureSupported(): boolean {
  return false
}
