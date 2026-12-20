package io.github.subhanmammadli.murakebe

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import android.util.Log
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import fi.iki.elonen.NanoHTTPD
import org.json.JSONArray
import org.json.JSONObject

@CapacitorPlugin(name = "Murakebe")
class MurakebePlugin : Plugin() {
    private var server: MurakebeServer? = null
    private var activeDownload: AndroidDownloader? = null
    private val kidsStore: KidsStore? by lazy {
        if (BuildConfig.KIDS_EDITION) KidsStore(context.applicationContext) else null
    }

    override fun load() {
        super.load()
        active = this
    }

    @PluginMethod
    fun start(call: PluginCall) {
        val existing = server
        if (existing != null && existing.isAlive) {
            call.resolve(result(existing))
            return
        }

        try {
            val created = MurakebeServer(kidsStore)
            created.start(NanoHTTPD.SOCKET_READ_TIMEOUT, false)
            server = created
            Log.i("MurakebePlugin", "local API listening on 127.0.0.1:${created.listeningPort}")
            call.resolve(result(created))
        } catch (error: Exception) {
            call.reject("Could not start the local server", error)
        }
    }

    /** Opens the system screen where the user can make Murakebe handle web links. */
    @PluginMethod
    fun openLinkSettings(call: PluginCall) {
        val packageUri = Uri.parse("package:${context.packageName}")
        val intent = Intent(Settings.ACTION_APP_OPEN_BY_DEFAULT_SETTINGS, packageUri)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        try {
            context.startActivity(intent)
        } catch (_: ActivityNotFoundException) {
            try {
                context.startActivity(
                    Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, packageUri)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                )
            } catch (error: Exception) {
                call.reject("Could not open link settings", error)
                return
            }
        }
        call.resolve()
    }

    @PluginMethod
    fun stop(call: PluginCall) {
        activeDownload?.cancel()
        activeDownload = null
        server?.stop()
        server = null
        call.resolve()
    }

    /** Returns and clears a link that arrived through Android's share sheet. */
    @PluginMethod
    fun consumeSharedLink(call: PluginCall) {
        val url = pendingShare
        pendingShare = null
        call.resolve(JSObject().put("url", url ?: JSONObject.NULL))
    }

    private fun activeFilter(call: PluginCall): Pair<List<BlockRule>, Set<String>>? {
        val kids = kidsStore
        if (kids != null) {
            val filter = kids.filter()
            if (filter == null) {
                call.reject("This device is locked until paired and synced.", "device_locked")
                return null
            }
            return filter.rules to filter.channels
        }
        val rules = Blocking.parseBlockRules(
            Blocking.decodeBlockRulesHeader(call.getString("blockHeader")) ?: emptyList(),
        )
        val channels = Blocking.decodeBlockedChannelsHeader(
            call.getString("blockedChannelsHeader"),
        )?.toSet() ?: emptySet()
        return rules to channels
    }

    @PluginMethod
    fun download(call: PluginCall) {
        val id = call.getString("id")?.trim().orEmpty()
        if (!Extractors.isVideoId(id)) {
            call.reject("Invalid video id")
            return
        }

        val kind = call.getString("kind") ?: "mp4"
        if (kind != "mp4" && kind != "mp3") {
            call.reject("Invalid download format")
            return
        }

        val height = call.getInt("height") ?: 1080
        val bitrate = call.getInt("bitrate") ?: 192
        val filter = activeFilter(call) ?: return
        val rules = filter.first
        val channels = filter.second

        activeDownload?.cancel()
        val downloader = AndroidDownloader(context.applicationContext)
        activeDownload = downloader

        Thread {
            try {
                if (rules.isNotEmpty() || channels.isNotEmpty()) {
                    val blocked = try {
                        ContentFilter.isVideoBlockedForRequest(
                            Extractors.video(id),
                            rules,
                            channels,
                        ) { channelId ->
                            Extractors.channelProfile(channelId)
                        }
                    } catch (error: Exception) {
                        Log.w(TAG, "filter metadata lookup failed for $id", error)
                        false
                    }
                    if (blocked) {
                        call.reject(Blocking.FILTERED_MESSAGE, Blocking.FILTERED_ERROR)
                        return@Thread
                    }
                }
                val (filename, location) = downloader.run(
                    id,
                    kind,
                    height,
                    bitrate,
                    call.getString("audio"),
                ) { phase, received, total ->
                    activity.runOnUiThread {
                        notifyListeners(
                            "downloadProgress",
                            JSObject()
                                .put("id", id)
                                .put("kind", kind)
                                .put("phase", phase)
                                .put("received", received)
                                .put("total", total),
                        )
                    }
                }
                activity.runOnUiThread {
                    call.resolve(
                        JSObject().put("filename", filename).put("location", location),
                    )
                }
            } catch (error: DownloadCancelledException) {
                call.reject("cancelled")
            } catch (error: Exception) {
                Log.w(TAG, "download failed for $id", error)
                call.reject(error.message ?: "The download failed", error)
            } finally {
                if (activeDownload === downloader) activeDownload = null
            }
        }.start()
    }

    @PluginMethod
    fun downloadExternal(call: PluginCall) {
        val id = call.getString("id")?.trim().orEmpty()
        val url = call.getString("url")?.trim().orEmpty()
        if (!url.startsWith("https://") && !url.startsWith("http://")) {
            call.reject("Invalid post url")
            return
        }

        val kind = call.getString("kind") ?: "mp4"
        if (kind != "mp4" && kind != "mp3") {
            call.reject("Invalid download format")
            return
        }
        val bitrate = call.getInt("bitrate") ?: 192
        val filter = activeFilter(call) ?: return
        val rules = filter.first

        activeDownload?.cancel()
        val downloader = AndroidDownloader(context.applicationContext)
        activeDownload = downloader

        Thread {
            try {
                val post = ExternalExtractor.extract(url)
                if (ContentFilter.isExternalBlocked(post.title, post.uploader, rules, post.description)) {
                    call.reject(Blocking.FILTERED_MESSAGE, Blocking.FILTERED_ERROR)
                    return@Thread
                }
                val progressId = id.ifEmpty { post.id }
                val (filename, location) = downloader.runExternal(post, kind, bitrate) { phase, received, total ->
                    activity.runOnUiThread {
                        notifyListeners(
                            "downloadProgress",
                            JSObject()
                                .put("id", progressId)
                                .put("kind", kind)
                                .put("phase", phase)
                                .put("received", received)
                                .put("total", total),
                        )
                    }
                }
                activity.runOnUiThread {
                    call.resolve(
                        JSObject().put("filename", filename).put("location", location),
                    )
                }
            } catch (error: DownloadCancelledException) {
                call.reject("cancelled")
            } catch (error: Exception) {
                Log.w(TAG, "external download failed", error)
                call.reject(error.message ?: "The download failed", error)
            } finally {
                if (activeDownload === downloader) activeDownload = null
            }
        }.start()
    }

    @PluginMethod
    fun cancelDownload(call: PluginCall) {
        activeDownload?.cancel()
        activeDownload = null
        call.resolve()
    }

    /** Tells the web layer which edition this binary is. */
    @PluginMethod
    fun edition(call: PluginCall) {
        val payload = JSObject()
            .put("kids", BuildConfig.KIDS_EDITION)
            .put("version", BuildConfig.VERSION_NAME)
        if (BuildConfig.KIDS_EDITION) payload.put("apiUrl", BuildConfig.KIDS_API_URL)
        call.resolve(payload)
    }

    /** Non-secret Kids state for the locked screen/settings. */
    @PluginMethod
    fun kidsState(call: PluginCall) {
        val kids = kidsStore
        if (kids == null) {
            call.resolve(JSObject().put("kids", false))
            return
        }
        call.resolve(
            JSObject()
                .put("kids", true)
                .put("paired", kids.isPaired)
                .put("ready", kids.isReady)
                .put("familyName", kids.familyName ?: JSONObject.NULL)
                .put("ruleCount", kids.ruleCount)
                .put("channelCount", kids.channelCount)
                .put("apiConfigured", BuildConfig.KIDS_API_URL.isNotBlank()),
        )
    }

    /** Fetch the current family rules using the stored device credentials. */
    @PluginMethod
    fun refreshKidsConfig(call: PluginCall) {
        val kids = kidsStore
        if (kids == null) {
            call.resolve(JSObject().put("status", "not_configured"))
            return
        }
        Thread {
            val result = KidsClient(kids).refresh()
            resolveOnUi(
                call,
                JSObject()
                    .put("status", result.status)
                    .put("familyName", result.familyName ?: JSONObject.NULL)
                    .put("rules", JSONArray(result.rules))
                    .put("channels", result.channels.toJsonArray()),
            )
        }.start()
    }

    /** Join this device to a family with a one-time parent pairing code. */
    @PluginMethod
    fun pairKids(call: PluginCall) {
        val kids = kidsStore
        if (kids == null) {
            call.resolve(JSObject().put("ok", false).put("error", "not_configured"))
            return
        }
        val code = call.getString("code")?.trim().orEmpty()
        if (code.isEmpty()) {
            call.resolve(JSObject().put("ok", false).put("error", "invalid_code"))
            return
        }
        Thread {
            val result = KidsClient(kids).pair(code)
            resolveOnUi(
                call,
                JSObject()
                    .put("ok", result.ok)
                    .put("error", result.error ?: JSONObject.NULL)
                    .put("message", result.message ?: JSONObject.NULL)
                    .put("familyName", result.familyName ?: JSONObject.NULL)
                    .put("rules", JSONArray(result.rules))
                    .put("channels", result.channels.toJsonArray()),
            )
        }.start()
    }

    /** Code delivered by a `murakebe-kids://pair?code=…` QR link intent. */
    @PluginMethod
    fun consumePairingCode(call: PluginCall) {
        val code = pendingPairingCode
        pendingPairingCode = null
        call.resolve(JSObject().put("code", code ?: JSONObject.NULL))
    }

    /**
     * The web player reports what it is doing. MainActivity uses it to enter
     * picture-in-picture when the user leaves and to keep the screen awake.
     */
    @PluginMethod
    fun setPlaybackState(call: PluginCall) {
        val playing = call.getBoolean("playing") ?: false
        PlaybackState.playing = playing
        PlaybackState.title = call.getString("title")?.take(200) ?: ""
        PlaybackState.kind = call.getString("kind") ?: "video"
        val current = activity
        if (current == null) {
            call.resolve()
            return
        }
        current.runOnUiThread {
            if (playing) {
                current.window.addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            } else {
                current.window.clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            }
        }
        if (playing) {
            PlaybackService.start(context.applicationContext, PlaybackState.title)
        } else {
            PlaybackService.stop(context.applicationContext)
        }
        call.resolve()
    }

    private fun resolveOnUi(call: PluginCall, payload: JSObject) {
        val current = activity
        if (current != null) {
            current.runOnUiThread { call.resolve(payload) }
        } else {
            call.resolve(payload)
        }
    }

    private fun result(server: MurakebeServer): JSObject =
        JSObject()
            .put("port", server.listeningPort)
            .put("baseUrl", "http://127.0.0.1:${server.listeningPort}")

    override fun handleOnDestroy() {
        activeDownload?.cancel()
        activeDownload = null
        server?.stop()
        server = null
        if (active === this) active = null
        super.handleOnDestroy()
    }

    companion object {
        private const val TAG = "MurakebePlugin"

        private var pendingShare: String? = null
        private var pendingPairingCode: String? = null

        @Volatile
        private var active: MurakebePlugin? = null

        /** Called from MainActivity when a link arrives through the share sheet. */
        fun recordShare(url: String) {
            pendingShare = url
        }

        /** Called from MainActivity when picture-in-picture starts or ends. */
        fun notifyPipChanged(inPip: Boolean) {
            val plugin = active ?: return
            val current = plugin.activity ?: return
            current.runOnUiThread {
                try {
                    plugin.notifyListeners("pipChanged", JSObject().put("inPip", inPip))
                } catch (error: Exception) {
                    Log.w(TAG, "could not deliver PiP event", error)
                }
            }
        }

        /** Media notification actions (pause) arrive through the service. */
        fun deliverMediaCommand(command: String) {
            val plugin = active ?: return
            val current = plugin.activity ?: return
            current.runOnUiThread {
                try {
                    plugin.notifyListeners(
                        "mediaCommand",
                        JSObject().put("command", command),
                    )
                } catch (error: Exception) {
                    Log.w(TAG, "could not deliver media command", error)
                }
            }
        }

        /** Called from MainActivity for `murakebe-kids://pair?code=…` intents. */
        fun recordPairingCode(code: String) {
            val cleaned = code.trim().take(64)
            if (cleaned.isEmpty()) return
            pendingPairingCode = cleaned
            val plugin = active ?: return
            val current = plugin.activity ?: return
            current.runOnUiThread {
                try {
                    plugin.notifyListeners("pairingCode", JSObject().put("code", cleaned))
                } catch (error: Exception) {
                    Log.w(TAG, "could not deliver pairing code event", error)
                }
            }
        }
    }
}
