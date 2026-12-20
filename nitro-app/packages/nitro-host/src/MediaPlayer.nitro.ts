import { Android, iOS, type HybridObject } from 'nitro-core'
import type { MediaPlayerState } from './types/MediaPlayerState'

export * from '#nitro/MediaPlayer'

/** Native AVPlayer (iOS) / Media3 ExoPlayer (Android) backing both video and audio playback. */
@iOS({ language: 'swift', implementation: { className: 'HybridMediaPlayer' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridMediaPlayer' } })
export declare class MediaPlayer extends HybridObject {
  public constructor()

  /**
   * Loads a media source: `http(s)://`, `file://`, `bundled-media:<name>`, or empty string to clear.
   * Optional JSON-encoded Record<string, string> HTTP headers.
   */
  load(uri: string, headersJson: string | undefined): void
  play(): void
  pause(): void
  seekTo(seconds: number): Promise<void>
  setMuted(muted: boolean): void
  setLoop(loop: boolean): void
  setVolume(volume: number): void
  setPlaybackRate(rate: number, shouldCorrectPitch: boolean): void
  /** Interval in seconds for periodic time/state callbacks; 0 disables periodic ticks. */
  setTimeUpdateInterval(intervalSeconds: number): void
  selectSubtitleTrack(trackId: string | undefined): void
  getState(): MediaPlayerState
  setOnStateChange(callback: ((state: MediaPlayerState) => void) | undefined): void
  release(): void
}
