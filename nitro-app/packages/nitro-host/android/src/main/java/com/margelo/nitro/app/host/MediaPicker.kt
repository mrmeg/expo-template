package com.margelo.nitro.app.host

import android.content.Context
import android.graphics.BitmapFactory
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.provider.OpenableColumns
import android.webkit.MimeTypeMap
import androidx.activity.ComponentActivity
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.exifinterface.media.ExifInterface
import com.margelo.nitro.renderer.AndroidHost
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

internal object MediaPicker {
  private val counter = AtomicInteger(0)
  private val ioExecutor = Executors.newCachedThreadPool()
  private val mainHandler = Handler(Looper.getMainLooper())

  fun present(
    options: MediaPickerOptions,
    onSuccess: (MediaPickerResult) -> Unit,
    onError: (Throwable) -> Unit,
  ) {
    val activity = AndroidHost.activity as? ComponentActivity
    if (activity == null) {
      onError(IllegalStateException("pickMedia requires an active ComponentActivity."))
      return
    }

    val mediaType: ActivityResultContracts.PickVisualMedia.VisualMediaType =
      when (options.mediaTypes.lowercase()) {
        "images" -> ActivityResultContracts.PickVisualMedia.ImageOnly
        "videos" -> ActivityResultContracts.PickVisualMedia.VideoOnly
        else -> ActivityResultContracts.PickVisualMedia.ImageAndVideo
      }
    val request = PickVisualMediaRequest.Builder().setMediaType(mediaType).build()
    val key = "host-media-picker-${counter.incrementAndGet()}"
    val appContext = activity.applicationContext

    val limit = options.selectionLimit.toInt()
    val multiple = options.allowsMultipleSelection && limit != 1

    if (multiple) {
      val contract = if (limit > 1) {
        ActivityResultContracts.PickMultipleVisualMedia(limit)
      } else {
        ActivityResultContracts.PickMultipleVisualMedia()
      }
      var launcher: ActivityResultLauncher<PickVisualMediaRequest>? = null
      launcher = activity.activityResultRegistry.register(key, contract) { uris ->
        launcher?.unregister()
        if (uris.isNullOrEmpty()) {
          onSuccess(MediaPickerResult(canceled = true, assets = emptyArray()))
        } else {
          processUris(appContext, uris, onSuccess, onError)
        }
      }
      launcher.launch(request)
    } else {
      val contract = ActivityResultContracts.PickVisualMedia()
      var launcher: ActivityResultLauncher<PickVisualMediaRequest>? = null
      launcher = activity.activityResultRegistry.register(key, contract) { uri ->
        launcher?.unregister()
        if (uri == null) {
          onSuccess(MediaPickerResult(canceled = true, assets = emptyArray()))
        } else {
          processUris(appContext, listOf(uri), onSuccess, onError)
        }
      }
      launcher.launch(request)
    }
  }

  private fun processUris(
    context: Context,
    uris: List<Uri>,
    onSuccess: (MediaPickerResult) -> Unit,
    onError: (Throwable) -> Unit,
  ) {
    ioExecutor.execute {
      try {
        val dir = FileOps.cacheSubdirectory(context, "host-media-picker")
        val items = uris.mapIndexed { index, uri -> copyAndInspect(context, dir, uri, index) }
        val result = MediaPickerResult(canceled = false, assets = items.toTypedArray())
        mainHandler.post { onSuccess(result) }
      } catch (error: Throwable) {
        mainHandler.post { onError(error) }
      }
    }
  }

  private fun copyAndInspect(context: Context, dir: File, uri: Uri, index: Int): PickedMediaItem {
    val resolver = context.contentResolver
    var displayName: String? = null
    try {
      resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
        if (cursor.moveToFirst()) {
          val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
          if (idx >= 0) displayName = cursor.getString(idx)
        }
      }
    } catch (_: Throwable) {}

    val rawMime = resolver.getType(uri)
    val isVideo = rawMime?.startsWith("video/") == true ||
      displayName?.lowercase()?.let { it.endsWith(".mp4") || it.endsWith(".mov") || it.endsWith(".mkv") || it.endsWith(".webm") } == true

    val extFromMime = rawMime?.let { MimeTypeMap.getSingleton().getExtensionFromMimeType(it) }
    val extFromName = displayName?.substringAfterLast('.', "")?.takeIf { it.isNotEmpty() && it.length <= 6 }
    val ext = (extFromName ?: extFromMime ?: if (isVideo) "mp4" else "jpg").lowercase()

    val safeName = (displayName?.takeIf { it.isNotBlank() } ?: "asset-${index + 1}.$ext")
      .replace('/', '_')
      .let { if (it.contains('.')) it else "$it.$ext" }

    val destFile = File(dir, "${UUID.randomUUID()}-$safeName")
    resolver.openInputStream(uri)?.use { input ->
      FileOutputStream(destFile).use { output ->
        input.copyTo(output)
      }
    } ?: throw IllegalStateException("Could not open picked media stream: $uri")

    val mimeType = rawMime?.takeIf { it.isNotBlank() } ?: guessMimeType(ext, isVideo)
    val fileSize = destFile.length().toDouble()

    if (isVideo) {
      var width = 0.0
      var height = 0.0
      var durationMs: Double? = null
      val retriever = MediaMetadataRetriever()
      try {
        retriever.setDataSource(destFile.absolutePath)
        val rawW = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)?.toDoubleOrNull() ?: 0.0
        val rawH = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)?.toDoubleOrNull() ?: 0.0
        val rotation = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION)?.toIntOrNull() ?: 0
        if (rotation == 90 || rotation == 270) {
          width = rawH
          height = rawW
        } else {
          width = rawW
          height = rawH
        }
        val dur = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toDoubleOrNull()
        if (dur != null && dur > 0) durationMs = dur
      } finally {
        try {
          retriever.release()
        } catch (_: Throwable) {}
      }
      return PickedMediaItem(
        uri = Uri.fromFile(destFile).toString(),
        type = "video",
        fileName = safeName,
        mimeType = mimeType,
        fileSize = fileSize,
        width = width,
        height = height,
        duration = durationMs,
        exifJson = null,
      )
    }

    val (width, height, exifJson) = readImageMetadata(destFile)
    return PickedMediaItem(
      uri = Uri.fromFile(destFile).toString(),
      type = "image",
      fileName = safeName,
      mimeType = mimeType,
      fileSize = fileSize,
      width = width,
      height = height,
      duration = null,
      exifJson = exifJson,
    )
  }

  private fun readImageMetadata(file: File): Triple<Double, Double, String?> {
    val opts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(file.absolutePath, opts)
    var width = opts.outWidth.coerceAtLeast(0).toDouble()
    var height = opts.outHeight.coerceAtLeast(0).toDouble()

    var exifJson: String? = null
    try {
      val exif = ExifInterface(file.absolutePath)
      val orientation = exif.getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
      if (orientation == ExifInterface.ORIENTATION_ROTATE_90 ||
        orientation == ExifInterface.ORIENTATION_ROTATE_270 ||
        orientation == ExifInterface.ORIENTATION_TRANSPOSE ||
        orientation == ExifInterface.ORIENTATION_TRANSVERSE
      ) {
        val tmp = width
        width = height
        height = tmp
      }
      val json = JSONObject()
      json.put("Orientation", orientation)
      exif.getAttribute(ExifInterface.TAG_DATETIME_ORIGINAL)?.let { json.put("DateTimeOriginal", it) }
      exif.getAttribute(ExifInterface.TAG_DATETIME_DIGITIZED)?.let { json.put("DateTimeDigitized", it) }
      exif.getAttribute(ExifInterface.TAG_DATETIME)?.let { json.put("DateTime", it) }
      val latLong = exif.latLong
      if (latLong != null) {
        json.put("GPSLatitude", kotlin.math.abs(latLong[0]))
        json.put("GPSLatitudeRef", if (latLong[0] < 0) "S" else "N")
        json.put("GPSLongitude", kotlin.math.abs(latLong[1]))
        json.put("GPSLongitudeRef", if (latLong[1] < 0) "W" else "E")
      }
      exifJson = json.toString()
    } catch (_: Throwable) {}

    return Triple(width, height, exifJson)
  }

  private fun guessMimeType(ext: String, isVideo: Boolean): String =
    when (ext.lowercase()) {
      "heic" -> "image/heic"
      "heif" -> "image/heif"
      "jpg", "jpeg" -> "image/jpeg"
      "png" -> "image/png"
      "webp" -> "image/webp"
      "gif" -> "image/gif"
      "mov" -> "video/quicktime"
      "mp4", "m4v" -> "video/mp4"
      "webm" -> "video/webm"
      else -> MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext.lowercase())
        ?: if (isVideo) "video/mp4" else "image/jpeg"
    }
}
