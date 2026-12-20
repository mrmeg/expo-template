package com.margelo.nitro.app.host

import android.annotation.SuppressLint
import android.view.MotionEvent
import android.view.VelocityTracker
import android.view.View
import android.view.ViewConfiguration
import android.view.inputmethod.InputMethodManager
import android.widget.HorizontalScrollView
import android.widget.ScrollView
import java.util.WeakHashMap
import kotlin.math.abs
import kotlin.math.roundToInt

/**
 * Applies [ScrollOptions] to NitroUI's scroll view, a vertical `ScrollView` whose only child is a
 * `HorizontalScrollView` holding the content. Android's scroll views have no switches for most of these,
 * so a touch listener on both scrollers implements them.
 */
internal object ScrollConfigurator {
  class ScrollState {
    var scrollEnabled = true
    var bounces = true
    var alwaysBounceVertical = false
    var alwaysBounceHorizontal = false
    var keyboardDismissMode = KeyboardDismissMode.NONE
    var pagingEnabled = false
    var refreshTouchListener: View.OnTouchListener? = null
  }

  private val states = WeakHashMap<ScrollView, ScrollState>()

  fun state(scrollView: ScrollView): ScrollState? = states[scrollView]

  private fun horizontal(scrollView: ScrollView): HorizontalScrollView? = scrollView.getChildAt(0) as? HorizontalScrollView

  fun scrollTo(scrollView: ScrollView, x: Double, y: Double, animated: Boolean) {
    val density = scrollView.resources.displayMetrics.density
    val pixelX = (x * density).roundToInt()
    val pixelY = (y * density).roundToInt()
    val inner = horizontal(scrollView)
    val scroll = {
      if (animated) {
        scrollView.smoothScrollTo(0, pixelY)
        inner?.smoothScrollTo(pixelX, 0)
      } else {
        scrollView.scrollTo(0, pixelY)
        inner?.scrollTo(pixelX, 0)
      }
    }
    scroll()
    // Android clamps to the content's laid-out size. Content added in the same frame has none yet, so scroll again
    // once the pending layout pass has run.
    val clamped = scrollView.scrollY != pixelY || (inner != null && inner.scrollX != pixelX)
    if (!animated && clamped && (scrollView.isLayoutRequested || !scrollView.isLaidOut)) {
      scrollView.addOnLayoutChangeListener(object : android.view.View.OnLayoutChangeListener {
        override fun onLayoutChange(v: android.view.View, l: Int, t: Int, r: Int, b: Int, ol: Int, ot: Int, or: Int, ob: Int) {
          v.removeOnLayoutChangeListener(this)
          scroll()
        }
      })
    }
  }

  fun contentOffset(scrollView: ScrollView): ContentOffset {
    val density = scrollView.resources.displayMetrics.density.toDouble()
    val x = horizontal(scrollView)?.scrollX ?: 0
    return ContentOffset(x / density, scrollView.scrollY / density)
  }

  fun apply(options: ScrollSettings, scrollView: ScrollView) {
    val isNew = states[scrollView] == null
    val state = states.getOrPut(scrollView) { ScrollState() }
    options.scrollEnabled?.let { state.scrollEnabled = it }
    options.bounces?.let { state.bounces = it }
    options.alwaysBounceVertical?.let { state.alwaysBounceVertical = it }
    options.alwaysBounceHorizontal?.let { state.alwaysBounceHorizontal = it }
    options.keyboardDismissMode?.let { state.keyboardDismissMode = it }
    options.pagingEnabled?.let { state.pagingEnabled = it }
    // Android draws an edge stretch or glow where iOS bounces.
    scrollView.overScrollMode = overScrollMode(state.bounces, state.alwaysBounceVertical)
    val inner = horizontal(scrollView)
    inner?.overScrollMode = overScrollMode(state.bounces, state.alwaysBounceHorizontal)
    if (isNew) {
      scrollView.setOnTouchListener(ScrollTouchListener(state, vertical = true))
      inner?.setOnTouchListener(ScrollTouchListener(state, vertical = false))
    }
  }

  /** Attaches or clears a pull-to-refresh touch hook without clobbering scroll touch handling. */
  fun setRefreshTouchListener(scrollView: ScrollView, listener: View.OnTouchListener?) {
    val isNew = states[scrollView] == null
    if (isNew && listener == null) return
    val state = states.getOrPut(scrollView) { ScrollState() }
    state.refreshTouchListener = listener
    if (isNew) {
      scrollView.setOnTouchListener(ScrollTouchListener(state, vertical = true))
      horizontal(scrollView)?.setOnTouchListener(ScrollTouchListener(state, vertical = false))
    }
  }

  private fun overScrollMode(bounces: Boolean, always: Boolean) = when {
    !bounces -> View.OVER_SCROLL_NEVER
    always -> View.OVER_SCROLL_ALWAYS
    else -> View.OVER_SCROLL_IF_CONTENT_SCROLLS
  }
}

/** The scroll settings to change; null leaves a setting as it is. */
internal data class ScrollSettings(
  val scrollEnabled: Boolean?,
  val bounces: Boolean?,
  val alwaysBounceVertical: Boolean?,
  val alwaysBounceHorizontal: Boolean?,
  val keyboardDismissMode: KeyboardDismissMode?,
  val pagingEnabled: Boolean?,
)

/**
 * Sees the touches a scroller handles itself: after it takes over a drag, or when no child took the touch.
 * Consuming them stops the scroller from scrolling.
 */
private class ScrollTouchListener(
  private val state: ScrollConfigurator.ScrollState,
  private val vertical: Boolean,
) : View.OnTouchListener {
  private var velocity: VelocityTracker? = null
  private var dismissedKeyboard = false
  private var startOffset = 0
  private var downPosition = 0f

  @SuppressLint("ClickableViewAccessibility")
  override fun onTouch(view: View, event: MotionEvent): Boolean {
    if (!state.scrollEnabled) return true
    if (vertical && state.refreshTouchListener?.onTouch(view, event) == true) {
      return true
    }
    when (event.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        dismissedKeyboard = false
        startOffset = offset(view)
        downPosition = position(event)
        velocity?.recycle()
        velocity = VelocityTracker.obtain()
      }
      MotionEvent.ACTION_MOVE -> {
        // When the scroller takes a drag over from a child, its first event here is a move.
        if (velocity == null) {
          dismissedKeyboard = false
          startOffset = offset(view)
          downPosition = position(event)
          velocity = VelocityTracker.obtain()
        }
        val slop = ViewConfiguration.get(view.context).scaledTouchSlop
        if (!dismissedKeyboard && state.keyboardDismissMode != KeyboardDismissMode.NONE &&
          abs(position(event) - downPosition) > slop) {
          dismissedKeyboard = true
          dismissKeyboard(view)
        }
      }
    }
    velocity?.addMovement(event)
    if (state.pagingEnabled && (event.actionMasked == MotionEvent.ACTION_UP || event.actionMasked == MotionEvent.ACTION_CANCEL)) {
      val tracker = velocity
      tracker?.computeCurrentVelocity(1000)
      val speed = if (tracker == null) 0f else if (vertical) tracker.yVelocity else tracker.xVelocity
      snapToPage(view, speed)
    }
    if (event.actionMasked == MotionEvent.ACTION_UP || event.actionMasked == MotionEvent.ACTION_CANCEL) {
      velocity?.recycle()
      velocity = null
    }
    return false
  }

  private fun position(event: MotionEvent) = if (vertical) event.rawY else event.rawX

  private fun offset(view: View) = if (vertical) view.scrollY else view.scrollX

  // Lets the scroller handle the release, then replaces its fling with a scroll to the nearest page in the
  // direction of the fling. Android has no paging scroll view, so this approximates UIScrollView paging.
  private fun snapToPage(view: View, speed: Float) {
    val page = if (vertical) view.height else view.width
    if (page <= 0) return
    val minimumFling = ViewConfiguration.get(view.context).scaledMinimumFlingVelocity
    val startPage = (startOffset.toFloat() / page).roundToInt()
    view.post {
      val current = offset(view)
      val target = when {
        speed < -minimumFling -> startPage + 1
        speed > minimumFling -> startPage - 1
        else -> (current.toFloat() / page).roundToInt()
      }
      val range = if (view is ScrollView) {
        (view.getChildAt(0)?.height ?: 0) - view.height
      } else {
        ((view as HorizontalScrollView).getChildAt(0)?.width ?: 0) - view.width
      }
      val destination = (target * page).coerceIn(0, maxOf(range, 0))
      if (view is ScrollView) view.smoothScrollTo(0, destination)
      else (view as HorizontalScrollView).smoothScrollTo(destination, 0)
    }
  }

  private fun dismissKeyboard(view: View) {
    val focused = view.rootView.findFocus() ?: return
    val keyboard = view.context.getSystemService(InputMethodManager::class.java)
    keyboard.hideSoftInputFromWindow(focused.windowToken, 0)
    focused.clearFocus()
  }
}
