package com.margelo.nitro.app.host

import android.content.Context
import android.graphics.Bitmap
import android.media.MediaMetadataRetriever
import android.net.Uri
import java.io.File
import java.io.FileOutputStream
import java.util.UUID
import java.util.concurrent.Executors

internal object VideoThumbnailer {
  val executor = Executors.newCachedThreadPool()

  fun extract(context: Context, uri: String, timeSeconds: Double): ManipulatedImageResult {
    val retriever = MediaMetadataRetriever()
    try {
      val trimmed = uri.trim()
      if (MediaSourceResolver.isBundled(trimmed)) {
        context.assets.openFd(MediaSourceResolver.bundledAssetPath(trimmed)).use { afd ->
          retriever.setDataSource(afd.fileDescriptor, afd.startOffset, afd.length)
        }
      } else if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
        retriever.setDataSource(trimmed, HashMap())
      } else {
        val file = MediaSourceResolver.toLocalFile(trimmed)
        require(file.exists()) { "Video file does not exist: $uri" }
        retriever.setDataSource(file.absolutePath)
      }

      val timeUs = (maxOf(0.0, timeSeconds) * 1_000_000.0).toLong()
      val frame = retriever.getFrameAtTime(timeUs, MediaMetadataRetriever.OPTION_CLOSEST_SYNC)
        ?: (if (timeUs > 0) retriever.getFrameAtTime(0L, MediaMetadataRetriever.OPTION_CLOSEST_SYNC) else null)
        ?: throw IllegalStateException("Could not extract a frame from video: $uri")

      try {
        val dir = FileOps.cacheSubdirectory(context, "host-video-thumbnails")
        val destFile = File(dir, "${UUID.randomUUID()}.jpg")
        FileOutputStream(destFile).use { out ->
          if (!frame.compress(Bitmap.CompressFormat.JPEG, 85, out)) {
            throw IllegalStateException("Failed to encode video thumbnail JPEG.")
          }
        }
        return ManipulatedImageResult(
          uri = Uri.fromFile(destFile).toString(),
          width = frame.width.toDouble(),
          height = frame.height.toDouble(),
        )
      } finally {
        frame.recycle()
      }
    } finally {
      try {
        retriever.release()
      } catch (_: Throwable) {}
    }
  }
}
