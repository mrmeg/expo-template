package com.margelo.nitro.app.host

import android.graphics.drawable.Drawable
import android.os.Build
import android.text.SpannableString
import android.text.Spanned
import android.text.style.ForegroundColorSpan
import android.util.TypedValue
import android.view.Gravity
import android.view.Menu
import android.view.MenuItem
import android.view.View
import android.view.ViewGroup
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toolbar
import com.margelo.nitro.core.Callback
import com.margelo.nitro.core.callAndForget
import org.json.JSONArray
import org.json.JSONObject
import java.lang.ref.WeakReference
import java.util.WeakHashMap
import kotlin.math.roundToInt

/**
 * Configures native `android.widget.Toolbar` menu items (right side) and custom leading actions
 * (left side) on the NitroUI navigation screen (`NavigationStackScreenView` or `ModalSheet`)
 * enclosing `anchorView`.
 */
internal object HeaderButtonsConfigurator {
  private const val MENU_GROUP_RIGHT = 0x7A01
  private const val LEFT_CONTAINER_TAG = "app.host.headerLeftButtons"
  private const val MAX_ATTACH_RETRIES = 5

  private data class ParsedButton(
    val id: String,
    val title: String?,
    val systemIcon: String?,
    val tintColor: Int?,
    val disabled: Boolean,
    val accessibilityLabel: String?,
  )

  private class AnchorState {
    var toolbarRef: WeakReference<Toolbar>? = null
    var leftGeneration: Int = 0
    var rightGeneration: Int = 0
    var leftButtons: List<ParsedButton> = emptyList()
    var rightButtons: List<ParsedButton> = emptyList()
    var savedNavigationIcon: Drawable? = null
    var didHideNavigationIcon: Boolean = false
  }

  private val states = WeakHashMap<View, AnchorState>()

  fun set(
    anchorView: View,
    side: HeaderButtonSide,
    buttonsJson: String,
    onPress: Callback<(buttonId: String) -> Unit>,
  ) {
    val buttons = parseButtons(buttonsJson)
    val state = states.getOrPut(anchorView) { AnchorState() }
    val generation = when (side) {
      HeaderButtonSide.LEFT -> {
        state.leftButtons = buttons
        ++state.leftGeneration
      }
      HeaderButtonSide.RIGHT -> {
        state.rightButtons = buttons
        ++state.rightGeneration
      }
    }
    applyWithRetry(anchorView, state, side, generation, buttons, onPress, MAX_ATTACH_RETRIES)
  }

  fun clear(anchorView: View, side: HeaderButtonSide) {
    val state = states[anchorView]
    if (state != null) {
      when (side) {
        HeaderButtonSide.LEFT -> {
          state.leftButtons = emptyList()
          state.leftGeneration += 1
        }
        HeaderButtonSide.RIGHT -> {
          state.rightButtons = emptyList()
          state.rightGeneration += 1
        }
      }
    }
    val toolbar = findToolbar(anchorView) ?: state?.toolbarRef?.get() ?: return
    when (side) {
      HeaderButtonSide.RIGHT -> toolbar.menu.removeGroup(MENU_GROUP_RIGHT)
      HeaderButtonSide.LEFT -> clearLeftButtons(toolbar, state)
    }
  }

  fun describe(view: View, target: JSONObject) {
    val state = states[view] ?: return
    target.put("headerLeftButtons", toJsonArray(state.leftButtons))
    target.put("headerRightButtons", toJsonArray(state.rightButtons))
    val toolbar = findToolbar(view) ?: state.toolbarRef?.get()
    if (toolbar != null) {
      var rightCount = 0
      val menu = toolbar.menu
      for (i in 0 until menu.size()) {
        if (menu.getItem(i).groupId == MENU_GROUP_RIGHT) rightCount += 1
      }
      target.put("headerRightBarButtonCount", rightCount)
      val leftContainer = toolbar.findViewWithTag<ViewGroup>(LEFT_CONTAINER_TAG)
      target.put("headerLeftBarButtonCount", leftContainer?.childCount ?: 0)
    }
  }

  private fun applyWithRetry(
    anchorView: View,
    state: AnchorState,
    side: HeaderButtonSide,
    generation: Int,
    buttons: List<ParsedButton>,
    onPress: Callback<(buttonId: String) -> Unit>,
    remainingRetries: Int,
  ) {
    val currentGen = if (side == HeaderButtonSide.LEFT) state.leftGeneration else state.rightGeneration
    if (currentGen != generation) return

    val toolbar = findToolbar(anchorView)
    if (toolbar != null) {
      state.toolbarRef = WeakReference(toolbar)
      when (side) {
        HeaderButtonSide.RIGHT -> applyRightButtons(toolbar, buttons, onPress)
        HeaderButtonSide.LEFT -> applyLeftButtons(toolbar, state, buttons, onPress)
      }
      return
    }
    if (remainingRetries <= 0) return

    if (!anchorView.isAttachedToWindow) {
      anchorView.addOnAttachStateChangeListener(object : View.OnAttachStateChangeListener {
        override fun onViewAttachedToWindow(v: View) {
          v.removeOnAttachStateChangeListener(this)
          applyWithRetry(v, state, side, generation, buttons, onPress, remainingRetries - 1)
        }

        override fun onViewDetachedFromWindow(v: View) = Unit
      })
      return
    }
    anchorView.post {
      applyWithRetry(anchorView, state, side, generation, buttons, onPress, remainingRetries - 1)
    }
  }

  private fun applyRightButtons(
    toolbar: Toolbar,
    buttons: List<ParsedButton>,
    onPress: Callback<(buttonId: String) -> Unit>,
  ) {
    val menu = toolbar.menu
    menu.removeGroup(MENU_GROUP_RIGHT)
    buttons.forEachIndexed { index, button ->
      val rawTitle = button.title ?: button.accessibilityLabel ?: button.systemIcon ?: button.id
      val styledTitle: CharSequence = if (button.tintColor != null) {
        SpannableString(rawTitle).apply {
          setSpan(ForegroundColorSpan(button.tintColor), 0, length, Spanned.SPAN_INCLUSIVE_INCLUSIVE)
        }
      } else {
        rawTitle
      }
      val item = menu.add(MENU_GROUP_RIGHT, Menu.NONE, index, styledTitle)
      item.setShowAsAction(MenuItem.SHOW_AS_ACTION_ALWAYS)
      item.isEnabled = !button.disabled
      val iconName = button.systemIcon
      if (button.title.isNullOrEmpty() && !iconName.isNullOrEmpty()) {
        val drawableRes = iconResForSystemName(iconName)
        if (drawableRes != null) {
          val drawable = toolbar.context.getDrawable(drawableRes)?.mutate()
          if (drawable != null) {
            if (button.tintColor != null) drawable.setTint(button.tintColor)
            item.icon = drawable
          }
        }
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !button.accessibilityLabel.isNullOrEmpty()) {
        item.contentDescription = button.accessibilityLabel
      }
      val id = button.id
      item.setOnMenuItemClickListener {
        if (!button.disabled) onPress.callAndForget(id)
        true
      }
    }
  }

  private fun applyLeftButtons(
    toolbar: Toolbar,
    state: AnchorState,
    buttons: List<ParsedButton>,
    onPress: Callback<(buttonId: String) -> Unit>,
  ) {
    val existing = toolbar.findViewWithTag<ViewGroup>(LEFT_CONTAINER_TAG)
    if (existing != null) toolbar.removeView(existing)

    if (buttons.isEmpty()) {
      restoreNavigationIcon(toolbar, state)
      return
    }

    if (!state.didHideNavigationIcon && toolbar.navigationIcon != null) {
      state.savedNavigationIcon = toolbar.navigationIcon
      state.didHideNavigationIcon = true
      toolbar.navigationIcon = null
    }

    val context = toolbar.context
    val density = context.resources.displayMetrics.density
    val container = LinearLayout(context).apply {
      tag = LEFT_CONTAINER_TAG
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
    }
    val selectableBg = TypedValue()
    val hasBorderless = context.theme.resolveAttribute(android.R.attr.selectableItemBackgroundBorderless, selectableBg, true)

    for (button in buttons) {
      val label = TextView(context).apply {
        text = button.title ?: button.accessibilityLabel ?: button.systemIcon ?: button.id
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
        gravity = Gravity.CENTER
        minWidth = (44 * density).roundToInt()
        minHeight = (44 * density).roundToInt()
        val pad = (10 * density).roundToInt()
        setPadding(pad, 0, pad, 0)
        if (button.tintColor != null) setTextColor(button.tintColor)
        isEnabled = !button.disabled
        alpha = if (button.disabled) 0.4f else 1f
        contentDescription = button.accessibilityLabel ?: button.title ?: button.id
        if (hasBorderless) setBackgroundResource(selectableBg.resourceId)
        val id = button.id
        setOnClickListener {
          if (!button.disabled) onPress.callAndForget(id)
        }
      }
      container.addView(label, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.MATCH_PARENT))
    }

    val params = Toolbar.LayoutParams(
      ViewGroup.LayoutParams.WRAP_CONTENT,
      ViewGroup.LayoutParams.MATCH_PARENT,
      Gravity.START or Gravity.CENTER_VERTICAL,
    )
    toolbar.addView(container, 0, params)
  }

  private fun clearLeftButtons(toolbar: Toolbar, state: AnchorState?) {
    val existing = toolbar.findViewWithTag<ViewGroup>(LEFT_CONTAINER_TAG)
    if (existing != null) toolbar.removeView(existing)
    if (state != null) restoreNavigationIcon(toolbar, state)
  }

  private fun restoreNavigationIcon(toolbar: Toolbar, state: AnchorState) {
    if (!state.didHideNavigationIcon) return
    toolbar.navigationIcon = state.savedNavigationIcon
    state.savedNavigationIcon = null
    state.didHideNavigationIcon = false
  }

  private fun findToolbar(anchor: View): Toolbar? {
    var current: View? = anchor
    while (current != null) {
      val parent = current.parent as? ViewGroup ?: break
      for (i in 0 until parent.childCount) {
        val sibling = parent.getChildAt(i)
        if (sibling is Toolbar) return sibling
      }
      current = parent
    }
    return null
  }

  private fun parseButtons(json: String): List<ParsedButton> {
    val array = JSONArray(json)
    val result = ArrayList<ParsedButton>(array.length())
    for (i in 0 until array.length()) {
      val raw = array.optJSONObject(i) ?: continue
      val id = if (raw.has("id") && !raw.isNull("id")) raw.optString("id") else "button-$i"
      val title = if (raw.has("title") && !raw.isNull("title")) raw.optString("title") else null
      val systemIcon = if (raw.has("systemIcon") && !raw.isNull("systemIcon")) raw.optString("systemIcon") else null
      val tintColor = if (raw.has("tintColor") && !raw.isNull("tintColor")) {
        (raw.opt("tintColor") as? Number)?.toDouble()?.let(HostColor::argb)
      } else {
        null
      }
      val disabled = raw.optBoolean("disabled", false)
      val accessibilityLabel = if (raw.has("accessibilityLabel") && !raw.isNull("accessibilityLabel")) {
        raw.optString("accessibilityLabel")
      } else {
        null
      }
      result.add(ParsedButton(id, title, systemIcon, tintColor, disabled, accessibilityLabel))
    }
    return result
  }

  private fun toJsonArray(buttons: List<ParsedButton>): JSONArray {
    val out = JSONArray()
    for (button in buttons) {
      val obj = JSONObject()
      obj.put("id", button.id)
      obj.put("enabled", !button.disabled)
      if (button.title != null) obj.put("title", button.title)
      if (button.systemIcon != null) obj.put("systemIcon", button.systemIcon)
      if (button.tintColor != null) obj.put("tintColor", HostColor.hex(button.tintColor))
      if (button.accessibilityLabel != null) obj.put("accessibilityLabel", button.accessibilityLabel)
      out.put(obj)
    }
    return out
  }

  private fun iconResForSystemName(name: String): Int? = when (name.lowercase()) {
    "plus", "add" -> android.R.drawable.ic_menu_add
    "xmark", "close" -> android.R.drawable.ic_menu_close_clear_cancel
    "magnifyingglass", "search" -> android.R.drawable.ic_menu_search
    "square.and.arrow.up", "share" -> android.R.drawable.ic_menu_share
    "gear", "gearshape", "settings" -> android.R.drawable.ic_menu_preferences
    "trash", "delete" -> android.R.drawable.ic_menu_delete
    "pencil", "edit" -> android.R.drawable.ic_menu_edit
    "info.circle", "info" -> android.R.drawable.ic_menu_info_details
    "ellipsis", "more" -> android.R.drawable.ic_menu_more
    else -> null
  }
}
