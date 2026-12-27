package io.github.subhanmammadli.murakebe

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import androidx.core.content.FileProvider
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import okhttp3.Request
import org.json.JSONObject
import java.io.File
import java.security.MessageDigest

/**
 * Self-update helper: downloads the release APK into the app's cache, checks
 * its size and SHA-256 against the signed manifest values, and opens Android's
 * installer. The system always shows its own confirmation screen; nothing is
 * installed silently. The download runs on an application-context thread so
 * leaving the app does not cancel it.
 *
 * Also exposes the live web bundle status/check/channel methods to Settings.
 */
@CapacitorPlugin(name = "Updater")
class UpdaterPlugin : Plugin() {
    private val installing: MutableSet<String> = java.util.Collections.synchronizedSet(HashSet())

    @PluginMethod
    fun canInstall(call: PluginCall) {
        val can = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.packageManager.canRequestPackageInstalls()
        } else {
            true
        }
        call.resolve(JSObject().put("canInstall", can))
    }

    /** Opens the "install unknown apps" screen for this app. */
    @PluginMethod
    fun openInstallSettings(call: PluginCall) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startActivity(
                    Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:${context.packageName}"),
                    ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                )
            }
            call.resolve()
        } catch (error: Exception) {
            call.reject("Could not open the install settings", error)
        }
    }

    @PluginMethod
    fun webBundleStatus(call: PluginCall) {
        call.resolve(webBundleStatusJson(WebBundleManager.status(context)))
    }

    @PluginMethod
    fun checkWebBundle(call: PluginCall) {
        val appContext = context.applicationContext
        Thread {
            val status = WebBundleManager.checkNow(appContext)
            Handler(Looper.getMainLooper()).post {
                call.resolve(webBundleStatusJson(status))
            }
        }.start()
    }

    @PluginMethod
    fun setUpdateChannel(call: PluginCall) {
        val channel = call.getString("channel")?.trim()?.lowercase()
        if (channel != "stable" && channel != "beta") {
            call.reject("Invalid update channel", "invalid_channel")
            return
        }
        call.resolve(webBundleStatusJson(WebBundleManager.setChannel(context, channel)))
    }

    /**
     * Download `url` (the release APK) and hand it to the installer. The call
     * resolves as soon as the download starts; progress comes as `updateProgress`.
     * `sha256` and `size` are required and verified before the installer opens.
     */
    @PluginMethod
    fun installUpdate(call: PluginCall) {
        val raw = call.getString("url")?.trim().orEmpty()
        val url = raw.takeIf {
            (it.startsWith("https://github.com/") || it.startsWith("https://objects.githubusercontent.com/")) &&
                it.endsWith(".apk")
        }
        if (url == null) {
            call.reject("Invalid update url", "invalid_url")
            return
        }
        val sha256 = call.getString("sha256")?.trim()?.lowercase()
        if (sha256 == null || !Regex("^[0-9a-f]{64}$").matches(sha256)) {
            call.reject("Invalid update sha256", "invalid_sha256")
            return
        }
        val expectedSize = call.getLong("size") ?: 0L
        if (expectedSize <= 0L || expectedSize > 512L * 1024 * 1024) {
            call.reject("Invalid update size", "invalid_size")
            return
        }
        val version = (call.getString("version") ?: "latest")
            .filter { it.isLetterOrDigit() || it == '.' || it == '-' || it == '_' }
            .take(40)
            .ifEmpty { "latest" }
        if (!installing.add(version)) {
            call.resolve(JSObject().put("started", false))
            return
        }

        val appContext = context.applicationContext
        Thread {
            val dir = File(appContext.cacheDir, "updates").apply { mkdirs() }
            val target = File(dir, "murakebe-$version.apk")
            val part = File(dir, "murakebe-$version.apk.part")
            try {
                // Reopening the installer after a dismissed system dialog or
                // returning to Settings should not download the APK again.
                val cached =
                    target.isFile &&
                        target.length() == expectedSize &&
                        sha256Hex(target).equals(sha256, ignoreCase = true)
                if (cached) {
                    install(target, version)
                } else {
                    target.delete()
                    val request = Request.Builder()
                        .url(url)
                        .header("Accept", "application/octet-stream")
                        .build()
                    val digest = MessageDigest.getInstance("SHA-256")
                    var received = 0L
                    Http.client.newCall(request).execute().use { response ->
                        if (!response.isSuccessful) {
                            throw IllegalStateException("HTTP ${response.code}")
                        }
                        val body = response.body
                        val contentLength = body.contentLength()
                        if (contentLength >= 0 && contentLength != expectedSize) {
                            throw IllegalStateException("Size mismatch")
                        }
                        body.byteStream().use { input ->
                            part.outputStream().buffered().use { output ->
                                val buffer = ByteArray(256 * 1024)
                                while (true) {
                                    val read = input.read(buffer)
                                    if (read < 0) break
                                    received += read
                                    if (received > expectedSize) {
                                        throw IllegalStateException("Size mismatch")
                                    }
                                    digest.update(buffer, 0, read)
                                    output.write(buffer, 0, read)
                                    emitProgress(version, received, expectedSize)
                                }
                            }
                        }
                    }
                    if (received != expectedSize) throw IllegalStateException("Size mismatch")
                    val actual = digest.digest().toHex()
                    if (!actual.equals(sha256, ignoreCase = true)) {
                        throw IllegalStateException("SHA-256 mismatch")
                    }
                    if (target.exists()) target.delete()
                    if (!part.renameTo(target)) {
                        throw IllegalStateException("Could not finalize download")
                    }
                    if (target.length() != expectedSize) {
                        throw IllegalStateException("Size mismatch")
                    }
                    install(target, version)
                }
            } catch (error: Exception) {
                part.delete()
                emitProgress(version, -1, 0)
                android.util.Log.w("UpdaterPlugin", "update download failed", error)
            } finally {
                installing.remove(version)
            }
        }.start()

        call.resolve(JSObject().put("started", true))
    }

    private fun webBundleStatusJson(status: WebBundleManager.Status): JSObject =
        JSObject()
            .put("embeddedVersion", status.embeddedVersion)
            .put("activeVersion", status.activeVersion)
            .put("activeVersionName", status.activeVersionName ?: JSONObject.NULL)
            .put("channel", status.channel)
            .put("lastCheckedAt", status.lastCheckedAt)
            .put("lastError", status.lastError ?: JSONObject.NULL)
            .put("updated", status.updated)
            .put("upToDate", status.upToDate)

    private fun emitProgress(version: String, received: Long, total: Long) {
        activity?.runOnUiThread {
            notifyListeners(
                "updateProgress",
                JSObject()
                    .put("version", version)
                    .put("received", received)
                    .put("total", total),
            )
        }
    }

    private fun install(file: File, version: String) {
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
        val intent = Intent(Intent.ACTION_VIEW)
            .setDataAndType(uri, "application/vnd.android.package-archive")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        activity?.runOnUiThread {
            notifyListeners(
                "updateReady",
                JSObject().put("version", version).put("path", file.absolutePath),
            )
            try {
                context.startActivity(intent)
            } catch (error: Exception) {
                android.util.Log.w("UpdaterPlugin", "installer could not be opened", error)
            }
        }
    }
}
