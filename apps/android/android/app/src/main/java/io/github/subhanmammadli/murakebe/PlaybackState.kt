package io.github.subhanmammadli.murakebe

/**
 * What the web player is doing right now, so MainActivity can decide whether
 * leaving the app should enter picture-in-picture and whether the screen may
 * sleep. Written from the plugin on the UI thread, read from the activity.
 */
object PlaybackState {
    @Volatile
    var playing: Boolean = false

    @Volatile
    var title: String = ""

    @Volatile
    var kind: String = "video"
}
