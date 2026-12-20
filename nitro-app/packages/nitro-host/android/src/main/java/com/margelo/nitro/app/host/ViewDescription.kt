package com.margelo.nitro.app.host

import android.os.Build
import android.text.InputType
import android.view.View
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.EditText
import android.widget.HorizontalScrollView
import android.widget.ScrollView
import android.widget.TextView
import com.margelo.nitro.renderer.AndroidHost
import org.json.JSONArray
import org.json.JSONObject

/** Reads back the native settings this module changes, for tests running in the app. */
internal object ViewDescription {
  fun json(view: View): String {
    val result = JSONObject()
    result.put("class", view.javaClass.simpleName)
    // The node an accessibility service receives, including what the delegate adds.
    val info = view.createAccessibilityNodeInfo()
    result.put("identifier", info.viewIdResourceName)
    result.put("label", view.contentDescription?.toString())
    result.put("nodeClassName", info.className?.toString())
    result.put("roleDescription", info.extras.getCharSequence("AccessibilityNodeInfo.roleDescription")?.toString())
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) result.put("hint", info.hintText?.toString())
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) result.put("heading", info.isHeading)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) result.put("value", info.stateDescription?.toString())
    result.put("selected", info.isSelected)
    result.put("enabled", info.isEnabled)
    result.put("checkable", info.isCheckable)
    result.put("checked", info.isChecked)
    result.put("importantForAccessibility", view.importantForAccessibility)
    result.put("tint", ChromeTint.current()?.let(HostColor::hex))
    result.put("statusBarStyle", ChromeTint.currentStatusBarStyle().stringValue)
    ChromeTint.isAppearanceLightStatusBars()?.let { result.put("isAppearanceLightStatusBars", it) }
    result.put("tabBarSelectedColors", JSONArray(ChromeTint.describeBars()))
    result.put("lastHapticPerformed", Haptics.lastPerformed)
    HeaderButtonsConfigurator.describe(view, result)
    if (view is TextView && view !is EditText) {
      TextConfigurator.describe(view, result)
    }
    if (view is EditText) {
      val type = view.inputType
      result.put("inputType", type)
      result.put("inputClass", type and InputType.TYPE_MASK_CLASS)
      result.put("inputVariation", type and InputType.TYPE_MASK_VARIATION)
      result.put("inputFlags", type and InputType.TYPE_MASK_FLAGS)
      result.put("secureTextEntry", view.transformationMethod is android.text.method.PasswordTransformationMethod)
      result.put("imeAction", view.imeOptions and android.view.inputmethod.EditorInfo.IME_MASK_ACTION)
      result.put("textColor", HostColor.hex(view.currentTextColor))
      result.put("placeholderColor", HostColor.hex(view.currentHintTextColor))
      result.put("highlightColor", HostColor.hex(view.highlightColor))
      result.put("textSizePx", view.textSize.toDouble())
      result.put("density", view.resources.displayMetrics.density.toDouble())
      result.put("typeface", view.typeface?.toString())
      result.put("typefaceIsMonospace", view.typeface == android.graphics.Typeface.MONOSPACE)
      result.put("typefaceIsDefault", view.typeface == null || view.typeface == android.graphics.Typeface.DEFAULT)
      result.put("gravity", view.gravity)
      result.put("editable", view.isEnabled)
      result.put("hasSubmitHandler", TextInputConfigurator.hasSubmitHandler(view))
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        result.put("autofillHints", JSONArray(view.autofillHints?.toList() ?: emptyList<String>()))
        result.put("importantForAutofill", view.importantForAutofill)
      }
    }
    if (view is ScrollView) {
      val state = ScrollConfigurator.state(view)
      val inner = view.getChildAt(0) as? HorizontalScrollView
      result.put("scrollEnabled", state?.scrollEnabled ?: true)
      result.put("pagingEnabled", state?.pagingEnabled ?: false)
      result.put("keyboardDismissMode", state?.keyboardDismissMode?.name)
      result.put("overScrollModeVertical", view.overScrollMode)
      result.put("overScrollModeHorizontal", inner?.overScrollMode)
      val offset = ScrollConfigurator.contentOffset(view)
      result.put("contentOffset", JSONObject().put("x", offset.x).put("y", offset.y))
      result.put("hasRefreshControl", RefreshConfigurator.hasRefreshControl(view))
      result.put("refreshing", RefreshConfigurator.isRefreshing(view))
      RefreshConfigurator.tintColor(view)?.let { result.put("refreshTintColor", HostColor.hex(it)) }
    }
    if (view is WebViewContainerView) {
      result.put("webViewJavaScriptEnabled", view.javaScriptEnabled)
      result.put("webViewAllowsBackForwardNavigationGestures", view.allowsBackForwardNavigationGestures)
      result.put("webViewUserAgent", view.userAgent)
      result.put("webViewUrl", view.currentLoadedUrl)
    }
    if (view is VideoContainerView) {
      val density = view.resources.displayMetrics.density.toDouble().coerceAtLeast(1.0)
      result.put("videoSurfaceWidth", view.surfaceWidthPx / density)
      result.put("videoSurfaceHeight", view.surfaceHeightPx / density)
      result.put("videoSurfaceClipped", view.isSurfaceClipped)
    }
    return result.toString()
  }
}
