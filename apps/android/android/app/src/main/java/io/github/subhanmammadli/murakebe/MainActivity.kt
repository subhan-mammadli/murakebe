package io.github.subhanmammadli.murakebe

import android.app.PictureInPictureParams
import android.content.Intent
import android.content.res.Configuration
import android.os.Build
import android.os.Bundle
import android.util.Rational
import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity() {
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
     * Home/recents while media is playing: keep the video visible in a small
     * window instead of stopping it. The screen-off case is covered by the
     * keep-screen-on flag while playback is active.
     */
    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        if (!PlaybackState.playing || isInPictureInPictureMode) return
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        try {
            enterPictureInPictureMode(
                PictureInPictureParams.Builder()
                    .setAspectRatio(Rational(16, 9))
                    .build(),
            )
        } catch (_: Exception) {
            // PiP can be refused (permissions, split screen); playback goes on.
        }
    }

    override fun onPictureInPictureModeChanged(
        isInPictureInPictureMode: Boolean,
        newConfig: Configuration,
    ) {
        super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig)
        MurakebePlugin.notifyPipChanged(isInPictureInPictureMode)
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
