package com.margelo.nitro.app.host

/** Converts NitroUI's 0xRRGGBBAA numbers to Android's ARGB ints. */
internal object HostColor {
  fun argb(value: Double): Int {
    require(value.isFinite() && value >= 0 && value <= 0xffffffffL.toDouble() && value % 1.0 == 0.0) {
      "Invalid color $value: expected an integer between 0 and 0xffffffff in 0xRRGGBBAA format."
    }
    val rgba = value.toLong()
    val alpha = (rgba and 0xff).toInt()
    val rgb = (rgba shr 8).toInt() and 0xffffff
    return (alpha shl 24) or rgb
  }

  fun hex(argb: Int): String {
    val rgb = argb and 0xffffff
    val alpha = (argb ushr 24) and 0xff
    return String.format("#%06X%02X", rgb, alpha)
  }
}
