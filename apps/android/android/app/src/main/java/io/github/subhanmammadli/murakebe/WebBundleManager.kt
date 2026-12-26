package io.github.subhanmammadli.murakebe

import android.content.Context
import android.util.Log
import net.i2p.crypto.eddsa.EdDSAEngine
import net.i2p.crypto.eddsa.EdDSAPublicKey
import net.i2p.crypto.eddsa.spec.EdDSANamedCurveTable
import net.i2p.crypto.eddsa.spec.EdDSAPublicKeySpec
import okhttp3.Request
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.net.URI
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.security.MessageDigest
import java.util.Base64
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.zip.ZipInputStream

/**
 * Signed live web bundle manager.
 *
 * The web UI normally lives inside the APK (`assets/public`). To fix UI bugs
 * without shipping a new APK, a newer Vite `dist/` zip can be published next
 * to a signed `bundle.json`. This manager checks that manifest at most once a
 * day after launch (and on demand from Settings), verifies its Ed25519
 * signature with the key baked into the APK, downloads the zip, verifies its
 * size and SHA-256, extracts it safely, and points the next launch at it.
 *
 * Failure at any step leaves the APK-bundled assets untouched. A bundle older
 * than or equal to the embedded/active version is never applied (downgrade
 * prevention), and a bundle requiring a newer APK is skipped until the APK is
 * updated. The manifest URL itself is fixed; only the signed document can
 * point at a bundle zip.
 */
object WebBundleManager {
    private const val TAG = "WebBundleManager"
    private const val PREFS = "murakebe_web_bundle"
    private const val KEY_LAST_CHECK = "last_check_ms"
    private const val KEY_CHANNEL = "channel"
    private const val KEY_LAST_ERROR = "last_error"
    private const val ROOT_DIR = "web-bundles"
    private const val POINTER_FILE = "active.json"
    private const val AUTO_CHECK_DELAY_MS = 12_000L
    private const val CHECK_INTERVAL_MS = 24L * 60 * 60 * 1000
    private const val MAX_MANIFEST_BYTES = 64L * 1024
    private const val MAX_SIGNATURE_BYTES = 4L * 1024

    const val STABLE_MANIFEST_URL =
        "https://subhan-mammadli.github.io/murakebe/updates/bundle.json"
    const val BETA_MANIFEST_URL =
        "https://subhan-mammadli.github.io/murakebe/updates/beta/bundle.json"

    /** Raw 32-byte Ed25519 public key; the private key stays with the owner/CI. */
    const val UPDATE_PUBLIC_KEY_BASE64 = "slBSxnTxzWextwqDEnK9N8SKrmwQodIlU8ph9SGvFiA="

    data class Status(
        val embeddedVersion: Long,
        val activeVersion: Long,
        val activeVersionName: String?,
        val channel: String,
        val lastCheckedAt: Long,
        val lastError: String?,
        val updated: Boolean = false,
        val upToDate: Boolean = false,
    )

    @Volatile
    private var appContext: Context? = null

    @Volatile
    private var scheduled = false

    private val lock = Any()
    private val executor = Executors.newSingleThreadScheduledExecutor { runnable ->
        Thread(runnable, "murakebe-web-bundle").apply { isDaemon = true }
    }

    /** Called from Application.onCreate; schedules the daily check off the UI thread. */
    fun install(context: Context) {
        val app = context.applicationContext
        if (appContext == null) appContext = app
        synchronized(lock) {
            if (scheduled) return
            scheduled = true
        }
        executor.schedule({
            try {
                val ctx = appContext ?: return@schedule
                val prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                val last = prefs.getLong(KEY_LAST_CHECK, 0L)
                if (System.currentTimeMillis() - last >= CHECK_INTERVAL_MS) {
                    checkInternal(ctx)
                }
            } catch (error: Throwable) {
                Log.w(TAG, "scheduled web bundle check failed", error)
            }
        }, AUTO_CHECK_DELAY_MS, TimeUnit.MILLISECONDS)
    }

    fun channel(context: Context): String {
        val stored = context.applicationContext
            .getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getString(KEY_CHANNEL, "stable")
        return if (stored == "beta") "beta" else "stable"
    }

    fun setChannel(context: Context, channel: String): Status {
        val app = context.applicationContext
        val normalized = if (channel == "beta") "beta" else "stable"
        app.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_CHANNEL, normalized)
            // Switching channels should check the new channel on the next launch.
            .remove(KEY_LAST_CHECK)
            .apply()
        return status(app)
    }

    fun status(context: Context): Status {
        val app = context.applicationContext
        val prefs = app.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val embedded = embeddedBundleVersion(app)
        val pointer = readActivePointer(app)
        val active = pointer?.takeIf {
            it.bundleVersion > embedded &&
                bundleDirectoryIsUsable(bundleDir(app, it.dirName), it.bundleVersion)
        }
        return Status(
            embeddedVersion = embedded,
            activeVersion = active?.bundleVersion ?: embedded,
            activeVersionName = active?.version,
            channel = channel(app),
            lastCheckedAt = prefs.getLong(KEY_LAST_CHECK, 0L),
            lastError = prefs.getString(KEY_LAST_ERROR, null),
        )
    }

    /** Manual check from Settings; returns the resulting status (with error text on failure). */
    fun checkNow(context: Context): Status {
        val app = context.applicationContext
        return try {
            checkInternal(app)
        } catch (error: Throwable) {
            Log.w(TAG, "manual web bundle check failed", error)
            finish(app, System.currentTimeMillis(), error.message?.take(200) ?: "error", false, false)
        }
    }

    /**
     * Directory to serve from for this launch, or null to use APK-bundled
     * assets. An invalid or older-than-embedded pointer is cleared so the app
     * always has a working UI.
     */
    fun activeBundleDirForLaunch(context: Context): File? {
        val app = context.applicationContext
        val pointer = readActivePointer(app) ?: return null
        val embedded = embeddedBundleVersion(app)
        if (pointer.bundleVersion <= embedded) {
            deactivate(app)
            cleanupOldBundles(app, keepDirName = null)
            return null
        }
        val dir = bundleDir(app, pointer.dirName)
        if (!bundleDirectoryIsUsable(dir, pointer.bundleVersion)) {
            Log.w(TAG, "active web bundle is invalid; falling back to APK assets")
            deactivate(app)
            cleanupOldBundles(app, keepDirName = null)
            return null
        }
        return dir
    }

    fun deactivate(context: Context) {
        val root = rootDir(context.applicationContext)
        File(root, POINTER_FILE).delete()
        File(root, "$POINTER_FILE.tmp").delete()
    }

    private fun checkInternal(context: Context): Status = synchronized(lock) {
        val app = context.applicationContext
        val channel = channel(app)
        val manifestUrl = manifestUrl(channel)
        val checkedAt = System.currentTimeMillis()
        try {
            val manifestBytes = fetchBytes(manifestUrl, MAX_MANIFEST_BYTES, 15)
            val signatureBytes = fetchBytes("$manifestUrl.sig", MAX_SIGNATURE_BYTES, 15)
            if (!verifyEd25519(UPDATE_PUBLIC_KEY_BASE64, manifestBytes, signatureBytes.toString(Charsets.UTF_8))) {
                throw BundleCheckException("signature")
            }
            val manifest = parseBundleManifest(manifestBytes.toString(Charsets.UTF_8), manifestUrl)
            if (manifest.channel != channel) throw BundleCheckException("channel mismatch")

            val appVersion = BuildConfig.VERSION_NAME
            val embedded = embeddedBundleVersion(app)
            val pointer = readActivePointer(app)
            val activeVersion = pointer?.bundleVersion ?: 0L

            if (compareSemver(appVersion, manifest.minAppVersion) < 0) {
                return finish(
                    app,
                    checkedAt,
                    "requires app ${manifest.minAppVersion}",
                    updated = false,
                    upToDate = false,
                )
            }
            if (!shouldApplyBundle(
                    manifest.bundleVersion,
                    embedded,
                    activeVersion,
                    appVersion,
                    manifest.minAppVersion,
                )
            ) {
                if (pointer != null && pointer.bundleVersion <= embedded) {
                    deactivate(app)
                    cleanupOldBundles(app, keepDirName = null)
                }
                return finish(app, checkedAt, null, updated = false, upToDate = true)
            }

            val root = rootDir(app).apply { mkdirs() }
            val tmpDir = File(root, "tmp").apply { mkdirs() }
            val zipFile = File(tmpDir, "bundle-${manifest.bundleVersion}.zip")
            val staging = File(root, "staging-${System.nanoTime()}")
            try {
                downloadVerified(manifest, zipFile)
                if (staging.exists()) staging.deleteRecursively()
                safeExtractZip(zipFile, staging)
                if (!bundleDirectoryIsUsable(staging, manifest.bundleVersion)) {
                    throw BundleCheckException("invalid bundle contents")
                }
                val bundlesDir = File(root, "bundles").apply { mkdirs() }
                val dirName = "b${manifest.bundleVersion}"
                val target = File(bundlesDir, dirName)
                if (target.exists()) target.deleteRecursively()
                if (!staging.renameTo(target)) {
                    throw BundleCheckException("could not activate bundle")
                }
                writePointer(app, ActivePointer(dirName, manifest.bundleVersion, manifest.version))
                cleanupOldBundles(app, keepDirName = dirName)
                return finish(app, checkedAt, null, updated = true, upToDate = false)
            } finally {
                zipFile.delete()
                if (staging.exists()) staging.deleteRecursively()
            }
        } catch (error: Throwable) {
            Log.w(TAG, "web bundle check failed: ${error.message}")
            return finish(
                app,
                checkedAt,
                error.message?.take(200) ?: "error",
                updated = false,
                upToDate = false,
            )
        }
    }

    private fun finish(
        context: Context,
        checkedAt: Long,
        error: String?,
        updated: Boolean,
        upToDate: Boolean,
    ): Status {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val editor = prefs.edit().putLong(KEY_LAST_CHECK, checkedAt)
        if (error == null) editor.remove(KEY_LAST_ERROR) else editor.putString(KEY_LAST_ERROR, error)
        editor.apply()
        return status(context).copy(updated = updated, upToDate = upToDate)
    }

    private fun manifestUrl(channel: String): String =
        if (channel == "beta") BETA_MANIFEST_URL else STABLE_MANIFEST_URL

    private fun rootDir(context: Context): File = File(context.filesDir, ROOT_DIR)

    private fun bundleDir(context: Context, dirName: String): File =
        File(File(rootDir(context), "bundles"), dirName)

    private fun fetchBytes(url: String, maxBytes: Long, timeoutSeconds: Long): ByteArray {
        val client = Http.client.newBuilder()
            .readTimeout(timeoutSeconds, TimeUnit.SECONDS)
            .build()
        val request = Request.Builder()
            .url(url)
            .header("Accept", "application/json, text/plain, */*")
            .header("Cache-Control", "no-cache")
            .build()
        client.newCall(request).execute().use { response ->
            if (!response.isSuccessful) throw BundleCheckException("HTTP ${response.code}")
            val body = response.body
            val length = body.contentLength()
            if (length > maxBytes) throw BundleCheckException("payload too large")
            val out = ByteArrayOutputStream()
            body.byteStream().use { input ->
                val buffer = ByteArray(8192)
                var total = 0L
                while (true) {
                    val read = input.read(buffer)
                    if (read < 0) break
                    total += read
                    if (total > maxBytes) throw BundleCheckException("payload too large")
                    out.write(buffer, 0, read)
                }
            }
            return out.toByteArray()
        }
    }

    private fun downloadVerified(manifest: BundleManifest, target: File) {
        val client = Http.client.newBuilder()
            .readTimeout(90, TimeUnit.SECONDS)
            .build()
        val request = Request.Builder()
            .url(manifest.url)
            .header("Accept", "application/octet-stream")
            .build()
        val digest = MessageDigest.getInstance("SHA-256")
        var received = 0L
        client.newCall(request).execute().use { response ->
            if (!response.isSuccessful) throw BundleCheckException("HTTP ${response.code}")
            val body = response.body
            val length = body.contentLength()
            if (length >= 0 && length != manifest.size) throw BundleCheckException("size mismatch")
            body.byteStream().use { input ->
                target.outputStream().buffered().use { output ->
                    val buffer = ByteArray(128 * 1024)
                    while (true) {
                        val read = input.read(buffer)
                        if (read < 0) break
                        received += read
                        if (received > manifest.size) throw BundleCheckException("size mismatch")
                        digest.update(buffer, 0, read)
                        output.write(buffer, 0, read)
                    }
                }
            }
        }
        if (received != manifest.size) throw BundleCheckException("size mismatch")
        val actual = digest.digest().toHex()
        if (!actual.equals(manifest.sha256, ignoreCase = true)) {
            throw BundleCheckException("sha256 mismatch")
        }
    }

    private fun readActivePointer(context: Context): ActivePointer? {
        val file = File(rootDir(context), POINTER_FILE)
        if (!file.isFile) return null
        return try {
            parsePointer(file.readText())
        } catch (_: Exception) {
            null
        }
    }

    private fun writePointer(context: Context, pointer: ActivePointer) {
        val root = rootDir(context).apply { mkdirs() }
        val tmp = File(root, "$POINTER_FILE.tmp")
        val target = File(root, POINTER_FILE)
        tmp.writeText(encodePointer(pointer))
        try {
            Files.move(
                tmp.toPath(),
                target.toPath(),
                StandardCopyOption.ATOMIC_MOVE,
                StandardCopyOption.REPLACE_EXISTING,
            )
        } catch (_: Exception) {
            Files.move(tmp.toPath(), target.toPath(), StandardCopyOption.REPLACE_EXISTING)
        }
    }

    private fun cleanupOldBundles(context: Context, keepDirName: String?) {
        val root = rootDir(context)
        val bundles = File(root, "bundles")
        bundles.listFiles()?.forEach { child ->
            if (child.name != keepDirName) child.deleteRecursively()
        }
        File(root, "tmp").listFiles()?.forEach { it.deleteRecursively() }
        root.listFiles()?.forEach { child ->
            if (child.name.startsWith("staging-")) child.deleteRecursively()
        }
    }

    private fun embeddedBundleVersion(context: Context): Long {
        return try {
            context.assets.open("public/bundle-version.json").bufferedReader().use { reader ->
                parseBundleVersionJson(reader.readText())
            }
        } catch (_: Exception) {
            0L
        }
    }
}

internal class BundleCheckException(message: String) : Exception(message)

internal data class BundleManifest(
    val schema: Int,
    val channel: String,
    val version: String,
    val bundleVersion: Long,
    val minAppVersion: String,
    val publishedAt: String,
    val url: String,
    val size: Long,
    val sha256: String,
)

internal data class ActivePointer(
    val dirName: String,
    val bundleVersion: Long,
    val version: String,
)

private val bundleVersionRegex = Regex("^\\d+\\.\\d+\\.\\d+(?:[-+][0-9A-Za-z.-]+)?$")
private val bundleSha256Regex = Regex("^[0-9a-fA-F]{64}$")
private val bundlePublishedAtRegex = Regex("^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d+)?Z$")
private val pointerDirRegex = Regex("^b\\d+$")
private val urlSchemeRegex = Regex("^[A-Za-z][A-Za-z0-9+.-]*:")
private val bundleLoopbackHosts = setOf("127.0.0.1", "localhost", "::1")

internal fun compareSemver(left: String, right: String): Int {
    fun parse(value: String): List<Int> = value
        .trim()
        .removePrefix("v")
        .removePrefix("V")
        .split('.')
        .map { part -> part.takeWhile { it.isDigit() }.toIntOrNull() ?: 0 }
    val a = parse(left)
    val b = parse(right)
    for (index in 0 until maxOf(a.size, b.size)) {
        val diff = (a.getOrNull(index) ?: 0) - (b.getOrNull(index) ?: 0)
        if (diff != 0) return if (diff > 0) 1 else -1
    }
    return 0
}

/** Resolve a bundle zip URL against the manifest URL and enforce https (loopback http allowed). */
internal fun resolveBundleUrl(baseUrl: String, value: String): String {
    val trimmed = value.trim()
    if (trimmed.isEmpty() || trimmed.length > 2048) throw BundleCheckException("invalid bundle url")
    val resolved: URI = if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
        URI(trimmed)
    } else {
        if (trimmed.startsWith("//") || urlSchemeRegex.containsMatchIn(trimmed)) {
            throw BundleCheckException("invalid bundle url")
        }
        if (trimmed.split('/').contains("..")) throw BundleCheckException("invalid bundle url")
        URI(baseUrl).resolve(trimmed)
    }
    val scheme = resolved.scheme?.lowercase()
    val host = resolved.host?.lowercase()
    if (resolved.userInfo != null) throw BundleCheckException("invalid bundle url")
    val allowed = scheme == "https" || (scheme == "http" && host in bundleLoopbackHosts)
    if (!allowed) throw BundleCheckException("bundle url must use https")
    return resolved.toString()
}

internal fun parseBundleManifest(jsonText: String, baseUrl: String): BundleManifest {
    val json = try {
        JSONObject(jsonText)
    } catch (error: Exception) {
        throw BundleCheckException("invalid manifest json")
    }
    if (json.optInt("schema", 0) != 1) throw BundleCheckException("unsupported schema")
    val channel = json.optString("channel")
    if (channel != "stable" && channel != "beta") throw BundleCheckException("invalid channel")
    val version = json.optString("version")
    if (!bundleVersionRegex.matches(version)) throw BundleCheckException("invalid version")
    val bundleVersion = json.optLong("bundleVersion", 0L)
    if (bundleVersion <= 0L) throw BundleCheckException("invalid bundleVersion")
    val minAppVersion = json.optString("minAppVersion")
    if (!bundleVersionRegex.matches(minAppVersion)) throw BundleCheckException("invalid minAppVersion")
    val publishedAt = json.optString("publishedAt")
    if (!bundlePublishedAtRegex.matches(publishedAt)) throw BundleCheckException("invalid publishedAt")
    val url = resolveBundleUrl(baseUrl, json.optString("url"))
    val size = json.optLong("size", 0L)
    if (size <= 0L || size > 128L * 1024 * 1024) throw BundleCheckException("invalid size")
    val sha256 = json.optString("sha256")
    if (!bundleSha256Regex.matches(sha256)) throw BundleCheckException("invalid sha256")
    return BundleManifest(
        schema = 1,
        channel = channel,
        version = version,
        bundleVersion = bundleVersion,
        minAppVersion = minAppVersion,
        publishedAt = publishedAt,
        url = url,
        size = size,
        sha256 = sha256.lowercase(),
    )
}

internal fun verifyEd25519(
    publicKeyBase64: String,
    message: ByteArray,
    signatureBase64: String,
): Boolean {
    return try {
        val keyBytes = Base64.getDecoder().decode(publicKeyBase64.trim())
        if (keyBytes.size != 32) return false
        val signatureBytes = Base64.getDecoder()
            .decode(signatureBase64.filterNot { it.isWhitespace() })
        if (signatureBytes.size != 64) return false
        val spec = EdDSANamedCurveTable.getByName(EdDSANamedCurveTable.ED_25519)
        val publicKey = EdDSAPublicKey(EdDSAPublicKeySpec(keyBytes, spec))
        val engine = EdDSAEngine(MessageDigest.getInstance("SHA-512"))
        engine.initVerify(publicKey)
        engine.update(message)
        engine.verify(signatureBytes)
    } catch (_: Exception) {
        false
    }
}

internal fun ByteArray.toHex(): String {
    val chars = CharArray(size * 2)
    val digits = "0123456789abcdef"
    for (index in indices) {
        val value = this[index].toInt() and 0xff
        chars[index * 2] = digits[value ushr 4]
        chars[index * 2 + 1] = digits[value and 0x0f]
    }
    return String(chars)
}

internal fun sha256Hex(bytes: ByteArray): String =
    MessageDigest.getInstance("SHA-256").digest(bytes).toHex()

internal fun sha256Hex(file: File): String =
    file.inputStream().buffered().use { input ->
        val digest = MessageDigest.getInstance("SHA-256")
        val buffer = ByteArray(64 * 1024)
        while (true) {
            val read = input.read(buffer)
            if (read < 0) break
            digest.update(buffer, 0, read)
        }
        digest.digest().toHex()
    }

/**
 * Extract a zip into an empty target directory. Rejects absolute paths,
 * `..` segments, backslashes, duplicate entries, escapes after canonical
 * resolution, too many entries, and zip bombs beyond [maxBytes].
 */
internal fun safeExtractZip(
    zip: File,
    targetDir: File,
    maxBytes: Long = 256L * 1024 * 1024,
    maxEntries: Int = 5000,
) {
    if (targetDir.exists() && targetDir.listFiles()?.isNotEmpty() == true) {
        throw IOException("Target directory must be empty")
    }
    if (!targetDir.mkdirs() && !targetDir.isDirectory) throw IOException("Could not create target directory")
    val root = targetDir.canonicalFile
    val rootPrefix = root.path + File.separator
    val seen = HashSet<String>()
    var total = 0L
    var entries = 0
    ZipInputStream(zip.inputStream().buffered()).use { input ->
        while (true) {
            val entry = input.nextEntry ?: break
            entries += 1
            if (entries > maxEntries) throw IOException("Too many zip entries")
            val name = entry.name
            if (
                name.isEmpty() ||
                name.indexOf('\u0000') >= 0 ||
                name.contains('\\') ||
                name.startsWith("/")
            ) {
                throw IOException("Unsafe zip entry name")
            }
            if (name.split('/').any { it == ".." }) throw IOException("Path traversal in zip")
            if (entry.isDirectory) continue
            val outFile = File(root, name).canonicalFile
            if (!outFile.path.startsWith(rootPrefix)) throw IOException("Zip entry escapes target")
            if (!seen.add(outFile.path)) throw IOException("Duplicate zip entry")
            val parent = outFile.parentFile
            if (parent != null) {
                if (!parent.canonicalFile.path.startsWith(rootPrefix) && parent.canonicalFile != root) {
                    throw IOException("Zip parent escapes target")
                }
                if (!parent.exists() && !parent.mkdirs()) throw IOException("Could not create directory")
            }
            FileOutputStream(outFile).use { output ->
                val buffer = ByteArray(64 * 1024)
                while (true) {
                    val read = input.read(buffer)
                    if (read < 0) break
                    total += read
                    if (total > maxBytes) throw IOException("Zip expands beyond limit")
                    output.write(buffer, 0, read)
                }
            }
            input.closeEntry()
        }
    }
}

internal fun parseBundleVersionJson(text: String): Long {
    return try {
        JSONObject(text).optLong("bundleVersion", 0L).coerceAtLeast(0L)
    } catch (_: Exception) {
        0L
    }
}

internal fun referencedAssets(html: String): List<String> {
    val regex = Regex("(?:src|href)\\s*=\\s*[\"'](/assets/[^\"'?#]+)[\"']")
    return regex.findAll(html).map { it.groupValues[1] }.distinct().toList()
}

/** Checks the extracted bundle has index.html, matching version, and every referenced /assets file. */
internal fun bundleDirectoryIsUsable(dir: File, expectedBundleVersion: Long? = null): Boolean {
    if (!dir.isDirectory) return false
    val index = File(dir, "index.html")
    if (!index.isFile || index.length() <= 0L) return false
    val versionFile = File(dir, "bundle-version.json")
    if (!versionFile.isFile) return false
    val version = try {
        parseBundleVersionJson(versionFile.readText())
    } catch (_: Exception) {
        return false
    }
    if (version <= 0L) return false
    if (expectedBundleVersion != null && version != expectedBundleVersion) return false
    val html = try {
        index.readText()
    } catch (_: Exception) {
        return false
    }
    val assets = referencedAssets(html)
    if (assets.isEmpty()) return false
    val root = dir.canonicalFile
    val prefix = root.path + File.separator
    for (asset in assets) {
        val file = File(root, asset.removePrefix("/")).canonicalFile
        if (!file.path.startsWith(prefix) || !file.isFile || file.length() <= 0L) return false
    }
    return true
}

internal fun shouldApplyBundle(
    manifestBundleVersion: Long,
    embeddedBundleVersion: Long,
    activeBundleVersion: Long,
    appVersion: String,
    minAppVersion: String,
): Boolean {
    if (compareSemver(appVersion, minAppVersion) < 0) return false
    val floor = maxOf(embeddedBundleVersion, activeBundleVersion)
    return manifestBundleVersion > floor
}

internal fun parsePointer(text: String): ActivePointer? {
    return try {
        val json = JSONObject(text)
        val dirName = json.optString("dir")
        val bundleVersion = json.optLong("bundleVersion", 0L)
        val version = json.optString("version")
        if (!pointerDirRegex.matches(dirName)) return null
        if (bundleVersion <= 0L || dirName != "b$bundleVersion") return null
        if (!bundleVersionRegex.matches(version)) return null
        ActivePointer(dirName, bundleVersion, version)
    } catch (_: Exception) {
        null
    }
}

internal fun encodePointer(pointer: ActivePointer): String =
    JSONObject()
        .put("dir", pointer.dirName)
        .put("bundleVersion", pointer.bundleVersion)
        .put("version", pointer.version)
        .toString()
