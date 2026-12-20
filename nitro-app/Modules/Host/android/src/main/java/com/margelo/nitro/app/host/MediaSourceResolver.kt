package com.margelo.nitro.app.host

import android.net.Uri
import org.json.JSONObject
import java.io.File

internal object MediaSourceResolver {
  const val BUNDLED_PREFIX = "bundled-media:"

  fun isBundled(uri: String): Boolean = uri.trim().startsWith(BUNDLED_PREFIX)

  fun bundledAssetPath(uri: String): String {
    val name = uri.trim().removePrefix(BUNDLED_PREFIX)
    return "media/$name"
  }

  fun toAndroidUri(uri: String): Uri {
    val trimmed = uri.trim()
    require(trimmed.isNotEmpty()) { "Empty media URI." }
    if (trimmed.startsWith(BUNDLED_PREFIX)) {
      val name = trimmed.removePrefix(BUNDLED_PREFIX)
      return Uri.parse("asset:///media/$name")
    }
    if (trimmed.startsWith("/")) {
      return Uri.fromFile(File(trimmed))
    }
    val parsed = Uri.parse(trimmed)
    return if (parsed.scheme != null) parsed else Uri.fromFile(File(trimmed))
  }

  fun toLocalFile(uri: String): File {
    val trimmed = uri.trim()
    require(trimmed.isNotEmpty()) { "Empty file URI." }
    if (trimmed.startsWith("file://")) {
      val path = Uri.parse(trimmed).path ?: throw IllegalArgumentException("Invalid file URI: $uri")
      return File(path)
    }
    if (trimmed.startsWith("/")) {
      return File(trimmed)
    }
    val parsed = Uri.parse(trimmed)
    if (parsed.scheme == null) {
      return File(trimmed)
    }
    throw IllegalArgumentException("Expected a local file URI, got: $uri")
  }

  fun parseHeaders(headersJson: String?): Map<String, String> {
    if (headersJson.isNullOrBlank()) return emptyMap()
    return try {
      val json = JSONObject(headersJson)
      val out = LinkedHashMap<String, String>()
      val keys = json.keys()
      while (keys.hasNext()) {
        val key = keys.next()
        val value = json.optString(key, "")
        if (value.isNotEmpty()) out[key] = value
      }
      out
    } catch (_: Throwable) {
      emptyMap()
    }
  }
}
