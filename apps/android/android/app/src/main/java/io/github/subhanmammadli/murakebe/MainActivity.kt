package io.github.subhanmammadli.murakebe

import android.app.PictureInPictureParams
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.res.Configuration
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import android.util.Rational
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import com.getcapacitor.Bridge
import com.getcapacitor.BridgeActivity
import com.getcapacitor.ServerPath

private const val TAG = "MainActivity"

class MainActivity : BridgeActivity() {
    private var fullscreenActive = false
    private var fullscreenOrientation = "landscape"

    private val mainHandler = Handler(Looper.getMainLooper())
    private var inPip = false
    private var resumed = false
    private var pipExitPending = false
    private var pipExitCheck: Runnable? = null

    /**
     * Serve a verified live web bundle when one was activated for this launch;
     * otherwise keep Capacitor's default APK-bundled `assets/public` UI. The
     * check for a newer bundle runs in the background after launch, so a newly
     * downloaded bundle only takes effect on the next start.
     */
    override fun load() {
        val bundleDir = WebBundleManager.activeBundleDirForLaunch(applicationContext)
        if (bundleDir != null) {
            Log.i(TAG, "Loading live web bundle from ${bundleDir.name}")
            bridgeBuilder.setServerPath(
                ServerPath(ServerPath.PathType.BASE_PATH, bundleDir.absolutePath),
            )
        }
        try {
            super.load()
        } catch (error: Throwable) {
            if (bundleDir == null) throw error
            Log.w(TAG, "Live web bundle failed to load; falling back to APK assets", error)
            WebBundleManager.deactivate(applicationContext)
            bridgeBuilder.setServerPath(
                ServerPath(ServerPath.PathType.ASSET_PATH, Bridge.DEFAULT_WEB_ASSET_DIR),
            )
            super.load()
        }
    }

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
        if (
            !PlaybackState.playing ||
                PlaybackState.isNativeActive() ||
                PlaybackState.musicMode ||
                isInPictureInPictureMode
        ) {
            return
        }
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

    override fun onResume() {
        super.onResume()
        resumed = !isInPictureInPictureMode
        PlaybackState.inPip = isInPictureInPictureMode
        if (resumed) {
            pipExitPending = false
            PlaybackState.pipExitPending = false
            if (!PlaybackState.isNativeActive()) {
                PlaybackState.handoffTaskRemovalGraceUntilMs = 0L
            }
            cancelPipExitCheck()
        }
    }

    override fun onPause() {
        resumed = false
        super.onPause()
    }

    override fun onStop() {
        super.onStop()
        if (isChangingConfigurations) return
        val leftPip = pipExitPending || (inPip && !isInPictureInPictureMode)
        if (!resumed && leftPip) {
            beginPipExit()
            // The PiP window left without returning to full screen (close X or
            // swipe-away). Let a quick expand transition settle; onDestroy also
            // triggers immediately when the task is being finished.
            schedulePipExitCheck(180)
        }
    }

    override fun onPictureInPictureModeChanged(
        isInPictureInPictureMode: Boolean,
        newConfig: Configuration,
    ) {
        super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig)
        if (isInPictureInPictureMode) {
            inPip = true
            resumed = false
            pipExitPending = false
            PlaybackState.inPip = true
            PlaybackState.pipExitPending = false
            cancelPipExitCheck()
        } else {
            val wasInPip = inPip
            inPip = false
            PlaybackState.inPip = false
            if (wasInPip) {
                if (!resumed) {
                    beginPipExit()
                    // Expand resumes the activity; closing destroys or stops it.
                    schedulePipExitCheck(800)
                }
                if (fullscreenActive) {
                    // Returning from the PiP window resumes the same immersive state.
                    hideSystemBars()
                    requestedOrientation = orientationFor(fullscreenOrientation)
                }
            }
        }
        MurakebePlugin.notifyPipChanged(isInPictureInPictureMode)
    }

    /** Marks a PiP exit that has not resumed; handoff or stop will resolve it. */
    private fun beginPipExit() {
        if (pipExitPending) return
        pipExitPending = true
        PlaybackState.pipExitPending = true
        PlaybackState.handoffTaskRemovalGraceUntilMs =
            SystemClock.elapsedRealtime() + PlaybackState.HANDOFF_GRACE_MS
    }

    private fun schedulePipExitCheck(delayMs: Long) {
        cancelPipExitCheck()
        val runnable = Runnable {
            pipExitCheck = null
            if (resumed || isFinishing || isDestroyed) return@Runnable
            if (isInPictureInPictureMode) return@Runnable
            if (!PlaybackState.isNativeActive() && !triggerHandoff()) {
                // Paused video PiP closed: stop playback and let the task go.
                pipExitPending = false
                PlaybackState.pipExitPending = false
                PlaybackState.playing = false
                PlaybackState.session = false
                PlaybackState.clearPlayingSnapshot()
                PlaybackService.stop(applicationContext)
            }
            // Closing the PiP window closes the hidden app task either way.
            // Audio, when handed off, lives on in PlaybackService.
            if (!resumed && !isFinishing && !isDestroyed) {
                finishAndRemoveTask()
            }
        }
        pipExitCheck = runnable
        mainHandler.postDelayed(runnable, delayMs)
    }

    private fun cancelPipExitCheck() {
        pipExitCheck?.let { mainHandler.removeCallbacks(it) }
        pipExitCheck = null
    }

    /**
     * The PiP window was closed while video was playing: keep sound going in
     * the native audio player (same title/track/position) instead of letting
     * destroying the Activity kill playback. Returns true when handed off.
     */
    private fun triggerHandoff(): Boolean {
        if (PlaybackState.isNativeActive()) return true
        val now = SystemClock.elapsedRealtime()
        if (!PlaybackState.preparePipHandoff(now)) return false
        Log.i(TAG, "PiP closed while playing: handing off to native audio")
        // Start preparing the native stream first to shorten the audible gap.
        // Native ownership flags are already set, so the JS pause (and the
        // WebView pause it causes) cannot cancel the handoff.
        PlaybackService.handoff(applicationContext)
        MurakebePlugin.deliverMediaCommand("pause")
        return true
    }

    override fun onDestroy() {
        cancelPipExitCheck()
        PlaybackState.inPip = false
        // SystemUI removes a dismissed PiP task without necessarily setting
        // isFinishing on the Activity, so detect the PiP exit by state too.
        val pipDismissed = (inPip || pipExitPending) && !resumed && !isChangingConfigurations
        inPip = false
        if (pipDismissed && !PlaybackState.isNativeActive()) {
            beginPipExit()
            if (!triggerHandoff()) {
                // Paused PiP closed: nothing should keep playing or stay hidden.
                pipExitPending = false
                PlaybackState.pipExitPending = false
                PlaybackState.playing = false
                PlaybackState.session = false
                PlaybackState.clearPlayingSnapshot()
                PlaybackService.stop(applicationContext)
            }
        } else if (isFinishing && !pipDismissed && !PlaybackState.isNativeActive()) {
            // Back/explicit exit closes the app: nothing should keep playing.
            pipExitPending = false
            PlaybackState.pipExitPending = false
            PlaybackState.playing = false
            PlaybackState.session = false
            PlaybackState.clearPlayingSnapshot()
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
