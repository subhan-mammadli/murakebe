package io.github.subhanmammadli.murakebe

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import okhttp3.Request
import java.io.File

/**
 * Self-update helper: downloads the release APK into the app's cache and opens
 * Android's installer. The system always shows its own confirmation screen;
 * nothing is installed silently.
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

    /**
     * Download `url` (the release APK) and hand it to the installer. The call
     * resolves as soon as the download starts; progress comes as `updateProgress`.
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
        val version = call.getString("version")?.take(40) ?: "latest"
        if (!installing.add(version)) {
            call.resolve(JSObject().put("started", false))
            return
        }

        Thread {
            try {
                val dir = File(context.cacheDir, "updates").apply { mkdirs() }
                val target = File(dir, "murakebe-$version.apk")
                val request = Request.Builder().url(url).header("Accept", "application/octet-stream").build()
                Http.client.newCall(request).execute().use { response ->
                    if (!response.isSuccessful) {
                        throw IllegalStateException("HTTP ${response.code}")
                    }
                    val body = response.body
                    val total = body.contentLength()
                    var received = 0L
                    body.byteStream().use { input ->
                        target.outputStream().use { output ->
                            val buffer = ByteArray(256 * 1024)
                            while (true) {
                                val read = input.read(buffer)
                                if (read < 0) break
                                output.write(buffer, 0, read)
                                received += read
                                emitProgress(version, received, total)
                            }
                        }
                    }
                }
                if (target.length() <= 0) throw IllegalStateException("Empty download")
                install(target, version)
            } catch (error: Exception) {
                emitProgress(version, -1, 0)
                android.util.Log.w("UpdaterPlugin", "update download failed", error)
            } finally {
                installing.remove(version)
            }
        }.start()

        call.resolve(JSObject().put("started", true))
    }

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
