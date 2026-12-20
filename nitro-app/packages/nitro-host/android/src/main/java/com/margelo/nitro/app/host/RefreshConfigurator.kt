package com.margelo.nitro.app.host

import android.annotation.SuppressLint
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.widget.FrameLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import com.margelo.nitro.core.Callback
import com.margelo.nitro.core.callAndForget
import java.lang.ref.WeakReference
import java.util.WeakHashMap
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Attaches native pull-to-refresh gesture handling and a Material circular `ProgressBar`
 * overlay indicator to NitroUI's `ScrollView` (`NitroScrollView`) without reparenting the view
 * away from Yoga's `ViewState`.
 */
internal object RefreshConfigurator {
  private class RefreshBinding(
    scrollView: ScrollView,
    var onRefresh: Callback<() -> Unit>,
  ) : View.OnTouchListener {
    private val scrollRef = WeakReference(scrollView)
    private val density = scrollView.resources.displayMetrics.density
    private val touchSlop = ViewConfiguration.get(scrollView.context).scaledTouchSlop
    private val badgeSizePx = (40 * density).roundToInt()
    private val spinnerSizePx = (24 * density).roundToInt()
    private val triggerDistancePx = 64f * density
    private val maxPullPx = 96f * density
    private val restingTopPx = (16 * density).roundToInt()

    private val progressBar = ProgressBar(scrollView.context, null, android.R.attr.progressBarStyleSmall).apply {
      isIndeterminate = true
    }

    private val badge = FrameLayout(scrollView.context).apply {
      val bg = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(Color.WHITE)
      }
      background = bg
      elevation = 4f * density
      val lp = FrameLayout.LayoutParams(spinnerSizePx, spinnerSizePx, Gravity.CENTER)
      addView(progressBar, lp)
    }

    var refreshing: Boolean = false
    var tintColor: Int? = null
    private var attachedToOverlay = false
    private var trackingPull = false
    private var pulling = false
    private var startRawY = 0f
    private var currentTopPx = restingTopPx

    val layoutListener = View.OnLayoutChangeListener { v, _, _, _, _, _, _, _, _ ->
      if (attachedToOverlay) {
        layoutBadge(v, currentTopPx)
      }
    }

    fun update(refreshing: Boolean, tintColor: Int?, onRefresh: Callback<() -> Unit>) {
      this.onRefresh = onRefresh
      this.tintColor = tintColor
      this.refreshing = refreshing
      val color = tintColor ?: Color.BLACK
      progressBar.indeterminateTintList = ColorStateList.valueOf(color)
      val scrollView = scrollRef.get() ?: return
      if (refreshing) {
        showBadge(scrollView, restingTopPx, 1f)
      } else if (!pulling) {
        hideBadge(scrollView)
      }
    }

    fun detach() {
      val scrollView = scrollRef.get()
      if (scrollView != null) {
        hideBadge(scrollView)
        scrollView.removeOnLayoutChangeListener(layoutListener)
      }
      trackingPull = false
      pulling = false
      refreshing = false
    }

    @SuppressLint("ClickableViewAccessibility")
    override fun onTouch(view: View, event: MotionEvent): Boolean {
      val scrollView = view as? ScrollView ?: return false
      if (refreshing) return false

      when (event.actionMasked) {
        MotionEvent.ACTION_DOWN -> {
          if (scrollView.scrollY == 0) {
            trackingPull = true
            pulling = false
            startRawY = event.rawY
          } else {
            trackingPull = false
            pulling = false
          }
          return false
        }
        MotionEvent.ACTION_MOVE -> {
          if (!trackingPull) {
            if (scrollView.scrollY == 0) {
              trackingPull = true
              startRawY = event.rawY
            } else {
              return false
            }
          }
          if (scrollView.scrollY > 0) {
            if (pulling) {
              pulling = false
              hideBadge(scrollView)
            }
            trackingPull = false
            return false
          }
          val dy = event.rawY - startRawY
          if (dy > touchSlop) {
            pulling = true
            val pull = min(dy * 0.5f, maxPullPx)
            val top = (pull - badgeSizePx * 0.5f).roundToInt().coerceAtLeast(0)
            val alpha = (dy / triggerDistancePx).coerceIn(0.15f, 1f)
            showBadge(scrollView, top, alpha)
            return true
          } else if (pulling && dy <= 0f) {
            pulling = false
            hideBadge(scrollView)
            return false
          }
          return false
        }
        MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
          val wasPulling = pulling
          val dy = event.rawY - startRawY
          trackingPull = false
          pulling = false
          if (wasPulling) {
            if (event.actionMasked == MotionEvent.ACTION_UP && dy >= triggerDistancePx) {
              refreshing = true
              showBadge(scrollView, restingTopPx, 1f)
              onRefresh.callAndForget()
            } else {
              hideBadge(scrollView)
            }
          }
          return false
        }
      }
      return false
    }

    private fun showBadge(scrollView: ScrollView, topPx: Int, alpha: Float) {
      currentTopPx = topPx
      badge.alpha = alpha
      if (!attachedToOverlay) {
        scrollView.overlay.add(badge)
        attachedToOverlay = true
      }
      layoutBadge(scrollView, topPx)
      scrollView.invalidate()
    }

    private fun hideBadge(scrollView: ScrollView) {
      if (!attachedToOverlay) return
      scrollView.overlay.remove(badge)
      attachedToOverlay = false
      scrollView.invalidate()
    }

    private fun layoutBadge(host: View, topPx: Int) {
      val hostWidth = host.width
      if (hostWidth <= 0) return
      val left = ((hostWidth - badgeSizePx) / 2).coerceAtLeast(0)
      val exact = View.MeasureSpec.makeMeasureSpec(badgeSizePx, View.MeasureSpec.EXACTLY)
      badge.measure(exact, exact)
      badge.layout(left, topPx, left + badgeSizePx, topPx + badgeSizePx)
    }
  }

  private val bindings = WeakHashMap<ScrollView, RefreshBinding>()

  fun set(
    scrollView: ScrollView,
    refreshing: Boolean,
    tintColor: Int?,
    onRefresh: Callback<() -> Unit>,
  ) {
    val existing = bindings[scrollView]
    val binding = if (existing != null) {
      existing
    } else {
      val created = RefreshBinding(scrollView, onRefresh)
      bindings[scrollView] = created
      scrollView.addOnLayoutChangeListener(created.layoutListener)
      ScrollConfigurator.setRefreshTouchListener(scrollView, created)
      created
    }
    binding.update(refreshing, tintColor, onRefresh)
  }

  fun clear(scrollView: ScrollView) {
    val binding = bindings.remove(scrollView) ?: return
    binding.detach()
    ScrollConfigurator.setRefreshTouchListener(scrollView, null)
  }

  fun hasRefreshControl(scrollView: ScrollView): Boolean = bindings[scrollView] != null

  fun isRefreshing(scrollView: ScrollView): Boolean = bindings[scrollView]?.refreshing == true

  fun tintColor(scrollView: ScrollView): Int? = bindings[scrollView]?.tintColor
}
