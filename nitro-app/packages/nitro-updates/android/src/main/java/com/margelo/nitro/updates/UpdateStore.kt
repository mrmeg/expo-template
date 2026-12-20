package com.margelo.nitro.updates

import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URI
import java.net.URL
import java.util.UUID
import java.util.concurrent.Executors

internal data class StoredAssetManifest(
  val name: String,
  val url: String,
  val sha256: String,
  val size: Long,
  val kind: String?,
  val format: String?,
  val scale: Int?,
)

internal data class StoredManifest(
  val schemaVersion: Int,
  val id: String,
  val runtimeVersion: String,
  val frameworkId: String?,
  val channel: String,
  val platform: String,
  val createdAt: String,
  val baseUrl: String?,
  val directive: String?,
  val bundleUrl: String?,
  val bundleSha256: String?,
  val bundleSize: Long?,
  val assets: List<StoredAssetManifest>,
)

internal data class WatchdogState(
  var stagedUpdateId: String? = null,
  var verifiedUpdateId: String? = null,
  var pendingLaunchUpdateId: String? = null,
  var launchAttempts: Int = 0,
  var blacklistedUpdateIds: MutableList<String> = mutableListOf(),
  var rollbackCount: Int = 0,
  var isEmergencyLaunch: Boolean = false,
  var lastError: String? = null,
  var embeddedFingerprint: String? = null,
)

internal data class LaunchSnapshot(
  var updateId: String? = null,
  var isEmbeddedLaunch: Boolean = true,
  var runtimeVersion: String = "0.0.0",
  var frameworkId: String? = null,
  var channel: String = "production",
  var createdAt: String? = null,
  var isEmergencyLaunch: Boolean = false,
  var rollbackCount: Int = 0,
  var manifestJson: String? = null,
  var updateDirectory: File? = null,
)

/** Persistent Android OTA bundle store, atomic staging pipeline, and two-phase crash watchdog. */
internal class UpdateStore private constructor(private val appContext: Context) {
  companion object {
    private const val MAX_LAUNCH_ATTEMPTS = 1
    private const val BUNDLE_FILE_NAME = "main.hbc"
    private const val MANIFEST_FILE_NAME = "manifest.json"
    private const val STATE_FILE_NAME = "state.json"
    private const val PLATFORM_NAME = "android"
    private const val CONNECT_TIMEOUT_MS = 15_000
    private const val READ_TIMEOUT_MS = 60_000

    private val SAFE_UPDATE_ID = Regex("^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$")
    private val SAFE_ASSET_NAME = Regex("^[A-Za-z0-9._-]{1,255}$")
    private val SHA256_HEX = Regex("^[0-9a-fA-F]{64}$")

    @Volatile
    private var instance: UpdateStore? = null

    val executor = Executors.newCachedThreadPool()

    fun getInstance(context: Context): UpdateStore {
      val existing = instance
      if (existing != null) return existing
      return synchronized(this) {
        instance ?: UpdateStore(context.applicationContext).also { instance = it }
      }
    }

    fun requireInstance(): UpdateStore {
      return checkNotNull(instance) {
        "NitroUpdates has not been initialized. Ensure UpdatesModule is registered via nitro-ui prepare."
      }
    }
  }

  private val lock = Any()
  private val rootDir = File(appContext.filesDir, "nitro_updates")
  private val updatesDir = File(rootDir, "updates")
  private val stagingDir = File(rootDir, "staging")
  private val stateFile = File(rootDir, STATE_FILE_NAME)

  private var state = WatchdogState()
  private var launchSnapshot = LaunchSnapshot()
  private var publicKeyBase64: String? = null
  private var configuredRuntimeVersion: String
  private var configuredChannel: String = "production"
  private var configuredFrameworkId: String?
  private var lastManifestUrl: URI? = null

  init {
    val (versionName, versionCode) = readEmbeddedVersion()
    configuredRuntimeVersion = versionName
    configuredFrameworkId = readMetaDataString("NitroUIFrameworkId")
    launchSnapshot = LaunchSnapshot(
      updateId = null,
      isEmbeddedLaunch = true,
      runtimeVersion = versionName,
      frameworkId = configuredFrameworkId,
      channel = configuredChannel,
    )
    ensureDirectories()
    synchronized(lock) {
      loadStateLocked("$versionName+$versionCode")
    }
  }

  fun configure(publicKeyBase64: String?, runtimeVersion: String, channel: String) {
    synchronized(lock) {
      this.publicKeyBase64 = publicKeyBase64?.takeIf { it.isNotBlank() }
      if (runtimeVersion.isNotBlank()) {
        configuredRuntimeVersion = runtimeVersion
        launchSnapshot.runtimeVersion = runtimeVersion
      }
      if (channel.isNotBlank()) {
        configuredChannel = channel
        launchSnapshot.channel = channel
      }
    }
  }

  fun getLaunchInfo(): LaunchInfo {
    val snapshot = synchronized(lock) { launchSnapshot.copy() }
    return LaunchInfo(
      updateId = snapshot.updateId,
      isEmbeddedLaunch = snapshot.isEmbeddedLaunch,
      runtimeVersion = snapshot.runtimeVersion,
      frameworkId = snapshot.frameworkId,
      channel = snapshot.channel,
      createdAt = snapshot.createdAt,
      isEmergencyLaunch = snapshot.isEmergencyLaunch,
      rollbackCount = snapshot.rollbackCount.toDouble(),
      manifestJson = snapshot.manifestJson,
    )
  }

  fun getUpdateDirectory(): String? = synchronized(lock) { launchSnapshot.updateDirectory?.absolutePath }

  fun resolveLaunchBundlePath(): String? {
    synchronized(lock) {
      ensureDirectories()
      val (versionName, versionCode) = readEmbeddedVersion()
      val fingerprint = "$versionName+$versionCode"
      if (state.embeddedFingerprint != fingerprint) {
        resetForNewEmbeddedBinaryLocked(fingerprint)
      }

      // Phase 1: Detect unconfirmed crash from previous launch.
      val pendingId = state.pendingLaunchUpdateId
      if (pendingId != null && state.launchAttempts >= MAX_LAUNCH_ATTEMPTS) {
        blacklistLocked(pendingId, "Previous launch crashed before confirmReady().")
      }

      // Phase 2: Select candidate (staged -> verified -> embedded).
      val candidateId = selectCandidateUpdateIdLocked()
      if (candidateId == null) {
        state.pendingLaunchUpdateId = null
        state.launchAttempts = 0
        persistStateLocked()
        launchSnapshot = LaunchSnapshot(
          updateId = null,
          isEmbeddedLaunch = true,
          runtimeVersion = configuredRuntimeVersion,
          frameworkId = configuredFrameworkId,
          channel = configuredChannel,
          createdAt = null,
          isEmergencyLaunch = state.isEmergencyLaunch,
          rollbackCount = state.rollbackCount,
          manifestJson = null,
          updateDirectory = null,
        )
        return null
      }

      if (state.pendingLaunchUpdateId == candidateId) {
        state.launchAttempts += 1
      } else {
        state.pendingLaunchUpdateId = candidateId
        state.launchAttempts = 1
      }
      persistStateLocked()

      val updateDir = File(updatesDir, candidateId)
      val bundleFile = File(updateDir, BUNDLE_FILE_NAME)
      val manifestFile = File(updateDir, MANIFEST_FILE_NAME)
      val manifestJson = if (manifestFile.isFile) runCatching { manifestFile.readText(Charsets.UTF_8) }.getOrNull() else null
      val parsed = manifestJson?.let { runCatching { parseAndValidateManifest(it) }.getOrNull() }

      launchSnapshot = LaunchSnapshot(
        updateId = candidateId,
        isEmbeddedLaunch = false,
        runtimeVersion = parsed?.runtimeVersion ?: configuredRuntimeVersion,
        frameworkId = parsed?.frameworkId ?: configuredFrameworkId,
        channel = parsed?.channel ?: configuredChannel,
        createdAt = parsed?.createdAt,
        isEmergencyLaunch = state.isEmergencyLaunch,
        rollbackCount = state.rollbackCount,
        manifestJson = manifestJson,
        updateDirectory = updateDir,
      )
      return bundleFile.absolutePath
    }
  }

  fun didFailToLoadBundle(path: String, error: Throwable) {
    synchronized(lock) {
      val failedId = launchSnapshot.updateId
        ?: state.pendingLaunchUpdateId
        ?: File(path).parentFile?.name.orEmpty()
      blacklistLocked(failedId, error.message ?: error.toString())
      launchSnapshot = LaunchSnapshot(
        updateId = null,
        isEmbeddedLaunch = true,
        runtimeVersion = configuredRuntimeVersion,
        frameworkId = configuredFrameworkId,
        channel = configuredChannel,
        createdAt = null,
        isEmergencyLaunch = true,
        rollbackCount = state.rollbackCount,
        manifestJson = null,
        updateDirectory = null,
      )
    }
  }

  fun confirmReady() {
    synchronized(lock) {
      val activeId = launchSnapshot.updateId
      if (activeId != null && !launchSnapshot.isEmbeddedLaunch) {
        state.verifiedUpdateId = activeId
        if (state.stagedUpdateId == activeId) {
          state.stagedUpdateId = null
        }
      }
      state.pendingLaunchUpdateId = null
      state.launchAttempts = 0
      state.isEmergencyLaunch = false
      persistStateLocked()
      pruneUnusedUpdatesLocked()
    }
  }

  fun rollbackToEmbedded() {
    synchronized(lock) {
      state.stagedUpdateId = null
      state.verifiedUpdateId = null
      state.pendingLaunchUpdateId = null
      state.launchAttempts = 0
      state.isEmergencyLaunch = false
      persistStateLocked()
      pruneUnusedUpdatesLocked()
    }
  }

  fun hasAsset(name: String): Boolean {
    if (!isSafeAssetName(name)) return false
    val dir = synchronized(lock) { launchSnapshot.updateDirectory } ?: return false
    return File(File(dir, "assets"), name).isFile
  }

  fun readAssetBase64(name: String): String? {
    if (!isSafeAssetName(name)) {
      throw IllegalArgumentException("Unsafe asset identifier: $name")
    }
    val dir = synchronized(lock) { launchSnapshot.updateDirectory } ?: return null
    val assetFile = File(File(dir, "assets"), name)
    if (!assetFile.isFile) return null
    val bytes = assetFile.readBytes()
    return Base64.encodeToString(bytes, Base64.NO_WRAP)
  }

  fun checkForUpdate(manifestUrl: String, headersJson: String): UpdateCheckResult {
    val uri = parseHttpUri(manifestUrl)
    val headers = parseHeaders(headersJson)
    val frameworkIdHint = headers.entries.firstOrNull { it.key.equals("X-Nitro-Framework-Id", ignoreCase = true) }?.value

    val connection = openConnection(uri.toURL(), headers)
    connection.setRequestProperty("Accept", "application/json")
    val responseCode: Int
    val bodyBytes: ByteArray
    var signature: String?
    try {
      responseCode = connection.responseCode
      if (responseCode == 204 || responseCode == 304) {
        return UpdateCheckResult(false, null, null, "No update available.")
      }
      if (responseCode !in 200..299) {
        throw IllegalStateException("HTTP $responseCode while fetching $manifestUrl")
      }
      signature = connection.getHeaderField("X-Nitro-Signature")?.trim()?.takeIf { it.isNotEmpty() }
      bodyBytes = connection.inputStream.use { it.readBytes() }
    } finally {
      connection.disconnect()
    }

    if (signature == null) {
      signature = fetchSiblingSignature(uri, headers)
    }

    val manifestJson = bodyBytes.toString(Charsets.UTF_8)
    val manifest = parseAndValidateManifest(manifestJson)

    val snapshot = synchronized(lock) {
      lastManifestUrl = uri
      if (!frameworkIdHint.isNullOrBlank()) {
        configuredFrameworkId = frameworkIdHint
      }
      CheckContext(
        publicKey = publicKeyBase64,
        expectedRuntime = configuredRuntimeVersion,
        expectedChannel = configuredChannel,
        localFrameworkId = frameworkIdHint ?: configuredFrameworkId,
        activeUpdateId = launchSnapshot.updateId,
        isEmbeddedLaunch = launchSnapshot.isEmbeddedLaunch,
        blacklistedIds = state.blacklistedUpdateIds.toSet(),
      )
    }

    if (snapshot.publicKey != null) {
      val sig = signature
      if (sig.isNullOrBlank()) {
        return UpdateCheckResult(false, null, null, "Manifest signature is required when a public key is configured.")
      }
      val valid = UpdateVerifier.verifyEd25519(bodyBytes, sig, snapshot.publicKey)
      if (!valid) {
        return UpdateCheckResult(false, null, null, "Manifest Ed25519 signature verification failed.")
      }
    }

    val mismatchReason = checkCompatibility(manifest, snapshot)
    if (mismatchReason != null) {
      return UpdateCheckResult(false, null, null, mismatchReason)
    }

    return UpdateCheckResult(true, manifestJson, signature, null)
  }

  fun downloadAndStageUpdate(manifestJson: String, signature: String?, headersJson: String): StageResult {
    val headers = parseHeaders(headersJson)
    val frameworkIdHint = headers.entries.firstOrNull { it.key.equals("X-Nitro-Framework-Id", ignoreCase = true) }?.value
    val manifestUrlHint = headers.entries
      .firstOrNull { it.key.equals("X-Nitro-Manifest-Url", ignoreCase = true) }
      ?.value
      ?.let { runCatching { URI(it) }.getOrNull() }

    return try {
      val manifestBytes = manifestJson.toByteArray(Charsets.UTF_8)
      val ctx = synchronized(lock) {
        if (!frameworkIdHint.isNullOrBlank()) {
          configuredFrameworkId = frameworkIdHint
        }
        StageContext(
          publicKey = publicKeyBase64,
          expectedRuntime = configuredRuntimeVersion,
          expectedChannel = configuredChannel,
          localFrameworkId = frameworkIdHint ?: configuredFrameworkId,
          baseFallbackUri = manifestUrlHint ?: lastManifestUrl,
          blacklistedIds = state.blacklistedUpdateIds.toSet(),
        )
      }

      if (ctx.publicKey != null) {
        val sig = signature?.trim()
        if (sig.isNullOrEmpty()) {
          throw IllegalArgumentException("Manifest signature is required when a public key is configured.")
        }
        if (!UpdateVerifier.verifyEd25519(manifestBytes, sig, ctx.publicKey)) {
          throw IllegalArgumentException("Manifest Ed25519 signature verification failed.")
        }
      }

      val manifest = parseAndValidateManifest(manifestJson)
      if (ctx.blacklistedIds.contains(manifest.id)) {
        throw IllegalStateException("Update ${manifest.id} is blacklisted after a previous launch failure.")
      }
      if (manifest.platform != PLATFORM_NAME) {
        throw IllegalArgumentException("Platform mismatch: manifest targets ${manifest.platform}, device is $PLATFORM_NAME.")
      }
      if (ctx.expectedRuntime.isNotEmpty() && manifest.runtimeVersion != ctx.expectedRuntime) {
        throw IllegalArgumentException("runtimeVersion mismatch: expected ${ctx.expectedRuntime}, got ${manifest.runtimeVersion}.")
      }
      if (ctx.expectedChannel.isNotEmpty() && manifest.channel != ctx.expectedChannel) {
        throw IllegalArgumentException("Channel mismatch: expected ${ctx.expectedChannel}, got ${manifest.channel}.")
      }
      if (!ctx.localFrameworkId.isNullOrEmpty() && !manifest.frameworkId.isNullOrEmpty() &&
        manifest.frameworkId != ctx.localFrameworkId
      ) {
        throw IllegalArgumentException(
          "frameworkId mismatch: binary has ${ctx.localFrameworkId}, manifest requires ${manifest.frameworkId}."
        )
      }

      if (manifest.directive == "rollBackToEmbedded") {
        rollbackToEmbedded()
        return StageResult(true, manifest.id, true, manifestJson, null)
      }

      val bundleUrlStr = manifest.bundleUrl ?: throw IllegalArgumentException("Missing bundleUrl.")
      val bundleSha = manifest.bundleSha256 ?: throw IllegalArgumentException("Missing bundleSha256.")
      val bundleSize = manifest.bundleSize ?: throw IllegalArgumentException("Missing bundleSize.")

      val baseUri = manifest.baseUrl?.let { URI(it) } ?: ctx.baseFallbackUri
      val resolvedBundleUri = resolveHttpUri(bundleUrlStr, baseUri)

      ensureDirectories()
      val stageDir = File(stagingDir, UUID.randomUUID().toString())
      if (!stageDir.mkdirs()) {
        throw IllegalStateException("Failed to create staging directory ${stageDir.absolutePath}.")
      }
      try {
        val stagedBundle = File(stageDir, BUNDLE_FILE_NAME)
        downloadFile(resolvedBundleUri.toURL(), stagedBundle, headers)
        UpdateVerifier.verifySha256(stagedBundle, bundleSha, bundleSize, BUNDLE_FILE_NAME)

        if (manifest.assets.isNotEmpty()) {
          val assetsDir = File(stageDir, "assets")
          if (!assetsDir.mkdirs()) {
            throw IllegalStateException("Failed to create staged assets directory.")
          }
          for (asset in manifest.assets) {
            if (!isSafeAssetName(asset.name)) {
              throw IllegalArgumentException("Unsafe asset identifier: ${asset.name}")
            }
            val assetUri = resolveHttpUri(asset.url, baseUri)
            val destination = File(assetsDir, asset.name)
            downloadFile(assetUri.toURL(), destination, headers)
            UpdateVerifier.verifySha256(destination, asset.sha256, asset.size, asset.name)
          }
        }

        File(stageDir, MANIFEST_FILE_NAME).writeBytes(manifestBytes)

        val targetDir = File(updatesDir, manifest.id)
        synchronized(lock) {
          if (targetDir.exists()) {
            targetDir.deleteRecursively()
          }
          if (!stageDir.renameTo(targetDir)) {
            throw IllegalStateException("Atomic rename of staged update ${manifest.id} failed.")
          }
          state.stagedUpdateId = manifest.id
          persistStateLocked()
        }

        StageResult(true, manifest.id, false, manifestJson, null)
      } finally {
        if (stageDir.exists()) {
          stageDir.deleteRecursively()
        }
      }
    } catch (error: Throwable) {
      StageResult(false, null, false, null, error.message ?: error.toString())
    }
  }

  // MARK: - Internal Helpers

  private data class CheckContext(
    val publicKey: String?,
    val expectedRuntime: String,
    val expectedChannel: String,
    val localFrameworkId: String?,
    val activeUpdateId: String?,
    val isEmbeddedLaunch: Boolean,
    val blacklistedIds: Set<String>,
  )

  private data class StageContext(
    val publicKey: String?,
    val expectedRuntime: String,
    val expectedChannel: String,
    val localFrameworkId: String?,
    val baseFallbackUri: URI?,
    val blacklistedIds: Set<String>,
  )

  private fun ensureDirectories() {
    rootDir.mkdirs()
    updatesDir.mkdirs()
    stagingDir.mkdirs()
  }

  private fun readEmbeddedVersion(): Pair<String, Long> {
    return try {
      val info = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        appContext.packageManager.getPackageInfo(
          appContext.packageName,
          PackageManager.PackageInfoFlags.of(0),
        )
      } else {
        @Suppress("DEPRECATION")
        appContext.packageManager.getPackageInfo(appContext.packageName, 0)
      }
      val versionName = info.versionName ?: "0.0.0"
      val versionCode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        info.longVersionCode
      } else {
        @Suppress("DEPRECATION")
        info.versionCode.toLong()
      }
      versionName to versionCode
    } catch (_: Exception) {
      "0.0.0" to 0L
    }
  }

  private fun readMetaDataString(key: String): String? {
    return try {
      val appInfo = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        appContext.packageManager.getApplicationInfo(
          appContext.packageName,
          PackageManager.ApplicationInfoFlags.of(PackageManager.GET_META_DATA.toLong()),
        )
      } else {
        @Suppress("DEPRECATION")
        appContext.packageManager.getApplicationInfo(appContext.packageName, PackageManager.GET_META_DATA)
      }
      appInfo.metaData?.getString(key)?.takeIf { it.isNotBlank() }
    } catch (_: Exception) {
      null
    }
  }

  private fun loadStateLocked(currentEmbeddedFingerprint: String) {
    if (!stateFile.isFile) {
      state = WatchdogState(embeddedFingerprint = currentEmbeddedFingerprint)
      persistStateLocked()
      return
    }
    try {
      val obj = JSONObject(stateFile.readText(Charsets.UTF_8))
      val blacklist = mutableListOf<String>()
      val arr = obj.optJSONArray("blacklistedUpdateIds")
      if (arr != null) {
        for (i in 0 until arr.length()) {
          val id = arr.optString(i)
          if (id.isNotEmpty()) blacklist.add(id)
        }
      }
      state = WatchdogState(
        stagedUpdateId = obj.optStringOrNull("stagedUpdateId"),
        verifiedUpdateId = obj.optStringOrNull("verifiedUpdateId"),
        pendingLaunchUpdateId = obj.optStringOrNull("pendingLaunchUpdateId"),
        launchAttempts = obj.optInt("launchAttempts", 0),
        blacklistedUpdateIds = blacklist,
        rollbackCount = obj.optInt("rollbackCount", 0),
        isEmergencyLaunch = obj.optBoolean("isEmergencyLaunch", false),
        lastError = obj.optStringOrNull("lastError"),
        embeddedFingerprint = obj.optStringOrNull("embeddedFingerprint"),
      )
      if (state.embeddedFingerprint != currentEmbeddedFingerprint) {
        resetForNewEmbeddedBinaryLocked(currentEmbeddedFingerprint)
      }
    } catch (_: Exception) {
      state = WatchdogState(embeddedFingerprint = currentEmbeddedFingerprint)
      persistStateLocked()
    }
  }

  private fun resetForNewEmbeddedBinaryLocked(fingerprint: String) {
    state = WatchdogState(embeddedFingerprint = fingerprint)
    persistStateLocked()
    updatesDir.deleteRecursively()
    updatesDir.mkdirs()
  }

  private fun persistStateLocked() {
    val obj = JSONObject().apply {
      put("stagedUpdateId", state.stagedUpdateId ?: JSONObject.NULL)
      put("verifiedUpdateId", state.verifiedUpdateId ?: JSONObject.NULL)
      put("pendingLaunchUpdateId", state.pendingLaunchUpdateId ?: JSONObject.NULL)
      put("launchAttempts", state.launchAttempts)
      put("blacklistedUpdateIds", JSONArray(state.blacklistedUpdateIds))
      put("rollbackCount", state.rollbackCount)
      put("isEmergencyLaunch", state.isEmergencyLaunch)
      put("lastError", state.lastError ?: JSONObject.NULL)
      put("embeddedFingerprint", state.embeddedFingerprint ?: JSONObject.NULL)
    }
    val tmp = File(rootDir, "$STATE_FILE_NAME.tmp")
    FileOutputStream(tmp).use { out ->
      out.write(obj.toString().toByteArray(Charsets.UTF_8))
      out.fd.sync()
    }
    if (!tmp.renameTo(stateFile)) {
      stateFile.writeBytes(obj.toString().toByteArray(Charsets.UTF_8))
      tmp.delete()
    }
  }

  private fun blacklistLocked(updateId: String, error: String) {
    if (updateId.isNotEmpty() && !state.blacklistedUpdateIds.contains(updateId)) {
      state.blacklistedUpdateIds.add(updateId)
    }
    if (state.stagedUpdateId == updateId) state.stagedUpdateId = null
    if (state.verifiedUpdateId == updateId) state.verifiedUpdateId = null
    state.pendingLaunchUpdateId = null
    state.launchAttempts = 0
    state.rollbackCount += 1
    state.isEmergencyLaunch = true
    state.lastError = error
    persistStateLocked()
  }

  private fun selectCandidateUpdateIdLocked(): String? {
    val blacklisted = state.blacklistedUpdateIds.toSet()
    val staged = state.stagedUpdateId
    if (staged != null) {
      if (!blacklisted.contains(staged) && bundleExists(staged)) return staged
      state.stagedUpdateId = null
    }
    val verified = state.verifiedUpdateId
    if (verified != null) {
      if (!blacklisted.contains(verified) && bundleExists(verified)) return verified
      state.verifiedUpdateId = null
    }
    return null
  }

  private fun bundleExists(updateId: String): Boolean {
    if (!isSafeUpdateId(updateId)) return false
    return File(File(updatesDir, updateId), BUNDLE_FILE_NAME).isFile
  }

  private fun pruneUnusedUpdatesLocked() {
    val keep = mutableSetOf<String>()
    state.stagedUpdateId?.let(keep::add)
    state.verifiedUpdateId?.let(keep::add)
    launchSnapshot.updateId?.let(keep::add)
    updatesDir.listFiles()?.forEach { child ->
      if (!keep.contains(child.name)) {
        child.deleteRecursively()
      }
    }
  }

  private fun fetchSiblingSignature(manifestUri: URI, headers: Map<String, String>): String? {
    return try {
      val sigUri = manifestUri.resolve("manifest.sig")
      val connection = openConnection(sigUri.toURL(), headers)
      try {
        if (connection.responseCode !in 200..299) return null
        connection.inputStream.use { it.readBytes().toString(Charsets.UTF_8).trim() }
          .takeIf { it.isNotEmpty() }
      } finally {
        connection.disconnect()
      }
    } catch (_: Exception) {
      null
    }
  }

  private fun downloadFile(url: URL, destination: File, headers: Map<String, String>) {
    val connection = openConnection(url, headers)
    try {
      val code = connection.responseCode
      if (code !in 200..299) {
        throw IllegalStateException("HTTP $code while downloading $url")
      }
      connection.inputStream.use { input ->
        FileOutputStream(destination).use { output ->
          input.copyTo(output, bufferSize = 65_536)
          output.fd.sync()
        }
      }
    } finally {
      connection.disconnect()
    }
  }

  private fun openConnection(url: URL, headers: Map<String, String>): HttpURLConnection {
    val connection = url.openConnection() as HttpURLConnection
    connection.requestMethod = "GET"
    connection.connectTimeout = CONNECT_TIMEOUT_MS
    connection.readTimeout = READ_TIMEOUT_MS
    connection.useCaches = false
    connection.instanceFollowRedirects = true
    for ((key, value) in headers) {
      if (key.equals("X-Nitro-Manifest-Url", ignoreCase = true)) continue
      connection.setRequestProperty(key, value)
    }
    return connection
  }

  private fun parseHeaders(headersJson: String): Map<String, String> {
    val trimmed = headersJson.trim()
    if (trimmed.isEmpty()) return emptyMap()
    return try {
      val obj = JSONObject(trimmed)
      val map = LinkedHashMap<String, String>()
      val keys = obj.keys()
      while (keys.hasNext()) {
        val key = keys.next()
        val value = obj.opt(key)
        if (value is String) map[key] = value
      }
      map
    } catch (_: Exception) {
      emptyMap()
    }
  }

  private fun parseAndValidateManifest(json: String): StoredManifest {
    val obj = JSONObject(json)
    val schemaVersion = obj.optInt("schemaVersion", -1)
    if (schemaVersion != 1) {
      throw IllegalArgumentException("Unsupported manifest schemaVersion: $schemaVersion.")
    }
    val id = obj.optString("id", "")
    if (!isSafeUpdateId(id)) {
      throw IllegalArgumentException("Unsafe update id: $id")
    }
    val runtimeVersion = obj.optString("runtimeVersion", "")
    if (runtimeVersion.isEmpty()) throw IllegalArgumentException("Manifest runtimeVersion must be non-empty.")
    val channel = obj.optString("channel", "")
    if (channel.isEmpty()) throw IllegalArgumentException("Manifest channel must be non-empty.")
    val platform = obj.optString("platform", "")
    if (platform != "ios" && platform != "android") {
      throw IllegalArgumentException("Unsupported manifest platform: $platform.")
    }
    val createdAt = obj.optString("createdAt", "")
    if (createdAt.isEmpty()) throw IllegalArgumentException("Manifest createdAt must be non-empty.")

    val directive = obj.optStringOrNull("directive")
    val bundleUrl = obj.optStringOrNull("bundleUrl")
    val bundleSha256 = obj.optStringOrNull("bundleSha256")
    val bundleSize = if (obj.has("bundleSize") && !obj.isNull("bundleSize")) obj.getLong("bundleSize") else null

    if (directive != "rollBackToEmbedded") {
      if (bundleUrl.isNullOrEmpty() || bundleSha256 == null || !SHA256_HEX.matches(bundleSha256) || bundleSize == null || bundleSize <= 0) {
        throw IllegalArgumentException("Update manifest requires valid bundleUrl, bundleSha256, and bundleSize.")
      }
    }

    val assets = mutableListOf<StoredAssetManifest>()
    val assetsArr = obj.optJSONArray("assets")
    if (assetsArr != null) {
      for (i in 0 until assetsArr.length()) {
        val item = assetsArr.getJSONObject(i)
        val name = item.optString("name", "")
        if (!isSafeAssetName(name)) throw IllegalArgumentException("Unsafe asset name: $name")
        val url = item.optString("url", "")
        val sha = item.optString("sha256", "")
        val size = item.optLong("size", -1L)
        if (url.isEmpty() || !SHA256_HEX.matches(sha) || size < 0L) {
          throw IllegalArgumentException("Invalid asset manifest entry: $name")
        }
        assets.add(
          StoredAssetManifest(
            name = name,
            url = url,
            sha256 = sha,
            size = size,
            kind = item.optStringOrNull("kind"),
            format = item.optStringOrNull("format"),
            scale = if (item.has("scale") && !item.isNull("scale")) item.optInt("scale") else null,
          )
        )
      }
    }

    return StoredManifest(
      schemaVersion = schemaVersion,
      id = id,
      runtimeVersion = runtimeVersion,
      frameworkId = obj.optStringOrNull("frameworkId"),
      channel = channel,
      platform = platform,
      createdAt = createdAt,
      baseUrl = obj.optStringOrNull("baseUrl"),
      directive = directive,
      bundleUrl = bundleUrl,
      bundleSha256 = bundleSha256,
      bundleSize = bundleSize,
      assets = assets,
    )
  }

  private fun checkCompatibility(manifest: StoredManifest, ctx: CheckContext): String? {
    if (manifest.platform != PLATFORM_NAME) {
      return "Platform mismatch: manifest targets ${manifest.platform}, device is $PLATFORM_NAME."
    }
    if (ctx.expectedRuntime.isNotEmpty() && manifest.runtimeVersion != ctx.expectedRuntime) {
      return "runtimeVersion mismatch: expected ${ctx.expectedRuntime}, got ${manifest.runtimeVersion}."
    }
    if (ctx.expectedChannel.isNotEmpty() && manifest.channel != ctx.expectedChannel) {
      return "Channel mismatch: expected ${ctx.expectedChannel}, got ${manifest.channel}."
    }
    if (!ctx.localFrameworkId.isNullOrEmpty() && !manifest.frameworkId.isNullOrEmpty() &&
      manifest.frameworkId != ctx.localFrameworkId
    ) {
      return "frameworkId mismatch: binary has ${ctx.localFrameworkId}, manifest requires ${manifest.frameworkId}."
    }
    if (ctx.blacklistedIds.contains(manifest.id)) {
      return "Update ${manifest.id} is blacklisted after a previous launch failure."
    }
    if (manifest.directive == "rollBackToEmbedded") {
      return if (ctx.isEmbeddedLaunch) "Already running the embedded bundle." else null
    }
    if (ctx.activeUpdateId == manifest.id) {
      return "Already running update ${manifest.id}."
    }
    return null
  }

  private fun parseHttpUri(raw: String): URI {
    val uri = URI(raw)
    val scheme = uri.scheme?.lowercase()
    if (scheme != "https" && scheme != "http") {
      throw IllegalArgumentException("Unsupported URL scheme for update request: $raw")
    }
    return uri
  }

  private fun resolveHttpUri(raw: String, base: URI?): URI {
    val parsed = URI(raw)
    val resolved = if (parsed.scheme != null) parsed else base?.resolve(parsed)
      ?: throw IllegalArgumentException("Cannot resolve relative update URL without baseUrl: $raw")
    val scheme = resolved.scheme?.lowercase()
    if (scheme != "https" && scheme != "http") {
      throw IllegalArgumentException("Unsupported resolved URL scheme: $resolved")
    }
    return resolved
  }

  private fun isSafeUpdateId(id: String): Boolean = SAFE_UPDATE_ID.matches(id) && !id.contains("..")

  private fun isSafeAssetName(name: String): Boolean = SAFE_ASSET_NAME.matches(name) && !name.contains("..")

  private fun JSONObject.optStringOrNull(key: String): String? {
    if (!has(key) || isNull(key)) return null
    val value = optString(key, "")
    return value.takeIf { it.isNotEmpty() }
  }
}
