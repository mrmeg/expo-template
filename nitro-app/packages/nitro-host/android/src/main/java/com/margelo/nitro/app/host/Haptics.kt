package com.margelo.nitro.app.host

import android.os.Build
import android.view.HapticFeedbackConstants
import com.margelo.nitro.renderer.AndroidHost

/** Haptics through the window's view, which needs no permission and follows the system haptics setting. */
internal object Haptics {
  /** Whether the last call produced feedback, for tests. */
  var lastPerformed: Boolean? = null
    private set

  fun impact(style: HapticImpactStyle) {
    val constant = when (style) {
      HapticImpactStyle.LIGHT, HapticImpactStyle.SOFT ->
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) HapticFeedbackConstants.KEYBOARD_RELEASE
        else HapticFeedbackConstants.KEYBOARD_TAP
      HapticImpactStyle.MEDIUM -> HapticFeedbackConstants.VIRTUAL_KEY
      HapticImpactStyle.HEAVY, HapticImpactStyle.RIGID -> HapticFeedbackConstants.LONG_PRESS
    }
    perform(constant)
  }

  fun notification(type: HapticNotificationType) {
    val constant = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      when (type) {
        HapticNotificationType.SUCCESS -> HapticFeedbackConstants.CONFIRM
        HapticNotificationType.WARNING -> HapticFeedbackConstants.LONG_PRESS
        HapticNotificationType.ERROR -> HapticFeedbackConstants.REJECT
      }
    } else {
      HapticFeedbackConstants.LONG_PRESS
    }
    perform(constant)
  }

  fun selection() {
    val constant = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) HapticFeedbackConstants.SEGMENT_TICK
    else HapticFeedbackConstants.CLOCK_TICK
    perform(constant)
  }

  private fun perform(constant: Int) {
    val view = AndroidHost.activity.window.decorView
    lastPerformed = view.performHapticFeedback(constant)
  }
}
