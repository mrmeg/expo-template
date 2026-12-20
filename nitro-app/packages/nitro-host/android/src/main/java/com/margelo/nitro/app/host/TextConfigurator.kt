package com.margelo.nitro.app.host

import android.graphics.Typeface
import android.os.Build
import android.text.Layout
import android.text.SpannableStringBuilder
import android.text.Spanned
import android.text.TextPaint
import android.text.style.AbsoluteSizeSpan
import android.text.style.ForegroundColorSpan
import android.text.style.LineHeightSpan
import android.text.style.MetricAffectingSpan
import android.text.style.StrikethroughSpan
import android.text.style.StyleSpan
import android.text.style.UnderlineSpan
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.widget.TextView
import com.margelo.nitro.renderer.HybridLabelSpec
import com.margelo.nitro.renderer.NativeView
import org.json.JSONArray
import org.json.JSONObject
import java.util.WeakHashMap
import kotlin.math.ceil
import kotlin.math.roundToInt

/**
 * Applies rich typography (letterSpacing, italic, underline, strikethrough, lineHeight, alignment,
 * color, fontSize, fontWeight) and styled nested text runs to a NitroUI `Label` (`TextView`).
 */
internal object TextConfigurator {
  class AppliedState(
    var originalTypeface: Typeface?,
    var originalTextSizePx: Float,
    var originalTextColor: Int,
    var originalLetterSpacingEm: Float,
  ) {
    var lastAppliedTypeface: Typeface? = null
    var letterSpacing: Double? = null
    var italic: Boolean = false
    var underline: Boolean = false
    var strikethrough: Boolean = false
    var runCount: Int = 0
  }

  private class LetterSpacingSpan(private val ems: Float) : MetricAffectingSpan() {
    override fun updateDrawState(tp: TextPaint) {
      tp.letterSpacing = ems
    }

    override fun updateMeasureState(tp: TextPaint) {
      tp.letterSpacing = ems
    }
  }

  private class WeightTypefaceSpan(
    private val base: Typeface?,
    private val weight: Int,
    private val italic: Boolean,
  ) : MetricAffectingSpan() {
    override fun updateDrawState(tp: TextPaint) = apply(tp)
    override fun updateMeasureState(tp: TextPaint) = apply(tp)

    private fun apply(tp: TextPaint) {
      val family = base ?: tp.typeface ?: Typeface.DEFAULT
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        tp.typeface = Typeface.create(family, weight, italic)
      } else {
        val style = when {
          weight >= 600 && italic -> Typeface.BOLD_ITALIC
          weight >= 600 -> Typeface.BOLD
          italic -> Typeface.ITALIC
          else -> Typeface.NORMAL
        }
        tp.typeface = Typeface.create(family, style)
      }
    }
  }

  private class HostLineHeightSpan(private val pixels: Int) : LineHeightSpan {
    override fun chooseHeight(
      text: CharSequence,
      start: Int,
      end: Int,
      spanStartVertical: Int,
      lineVertical: Int,
      metrics: android.graphics.Paint.FontMetricsInt,
    ) {
      val intrinsicHeight = metrics.descent - metrics.ascent
      val leading = pixels - intrinsicHeight
      val above = ceil(leading / 2.0).toInt()
      metrics.ascent -= above
      metrics.descent += leading - above
      if (start == 0) metrics.top = metrics.ascent
      if (end == text.length) metrics.bottom = metrics.descent
    }
  }

  private val states = WeakHashMap<TextView, AppliedState>()

  fun apply(optionsJson: String, textView: TextView, hybridLabel: HybridLabelSpec) {
    val json = JSONObject(optionsJson)
    val state = states.getOrPut(textView) {
      AppliedState(
        originalTypeface = textView.typeface,
        originalTextSizePx = textView.textSize,
        originalTextColor = textView.currentTextColor,
        originalLetterSpacingEm = textView.letterSpacing,
      )
    }
    if (state.lastAppliedTypeface != null && textView.typeface !== state.lastAppliedTypeface) {
      state.originalTypeface = textView.typeface
    }

    val existingLineHeightSpans = existingExternalLineHeightSpans(textView.text)

    val metrics = textView.resources.displayMetrics
    val scaledDensity = if (metrics.scaledDensity > 0f) metrics.scaledDensity else metrics.density
    val baseFontSizeSp = (textView.textSize / scaledDensity).toDouble().coerceAtLeast(1.0)
    val baseTypeface = state.originalTypeface ?: textView.typeface ?: Typeface.DEFAULT

    val topLetterSpacing = optFiniteDouble(json, "letterSpacing")
    val topItalic = optNullableBoolean(json, "italic")
    val topUnderline = optNullableBoolean(json, "underline")
    val topStrikethrough = optNullableBoolean(json, "strikethrough")
    val topLineHeight = optFiniteDouble(json, "lineHeight")
    val topTextAlign = optNullableString(json, "textAlign")
    val topColor = optFiniteDouble(json, "color")?.let(HostColor::argb)
    val topFontSize = optFiniteDouble(json, "fontSize")
    val topFontWeight = optNullableString(json, "fontWeight")

    val effectiveBaseSizeSp = topFontSize ?: baseFontSizeSp
    if (topFontSize != null && topFontSize > 0.0) {
      textView.setTextSize(TypedValue.COMPLEX_UNIT_SP, topFontSize.toFloat())
    }
    if (topColor != null) {
      textView.setTextColor(topColor)
    }
    if (topLetterSpacing != null) {
      textView.letterSpacing = (topLetterSpacing / effectiveBaseSizeSp).toFloat()
    } else {
      textView.letterSpacing = state.originalLetterSpacingEm
    }
    if (topTextAlign != null) {
      applyTextAlign(textView, topTextAlign)
    }

    val topWeightInt = topFontWeight?.let(::parseWeight)
    if (topWeightInt != null || topItalic != null) {
      val resolvedTypeface = resolveTypeface(baseTypeface, topWeightInt, topItalic == true)
      textView.typeface = resolvedTypeface
      state.lastAppliedTypeface = resolvedTypeface
    } else {
      textView.typeface = baseTypeface
      state.lastAppliedTypeface = baseTypeface
    }

    val builder = SpannableStringBuilder()
    var anyItalic = topItalic == true
    var anyUnderline = topUnderline == true
    var anyStrikethrough = topStrikethrough == true
    var effectiveLetterSpacing = topLetterSpacing
    val runsArray: JSONArray? = if (json.has("runs") && !json.isNull("runs")) json.optJSONArray("runs") else null
    val runCount: Int

    if (runsArray != null) {
      runCount = runsArray.length()
      for (i in 0 until runCount) {
        val run = runsArray.optJSONObject(i) ?: continue
        val runText = run.optString("text", "")
        val start = builder.length
        builder.append(runText)
        val end = builder.length
        if (end <= start) continue

        val runColor = optFiniteDouble(run, "color")?.let(HostColor::argb) ?: topColor
        val runFontSize = optFiniteDouble(run, "fontSize") ?: topFontSize
        val runFontWeight = optNullableString(run, "fontWeight") ?: topFontWeight
        val runItalic = optNullableBoolean(run, "italic") ?: topItalic ?: false
        val runUnderline = optNullableBoolean(run, "underline") ?: topUnderline ?: false
        val runStrikethrough = optNullableBoolean(run, "strikethrough") ?: topStrikethrough ?: false
        val runLetterSpacing = optFiniteDouble(run, "letterSpacing") ?: topLetterSpacing

        if (runItalic) anyItalic = true
        if (runUnderline) anyUnderline = true
        if (runStrikethrough) anyStrikethrough = true
        if (effectiveLetterSpacing == null && runLetterSpacing != null) {
          effectiveLetterSpacing = runLetterSpacing
        }

        applyRunSpans(
          builder = builder,
          start = start,
          end = end,
          baseTypeface = baseTypeface,
          runColor = runColor,
          runFontSizeSp = runFontSize,
          fallbackFontSizeSp = effectiveBaseSizeSp,
          runWeightStr = runFontWeight,
          italic = runItalic,
          underline = runUnderline,
          strikethrough = runStrikethrough,
          letterSpacingPt = runLetterSpacing,
          metrics = metrics,
        )
      }
    } else {
      runCount = 0
      val text = textView.text?.toString() ?: ""
      builder.append(text)
      if (builder.isNotEmpty()) {
        applyRunSpans(
          builder = builder,
          start = 0,
          end = builder.length,
          baseTypeface = baseTypeface,
          runColor = topColor,
          runFontSizeSp = topFontSize,
          fallbackFontSizeSp = effectiveBaseSizeSp,
          runWeightStr = topFontWeight,
          italic = topItalic == true,
          underline = topUnderline == true,
          strikethrough = topStrikethrough == true,
          letterSpacingPt = topLetterSpacing,
          metrics = metrics,
        )
      }
    }

    if (builder.isNotEmpty()) {
      if (topLineHeight != null && topLineHeight > 0.0) {
        val pixels = ceil(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, topLineHeight.toFloat(), metrics)).toInt()
        builder.setSpan(HostLineHeightSpan(pixels), 0, builder.length, Spanned.SPAN_INCLUSIVE_INCLUSIVE)
      } else {
        for (span in existingLineHeightSpans) {
          builder.setSpan(span, 0, builder.length, Spanned.SPAN_INCLUSIVE_INCLUSIVE)
        }
      }
    }

    textView.text = builder

    state.letterSpacing = effectiveLetterSpacing
    state.italic = anyItalic
    state.underline = anyUnderline
    state.strikethrough = anyStrikethrough
    state.runCount = runCount

    textView.requestLayout()
    (hybridLabel as? NativeView)?.nativeState?.invalidateLayout()
  }

  fun clear(textView: TextView, hybridLabel: HybridLabelSpec) {
    val state = states.remove(textView)
    val existingLineHeightSpans = existingExternalLineHeightSpans(textView.text)
    if (state != null) {
      textView.letterSpacing = state.originalLetterSpacingEm
      state.originalTypeface?.let { textView.typeface = it }
    } else {
      textView.letterSpacing = 0f
    }
    val plain = textView.text?.toString() ?: ""
    if (existingLineHeightSpans.isNotEmpty() && plain.isNotEmpty()) {
      val builder = SpannableStringBuilder(plain)
      for (span in existingLineHeightSpans) {
        builder.setSpan(span, 0, builder.length, Spanned.SPAN_INCLUSIVE_INCLUSIVE)
      }
      textView.text = builder
    } else {
      textView.text = plain
    }
    textView.requestLayout()
    (hybridLabel as? NativeView)?.nativeState?.invalidateLayout()
  }

  fun describe(textView: TextView, target: JSONObject) {
    val state = states[textView]
    if (state != null) {
      if (state.letterSpacing != null) target.put("letterSpacing", state.letterSpacing)
      target.put("italic", state.italic)
      target.put("underline", state.underline)
      target.put("strikethrough", state.strikethrough)
      target.put("runCount", state.runCount)
      target.put("text", textView.text?.toString() ?: "")
      return
    }
    val spanned = textView.text as? Spanned
    val length = spanned?.length ?: 0
    val hasItalic = (textView.typeface?.isItalic == true) ||
      (spanned != null && spanned.getSpans(0, length, StyleSpan::class.java).any {
        it.style == Typeface.ITALIC || it.style == Typeface.BOLD_ITALIC
      })
    val hasUnderline = spanned != null && spanned.getSpans(0, length, UnderlineSpan::class.java).isNotEmpty()
    val hasStrike = spanned != null && spanned.getSpans(0, length, StrikethroughSpan::class.java).isNotEmpty()
    if (textView.letterSpacing != 0f) {
      val scaledDensity = textView.resources.displayMetrics.scaledDensity.coerceAtLeast(1f)
      val fontSizeSp = textView.textSize / scaledDensity
      target.put("letterSpacing", (textView.letterSpacing * fontSizeSp).toDouble())
    }
    target.put("italic", hasItalic)
    target.put("underline", hasUnderline)
    target.put("strikethrough", hasStrike)
    target.put("runCount", 0)
    target.put("text", textView.text?.toString() ?: "")
  }

  private fun applyRunSpans(
    builder: SpannableStringBuilder,
    start: Int,
    end: Int,
    baseTypeface: Typeface,
    runColor: Int?,
    runFontSizeSp: Double?,
    fallbackFontSizeSp: Double,
    runWeightStr: String?,
    italic: Boolean,
    underline: Boolean,
    strikethrough: Boolean,
    letterSpacingPt: Double?,
    metrics: android.util.DisplayMetrics,
  ) {
    if (runColor != null) {
      builder.setSpan(ForegroundColorSpan(runColor), start, end, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
    }
    if (runFontSizeSp != null && runFontSizeSp > 0.0) {
      val px = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, runFontSizeSp.toFloat(), metrics).roundToInt()
      builder.setSpan(AbsoluteSizeSpan(px, false), start, end, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
    }
    val weightInt = runWeightStr?.let(::parseWeight)
    val isBold = weightInt != null && weightInt >= 650
    val style = when {
      isBold && italic -> Typeface.BOLD_ITALIC
      isBold -> Typeface.BOLD
      italic -> Typeface.ITALIC
      else -> Typeface.NORMAL
    }
    if (style != Typeface.NORMAL) {
      builder.setSpan(StyleSpan(style), start, end, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
    }
    if (weightInt != null && weightInt != 400 && weightInt != 700) {
      builder.setSpan(WeightTypefaceSpan(baseTypeface, weightInt, italic), start, end, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
    }
    if (underline) {
      builder.setSpan(UnderlineSpan(), start, end, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
    }
    if (strikethrough) {
      builder.setSpan(StrikethroughSpan(), start, end, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
    }
    if (letterSpacingPt != null) {
      val sizeSp = (runFontSizeSp ?: fallbackFontSizeSp).coerceAtLeast(1.0)
      val ems = (letterSpacingPt / sizeSp).toFloat()
      builder.setSpan(LetterSpacingSpan(ems), start, end, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
    }
  }

  private fun existingExternalLineHeightSpans(text: CharSequence?): List<LineHeightSpan> {
    val spanned = text as? Spanned ?: return emptyList()
    return spanned.getSpans(0, spanned.length, LineHeightSpan::class.java)
      .filter { it !is HostLineHeightSpan }
  }

  private fun applyTextAlign(textView: TextView, align: String) {
    textView.textAlignment = View.TEXT_ALIGNMENT_GRAVITY
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      textView.justificationMode = if (align == "justify") {
        Layout.JUSTIFICATION_MODE_INTER_WORD
      } else {
        Layout.JUSTIFICATION_MODE_NONE
      }
    }
    val isRtl = textView.layoutDirection == View.LAYOUT_DIRECTION_RTL
    val horizontal = when (align) {
      "start" -> if (isRtl) Gravity.RIGHT else Gravity.LEFT
      "center" -> Gravity.CENTER_HORIZONTAL
      "end" -> if (isRtl) Gravity.LEFT else Gravity.RIGHT
      "justify" -> if (isRtl) Gravity.RIGHT else Gravity.LEFT
      else -> return
    }
    textView.gravity = (textView.gravity and Gravity.RELATIVE_HORIZONTAL_GRAVITY_MASK.inv()) or horizontal
  }

  private fun resolveTypeface(base: Typeface, weight: Int?, italic: Boolean): Typeface {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      val targetWeight = weight ?: if (base.isBold) 700 else 400
      return Typeface.create(base, targetWeight, italic)
    }
    val isBold = (weight != null && weight >= 650) || (weight == null && base.isBold)
    val style = when {
      isBold && italic -> Typeface.BOLD_ITALIC
      isBold -> Typeface.BOLD
      italic -> Typeface.ITALIC
      else -> Typeface.NORMAL
    }
    return Typeface.create(base, style)
  }

  private fun parseWeight(value: String): Int? = when (value.trim().lowercase()) {
    "100", "thin" -> 100
    "200", "ultralight", "extra-light" -> 200
    "300", "light" -> 300
    "400", "normal", "regular" -> 400
    "500", "medium" -> 500
    "600", "semibold", "semi-bold" -> 600
    "700", "bold" -> 700
    "800", "heavy", "extrabold", "extra-bold" -> 800
    "900", "black" -> 900
    else -> null
  }

  private fun optFiniteDouble(json: JSONObject, key: String): Double? {
    if (!json.has(key) || json.isNull(key)) return null
    val raw = json.opt(key)
    if (raw is Boolean) return null
    val d = (raw as? Number)?.toDouble() ?: return null
    return if (d.isFinite()) d else null
  }

  private fun optNullableBoolean(json: JSONObject, key: String): Boolean? {
    if (!json.has(key) || json.isNull(key)) return null
    return json.opt(key) as? Boolean
  }

  private fun optNullableString(json: JSONObject, key: String): String? {
    if (!json.has(key) || json.isNull(key)) return null
    return json.opt(key) as? String
  }
}
