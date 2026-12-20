package com.margelo.nitro.updates

import android.content.Context
import com.margelo.nitroui.runtime.NitroActivity
import com.margelo.nitroui.runtime.NitroActivityInitializer

/** Automatically initializes `UpdateStore` and installs `NitroActivity.bundleLoader`. */
object UpdatesModule : NitroActivityInitializer {
  private val bundleLoader = object : NitroActivity.BundleLoader {
    override fun resolveLaunchBundlePath(context: Context): String? =
      UpdateStore.getInstance(context).resolveLaunchBundlePath()

    override fun didFailToLoadBundle(context: Context, path: String, error: Throwable) {
      UpdateStore.getInstance(context).didFailToLoadBundle(path, error)
    }
  }

  override fun onCreate(activity: NitroActivity) {
    UpdateStore.getInstance(activity.applicationContext)
    NitroActivity.bundleLoader = bundleLoader
  }
}
