import { registerView, viewPropsSetters, type SharedViewProps } from 'nitro-ui-renderer'
import type { MediaPlayer } from './MediaPlayer.nitro'
import { VideoSurfaceView as VideoSurfaceViewHybrid } from './VideoSurfaceView.nitro'

export interface VideoSurfaceViewProps extends SharedViewProps {
  player?: MediaPlayer
  contentFit?: 'contain' | 'cover' | 'fill'
  nativeControls?: boolean
  onFirstFrameRender?: () => void
}

declare module 'nitro-ui-renderer' {
  interface ViewDefinitionMap {
    HostVideoSurfaceView: { view: VideoSurfaceViewHybrid; props: VideoSurfaceViewProps }
  }
}

export const VideoSurfaceView = registerView('HostVideoSurfaceView', () => new VideoSurfaceViewHybrid(), {
  ...viewPropsSetters,
  player: (view, player) => { view.setPlayer(player) },
  contentFit: (view, fit) => { view.setContentFit(fit ?? 'contain') },
  nativeControls: (view, enabled) => { view.setNativeControls(enabled ?? false) },
  onFirstFrameRender: (view, callback) => { view.setOnFirstFrameRender(callback) },
})
