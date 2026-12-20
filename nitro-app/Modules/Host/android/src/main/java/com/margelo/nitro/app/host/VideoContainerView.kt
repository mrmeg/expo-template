package com.margelo.nitro.app.host

import android.content.Context
import android.graphics.Color
import android.view.LayoutInflater
import android.view.MotionEvent
import android.widget.FrameLayout
import androidx.annotation.OptIn
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.ui.AspectRatioFrameLayout
import androidx.media3.ui.PlayerView
import com.margelo.nitro.core.Callback
import com.margelo.nitro.core.callAndForget
import com.margelo.nitroui.runtime.R

/**
 * Hosts a Media3 `PlayerView` (configured with `surface_type="texture_view"`) inside a
 * Yoga-laid-out container. Explicitly measures and lays out the `PlayerView` whenever the
 * container bounds or internal aspect ratio change.
 */
@OptIn(UnstableApi::class)
internal class VideoContainerView(context: Context) : FrameLayout(context) {
  private val playerView: PlayerView =
    LayoutInflater.from(context).inflate(R.layout.host_player_view, this, false) as PlayerView

  private var currentPlayer: Player? = null
  private var nativeControls: Boolean = false
  private var onFirstFrame: Callback<() -> Unit>? = null
  private var didReportFirstFrame: Boolean = false
  private var relayoutPosted: Boolean = false

  private val firstFrameListener = object : Player.Listener {
    override fun onRenderedFirstFrame() {
      if (!didReportFirstFrame) {
        didReportFirstFrame = true
        onFirstFrame?.callAndForget()
      }
      scheduleRelayout()
    }
  }

  private val relayoutRunnable = Runnable {
    relayoutPosted = false
    layoutPlayerView(width, height)
  }

  init {
    setBackgroundColor(Color.BLACK)
    clipChildren = true
    clipToPadding = true
    playerView.useController = false
    playerView.resizeMode = AspectRatioFrameLayout.RESIZE_MODE_FIT
    addView(playerView, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
  }

  fun setPlayer(player: Player?) {
    if (currentPlayer === player) return
    currentPlayer?.removeListener(firstFrameListener)
    currentPlayer = player
    didReportFirstFrame = false
    playerView.player = player
    player?.addListener(firstFrameListener)
    scheduleRelayout()
  }

  fun setContentFit(fit: String) {
    playerView.resizeMode = when (fit) {
      "cover" -> AspectRatioFrameLayout.RESIZE_MODE_ZOOM
      "fill" -> AspectRatioFrameLayout.RESIZE_MODE_FILL
      else -> AspectRatioFrameLayout.RESIZE_MODE_FIT
    }
    scheduleRelayout()
  }

  fun setNativeControls(enabled: Boolean) {
    nativeControls = enabled
    playerView.useController = enabled
    if (!enabled) {
      playerView.hideController()
    }
    scheduleRelayout()
  }

  fun setOnFirstFrameRender(callback: Callback<() -> Unit>?) {
    onFirstFrame = callback
  }

  override fun onInterceptTouchEvent(ev: MotionEvent?): Boolean {
    // When custom or no controls are used, let touches pass through to the JS overlay controls.
    return if (nativeControls) super.onInterceptTouchEvent(ev) else false
  }

  override fun onTouchEvent(event: MotionEvent?): Boolean {
    return if (nativeControls) super.onTouchEvent(event) else false
  }

  override fun onLayout(changed: Boolean, left: Int, top: Int, right: Int, bottom: Int) {
    layoutPlayerView(right - left, bottom - top)
  }

  override fun requestLayout() {
    super.requestLayout()
    scheduleRelayout()
  }

  override fun onDetachedFromWindow() {
    super.onDetachedFromWindow()
    removeCallbacks(relayoutRunnable)
    relayoutPosted = false
  }

  private fun scheduleRelayout() {
    if (relayoutPosted) return
    relayoutPosted = true
    post(relayoutRunnable)
  }

  private fun layoutPlayerView(w: Int, h: Int) {
    if (w <= 0 || h <= 0) return
    playerView.measure(
      MeasureSpec.makeMeasureSpec(w, MeasureSpec.EXACTLY),
      MeasureSpec.makeMeasureSpec(h, MeasureSpec.EXACTLY),
    )
    playerView.layout(0, 0, w, h)
  }
}
