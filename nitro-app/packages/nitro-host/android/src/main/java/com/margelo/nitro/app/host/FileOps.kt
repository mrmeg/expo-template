package com.margelo.nitro.app.host

import android.content.Context
import android.net.Uri
import android.util.Base64
import java.io.File
import java.util.concurrent.Executors

internal object FileOps {
  val executor = Executors.newCachedThreadPool()

  fun cacheDirectory(context: Context): String = Uri.fromFile(context.cacheDir).toString()

  fun documentDirectory(context: Context): String = Uri.fromFile(context.filesDir).toString()

  fun cacheSubdirectory(context: Context, name: String): File {
    val dir = File(context.cacheDir, name)
    if (!dir.exists()) dir.mkdirs()
    return dir
  }

  fun stat(context: Context, uri: String): FileStat {
    if (MediaSourceResolver.isBundled(uri)) {
      val assetPath = MediaSourceResolver.bundledAssetPath(uri)
      return try {
        context.assets.openFd(assetPath).use { afd ->
          FileStat(exists = true, size = afd.length.toDouble(), isDirectory = false)
        }
      } catch (_: Throwable) {
        try {
          context.assets.open(assetPath).use { stream ->
            FileStat(exists = true, size = stream.available().toDouble(), isDirectory = false)
          }
        } catch (_: Throwable) {
          FileStat(exists = false, size = 0.0, isDirectory = false)
        }
      }
    }
    return try {
      val file = MediaSourceResolver.toLocalFile(uri)
      if (!file.exists()) {
        FileStat(exists = false, size = 0.0, isDirectory = false)
      } else if (file.isDirectory) {
        FileStat(exists = true, size = 0.0, isDirectory = true)
      } else {
        FileStat(exists = true, size = file.length().toDouble(), isDirectory = false)
      }
    } catch (_: Throwable) {
      FileStat(exists = false, size = 0.0, isDirectory = false)
    }
  }

  fun readBase64(context: Context, uri: String): String {
    val bytes = if (MediaSourceResolver.isBundled(uri)) {
      context.assets.open(MediaSourceResolver.bundledAssetPath(uri)).use { it.readBytes() }
    } else {
      MediaSourceResolver.toLocalFile(uri).readBytes()
    }
    return Base64.encodeToString(bytes, Base64.NO_WRAP)
  }

  fun writeBase64(uri: String, base64: String) {
    val bytes = Base64.decode(base64, Base64.DEFAULT)
    val file = MediaSourceResolver.toLocalFile(uri)
    file.parentFile?.let { parent ->
      if (!parent.exists()) parent.mkdirs()
    }
    file.writeBytes(bytes)
  }

  fun delete(uri: String) {
    try {
      val file = MediaSourceResolver.toLocalFile(uri)
      if (file.exists()) file.delete()
    } catch (_: Throwable) {
      // No-op for missing or non-local paths.
    }
  }
}
