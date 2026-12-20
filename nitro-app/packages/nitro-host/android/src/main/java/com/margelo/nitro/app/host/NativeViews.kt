package com.margelo.nitro.app.host

import android.view.View
import android.widget.EditText
import android.widget.ScrollView
import android.widget.TextView
import com.margelo.nitro.renderer.HybridViewSpec
import com.margelo.nitro.renderer.NativeView

/** Reaches the Android view a NitroUI hybrid owns. */
internal object NativeViews {
  fun of(hybrid: HybridViewSpec): View {
    val native = hybrid as? NativeView
      ?: throw IllegalArgumentException("${hybrid.javaClass.simpleName} is not a NitroUI native view.")
    return native.nativeState.view
  }

  fun editText(hybrid: HybridViewSpec): EditText =
    of(hybrid) as? EditText ?: throw IllegalArgumentException("Expected a NitroUI TextInput.")

  fun textView(hybrid: HybridViewSpec): TextView =
    of(hybrid) as? TextView ?: throw IllegalArgumentException("Expected a NitroUI Label.")

  fun scrollView(hybrid: HybridViewSpec): ScrollView =
    of(hybrid) as? ScrollView ?: throw IllegalArgumentException("Expected a NitroUI ScrollView.")
}
