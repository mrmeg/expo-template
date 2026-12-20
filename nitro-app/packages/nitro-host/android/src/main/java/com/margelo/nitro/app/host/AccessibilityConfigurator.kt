package com.margelo.nitro.app.host

import android.os.Build
import android.view.View
import android.view.accessibility.AccessibilityNodeInfo

/**
 * Applies an [AccessibilityOptions] state to an Android view, replacing the previous one.
 * The identifier becomes the node's view id resource name, which UI Automator, Espresso, Maestro and
 * agent-device report as `resource-id`. Views created at runtime have no resource id of their own.
 */
internal object AccessibilityConfigurator {
  fun apply(options: AccessibilityOptions, view: View) {
    val delegate = view.accessibilityDelegate as? HostAccessibilityDelegate
      ?: HostAccessibilityDelegate().also { view.accessibilityDelegate = it }
    delegate.options = options
    view.contentDescription = options.label
    val hidden = options.hidden == true
    val grouped = options.accessible
      ?: (options.label != null || (options.role != null && options.role != AccessibilityRole.NONE))
    view.importantForAccessibility = when {
      hidden -> View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
      grouped -> View.IMPORTANT_FOR_ACCESSIBILITY_YES
      else -> View.IMPORTANT_FOR_ACCESSIBILITY_AUTO
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      view.isScreenReaderFocusable = grouped && !hidden
      view.isAccessibilityHeading = options.role == AccessibilityRole.HEADER
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      view.stateDescription = options.value
    }
  }
}

internal class HostAccessibilityDelegate : View.AccessibilityDelegate() {
  var options = AccessibilityOptions(null, null, null, null, null, null, null, null, null, null)

  override fun onInitializeAccessibilityNodeInfo(host: View, info: AccessibilityNodeInfo) {
    super.onInitializeAccessibilityNodeInfo(host, info)
    val options = options
    options.identifier?.let { info.viewIdResourceName = it }
    options.hint?.let { if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) info.hintText = it }
    options.selected?.let { info.isSelected = it }
    if (options.disabled == true) info.isEnabled = false
    val role = options.role
    if (role != null && role != AccessibilityRole.NONE) {
      info.className = roleClassName(role)
      roleDescription(role)?.let { info.extras.putCharSequence(ROLE_DESCRIPTION_KEY, it) }
      if (role == AccessibilityRole.HEADER && Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) info.isHeading = true
      if (role == AccessibilityRole.LINK || role == AccessibilityRole.BUTTON || role == AccessibilityRole.TAB) {
        info.isClickable = info.isClickable || host.hasOnClickListeners() || host.isClickable
      }
    }
    val checked = options.checked
    if (checked != null) {
      info.isCheckable = true
      info.isChecked = checked
    }
  }

  private fun roleClassName(role: AccessibilityRole): String = when (role) {
    AccessibilityRole.BUTTON, AccessibilityRole.LINK, AccessibilityRole.TAB -> "android.widget.Button"
    AccessibilityRole.IMAGE -> "android.widget.ImageView"
    AccessibilityRole.TEXT, AccessibilityRole.HEADER -> "android.widget.TextView"
    AccessibilityRole.SWITCH -> "android.widget.Switch"
    AccessibilityRole.CHECKBOX -> "android.widget.CheckBox"
    AccessibilityRole.RADIO -> "android.widget.RadioButton"
    AccessibilityRole.ADJUSTABLE -> "android.widget.SeekBar"
    AccessibilityRole.NONE -> "android.view.View"
  }

  private fun roleDescription(role: AccessibilityRole): String? = when (role) {
    AccessibilityRole.LINK -> "Link"
    AccessibilityRole.TAB -> "Tab"
    AccessibilityRole.HEADER -> "Heading"
    else -> null
  }

  private companion object {
    // The key AndroidX uses for AccessibilityNodeInfoCompat.setRoleDescription.
    const val ROLE_DESCRIPTION_KEY = "AccessibilityNodeInfo.roleDescription"
  }
}
