package io.github.subhanmammadli.murakebe

import android.app.Application

/**
 * Warms up the updatable yt-dlp fallback engine off the UI thread as soon as
 * the process starts, so the first extraction never pays the Python unpack
 * cost on the main thread.
 */
class MurakebeApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        YtDlpEngine.install(this)
        WebBundleManager.install(this)
    }
}
