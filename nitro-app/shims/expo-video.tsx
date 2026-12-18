/**
 * `expo-video`. NitroUI 0.6.1 has no video view, so a player never starts:
 * its status stays `idle` and the view draws a dark frame. The kit's `Video`
 * still shows its poster, controls and layout around it.
 */
import { useState, type ReactNode, type Ref } from 'react'
import { View } from '~/rn/View'
import { noteUnsupported } from '~/rn/unsupported'

export type VideoSource = string | number | { uri?: string; metadata?: Record<string, unknown>; [key: string]: unknown } | null
export type VideoPlayerStatus = 'idle' | 'loading' | 'readyToPlay' | 'error'
export interface SubtitleTrack {
  id: string
  language: string
  label: string
}

type Listener = (payload: never) => void

export class VideoPlayer {
  playing = false
  muted = false
  loop = false
  volume = 1
  currentTime = 0
  duration = 0
  bufferedPosition = 0
  playbackRate = 1
  status: VideoPlayerStatus = 'idle'
  timeUpdateEventInterval = 0
  staysActiveInBackground = false
  showNowPlayingNotification = false
  allowsExternalPlayback = false
  availableSubtitleTracks: SubtitleTrack[] = []
  subtitleTrack: SubtitleTrack | null = null
  private listeners = new Map<string, Set<Listener>>()

  play(): void {
    noteUnsupported('Video playback', 'NitroUI has no video view')
  }
  pause(): void {}
  replay(): void {}
  seekBy(_seconds: number): void {}
  replace(_source: VideoSource): void {}
  replaceAsync(_source: VideoSource): Promise<void> {
    return Promise.resolve()
  }
  release(): void {}
  generateThumbnailsAsync(): Promise<never[]> {
    return Promise.resolve([])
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
  removeAllListeners(name: string): void {
    this.listeners.delete(name)
  }
}

export function useVideoPlayer(_source: VideoSource, setup?: (player: VideoPlayer) => void): VideoPlayer {
  const [player] = useState(() => {
    const created = new VideoPlayer()
    setup?.(created)
    return created
  })
  return player
}

export function createVideoPlayer(_source: VideoSource): VideoPlayer {
  return new VideoPlayer()
}

export function VideoView(props: { style?: unknown; children?: ReactNode; ref?: Ref<unknown>; [prop: string]: unknown }) {
  return <View style={[{ backgroundColor: '#000000' }, props.style]}>{props.children}</View>
}

export function isPictureInPictureSupported(): boolean {
  return false
}
