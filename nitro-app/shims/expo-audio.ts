/**
 * `expo-audio`. NitroUI 0.6.1 plays no audio, so a player never loads; the
 * kit's `AudioPlayer` draws its controls and stays at 0:00.
 */
import { useState } from 'react'
import { noteUnsupported } from '~/rn/unsupported'

export type AudioSource = string | number | { uri?: string; [key: string]: unknown } | null

export interface AudioStatus {
  id: number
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
}

export class AudioPlayer {
  id = 0
  playing = false
  muted = false
  loop = false
  paused = true
  isLoaded = false
  isBuffering = false
  currentTime = 0
  duration = 0
  volume = 1
  playbackRate = 1
  shouldCorrectPitch = false
  play(): void {
    noteUnsupported('Audio playback', 'NitroUI has no audio player')
  }
  pause(): void {}
  replace(_source: AudioSource): void {}
  seekTo(_seconds: number): Promise<void> {
    return Promise.resolve()
  }
  setPlaybackRate(_rate: number): void {}
  remove(): void {}
  release(): void {}
  addListener(_name: string, _listener: (status: AudioStatus) => void): { remove(): void } {
    return { remove() {} }
  }
  removeAllListeners(): void {}
}

export function useAudioPlayer(_source?: AudioSource, _options?: unknown): AudioPlayer {
  const [player] = useState(() => new AudioPlayer())
  return player
}

export function useAudioPlayerStatus(player: AudioPlayer): AudioStatus {
  return {
    id: player.id, currentTime: 0, duration: 0, playing: false, isLoaded: false, isBuffering: false, didJustFinish: false,
    mute: false, loop: false, playbackRate: 1, playbackState: 'idle', timeControlStatus: 'paused', reasonForWaitingToPlay: '', shouldCorrectPitch: false,
  }
}

export function createAudioPlayer(_source?: AudioSource): AudioPlayer {
  return new AudioPlayer()
}

export function setAudioModeAsync(): Promise<void> {
  return Promise.resolve()
}
export function setIsAudioActiveAsync(): Promise<void> {
  return Promise.resolve()
}
