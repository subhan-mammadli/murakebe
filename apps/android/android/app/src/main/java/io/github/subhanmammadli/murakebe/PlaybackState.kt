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

    /** Source video size, used to size the PiP window to the real aspect ratio. */
    @Volatile
    var videoWidth: Int = 0

    @Volatile
    var videoHeight: Int = 0
}
