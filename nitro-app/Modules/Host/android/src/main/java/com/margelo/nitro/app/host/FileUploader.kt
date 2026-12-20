package com.margelo.nitro.app.host

import android.os.Handler
import android.os.Looper
import com.margelo.nitro.core.Callback
import com.margelo.nitro.core.callAndForget
import java.io.FileInputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

internal object FileUploader {
  private val executor = Executors.newCachedThreadPool()
  private val mainHandler = Handler(Looper.getMainLooper())
  private val activeTasks = ConcurrentHashMap<String, ActiveTask>()

  private class ActiveTask {
    val cancelled = AtomicBoolean(false)
    @Volatile var connection: HttpURLConnection? = null
  }

  fun upload(
    taskId: String,
    options: FileUploadOptions,
    onProgress: Callback<(progress: FileUploadProgress) -> Unit>?,
    onSuccess: (FileUploadResult) -> Unit,
    onError: (Throwable) -> Unit,
  ) {
    val task = ActiveTask()
    activeTasks[taskId] = task

    executor.execute {
      var connection: HttpURLConnection? = null
      try {
        val file = MediaSourceResolver.toLocalFile(options.fileUri)
        if (!file.exists() || !file.isFile) {
          throw IllegalStateException("Upload file does not exist: ${options.fileUri}")
        }
        if (task.cancelled.get()) {
          throw IllegalStateException("Upload cancelled.")
        }

        val totalBytes = file.length()
        val url = URL(options.url)
        connection = (url.openConnection() as HttpURLConnection).apply {
          task.connection = this
          requestMethod = if (options.method.isBlank()) "PUT" else options.method
          doOutput = true
          doInput = true
          useCaches = false
          connectTimeout = 30_000
          readTimeout = 120_000
          setFixedLengthStreamingMode(totalBytes)
          for ((k, v) in MediaSourceResolver.parseHeaders(options.headersJson)) {
            setRequestProperty(k, v)
          }
          if (options.contentType.isNotBlank()) {
            setRequestProperty("Content-Type", options.contentType)
          }
        }

        FileInputStream(file).use { input ->
          connection.outputStream.use { output ->
            val buffer = ByteArray(64 * 1024)
            var sent = 0L
            while (true) {
              if (task.cancelled.get()) {
                throw IllegalStateException("Upload cancelled.")
              }
              val read = input.read(buffer)
              if (read <= 0) break
              output.write(buffer, 0, read)
              sent += read
              if (onProgress != null) {
                val progress = FileUploadProgress(
                  bytesSent = sent.toDouble(),
                  totalBytes = maxOf(totalBytes, sent).toDouble(),
                )
                mainHandler.post { onProgress.callAndForget(progress) }
              }
            }
            output.flush()
          }
        }

        if (task.cancelled.get()) {
          throw IllegalStateException("Upload cancelled.")
        }

        val status = connection.responseCode
        val responseStream = if (status in 200..299) connection.inputStream else connection.errorStream
        val body = responseStream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: ""
        onSuccess(FileUploadResult(status = status.toDouble(), ok = status in 200..299, body = body))
      } catch (error: Throwable) {
        if (task.cancelled.get()) {
          onError(IllegalStateException("Upload cancelled."))
        } else {
          onError(error)
        }
      } finally {
        activeTasks.remove(taskId)
        try {
          connection?.disconnect()
        } catch (_: Throwable) {}
      }
    }
  }

  fun cancel(taskId: String) {
    val task = activeTasks[taskId] ?: return
    task.cancelled.set(true)
    try {
      task.connection?.disconnect()
    } catch (_: Throwable) {}
  }
}
