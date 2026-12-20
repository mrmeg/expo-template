package com.margelo.nitro.app.host

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Rect
import android.view.LayoutInflater
import android.view.MotionEvent
import android.view.ViewGroup
import android.widget.FrameLayout
import androidx.annotation.OptIn
import androidx.media3.common.Player
import androidx.media3.common.VideoSize
import androidx.media3.common.util.UnstableApi
import androidx.media3.ui.AspectRatioFrameLayout
import androidx.media3.ui.PlayerView
import com.margelo.nitro.core.Callback
import com.margelo.nitro.core.callAndForget
import com.margelo.nitroui.runtime.R

/**
 * Hosts a Media3 `PlayerView` (configured with `surface_type="texture_view"`) inside a
 * Yoga-laid-out container. Explicitly measures, lays out, and clips the `PlayerView` and its
 * internal `AspectRatioFrameLayout` to the Yoga frame so portrait videos capped by `maxHeight`
 * or `cover` zoom never draw taller than the assigned bounds.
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

  private val playerListener = object : Player.Listener {
    override fun onRenderedFirstFrame() {
      if (!didReportFirstFrame) {
        didReportFirstFrame = true
        onFirstFrame?.callAndForget()
      }
      scheduleRelayout()
    }

    override fun onVideoSizeChanged(videoSize: VideoSize) {
      scheduleRelayout()
    }
  }

  private val relayoutRunnable = Runnable {
    relayoutPosted = false
    layoutPlayerView(width, height)
  }

  init {
    setBackgroundColor(Color.BLACK)
    enforceClipping()
    playerView.useController = false
    playerView.resizeMode = AspectRatioFrameLayout.RESIZE_MODE_FIT
    addView(playerView, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
  }

  val surfaceWidthPx: Int get() = playerView.width
  val surfaceHeightPx: Int get() = playerView.height
  val isSurfaceClipped: Boolean get() = clipChildren && playerView.clipChildren

  fun enforceClipping() {
    clipChildren = true
    clipToPadding = true
    playerView.clipChildren = true
    playerView.clipToPadding = true
    for (i in 0 until playerView.childCount) {
      val child = playerView.getChildAt(i)
      if (child is ViewGroup) {
        child.clipChildren = true
        child.clipToPadding = true
      }
    }
  }

  fun applyFrameBounds(w: Int, h: Int) {
    enforceClipping()
    layoutPlayerView(w, h)
  }

  fun setPlayer(player: Player?) {
    if (currentPlayer === player) return
    currentPlayer?.removeListener(playerListener)
    currentPlayer = player
    didReportFirstFrame = false
    playerView.player = player
    player?.addListener(playerListener)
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

  override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
    val w = MeasureSpec.getSize(widthMeasureSpec).coerceAtLeast(0)
    val h = MeasureSpec.getSize(heightMeasureSpec).coerceAtLeast(0)
    setMeasuredDimension(w, h)
    if (w > 0 && h > 0) {
      playerView.measure(
        MeasureSpec.makeMeasureSpec(w, MeasureSpec.EXACTLY),
        MeasureSpec.makeMeasureSpec(h, MeasureSpec.EXACTLY),
      )
    }
    for (i in 0 until childCount) {
      val child = getChildAt(i)
      if (child === playerView) continue
      measureChild(
        child,
        MeasureSpec.makeMeasureSpec(w, MeasureSpec.AT_MOST),
        MeasureSpec.makeMeasureSpec(h, MeasureSpec.AT_MOST),
      )
    }
  }

  override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
    super.onSizeChanged(w, h, oldw, oldh)
    if (w > 0 && h > 0) layoutPlayerView(w, h)
  }

  override fun onLayout(changed: Boolean, left: Int, top: Int, right: Int, bottom: Int) {
    layoutPlayerView((right - left).coerceAtLeast(0), (bottom - top).coerceAtLeast(0))
  }

  override fun dispatchDraw(canvas: Canvas) {
    val save = canvas.save()
    canvas.clipRect(0, 0, width, height)
    super.dispatchDraw(canvas)
    canvas.restoreToCount(save)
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
    enforceClipping()
    playerView.clipBounds = Rect(0, 0, w, h)
    playerView.measure(
      MeasureSpec.makeMeasureSpec(w, MeasureSpec.EXACTLY),
      MeasureSpec.makeMeasureSpec(h, MeasureSpec.EXACTLY),
    )
    playerView.layout(0, 0, w, h)
  }
}
