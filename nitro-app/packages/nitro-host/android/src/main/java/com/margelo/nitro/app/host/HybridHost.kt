package com.margelo.nitro.app.host

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.os.LocaleList
import android.widget.TextView
import com.margelo.nitro.core.Callback
import com.margelo.nitro.core.Promise
import com.margelo.nitro.renderer.AndroidHost
import com.margelo.nitro.renderer.HybridLabelSpec
import com.margelo.nitro.renderer.HybridScrollViewSpec
import com.margelo.nitro.renderer.HybridTextInputSpec
import com.margelo.nitro.renderer.HybridViewSpec
import com.margelo.nitro.renderer.NativeView
import java.util.Locale
import java.util.concurrent.Executors

/** Native features NitroUI 0.6.1 leaves out. NitroUI calls hybrid objects on the main Looper. */
class HybridHost : HybridHostSpec() {
  override fun setAccessibility(view: HybridViewSpec, options: AccessibilityOptions) {
    AccessibilityConfigurator.apply(options, NativeViews.of(view))
  }

  override fun configureText(label: HybridLabelSpec, optionsJson: String) {
    TextConfigurator.apply(optionsJson, NativeViews.textView(label), label)
  }

  override fun clearTextFormatting(label: HybridLabelSpec) {
    TextConfigurator.clear(NativeViews.textView(label), label)
  }

  override fun configureTextInput(input: HybridTextInputSpec, options: TextInputOptions) {
    TextInputConfigurator.apply(options, NativeViews.editText(input))
    (input as? NativeView)?.nativeState?.invalidateLayout()
  }

  override fun setTextInputFont(input: HybridTextInputSpec, font: HybridLabelSpec) {
    val label = NativeViews.of(font) as? TextView
      ?: throw IllegalStateException("The font label has no TextView.")
    TextInputConfigurator.setFont(NativeViews.editText(input), label.typeface, label.textSize)
    (input as? NativeView)?.nativeState?.invalidateLayout()
  }

  override fun setOnSubmitEditing(input: HybridTextInputSpec, callback: Callback<(text: String) -> Unit>?) {
    TextInputConfigurator.setOnSubmitEditing(NativeViews.editText(input), callback)
  }

  override fun scrollTo(scroll: HybridScrollViewSpec, x: Double, y: Double, animated: Boolean) {
    ScrollConfigurator.scrollTo(NativeViews.scrollView(scroll), x, y, animated)
  }

  override fun getContentOffset(scroll: HybridScrollViewSpec): ContentOffset =
    ScrollConfigurator.contentOffset(NativeViews.scrollView(scroll))

  override fun configureScroll(
    scroll: HybridScrollViewSpec,
    scrollEnabled: Boolean?,
    bounces: Boolean?,
    alwaysBounceVertical: Boolean?,
    alwaysBounceHorizontal: Boolean?,
    keyboardDismissMode: KeyboardDismissMode?,
    pagingEnabled: Boolean?,
  ) {
    val options = ScrollSettings(scrollEnabled, bounces, alwaysBounceVertical, alwaysBounceHorizontal, keyboardDismissMode, pagingEnabled)
    ScrollConfigurator.apply(options, NativeViews.scrollView(scroll))
  }

  // UIKit's scroll-edge effect has no Android counterpart.
  override fun setScrollEdgeEffectsHidden(scroll: HybridScrollViewSpec, top: Boolean, bottom: Boolean) {
    NativeViews.scrollView(scroll)
  }

  override fun setScrollRefreshControl(
    scroll: HybridScrollViewSpec,
    refreshing: Boolean,
    tintColor: Double?,
    onRefresh: Callback<() -> Unit>,
  ) {
    RefreshConfigurator.set(
      scrollView = NativeViews.scrollView(scroll),
      refreshing = refreshing,
      tintColor = tintColor?.let(HostColor::argb),
      onRefresh = onRefresh,
    )
  }

  override fun clearScrollRefreshControl(scroll: HybridScrollViewSpec) {
    RefreshConfigurator.clear(NativeViews.scrollView(scroll))
  }

  override fun setHeaderButtons(
    anchorView: HybridViewSpec,
    side: HeaderButtonSide,
    buttonsJson: String,
    onPress: Callback<(buttonId: String) -> Unit>,
  ) {
    HeaderButtonsConfigurator.set(NativeViews.of(anchorView), side, buttonsJson, onPress)
  }

  override fun clearHeaderButtons(anchorView: HybridViewSpec, side: HeaderButtonSide) {
    HeaderButtonsConfigurator.clear(NativeViews.of(anchorView), side)
  }

  override fun impact(style: HapticImpactStyle) = Haptics.impact(style)

  override fun notification(type: HapticNotificationType) = Haptics.notification(type)

  override fun selection() = Haptics.selection()

  override fun getClipboardString(): Promise<String> {
    val clipboard = AndroidHost.context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
    val clip = clipboard.primaryClip
    val text = if (clip != null && clip.itemCount > 0) clip.getItemAt(0).coerceToText(AndroidHost.context).toString() else ""
    return Promise.resolved(text)
  }

  override fun setClipboardString(text: String) {
    val clipboard = AndroidHost.context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
    clipboard.setPrimaryClip(ClipData.newPlainText("text", text))
  }

  override fun getSecureItem(key: String): Promise<String?> =
    Promise.parallel(secureStoreExecutor) { SecureStore.get(AndroidHost.context, key) }

  override fun setSecureItem(key: String, value: String): Promise<Unit> =
    Promise.parallel(secureStoreExecutor) { SecureStore.set(AndroidHost.context, key, value) }

  override fun removeSecureItem(key: String): Promise<Unit> =
    Promise.parallel(secureStoreExecutor) { SecureStore.remove(AndroidHost.context, key) }

  override fun setTintColor(color: Double?) {
    ChromeTint.set(color?.let(HostColor::argb))
  }

  override fun setTabBarColors(background: Double?, indicator: Double?, unselected: Double?) {
    ChromeTint.setBarColors(background?.let(HostColor::argb), indicator?.let(HostColor::argb), unselected?.let(HostColor::argb))
  }

  override fun setStatusBarStyle(style: StatusBarStyle) {
    ChromeTint.setStatusBarStyle(style)
  }

  override fun showAlert(options: AlertOptions): Promise<Double> {
    val promise = Promise<Double>()
    AlertPresenter.present(options) { index -> promise.resolve(index.toDouble()) }
    return promise
  }

  override fun getAppState(): String = AppEvents.state

  override fun setOnAppStateChange(callback: Callback<(state: String) -> Unit>?) = AppEvents.setOnStateChange(callback)

  override fun getInitialURL(): String? = AppEvents.initialUrl

  override fun setOnOpenURL(callback: Callback<(url: String) -> Unit>?) = AppEvents.setOnOpenURL(callback)

  override fun describeView(view: HybridViewSpec): String = ViewDescription.json(NativeViews.of(view))

  override fun pickMedia(options: MediaPickerOptions): Promise<MediaPickerResult> {
    val promise = Promise<MediaPickerResult>()
    MediaPicker.present(
      options = options,
      onSuccess = { result -> promise.resolve(result) },
      onError = { error -> promise.reject(error) },
    )
    return promise
  }

  override fun getCacheDirectory(): String = FileOps.cacheDirectory(AndroidHost.context)

  override fun getDocumentDirectory(): String = FileOps.documentDirectory(AndroidHost.context)

  override fun statFile(uri: String): FileStat = FileOps.stat(AndroidHost.context, uri)

  override fun readFileBase64(uri: String): Promise<String> =
    Promise.parallel(FileOps.executor) { FileOps.readBase64(AndroidHost.context, uri) }

  override fun writeFileBase64(uri: String, base64: String): Promise<Unit> =
    Promise.parallel(FileOps.executor) { FileOps.writeBase64(uri, base64) }

  override fun deleteFile(uri: String) = FileOps.delete(uri)

  override fun uploadFile(
    taskId: String,
    options: FileUploadOptions,
    onProgress: Callback<(progress: FileUploadProgress) -> Unit>?,
  ): Promise<FileUploadResult> {
    val promise = Promise<FileUploadResult>()
    FileUploader.upload(
      taskId = taskId,
      options = options,
      onProgress = onProgress,
      onSuccess = { result -> promise.resolve(result) },
      onError = { error -> promise.reject(error) },
    )
    return promise
  }

  override fun cancelUpload(taskId: String) = FileUploader.cancel(taskId)

  override fun probeImageDimensions(uri: String): Promise<ImageDimensions> =
    Promise.parallel(ImageProcessor.executor) { ImageProcessor.probeDimensions(uri) }

  override fun manipulateImage(options: ManipulateImageOptions): Promise<ManipulatedImageResult> =
    Promise.parallel(ImageProcessor.executor) { ImageProcessor.manipulate(AndroidHost.context, options) }

  override fun extractVideoThumbnail(uri: String, timeSeconds: Double): Promise<ManipulatedImageResult> =
    Promise.parallel(VideoThumbnailer.executor) { VideoThumbnailer.extract(AndroidHost.context, uri, timeSeconds) }

  override fun installCrashHandler() {
    CrashHandler.install(AndroidHost.context)
  }

  override fun getPendingCrashReport(): String? =
    CrashHandler.getPendingReport(AndroidHost.context)

  override fun clearPendingCrashReport() {
    CrashHandler.clearPendingReport(AndroidHost.context)
  }

  override fun getPreferredLocales(): Array<String> {
    val list = LocaleList.getDefault()
    if (list.isEmpty) return arrayOf(Locale.getDefault().toLanguageTag())
    return Array(list.size()) { index -> list[index].toLanguageTag() }
  }

  companion object : HybridHostSpec.Companion {
    // One thread keeps Keystore and SharedPreferences access in order.
    private val secureStoreExecutor = Executors.newSingleThreadExecutor()

    override fun constructor() = HybridHost()
  }
}
