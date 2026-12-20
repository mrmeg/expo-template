package com.margelo.nitro.app.host

import android.annotation.SuppressLint
import android.content.Context
import android.view.MotionEvent
import com.margelo.nitro.renderer.NitroViewGroup

/**
 * A NitroUI view group that never takes a touch itself, like React Native's `pointerEvents="box-none"`.
 * A touch no child takes returns unhandled, so the view below receives it. Gestures attached to this
 * view itself are ignored for the same reason.
 */
class PassthroughViewGroup(context: Context) : NitroViewGroup(context) {
  override var observeTouch: ((MotionEvent) -> Unit)?
    get() = null
    set(_) {}

  @SuppressLint("ClickableViewAccessibility")
  override fun onTouchEvent(event: MotionEvent): Boolean = false
}
