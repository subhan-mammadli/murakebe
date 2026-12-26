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

    @Volatile
    var playing: Boolean = false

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
