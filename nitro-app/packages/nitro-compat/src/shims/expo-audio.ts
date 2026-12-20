/**
 * `expo-audio` backed by `Modules/Host` (`MediaPlayer`: AVPlayer on iOS, Media3 ExoPlayer on Android).
 */
import { useEffect, useRef, useState } from 'react'
import { MediaPlayer, type MediaPlayerState } from '@mrmeg/nitro-host'
import { assetFor } from '~/rn/assets'

export type AudioSource =
  | string
  | number
  | { uri?: string; headers?: Record<string, string>; [key: string]: unknown }
  | null
  | undefined

export interface AudioPlayerOptions {
  updateInterval?: number
}

export interface AudioStatus {
  id: string
  currentTime: number
  duration: number
  playing: boolean
  isLoaded: boolean
  isBuffering: boolean
  didJustFinish: boolean
  mute: boolean
  loop: boolean
  playbackRate: number
  playbackState: string
  timeControlStatus: string
  reasonForWaitingToPlay: string
  shouldCorrectPitch: boolean
  isLive: boolean
  currentOffsetFromLive: number | null
  error: string | null
}

let nextAudioId = 1

function resolveAudioSource(source: AudioSource): { uri: string; headersJson: string | undefined } {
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

function toAudioStatus(id: string, state: MediaPlayerState, shouldCorrectPitch: boolean): AudioStatus {
  const isLoaded = state.status === 'readyToPlay'
  const isError = state.status === 'error'
  return {
    id,
    currentTime: state.currentTime,
    duration: state.isLive ? Number.POSITIVE_INFINITY : state.duration,
    playing: state.playing,
    isLoaded,
    isBuffering: state.isBuffering || state.status === 'loading',
    didJustFinish: state.didJustFinish,
    mute: state.muted,
    loop: state.loop,
    playbackRate: state.playbackRate,
    playbackState: state.status,
    timeControlStatus: state.playing ? 'playing' : 'paused',
    reasonForWaitingToPlay: state.isBuffering ? 'buffering' : '',
    shouldCorrectPitch,
    isLive: state.isLive,
    currentOffsetFromLive: null,
    error: isError ? (state.errorMessage ?? 'Audio failed to load') : null,
  }
}

const INITIAL_NATIVE_STATE: MediaPlayerState = {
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

export class AudioPlayer {
  readonly id: string
  readonly _native: MediaPlayer
  shouldCorrectPitch = true

  private listeners = new Map<string, Set<(status: AudioStatus) => void>>()
  private state: MediaPlayerState = INITIAL_NATIVE_STATE
  private _status: AudioStatus
  private released = false

  constructor(source: AudioSource = null, options?: AudioPlayerOptions) {
    this.id = `audio-${nextAudioId++}`
    this._status = toAudioStatus(this.id, INITIAL_NATIVE_STATE, this.shouldCorrectPitch)
    this._native = new MediaPlayer()
    const intervalMs = options?.updateInterval ?? 500
    this._native.setTimeUpdateInterval(Math.max(0.05, intervalMs / 1000))
    this._native.setOnStateChange(next => this.handleState(next))
    this.replace(source)
  }

  get currentStatus(): AudioStatus {
    return this._status
  }

  get playing(): boolean {
    return this.state.playing
  }

  get paused(): boolean {
    return !this.state.playing
  }

  get isLoaded(): boolean {
    return this.state.status === 'readyToPlay'
  }

  get isBuffering(): boolean {
    return this.state.isBuffering || this.state.status === 'loading'
  }

  get currentTime(): number {
    return this.state.currentTime
  }

  get duration(): number {
    return this.state.isLive ? Number.POSITIVE_INFINITY : this.state.duration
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

  play(): void {
    if (this.released) return
    this._native.play()
  }

  pause(): void {
    if (this.released) return
    this._native.pause()
  }

  replace(source: AudioSource): void {
    if (this.released) return
    const resolved = resolveAudioSource(source)
    this._native.load(resolved.uri, resolved.headersJson)
  }

  seekTo(seconds: number): Promise<void> {
    if (this.released) return Promise.resolve()
    const clamped = Number.isFinite(seconds) ? Math.max(0, seconds) : 0
    return this._native.seekTo(clamped)
  }

  setPlaybackRate(rate: number, pitchCorrectionQuality?: 'low' | 'medium' | 'high'): void {
    if (this.released) return
    const safe = Number.isFinite(rate) && rate > 0 ? rate : 1
    this.shouldCorrectPitch = pitchCorrectionQuality !== 'low'
    this._native.setPlaybackRate(safe, this.shouldCorrectPitch)
  }

  setActiveForLockScreen(_active: boolean, _metadata?: { title?: string; artist?: string; artworkUrl?: string }): void {
    // Lock screen Now Playing metadata is not wired on NitroUI yet.
  }

  remove(): void {
    this.release()
  }

  release(): void {
    if (this.released) return
    this.released = true
    this.listeners.clear()
    this._native.setOnStateChange(undefined)
    this._native.release()
  }

  addListener(name: string, listener: (status: AudioStatus) => void): { remove(): void } {
    let set = this.listeners.get(name)
    if (set === undefined) {
      set = new Set()
      this.listeners.set(name, set)
    }
    set.add(listener)
    if (name === 'playbackStatusUpdate' && this._status.error !== null) {
      const snapshot = this._status
      queueMicrotask(() => {
        if (set.has(listener) && !this.released) listener(snapshot)
      })
    }
    return { remove: () => set.delete(listener) }
  }

  removeListener(name: string, listener: (status: AudioStatus) => void): void {
    this.listeners.get(name)?.delete(listener)
  }

  removeAllListeners(name?: string): void {
    if (name === undefined) this.listeners.clear()
    else this.listeners.delete(name)
  }

  private handleState(next: MediaPlayerState): void {
    if (this.released) return
    this.state = next
    const status = toAudioStatus(this.id, next, this.shouldCorrectPitch)
    this._status = status
    const set = this.listeners.get('playbackStatusUpdate')
    if (!set || set.size === 0) return
    for (const listener of [...set]) {
      listener(status)
    }
  }
}

function sourceKey(source: AudioSource): string {
  const { uri, headersJson } = resolveAudioSource(source)
  return `${uri}\0${headersJson ?? ''}`
}

export function useAudioPlayer(source?: AudioSource, options?: AudioPlayerOptions): AudioPlayer {
  const [player] = useState(() => new AudioPlayer(source ?? null, options))
  const key = sourceKey(source)
  const lastKey = useRef(key)

  useEffect(() => {
    if (lastKey.current !== key) {
      lastKey.current = key
      player.replace(source ?? null)
    }
  }, [key, player, source])

  useEffect(() => () => player.release(), [player])

  return player
}

export function useAudioPlayerStatus(player: AudioPlayer): AudioStatus {
  const [status, setStatus] = useState<AudioStatus>(() => player.currentStatus)

  useEffect(() => {
    setStatus(player.currentStatus)
    const subscription = player.addListener('playbackStatusUpdate', setStatus)
    return () => subscription.remove()
  }, [player])

  return status
}

export function createAudioPlayer(source?: AudioSource, options?: AudioPlayerOptions): AudioPlayer {
  return new AudioPlayer(source ?? null, options)
}

export function setAudioModeAsync(_mode?: unknown): Promise<void> {
  return Promise.resolve()
}

export function setIsAudioActiveAsync(_active?: boolean): Promise<void> {
  return Promise.resolve()
}
