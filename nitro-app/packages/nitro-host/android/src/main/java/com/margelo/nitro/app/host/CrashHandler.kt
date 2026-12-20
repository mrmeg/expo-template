package com.margelo.nitro.app.host

import android.content.Context
import android.util.Log
import org.json.JSONObject
import java.io.File

/**
 * Captures uncaught JVM exceptions to `cacheDir/nitro_host_last_crash.json` while chaining
 * any previously installed `Thread.UncaughtExceptionHandler`.
 */
internal object CrashHandler {
  private const val FILE_NAME = "nitro_host_last_crash.json"

  @Volatile
  private var installed = false
  private var previousHandler: Thread.UncaughtExceptionHandler? = null

  private fun reportFile(context: Context): File = File(context.cacheDir, FILE_NAME)

  @Synchronized
  fun install(context: Context) {
    if (installed) return
    installed = true
    val appContext = context.applicationContext
    previousHandler = Thread.getDefaultUncaughtExceptionHandler()
    Thread.setDefaultUncaughtExceptionHandler { thread, throwable ->
      try {
        writeCrash(appContext, throwable)
      } catch (_: Throwable) {
        // Never mask the original crash.
      }
      previousHandler?.uncaughtException(thread, throwable)
    }
  }

  fun getPendingReport(context: Context): String? {
    val file = reportFile(context)
    if (!file.exists()) return null
    val text = runCatching { file.readText(Charsets.UTF_8) }.getOrNull() ?: return null
    return text.ifEmpty { null }
  }

  fun clearPendingReport(context: Context) {
    val file = reportFile(context)
    if (file.exists()) {
      runCatching { file.delete() }
    }
  }

  private fun writeCrash(context: Context, throwable: Throwable) {
    val payload = JSONObject()
    payload.put("platform", "android")
    payload.put("name", throwable.javaClass.name)
    payload.put("reason", throwable.message ?: "")
    payload.put("stack", Log.getStackTraceString(throwable))
    payload.put("timestamp", System.currentTimeMillis())
    reportFile(context).writeText(payload.toString(), Charsets.UTF_8)
  }
}
