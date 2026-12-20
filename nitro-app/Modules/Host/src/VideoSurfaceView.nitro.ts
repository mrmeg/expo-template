import { Android, iOS } from 'nitro-core'
import type { View } from 'nitro-ui-renderer/hybrids'
import type { MediaPlayer } from './MediaPlayer.nitro'

export * from '#nitro/VideoSurfaceView'

/** A native video surface (AVPlayerLayer / AVPlayerViewController on iOS, Media3 PlayerView on Android). */
@iOS({ language: 'swift', implementation: { className: 'HybridVideoSurfaceView' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridVideoSurfaceView' } })
export declare class VideoSurfaceView extends View {
  public constructor()

  setPlayer(player: MediaPlayer | undefined): void
  /** 'contain' | 'cover' | 'fill' */
  setContentFit(fit: string): void
  setNativeControls(enabled: boolean): void
  setOnFirstFrameRender(callback: (() => void) | undefined): void
}
