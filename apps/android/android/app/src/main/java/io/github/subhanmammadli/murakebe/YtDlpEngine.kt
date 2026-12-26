package io.github.subhanmammadli.murakebe

import android.content.Context
import android.util.Log
import com.yausername.youtubedl_android.YoutubeDL
import com.yausername.youtubedl_android.YoutubeDLRequest
import org.json.JSONObject
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicLong
import java.util.concurrent.locks.ReentrantReadWriteLock

/**
 * The auto-updatable fallback engine. Python + QuickJS stay inside the APK
 * (youtubedl-android); only the yt-dlp zipapp is fetched from its official
 * GitHub release, so routine YouTube extraction fixes do not need a new APK.
 *
 * NewPipeExtractor remains the primary engine. This object intentionally has
 * no Android UI dependencies and is safe to call from loopback server threads.
 */
object YtDlpEngine {
    private const val TAG = "YtDlpEngine"
    private const val PREFS = "murakebe_ytdlp"
    private const val KEY_LAST_CHECK = "last_update_check"
    private const val WATCH_URL = "https://www.youtube.com/watch?v="
    private const val INFO_TTL_MS = 10L * 60 * 1000
    private const val AUTO_UPDATE_DELAY_MS = 20_000L
    private const val AUTO_UPDATE_INTERVAL_MS = 24L * 60 * 60 * 1000
    private const val EXTRACT_TIMEOUT_MS = 75_000L

    data class UpdateResult(
        val before: String?,
        val after: String?,
        val updated: Boolean,
        val message: String,
    )

    private data class CachedInfo(val value: JSONObject, val expiresAt: Long)

    @Volatile
    private var appContext: Context? = null

    @Volatile
    private var initialized = false

    @Volatile
    private var cachedVersion: String? = null

    @Volatile
    private var autoUpdateScheduled = false

    private val initLock = Any()
    private val updateLock = Any()
    private val runtimeLock = ReentrantReadWriteLock()
    private val infoCache = ConcurrentHashMap<String, CachedInfo>()
    private val infoLocks = ConcurrentHashMap<String, Any>()
    private val processCounter = AtomicLong(0)

    private val scheduler = Executors.newSingleThreadScheduledExecutor { runnable ->
        Thread(runnable, "murakebe-ytdlp").apply { isDaemon = true }
    }

    private val timeoutExecutor = Executors.newSingleThreadScheduledExecutor { runnable ->
        Thread(runnable, "murakebe-ytdlp-timeout").apply { isDaemon = true }
    }

    /** Stores the application context and warms the runtime off the UI thread. */
    fun install(context: Context) {
        val app = context.applicationContext
        if (appContext == null) appContext = app
        scheduler.execute {
            try {
                ensureInitialized()
                scheduleAutoUpdateIfNeeded()
            } catch (error: Throwable) {
                Log.w(TAG, "yt-dlp initialization failed", error)
            }
        }
    }

    private fun ensureInitialized() {
        if (initialized) return
        synchronized(initLock) {
            if (initialized) return
            val context = appContext ?: throw IllegalStateException("yt-dlp engine is not installed")
            runtimeLock.writeLock().lock()
            try {
                YoutubeDL.getInstance().init(context)
                initialized = true
                Log.i(TAG, "yt-dlp runtime ready")
            } finally {
                runtimeLock.writeLock().unlock()
            }
        }
    }

    /**
     * Version of the active yt-dlp zipapp. The library only records versions
     * after an update, so ask the bundled/updated zipapp itself and cache it.
     * Waits for first-time initialization; call from a background thread.
     */
    fun version(): String? {
        ensureInitialized()
        return readVersion(force = false)
    }

    /** Fast read for health responses: never blocks on first-run unpacking. */
    fun versionOrNull(): String? {
        if (!initialized) return null
        return runCatching { readVersion(force = false) }.getOrNull()
    }

    private fun readVersion(force: Boolean): String? {
        if (!initialized) return null
        if (!force) cachedVersion?.let { return it }

        val lock = runtimeLock.readLock()
        lock.lock()
        try {
            val request = YoutubeDLRequest(emptyList<String>()).addOption("--version")
            val response = YoutubeDL.getInstance().execute(request, null, null)
            if (response.exitCode != 0) return cachedVersion
            val version = response.out.lineSequence()
                .map { it.trim() }
                .lastOrNull { line ->
                    line.isNotEmpty() && line.all { it.isDigit() || it == '.' }
                }
                ?: response.out.lineSequence().map { it.trim() }.lastOrNull { it.isNotEmpty() }
            if (!version.isNullOrBlank()) cachedVersion = version
            return cachedVersion
        } finally {
            lock.unlock()
        }
    }

    /**
     * Extracts the raw yt-dlp JSON for a video. Cached briefly because the
     * result is also reused for metadata and for choosing another audio track.
     */
    fun info(id: String): JSONObject {
        val now = System.currentTimeMillis()
        infoCache[id]?.takeIf { it.expiresAt > now }?.let { return it.value }

        val lock = infoLocks.getOrPut(id) { Any() }
        try {
            synchronized(lock) {
                val fresh = System.currentTimeMillis()
                infoCache[id]?.takeIf { it.expiresAt > fresh }?.let { return it.value }

                val info = extractInfo(id)
                if (infoCache.size > 40) {
                    infoCache.entries.removeIf { it.value.expiresAt <= fresh }
                    if (infoCache.size > 40) infoCache.clear()
                }
                infoCache[id] = CachedInfo(info, fresh + INFO_TTL_MS)
                return info
            }
        } finally {
            infoLocks.remove(id, lock)
        }
    }

    private fun extractInfo(id: String): JSONObject {
        ensureInitialized()
        val request = YoutubeDLRequest(WATCH_URL + id)
            .addOption("--dump-single-json")
            .addOption("--no-playlist")
            .addOption("--no-warnings")
            .addOption("--no-progress")
            .addOption("--socket-timeout", 20)
            .addOption("--retries", 2)

        val processId = "murakebe_${id}_${processCounter.incrementAndGet()}"
        val lock = runtimeLock.readLock()
        lock.lock()
        val timeout = timeoutExecutor.schedule(
            {
                runCatching { YoutubeDL.getInstance().destroyProcessById(processId) }
            },
            EXTRACT_TIMEOUT_MS,
            TimeUnit.MILLISECONDS,
        )
        try {
            val response = try {
                YoutubeDL.getInstance().execute(request, processId, null)
            } catch (error: Exception) {
                val reason = error.message.orEmpty().ifBlank { error.javaClass.simpleName }
                Log.w(TAG, "yt-dlp extraction failed for $id: ${reason.take(1200)}")
                throw classify(reason)
            }

            if (response.exitCode != 0) {
                val detail = (response.err.ifBlank { response.out }).trim().takeLast(1200)
                Log.w(TAG, "yt-dlp exited ${response.exitCode} for $id: $detail")
                throw classify(detail)
            }
            return parseJson(response.out)
        } finally {
            timeout.cancel(false)
            lock.unlock()
        }
    }

    private fun parseJson(out: String): JSONObject {
        val trimmed = out.trim()
        runCatching { JSONObject(trimmed) }.getOrNull()?.let { return it }

        for (line in trimmed.lines().asReversed()) {
            val start = line.indexOf('{')
            if (start < 0) continue
            runCatching { JSONObject(line.substring(start)) }.getOrNull()?.let { return it }
        }
        throw StreamUnavailableException(
            "The fallback extractor returned an unexpected response",
            502,
        )
    }

    /**
     * Turns yt-dlp stderr into the same small set of error codes the server
     * already maps, keeping raw extractor detail out of the UI.
     */
    private fun classify(detail: String): StreamUnavailableException {
        val lower = detail.lowercase(Locale.ROOT)
        if (
            lower.contains("not a bot") ||
            lower.contains("confirm you're not a bot") ||
            lower.contains("confirm you\u2019re not a bot")
        ) {
            return StreamUnavailableException(
                "YouTube requires bot verification from this network",
                503,
                "stream_blocked",
            )
        }

        val unavailable = listOf(
            "private video",
            "video unavailable",
            "this video is not available",
            "has been removed",
            "removed by the uploader",
            "does not exist",
            "members-only",
            "join this channel",
            "sign in to confirm your age",
            "age-restricted",
            "not available in your country",
        )
        if (unavailable.any { lower.contains(it) }) {
            return StreamUnavailableException("This video is not available", 404, "not_found")
        }

        return StreamUnavailableException(
            "The fallback extractor could not prepare this video",
            502,
        )
    }

    /** Manual update from Settings; throws when the update check/download fails. */
    fun updateNow(): UpdateResult = synchronized(updateLock) { updateInternal() }

    private fun updateInternal(): UpdateResult {
        ensureInitialized()
        val context = appContext ?: throw IllegalStateException("yt-dlp engine is not installed")
        val before = readVersion(force = false)

        val write = runtimeLock.writeLock()
        write.lock()
        val status = try {
            YoutubeDL.getInstance().updateYoutubeDL(context, YoutubeDL.UpdateChannel.STABLE)
        } catch (error: Exception) {
            throw IllegalStateException(
                error.message?.takeIf { it.isNotBlank() } ?: "Could not reach the update server",
                error,
            )
        } finally {
            write.unlock()
        }

        infoCache.clear()
        cachedVersion = null
        val after = runCatching { readVersion(force = true) }.getOrNull()
            ?: runCatching { YoutubeDL.getInstance().version(context) }.getOrNull()
        val updated = status == YoutubeDL.UpdateStatus.DONE
        if (updated) Extractors.onEngineUpdated()

        return UpdateResult(
            before = before,
            after = after,
            updated = updated,
            message = if (updated) {
                "yt-dlp updated${before?.let { " from $it" }.orEmpty()}${after?.let { " to $it" }.orEmpty()}"
            } else {
                "yt-dlp is already up to date${after?.let { " ($it)" }.orEmpty()}"
            },
        )
    }

    /**
     * One daily check, delayed so it does not race the first video opened
     * after launch. Failures stay in the local log and retry next day.
     */
    private fun scheduleAutoUpdateIfNeeded() {
        if (autoUpdateScheduled) return
        val context = appContext ?: return
        autoUpdateScheduled = true

        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val lastCheck = prefs.getLong(KEY_LAST_CHECK, 0L)
        if (System.currentTimeMillis() - lastCheck < AUTO_UPDATE_INTERVAL_MS) return

        scheduler.schedule(
            {
                try {
                    val result = updateInternal()
                    prefs.edit().putLong(KEY_LAST_CHECK, System.currentTimeMillis()).apply()
                    Log.i(TAG, result.message)
                } catch (error: Throwable) {
                    prefs.edit().putLong(KEY_LAST_CHECK, System.currentTimeMillis()).apply()
                    Log.w(TAG, "yt-dlp auto-update failed: ${error.message}")
                }
            },
            AUTO_UPDATE_DELAY_MS,
            TimeUnit.MILLISECONDS,
        )
    }

    fun invalidate(id: String) {
        infoCache.remove(id)
    }

    fun invalidateAll() {
        infoCache.clear()
    }
}
