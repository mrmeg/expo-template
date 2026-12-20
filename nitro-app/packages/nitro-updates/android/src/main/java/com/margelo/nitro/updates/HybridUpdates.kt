package com.margelo.nitro.updates

import android.os.Looper
import androidx.core.os.HandlerCompat
import com.margelo.nitro.core.Promise
import com.margelo.nitro.renderer.AndroidHost

/** Native Android implementation of the `Updates` HybridObject. */
class HybridUpdates : HybridUpdatesSpec() {
  companion object : HybridUpdatesSpec.Companion {
    private val reloads = HandlerCompat.createAsync(Looper.getMainLooper())

    override fun configure(publicKeyBase64: String?, runtimeVersion: String, channel: String) {
      UpdateStore.requireInstance().configure(publicKeyBase64, runtimeVersion, channel)
    }

    override fun getLaunchInfo(): LaunchInfo = UpdateStore.requireInstance().getLaunchInfo()

    override fun checkForUpdate(manifestUrl: String, headersJson: String): Promise<UpdateCheckResult> {
      val store = UpdateStore.requireInstance()
      val promise = Promise<UpdateCheckResult>()
      UpdateStore.executor.execute {
        try {
          promise.resolve(store.checkForUpdate(manifestUrl, headersJson))
        } catch (error: Throwable) {
          promise.reject(error)
        }
      }
      return promise
    }

    override fun downloadAndStageUpdate(
      manifestJson: String,
      signature: String?,
      headersJson: String,
    ): Promise<StageResult> {
      val store = UpdateStore.requireInstance()
      val promise = Promise<StageResult>()
      UpdateStore.executor.execute {
        try {
          promise.resolve(store.downloadAndStageUpdate(manifestJson, signature, headersJson))
        } catch (error: Throwable) {
          promise.reject(error)
        }
      }
      return promise
    }

    override fun confirmReady() {
      UpdateStore.requireInstance().confirmReady()
    }

    override fun reload() {
      val reloadFn = checkNotNull(AndroidHost.reload) {
        "Cannot reload NitroUpdates: the Android runtime is not attached."
      }
      // Reload after this JS entry returns so no active JSI handles outlive their VM.
      reloads.post(reloadFn)
    }

    override fun rollbackToEmbedded() {
      UpdateStore.requireInstance().rollbackToEmbedded()
    }

    override fun hasAsset(name: String): Boolean = UpdateStore.requireInstance().hasAsset(name)

    override fun readAssetBase64(name: String): Promise<String?> {
      val store = UpdateStore.requireInstance()
      val promise = Promise<String?>()
      UpdateStore.executor.execute {
        try {
          promise.resolve(store.readAssetBase64(name))
        } catch (error: Throwable) {
          promise.reject(error)
        }
      }
      return promise
    }

    override fun getUpdateDirectory(): String? = UpdateStore.requireInstance().getUpdateDirectory()
  }
}
