package com.margelo.nitro.app.host

import android.app.Activity
import android.app.Application
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.core.util.Consumer
import androidx.lifecycle.Lifecycle
import com.margelo.nitro.core.Callback
import com.margelo.nitro.core.callAndForget
import com.margelo.nitro.renderer.AndroidHost

/**
 * The app's foreground state and the URLs that open it.
 *
 * NitroUI's JS session outlives its Activity (a rotation makes a new one), so this watches the Application for
 * every Activity rather than holding the one that was current when JS first asked.
 */
object AppEvents : Application.ActivityLifecycleCallbacks {
  private var watching = false
  private var onStateChange: Callback<(state: String) -> Unit>? = null
  private var onOpenURL: Callback<(url: String) -> Unit>? = null
  private var lastState: String? = null

  private val newIntents = Consumer<Intent> { intent ->
    val url = viewedUrl(intent) ?: return@Consumer
    onOpenURL?.callAndForget(url)
  }

  val state: String
    get() {
      val current = runCatching { AndroidHost.activity.lifecycle.currentState }.getOrNull() ?: return "background"
      return when {
        current.isAtLeast(Lifecycle.State.RESUMED) -> "active"
        current.isAtLeast(Lifecycle.State.STARTED) -> "inactive"
        else -> "background"
      }
    }

  /** The URL in the intent that started the current Activity, if a link started it. */
  val initialUrl: String?
    get() = runCatching { viewedUrl(AndroidHost.activity.intent) }.getOrNull()

  fun setOnStateChange(callback: Callback<(state: String) -> Unit>?) {
    onStateChange = callback
    lastState = state
    if (callback != null) watch()
  }

  fun setOnOpenURL(callback: Callback<(url: String) -> Unit>?) {
    onOpenURL = callback
    if (callback != null) watch()
  }

  private fun watch() {
    if (watching) return
    watching = true
    val activity = AndroidHost.activity
    activity.application.registerActivityLifecycleCallbacks(this)
    listenForIntents(activity)
  }

  private fun listenForIntents(activity: Activity) {
    val host = activity as? ComponentActivity ?: return
    host.removeOnNewIntentListener(newIntents)
    host.addOnNewIntentListener(newIntents)
  }

  private fun viewedUrl(intent: Intent?): String? =
    if (intent?.action == Intent.ACTION_VIEW) intent.dataString else null

  private fun report(next: String) {
    if (next == lastState) return
    lastState = next
    onStateChange?.callAndForget(next)
  }

  override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) = listenForIntents(activity)

  override fun onActivityStarted(activity: Activity) = report("inactive")

  override fun onActivityResumed(activity: Activity) = report("active")

  override fun onActivityPaused(activity: Activity) = report("inactive")

  override fun onActivityStopped(activity: Activity) {
    // A rotation stops one Activity and starts the next without the app leaving the screen.
    if (!activity.isChangingConfigurations) report("background")
  }

  override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) {}

  override fun onActivityDestroyed(activity: Activity) {}
}
