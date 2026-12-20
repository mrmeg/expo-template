package com.margelo.nitro.app.host

import android.os.Handler
import android.os.Looper
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.PlaybackParameters
import androidx.media3.common.Player
import androidx.media3.common.TrackSelectionOverride
import androidx.media3.common.Tracks
import androidx.media3.common.VideoSize
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import com.margelo.nitro.core.Callback
import com.margelo.nitro.core.Promise
import com.margelo.nitro.core.callAndForget
import com.margelo.nitro.renderer.AndroidHost
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.max

/** Native Media3 ExoPlayer backing both `expo-video` and `expo-audio` shims on Android. */
@OptIn(UnstableApi::class)
class HybridMediaPlayer : HybridMediaPlayerSpec() {
  internal val exoPlayer: ExoPlayer = ExoPlayer.Builder(AndroidHost.context).build()

  private val mainHandler = Handler(Looper.getMainLooper())
  private var status: String = "idle"
  private var playing: Boolean = false
  private var isBuffering: Boolean = false
  private var muted: Boolean = false
  private var loop: Boolean = false
  private var volume: Double = 1.0
  private var playbackRate: Double = 1.0
  private var shouldCorrectPitch: Boolean = true
  private var currentTime: Double = 0.0
  private var duration: Double = 0.0
  private var bufferedPosition: Double = 0.0
  private var isLive: Boolean = false
  private var didJustFinish: Boolean = false
  private var videoWidth: Double = 0.0
  private var videoHeight: Double = 0.0
  private var hasVideoTrack: Boolean = false
  private var errorMessage: String? = null
  private var subtitleTracksJson: String? = null
  private var selectedSubtitleTrackId: String? = null

  private data class SubtitleEntry(
    val id: String,
    val group: Tracks.Group,
    val trackIndex: Int,
  )

  private var subtitleEntries: List<SubtitleEntry> = emptyList()
  private var timeUpdateIntervalMs: Long = 0L
  private var onStateChange: Callback<(state: MediaPlayerState) -> Unit>? = null
  private var isReleased: Boolean = false

  private val tickRunnable = object : Runnable {
    override fun run() {
      if (isReleased || timeUpdateIntervalMs <= 0L) return
      syncFromPlayer()
      emitState()
      mainHandler.postDelayed(this, timeUpdateIntervalMs)
    }
  }

  private val listener = object : Player.Listener {
    override fun onPlaybackStateChanged(playbackState: Int) {
      if (isReleased) return
      when (playbackState) {
        Player.STATE_IDLE -> {
          if (status != "error") status = "idle"
          isBuffering = false
          playing = false
        }
        Player.STATE_BUFFERING -> {
          if (status == "idle") status = "loading"
          isBuffering = true
        }
        Player.STATE_READY -> {
          status = "readyToPlay"
          errorMessage = null
          isBuffering = false
        }
        Player.STATE_ENDED -> {
          status = "readyToPlay"
          isBuffering = false
          playing = false
          if (!loop) {
            didJustFinish = true
          }
        }
      }
      syncFromPlayer()
      emitState()
    }

    override fun onIsPlayingChanged(isPlaying: Boolean) {
      if (isReleased) return
      playing = isPlaying
      if (isPlaying) didJustFinish = false
      syncFromPlayer()
      emitState()
    }

    override fun onVideoSizeChanged(videoSize: VideoSize) {
      if (isReleased) return
      if (videoSize.width > 0 && videoSize.height > 0) {
        val ratio = if (videoSize.pixelWidthHeightRatio > 0f) videoSize.pixelWidthHeightRatio.toDouble() else 1.0
        val rawWidth = videoSize.width.toDouble() * ratio
        val rawHeight = videoSize.height.toDouble()
        if (videoSize.unappliedRotationDegrees == 90 || videoSize.unappliedRotationDegrees == 270) {
          videoWidth = rawHeight
          videoHeight = rawWidth
        } else {
          videoWidth = rawWidth
          videoHeight = rawHeight
        }
        hasVideoTrack = true
        emitState()
      }
    }

    override fun onTracksChanged(tracks: Tracks) {
      if (isReleased) return
      updateTracks(tracks)
      emitState()
    }

    override fun onPlayerError(error: PlaybackException) {
      if (isReleased) return
      status = "error"
      playing = false
      isBuffering = false
      errorMessage = error.message ?: "Media playback error."
      emitState()
    }

    override fun onPositionDiscontinuity(
      oldPosition: Player.PositionInfo,
      newPosition: Player.PositionInfo,
      reason: Int,
    ) {
      if (isReleased) return
      syncFromPlayer()
      emitState()
    }
  }

  init {
    exoPlayer.addListener(listener)
  }

  override fun load(uri: String, headersJson: String?) {
    if (isReleased) return
    didJustFinish = false
    errorMessage = null
    currentTime = 0.0
    duration = 0.0
    bufferedPosition = 0.0
    isLive = false
    videoWidth = 0.0
    videoHeight = 0.0
    hasVideoTrack = false
    subtitleEntries = emptyList()
    subtitleTracksJson = null
    selectedSubtitleTrackId = null
    playing = false
    isBuffering = false

    val trimmed = uri.trim()
    if (trimmed.isEmpty()) {
      exoPlayer.stop()
      exoPlayer.clearMediaItems()
      status = "idle"
      emitState()
      return
    }

    try {
      val androidUri = MediaSourceResolver.toAndroidUri(trimmed)
      val mediaItem = MediaItem.fromUri(androidUri)
      val headers = MediaSourceResolver.parseHeaders(headersJson)
      if (headers.isNotEmpty()) {
        val httpFactory = DefaultHttpDataSource.Factory().setDefaultRequestProperties(headers)
        val dataSourceFactory = DefaultDataSource.Factory(AndroidHost.context, httpFactory)
        val source = DefaultMediaSourceFactory(dataSourceFactory).createMediaSource(mediaItem)
        exoPlayer.setMediaSource(source)
      } else {
        exoPlayer.setMediaItem(mediaItem)
      }
      status = "loading"
      isBuffering = true
      exoPlayer.prepare()
      emitState()
    } catch (error: Throwable) {
      status = "error"
      errorMessage = error.message ?: "Failed to load media."
      emitState()
    }
  }

  override fun play() {
    if (isReleased) return
    if (didJustFinish || exoPlayer.playbackState == Player.STATE_ENDED) {
      didJustFinish = false
      exoPlayer.seekTo(0L)
    }
    exoPlayer.play()
    syncFromPlayer()
    emitState()
  }

  override fun pause() {
    if (isReleased) return
    exoPlayer.pause()
    syncFromPlayer()
    emitState()
  }

  override fun seekTo(seconds: Double): Promise<Unit> {
    if (isReleased) return Promise.resolved(Unit)
    val clamped = if (seconds.isFinite()) max(0.0, seconds) else 0.0
    didJustFinish = false
    currentTime = clamped
    exoPlayer.seekTo((clamped * 1000.0).toLong())
    emitState()
    return Promise.resolved(Unit)
  }

  override fun setMuted(muted: Boolean) {
    if (isReleased) return
    this.muted = muted
    exoPlayer.volume = if (muted) 0f else volume.toFloat()
    emitState()
  }

  override fun setLoop(loop: Boolean) {
    if (isReleased) return
    this.loop = loop
    exoPlayer.repeatMode = if (loop) Player.REPEAT_MODE_ONE else Player.REPEAT_MODE_OFF
    emitState()
  }

  override fun setVolume(volume: Double) {
    if (isReleased) return
    this.volume = volume.coerceIn(0.0, 1.0)
    if (!muted) {
      exoPlayer.volume = this.volume.toFloat()
    }
    emitState()
  }

  override fun setPlaybackRate(rate: Double, shouldCorrectPitch: Boolean) {
    if (isReleased) return
    val safeRate = if (rate.isFinite() && rate > 0.0) rate else 1.0
    this.playbackRate = safeRate
    this.shouldCorrectPitch = shouldCorrectPitch
    val pitch = if (shouldCorrectPitch) 1.0f else safeRate.toFloat()
    exoPlayer.playbackParameters = PlaybackParameters(safeRate.toFloat(), pitch)
    emitState()
  }

  override fun setTimeUpdateInterval(intervalSeconds: Double) {
    if (isReleased) return
    mainHandler.removeCallbacks(tickRunnable)
    val ms = if (intervalSeconds.isFinite() && intervalSeconds > 0.0) {
      max(50L, (intervalSeconds * 1000.0).toLong())
    } else {
      0L
    }
    timeUpdateIntervalMs = ms
    if (ms > 0L) {
      mainHandler.postDelayed(tickRunnable, ms)
    }
  }

  override fun selectSubtitleTrack(trackId: String?) {
    if (isReleased) return
    val builder = exoPlayer.trackSelectionParameters.buildUpon()
    if (trackId == null) {
      builder.setTrackTypeDisabled(C.TRACK_TYPE_TEXT, true)
      builder.clearOverridesOfType(C.TRACK_TYPE_TEXT)
      selectedSubtitleTrackId = null
    } else {
      val entry = subtitleEntries.firstOrNull { it.id == trackId }
      if (entry != null) {
        builder.setTrackTypeDisabled(C.TRACK_TYPE_TEXT, false)
        builder.setOverrideForType(TrackSelectionOverride(entry.group.mediaTrackGroup, listOf(entry.trackIndex)))
        selectedSubtitleTrackId = trackId
      }
    }
    exoPlayer.trackSelectionParameters = builder.build()
    emitState()
  }

  override fun getState(): MediaPlayerState {
    if (!isReleased) syncFromPlayer()
    return makeState()
  }

  override fun setOnStateChange(callback: Callback<(state: MediaPlayerState) -> Unit>?) {
    onStateChange = callback
  }

  override fun release() {
    if (isReleased) return
    isReleased = true
    onStateChange = null
    mainHandler.removeCallbacks(tickRunnable)
    exoPlayer.removeListener(listener)
    exoPlayer.release()
  }

  private fun updateTracks(tracks: Tracks) {
    var foundVideo = false
    val entries = ArrayList<SubtitleEntry>()
    val jsonArray = JSONArray()
    var selectedId: String? = null
    var subtitleCounter = 0

    for (group in tracks.groups) {
      if (group.type == C.TRACK_TYPE_VIDEO && group.length > 0) {
        foundVideo = true
        if (videoWidth <= 0.0 || videoHeight <= 0.0) {
          val fmt = group.getTrackFormat(0)
          if (fmt.width > 0 && fmt.height > 0) {
            if (fmt.rotationDegrees == 90 || fmt.rotationDegrees == 270) {
              videoWidth = fmt.height.toDouble()
              videoHeight = fmt.width.toDouble()
            } else {
              videoWidth = fmt.width.toDouble()
              videoHeight = fmt.height.toDouble()
            }
          }
        }
      } else if (group.type == C.TRACK_TYPE_TEXT) {
        for (i in 0 until group.length) {
          val fmt = group.getTrackFormat(i)
          val id = subtitleCounter.toString()
          subtitleCounter += 1
          entries.add(SubtitleEntry(id, group, i))
          val obj = JSONObject()
          obj.put("id", id)
          obj.put("language", fmt.language ?: "")
          obj.put("label", fmt.label ?: fmt.language ?: "Track ${subtitleCounter}")
          jsonArray.put(obj)
          if (group.isTrackSelected(i)) {
            selectedId = id
          }
        }
      }
    }

    if (foundVideo) hasVideoTrack = true
    subtitleEntries = entries
    subtitleTracksJson = if (entries.isEmpty()) null else jsonArray.toString()
    selectedSubtitleTrackId = selectedId
  }

  private fun syncFromPlayer() {
    val posMs = exoPlayer.currentPosition
    if (posMs >= 0L) {
      currentTime = posMs / 1000.0
    }
    val durMs = exoPlayer.duration
    if (exoPlayer.isCurrentMediaItemLive) {
      isLive = true
      duration = 0.0
    } else if (durMs != C.TIME_UNSET && durMs > 0L) {
      isLive = false
      duration = durMs / 1000.0
    }
    val bufMs = exoPlayer.bufferedPosition
    if (bufMs >= 0L) {
      bufferedPosition = bufMs / 1000.0
    }
    playing = exoPlayer.isPlaying
  }

  private fun makeState(): MediaPlayerState =
    MediaPlayerState(
      status = status,
      playing = playing,
      isBuffering = isBuffering,
      muted = muted,
      loop = loop,
      volume = volume,
      playbackRate = playbackRate,
      currentTime = currentTime,
      duration = duration,
      bufferedPosition = bufferedPosition,
      isLive = isLive,
      didJustFinish = didJustFinish,
      videoWidth = videoWidth,
      videoHeight = videoHeight,
      hasVideoTrack = hasVideoTrack,
      errorMessage = errorMessage,
      subtitleTracksJson = subtitleTracksJson,
      selectedSubtitleTrackId = selectedSubtitleTrackId,
    )

  private fun emitState() {
    if (isReleased) return
    onStateChange?.callAndForget(makeState())
  }

  companion object : HybridMediaPlayerSpec.Companion {
    override fun constructor() = HybridMediaPlayer()
  }
}
