package com.margelo.nitro.app.host

import com.margelo.nitro.core.Callback
import com.margelo.nitro.renderer.AndroidHost
import com.margelo.nitro.renderer.NativeView
import com.margelo.nitro.renderer.ViewOperations
import com.margelo.nitro.renderer.ViewState

/** Native video surface registered with NitroUI's renderer. */
class HybridVideoSurfaceView
private constructor(
  private val container: VideoContainerView,
  override val nativeState: ViewState,
) : HybridVideoSurfaceViewSpec(), NativeView, ViewOperations by nativeState {
  init {
    nativeState.bind(this)
  }

  override fun setPlayer(player: HybridMediaPlayerSpec?) {
    val mediaPlayer = player as? HybridMediaPlayer
    container.setPlayer(mediaPlayer?.exoPlayer)
  }

  override fun setContentFit(fit: String) {
    container.setContentFit(fit)
  }

  override fun setNativeControls(enabled: Boolean) {
    container.setNativeControls(enabled)
  }

  override fun setOnFirstFrameRender(callback: Callback<() -> Unit>?) {
    container.setOnFirstFrameRender(callback)
  }

  companion object : HybridVideoSurfaceViewSpec.Companion {
    override fun constructor(): HybridVideoSurfaceView {
      val container = VideoContainerView(AndroidHost.context)
      return HybridVideoSurfaceView(container, ViewState(container))
    }
  }
}
