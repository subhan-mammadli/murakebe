package io.github.subhanmammadli.murakebe

import android.app.PictureInPictureParams
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.res.Configuration
import android.os.Build
import android.os.Bundle
import android.util.Rational
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity() {
    private var fullscreenActive = false
    private var fullscreenOrientation = "landscape"

    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(MurakebePlugin::class.java)
        registerPlugin(UpdaterPlugin::class.java)
        super.onCreate(savedInstanceState)
        handleIntent(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIntent(intent)
    }

    /**
     * Native video fullscreen: immersive (system bars hidden) and, by default,
     * landscape. The web player can ask for portrait at any time (rotate
     * button); playback keeps going across both.
     */
    fun setFullscreen(active: Boolean, orientation: String) {
        fullscreenOrientation = if (orientation == "portrait") "portrait" else "landscape"
        if (active) {
            fullscreenActive = true
            hideSystemBars()
            requestedOrientation = orientationFor(fullscreenOrientation)
            return
        }
        fullscreenActive = false
        val controller = WindowCompat.getInsetsController(window, window.decorView)
        controller.show(WindowInsetsCompat.Type.systemBars())
        requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
    }

    private fun orientationFor(orientation: String): Int =
        if (orientation == "portrait") {
            ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT
        } else {
            ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
        }

    private fun hideSystemBars() {
        val controller = WindowCompat.getInsetsController(window, window.decorView)
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        controller.hide(WindowInsetsCompat.Type.systemBars())
    }

    /**
     * Home/recents while media is playing:
     * - video mode enters picture-in-picture sized to the actual video aspect;
     * - music mode never enters PiP: audio continues under PlaybackService's
     *   media session and the screen may turn off.
     */
    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        if (!PlaybackState.playing || PlaybackState.musicMode || isInPictureInPictureMode) return
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        try {
            val params = PictureInPictureParams.Builder()
                .setAspectRatio(pipAspectRatio())
                .apply {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        setSeamlessResizeEnabled(true)
                    }
                }
                .build()
            enterPictureInPictureMode(params)
        } catch (_: Exception) {
            // PiP can be refused (permissions, split screen); playback goes on.
        }
    }

    /** Fit the PiP window to the video, clamped to Android's allowed range. */
    private fun pipAspectRatio(): Rational {
        val width = PlaybackState.videoWidth
        val height = PlaybackState.videoHeight
        if (width <= 0 || height <= 0) return Rational(16, 9)
        val ratio = (width.toDouble() / height.toDouble()).coerceIn(0.42, 2.38)
        return Rational((ratio * 1000).toInt().coerceAtLeast(1), 1000)
    }

    override fun onPictureInPictureModeChanged(
        isInPictureInPictureMode: Boolean,
        newConfig: Configuration,
    ) {
        super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig)
        if (!isInPictureInPictureMode && fullscreenActive) {
            // Returning from the PiP window resumes the same immersive state.
            hideSystemBars()
            requestedOrientation = orientationFor(fullscreenOrientation)
        }
        MurakebePlugin.notifyPipChanged(isInPictureInPictureMode)
    }

    override fun onDestroy() {
        if (isFinishing) {
            // Back/explicit exit closes the app: nothing should keep playing.
            PlaybackState.playing = false
            PlaybackState.session = false
            PlaybackService.stop(applicationContext)
        }
        super.onDestroy()
    }

    /**
     * Apps without a verified domain cannot claim every YouTube link, so the
     * share sheet is the dependable path. "Share → murakebe" lands here.
     * Kids builds also accept QR pairing links.
     */
    private fun handleIntent(intent: Intent?) {
        if (intent == null) return
        if (BuildConfig.KIDS_EDITION && intent.action == Intent.ACTION_VIEW) {
            val data = intent.data
            if (
                data?.scheme.equals("murakebe-kids", ignoreCase = true) &&
                    data?.host.equals("pair", ignoreCase = true)
            ) {
                data?.getQueryParameter("code")?.trim()?.takeIf { it.isNotEmpty() }?.let {
                    MurakebePlugin.recordPairingCode(it)
                }
                intent.data = null
            }
        }
        if (intent.action != Intent.ACTION_SEND) return
        val text = intent.getStringExtra(Intent.EXTRA_TEXT) ?: return
        val url = Regex("https?://\\S+").find(text)?.value ?: return
        MurakebePlugin.recordShare(url.trim().trimEnd('.', ',', ';', ')', ']', '"', '\''))
    }
}
