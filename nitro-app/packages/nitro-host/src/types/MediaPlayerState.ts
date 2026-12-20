export interface MediaPlayerState {
  /** 'idle' | 'loading' | 'readyToPlay' | 'error' */
  status: string
  playing: boolean
  isBuffering: boolean
  muted: boolean
  loop: boolean
  volume: number
  playbackRate: number
  currentTime: number
  duration: number
  bufferedPosition: number
  isLive: boolean
  didJustFinish: boolean
  videoWidth: number
  videoHeight: number
  hasVideoTrack: boolean
  errorMessage?: string
  /** JSON-encoded array of { id: string, language: string, label: string }. */
  subtitleTracksJson?: string
  selectedSubtitleTrackId?: string
}
