package io.github.subhanmammadli.murakebe

import android.content.Intent
import android.os.Bundle
import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(MurakebePlugin::class.java)
        super.onCreate(savedInstanceState)
        handleIntent(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIntent(intent)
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
