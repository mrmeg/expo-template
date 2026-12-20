package com.margelo.nitro.app.host

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.graphics.Matrix
import android.net.Uri
import android.os.Build
import androidx.exifinterface.media.ExifInterface
import java.io.File
import java.io.FileOutputStream
import java.util.UUID
import java.util.concurrent.Executors
import kotlin.math.max
import kotlin.math.roundToInt

internal object ImageProcessor {
  val executor = Executors.newCachedThreadPool()

  fun probeDimensions(uri: String): ImageDimensions {
    val file = MediaSourceResolver.toLocalFile(uri)
    require(file.exists()) { "Image file does not exist: $uri" }

    val opts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(file.absolutePath, opts)
    var w = opts.outWidth
    var h = opts.outHeight

    if (w > 0 && h > 0) {
      val orientation = try {
        ExifInterface(file.absolutePath).getAttributeInt(
          ExifInterface.TAG_ORIENTATION,
          ExifInterface.ORIENTATION_NORMAL,
        )
      } catch (_: Throwable) {
        ExifInterface.ORIENTATION_NORMAL
      }
      if (orientation == ExifInterface.ORIENTATION_ROTATE_90 ||
        orientation == ExifInterface.ORIENTATION_ROTATE_270 ||
        orientation == ExifInterface.ORIENTATION_TRANSPOSE ||
        orientation == ExifInterface.ORIENTATION_TRANSVERSE
      ) {
        val tmp = w
        w = h
        h = tmp
      }
      return ImageDimensions(width = w.toDouble(), height = h.toDouble())
    }

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      var decodedW = 0
      var decodedH = 0
      val source = ImageDecoder.createSource(file)
      val bitmap = ImageDecoder.decodeBitmap(source) { decoder, info, _ ->
        decodedW = info.size.width
        decodedH = info.size.height
        decoder.setTargetSize(1, 1)
      }
      bitmap.recycle()
      if (decodedW > 0 && decodedH > 0) {
        return ImageDimensions(width = decodedW.toDouble(), height = decodedH.toDouble())
      }
    }

    throw IllegalStateException("Could not decode image dimensions at $uri")
  }

  fun manipulate(context: Context, options: ManipulateImageOptions): ManipulatedImageResult {
    val file = MediaSourceResolver.toLocalFile(options.uri)
    require(file.exists()) { "Image file does not exist: ${options.uri}" }

    val sourceDims = probeDimensions(options.uri)
    val srcW = max(1, sourceDims.width.roundToInt())
    val srcH = max(1, sourceDims.height.roundToInt())

    val reqW = options.resizeWidth
    val reqH = options.resizeHeight
    val targetW: Int
    val targetH: Int
    if (reqW != null && reqH != null && reqW > 0 && reqH > 0) {
      targetW = max(1, reqW.roundToInt())
      targetH = max(1, reqH.roundToInt())
    } else if (reqW != null && reqW > 0) {
      targetW = max(1, reqW.roundToInt())
      targetH = max(1, (srcH * (targetW.toDouble() / srcW.toDouble())).roundToInt())
    } else if (reqH != null && reqH > 0) {
      targetH = max(1, reqH.roundToInt())
      targetW = max(1, (srcW * (targetH.toDouble() / srcH.toDouble())).roundToInt())
    } else {
      targetW = srcW
      targetH = srcH
    }

    val decoded: Bitmap = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      // ImageDecoder natively decodes HEIC/HEIF and bakes EXIF orientation.
      val source = ImageDecoder.createSource(file)
      ImageDecoder.decodeBitmap(source) { decoder, _, _ ->
        decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
        decoder.setTargetSize(targetW, targetH)
      }
    } else {
      decodeLegacy(file, targetW, targetH)
    }

    val finalBitmap: Bitmap = if (decoded.width != targetW || decoded.height != targetH) {
      val scaled = Bitmap.createScaledBitmap(decoded, targetW, targetH, true)
      if (scaled !== decoded) decoded.recycle()
      scaled
    } else {
      decoded
    }

    try {
      val dir = FileOps.cacheSubdirectory(context, "host-image-manipulator")
      val lower = options.format.lowercase()
      val (ext, compressFormat) = when (lower) {
        "png" -> "png" to Bitmap.CompressFormat.PNG
        "webp" -> {
          val webp = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Bitmap.CompressFormat.WEBP_LOSSY
          } else {
            @Suppress("DEPRECATION")
            Bitmap.CompressFormat.WEBP
          }
          "webp" to webp
        }
        else -> "jpg" to Bitmap.CompressFormat.JPEG
      }

      val destFile = File(dir, "${UUID.randomUUID()}.$ext")
      val quality = (options.compress.coerceIn(0.0, 1.0) * 100.0).roundToInt()
      FileOutputStream(destFile).use { out ->
        if (!finalBitmap.compress(compressFormat, quality, out)) {
          throw IllegalStateException("Failed to encode image as $lower")
        }
      }
      return ManipulatedImageResult(
        uri = Uri.fromFile(destFile).toString(),
        width = finalBitmap.width.toDouble(),
        height = finalBitmap.height.toDouble(),
      )
    } finally {
      finalBitmap.recycle()
    }
  }

  private fun decodeLegacy(file: File, targetW: Int, targetH: Int): Bitmap {
    val raw = BitmapFactory.decodeFile(file.absolutePath)
      ?: throw IllegalStateException("Could not decode image: ${file.absolutePath}")
    val orientation = try {
      ExifInterface(file.absolutePath).getAttributeInt(
        ExifInterface.TAG_ORIENTATION,
        ExifInterface.ORIENTATION_NORMAL,
      )
    } catch (_: Throwable) {
      ExifInterface.ORIENTATION_NORMAL
    }
    val matrix = Matrix()
    when (orientation) {
      ExifInterface.ORIENTATION_ROTATE_90 -> matrix.postRotate(90f)
      ExifInterface.ORIENTATION_ROTATE_180 -> matrix.postRotate(180f)
      ExifInterface.ORIENTATION_ROTATE_270 -> matrix.postRotate(270f)
      ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> matrix.preScale(-1f, 1f)
      ExifInterface.ORIENTATION_FLIP_VERTICAL -> matrix.preScale(1f, -1f)
      ExifInterface.ORIENTATION_TRANSPOSE -> {
        matrix.postRotate(90f)
        matrix.preScale(-1f, 1f)
      }
      ExifInterface.ORIENTATION_TRANSVERSE -> {
        matrix.postRotate(270f)
        matrix.preScale(-1f, 1f)
      }
    }
    val oriented = if (!matrix.isIdentity) {
      val rotated = Bitmap.createBitmap(raw, 0, 0, raw.width, raw.height, matrix, true)
      if (rotated !== raw) raw.recycle()
      rotated
    } else {
      raw
    }
    return if (oriented.width != targetW || oriented.height != targetH) {
      val scaled = Bitmap.createScaledBitmap(oriented, targetW, targetH, true)
      if (scaled !== oriented) oriented.recycle()
      scaled
    } else {
      oriented
    }
  }
}
