package io.github.subhanmammadli.murakebe

/**
 * What the web player is doing right now, so MainActivity can decide whether
 * leaving the app should enter picture-in-picture (video) or keep a native
 * media session alive without it (music mode), and PlaybackService can build
 * its notification and lock-screen controls.
 *
 * Written from the plugin on the UI thread, read from the activity and the
 * service.
 */
object PlaybackState {
    /** How long a PiP-close handoff tolerates the task-removal callback. */
    const val HANDOFF_GRACE_MS = 5_000L

    /**
     * A PiP close makes the WebView pause at roughly the same moment the
     * Activity learns PiP ended. If that pause report lands first, the last
     * playing snapshot still counts for this long so the close can hand off.
     */
    const val PIP_CLOSE_PAUSE_WINDOW_MS = 400L

    /** The Activity is currently showing the picture-in-picture window. */
    @Volatile
    var inPip: Boolean = false

    /** Latest playing video report, used if a PiP close races a JS pause. */
    @Volatile
    var lastPlayingSnapshot: PlayingSnapshot? = null

    data class PlayingSnapshot(
        val videoId: String,
        val audioId: String,
        val title: String,
        val channel: String,
        val audioUrl: String,
        val positionSeconds: Double,
        val durationSeconds: Double,
        val reportedAtMs: Long,
        val capturedAtMs: Long,
    )

    @Volatile
    var playing: Boolean = false

    /** Video and selected audio track ids, used to restore the player after PiP close. */
    @Volatile
    var videoId: String = ""

    @Volatile
    var audioId: String = ""

    @Volatile
    var title: String = ""

    @Volatile
    var kind: String = "video"

    @Volatile
    var channel: String = ""

    /** Audio-only background mode: no PiP, screen may sleep, media session stays. */
    @Volatile
    var musicMode: Boolean = false

    /**
     * Keep the media session alive while paused in music mode, so the
     * lock screen / headset play button can resume the same track.
     */
    @Volatile
    var session: Boolean = false

    @Volatile
    var positionSeconds: Double = 0.0

    @Volatile
    var durationSeconds: Double = 0.0

    /** Monotonic time (elapsedRealtime) when JS last reported its position. */
    @Volatile
    var reportedAtMs: Long = 0L

    /** Source video size, used to size the PiP window to the real aspect ratio. */
    @Volatile
    var videoWidth: Int = 0

    @Volatile
    var videoHeight: Int = 0

    /** Loopback audio-only URL for the current video, used for PiP handoff. */
    @Volatile
    var audioUrl: String = ""

    /**
     * The PiP window was dismissed and the activity has not resumed (so the
     * user pressed the PiP close button, not expand). Kept long enough for
     * PlaybackService.onTaskRemoved not to cancel the handoff.
     */
    @Volatile
    var pipExitPending: Boolean = false

    /** MainActivity decided to hand playback to the native audio player. */
    @Volatile
    var handoffPending: Boolean = false

    /** Native MediaPlayer owns playback now (preparing, playing or paused). */
    @Volatile
    var nativeAudio: Boolean = false

    @Volatile
    var nativePreparing: Boolean = false

    @Volatile
    var nativePlaying: Boolean = false

    /** elapsedRealtime when the native player took over. */
    @Volatile
    var nativeStartedAtMs: Long = 0L

    /** Estimated start position passed to the native player. */
    @Volatile
    var nativePositionMs: Long = 0L

    @Volatile
    var nativeDurationMs: Long = 0L

    /** Task removal during this window belongs to the PiP-close handoff. */
    @Volatile
    var handoffTaskRemovalGraceUntilMs: Long = 0L

    fun isNativeActive(): Boolean = nativeAudio || handoffPending

    /** Clears the native-owner fields without touching the JS playback fields. */
    fun clearNativeAudio() {
        nativeAudio = false
        nativePreparing = false
        nativePlaying = false
        handoffPending = false
        handoffTaskRemovalGraceUntilMs = 0L
        pipExitPending = false
    }

    /** Remember the last playing video report while it is current. */
    fun recordPlayingSnapshot(nowMs: Long) {
        if (!playing || musicMode) return
        lastPlayingSnapshot = PlayingSnapshot(
            videoId = videoId,
            audioId = audioId,
            title = title,
            channel = channel,
            audioUrl = audioUrl,
            positionSeconds = positionSeconds,
            durationSeconds = durationSeconds,
            reportedAtMs = reportedAtMs,
            capturedAtMs = nowMs,
        )
    }

    fun clearPlayingSnapshot() {
        lastPlayingSnapshot = null
    }

    /**
     * While PiP is visible a JS pause might actually be the WebView reacting
     * to the PiP window closing. Keep the foreground service alive briefly so
     * MainActivity/onTaskRemoved can start the handoff instead of losing it.
     */
    fun canDeferIdleStop(nowMs: Long): Boolean {
        if (musicMode) return false
        if (pipExitPending) return nowMs < handoffTaskRemovalGraceUntilMs
        if (!inPip) return false
        val snapshot = lastPlayingSnapshot ?: return false
        val age = nowMs - snapshot.capturedAtMs
        return age in 0..PIP_CLOSE_PAUSE_WINDOW_MS && isLocalStreamUrl(snapshot.audioUrl)
    }

    /**
     * Resolves the PiP-close handoff: uses the live playing report, or the
     * very recent playing snapshot if the WebView's pause won the race. Sets
     * native ownership and the estimated start position before the service
     * starts its MediaPlayer, so any later JS pause is ignored as stale.
     */
    fun preparePipHandoff(nowMs: Long): Boolean {
        if (isNativeActive()) return true
        if (musicMode) return false

        val chosenVideoId: String
        val chosenAudioId: String
        val chosenTitle: String
        val chosenChannel: String
        val chosenUrl: String
        val chosenPosition: Double
        val chosenDuration: Double
        val chosenReportedAt: Long
        if (playing) {
            if (!isLocalStreamUrl(audioUrl)) return false
            chosenVideoId = videoId
            chosenAudioId = audioId
            chosenTitle = title
            chosenChannel = channel
            chosenUrl = audioUrl
            chosenPosition = positionSeconds
            chosenDuration = durationSeconds
            chosenReportedAt = reportedAtMs
        } else {
            val snapshot = lastPlayingSnapshot ?: return false
            val age = nowMs - snapshot.capturedAtMs
            if (age !in 0..PIP_CLOSE_PAUSE_WINDOW_MS) return false
            if (!isLocalStreamUrl(snapshot.audioUrl)) return false
            chosenVideoId = snapshot.videoId
            chosenAudioId = snapshot.audioId
            chosenTitle = snapshot.title
            chosenChannel = snapshot.channel
            chosenUrl = snapshot.audioUrl
            chosenPosition = snapshot.positionSeconds
            chosenDuration = snapshot.durationSeconds
            chosenReportedAt = snapshot.reportedAtMs
        }

        videoId = chosenVideoId
        audioId = chosenAudioId
        title = chosenTitle
        channel = chosenChannel
        audioUrl = chosenUrl
        positionSeconds = chosenPosition
        durationSeconds = chosenDuration
        reportedAtMs = chosenReportedAt
        nativePositionMs = estimateAudioPositionMs(
            positionSeconds = chosenPosition,
            durationSeconds = chosenDuration,
            reportedAtMs = chosenReportedAt,
            nowMs = nowMs,
            playing = true,
        )
        nativeDurationMs =
            (chosenDuration.takeIf { it.isFinite() && it > 0.0 } ?: 0.0)
                .times(1000.0)
                .toLong()

        handoffPending = true
        nativeAudio = true
        nativePreparing = true
        nativePlaying = false
        nativeStartedAtMs = nowMs
        pipExitPending = false
        handoffTaskRemovalGraceUntilMs = nowMs + HANDOFF_GRACE_MS
        return true
    }

    /**
     * Extrapolates the position JS last reported to the moment the native
     * player takes over. `nowMs` is elapsedRealtime (same clock as reportedAtMs).
     */
    fun estimateAudioPositionMs(
        positionSeconds: Double,
        durationSeconds: Double,
        reportedAtMs: Long,
        nowMs: Long,
        playing: Boolean,
        maxExtrapolationMs: Long = 30_000L,
    ): Long {
        val safePosition = positionSeconds.takeIf { it.isFinite() && it > 0.0 } ?: 0.0
        var estimated = safePosition * 1000.0
        if (playing && reportedAtMs > 0L && nowMs > reportedAtMs) {
            val elapsed = (nowMs - reportedAtMs).coerceAtMost(maxExtrapolationMs)
            estimated += elapsed.toDouble()
        }
        val durationMs = durationSeconds.takeIf { it.isFinite() && it > 0.0 }?.times(1000.0)
        if (durationMs != null) estimated = estimated.coerceAtMost(durationMs)
        return estimated.toLong().coerceAtLeast(0L)
    }

    /**
     * Only the loopback server on this device is an acceptable native audio
     * source; never hand an arbitrary URL from JS to MediaPlayer.
     */
    fun isLocalStreamUrl(url: String): Boolean {
        val raw = url.trim()
        if (raw.isEmpty()) return false
        val uri = try {
            java.net.URI(raw)
        } catch (_: Exception) {
            return false
        }
        if (!"http".equals(uri.scheme, ignoreCase = true)) return false
        val host = uri.host?.lowercase() ?: return false
        if (host != "127.0.0.1" && host != "localhost") return false
        if (uri.port !in 1..65535) return false
        val path = uri.path ?: return false
        return path.startsWith("/api/stream/") && path.endsWith("/media")
    }
}
