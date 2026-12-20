package com.margelo.nitro.app.host

import android.content.res.ColorStateList
import android.content.res.Configuration
import android.graphics.drawable.Drawable
import android.view.View
import android.view.ViewGroup
import android.view.ViewTreeObserver
import android.widget.Toolbar
import androidx.core.view.WindowInsetsControllerCompat
import androidx.fragment.app.FragmentActivity
import com.google.android.material.navigation.NavigationBarView
import com.margelo.nitro.renderer.ActivityAttachment
import com.margelo.nitro.renderer.AndroidHost
import java.util.WeakHashMap

/**
 * Colors NitroUI's Material bottom navigation bar (background, selected item, indicator, unselected
 * items) and the navigation icon of its toolbars. Android has no window tint, NitroUI builds the bar
 * with the stock Material theme whatever the app's theme says, and it creates bars as screens appear,
 * so the colors are applied again after each layout of the window while any is set.
 */
internal object ChromeTint : ActivityAttachment {
  private data class Style(val tint: Int?, val background: Int?, val indicator: Int?, val unselected: Int?) {
    val isEmpty get() = tint == null && background == null && indicator == null && unselected == null
  }

  private var style = Style(null, null, null, null)
  private var statusBarStyle: StatusBarStyle = StatusBarStyle.AUTO
  private var listener: ViewTreeObserver.OnGlobalLayoutListener? = null
  private var observedRoot: View? = null
  private val originalBars = WeakHashMap<NavigationBarView, BarColors>()
  private val tintedToolbars = WeakHashMap<Toolbar, Int>()
  private val styledBars = WeakHashMap<NavigationBarView, Style>()

  private class BarColors(
    val icons: ColorStateList?,
    val text: ColorStateList?,
    val indicator: ColorStateList?,
    val background: Drawable?,
  )

  fun set(color: Int?) = update(style.copy(tint = color))

  fun setBarColors(background: Int?, indicator: Int?, unselected: Int?) =
    update(style.copy(background = background, indicator = indicator, unselected = unselected))

  fun setStatusBarStyle(next: StatusBarStyle) {
    statusBarStyle = next
    AndroidHost.register(this)
    runCatching { applyStatusBarStyle(AndroidHost.activity) }
  }

  fun currentStatusBarStyle(): StatusBarStyle = statusBarStyle

  fun isAppearanceLightStatusBars(): Boolean? = runCatching {
    val window = AndroidHost.activity.window ?: return@runCatching null
    WindowInsetsControllerCompat(window, window.decorView).isAppearanceLightStatusBars
  }.getOrNull()

  private fun applyStatusBarStyle(activity: FragmentActivity) {
    val window = activity.window ?: return
    val controller = WindowInsetsControllerCompat(window, window.decorView)
    controller.isAppearanceLightStatusBars = when (statusBarStyle) {
      StatusBarStyle.LIGHT -> false
      StatusBarStyle.DARK -> true
      StatusBarStyle.AUTO -> {
        val nightMode = activity.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
        nightMode != Configuration.UI_MODE_NIGHT_YES
      }
    }
  }

  private fun update(next: Style) {
    style = next
    // A reload clears NitroUI's attachments, so this registers on every change.
    AndroidHost.register(this)
    restore()
    if (next.isEmpty) {
      stopObserving()
      return
    }
    val root = AndroidHost.activity.window.decorView
    observe(root)
    apply(root, next)
  }

  private fun observe(root: View) {
    if (observedRoot === root && listener != null) return
    stopObserving()
    val added = ViewTreeObserver.OnGlobalLayoutListener { if (!style.isEmpty) apply(root, style) }
    root.viewTreeObserver.addOnGlobalLayoutListener(added)
    listener = added
    observedRoot = root
  }

  private fun stopObserving() {
    val root = observedRoot
    val current = listener
    if (root != null && current != null && root.viewTreeObserver.isAlive) {
      root.viewTreeObserver.removeOnGlobalLayoutListener(current)
    }
    listener = null
    observedRoot = null
  }

  // Android recreates the activity on a day or night change: the new window gets the colors as its bars appear.
  override fun onActivityAttached(activity: FragmentActivity) {
    applyStatusBarStyle(activity)
    if (!style.isEmpty) observe(activity.window.decorView)
  }

  override fun onActivityDetached() = stopObserving()

  fun current(): Int? = style.tint

  private fun apply(view: View, style: Style) {
    when (view) {
      is NavigationBarView -> styleBar(view, style)
      is Toolbar -> style.tint?.let { tintToolbar(view, it) }
    }
    if (view is ViewGroup) {
      for (index in 0 until view.childCount) apply(view.getChildAt(index), style)
    }
  }

  private fun styleBar(bar: NavigationBarView, style: Style) {
    // Setting the same colors again would request another layout, and this runs after every layout.
    if (styledBars[bar] == style) return
    styledBars[bar] = style
    val original = originalBars.getOrPut(bar) {
      BarColors(bar.itemIconTintList, bar.itemTextColor, bar.itemActiveIndicatorColor, bar.background)
    }
    val selected = intArrayOf(android.R.attr.state_checked)
    val unselectedIcon = style.unselected ?: original.icons?.defaultColor ?: bar.itemIconTintList?.defaultColor
    val unselectedText = style.unselected ?: original.text?.defaultColor ?: bar.itemTextColor?.defaultColor
    val selectedIcon = style.tint ?: original.icons?.getColorForState(selected, 0)
    val selectedText = style.tint ?: original.text?.getColorForState(selected, 0)
    if (selectedIcon != null && unselectedIcon != null) {
      bar.itemIconTintList = ColorStateList(arrayOf(selected, intArrayOf()), intArrayOf(selectedIcon, unselectedIcon))
    }
    if (selectedText != null && unselectedText != null) {
      bar.itemTextColor = ColorStateList(arrayOf(selected, intArrayOf()), intArrayOf(selectedText, unselectedText))
    }
    val indicator = style.indicator ?: style.tint?.let { (it and 0x00ffffff) or (0x29 shl 24) }
    if (indicator != null) bar.itemActiveIndicatorColor = ColorStateList.valueOf(indicator)
    style.background?.let { bar.setBackgroundColor(it) }
  }

  private fun tintToolbar(toolbar: Toolbar, color: Int) {
    val icon = toolbar.navigationIcon ?: return
    if (tintedToolbars[toolbar] == color) return
    icon.mutate().setTint(color)
    tintedToolbars[toolbar] = color
  }

  private fun restore() {
    for ((bar, colors) in originalBars) {
      bar.itemIconTintList = colors.icons
      bar.itemTextColor = colors.text
      bar.itemActiveIndicatorColor = colors.indicator
      bar.background = colors.background
    }
    originalBars.clear()
    styledBars.clear()
    for (toolbar in tintedToolbars.keys) toolbar.navigationIcon?.mutate()?.setTintList(null)
    tintedToolbars.clear()
  }

  /** The tint of the first bottom navigation bar's selected item, for tests. */
  fun describeBars(root: View = AndroidHost.activity.window.decorView): List<String> {
    val found = mutableListOf<String>()
    fun walk(view: View) {
      if (view is NavigationBarView) {
        val selected = view.itemIconTintList?.getColorForState(intArrayOf(android.R.attr.state_checked), 0)
        found.add(selected?.let(HostColor::hex) ?: "none")
      }
      if (view is ViewGroup) for (index in 0 until view.childCount) walk(view.getChildAt(index))
    }
    walk(root)
    return found
  }
}
