package io.github.subhanmammadli.murakebe

import android.content.Context
import android.os.Build
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.util.UUID
import java.util.concurrent.TimeUnit

/** A manual channel block chosen by the parent on the Murakebe Kids server. */
data class KidsChannel(val id: String, val name: String)

/** An immutable snapshot so the server never mixes a stale `ready` with empty rules. */
data class KidsFilter(val rules: List<BlockRule>, val channels: Set<String>)

/**
 * Kids-edition credentials and the rules fetched for this process.
 *
 * Only the random device id and the server-issued bearer token are persisted,
 * in app-private SharedPreferences. Rules/channels are kept in memory and
 * fetched again on every launch so a revoked pairing or cleared app data
 * always fails closed. No token or pairing code is ever logged.
 */
class KidsStore(context: Context) {
    private val prefs = context.applicationContext
        .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    @Volatile
    private var active: KidsFilter? = null

    @Volatile
    var familyName: String? = null
        private set

    @Volatile
    private var rawRules: List<String> = emptyList()

    @Volatile
    private var rawChannels: List<KidsChannel> = emptyList()

    val isReady: Boolean
        get() = active != null

    fun filter(): KidsFilter? = active

    val isPaired: Boolean
        get() = !token.isNullOrEmpty()

    val ruleCount: Int
        get() = rawRules.size

    val channelCount: Int
        get() = rawChannels.size

    /** Stable random id in the format the Worker accepts (`[A-Za-z0-9_-]{16,64}`). */
    val deviceId: String
        get() {
            val existing = prefs.getString(KEY_DEVICE_ID, null)
            if (existing != null && DEVICE_ID_PATTERN.matches(existing)) return existing
            val created = UUID.randomUUID().toString().replace("-", "")
            prefs.edit().putString(KEY_DEVICE_ID, created).apply()
            return created
        }

    var token: String?
        get() = prefs.getString(KEY_TOKEN, null)
        set(value) {
            val editor = prefs.edit()
            if (value == null) editor.remove(KEY_TOKEN) else editor.putString(KEY_TOKEN, value)
            editor.apply()
        }

    fun parsedRules(): List<BlockRule> = active?.rules ?: emptyList()

    fun channelIds(): Set<String> = active?.channels ?: emptySet()

    fun applyConfig(family: String?, inputRules: List<String>, inputChannels: List<KidsChannel>) {
        val cleanRules = sanitizeKidsRules(inputRules)
        val cleanChannels = sanitizeKidsChannels(inputChannels)

        rawRules = cleanRules
        rawChannels = cleanChannels
        // Publish rules and channels together; servers check `filter()` first.
        active = KidsFilter(Blocking.parseBlockRules(cleanRules), cleanChannels.map { it.id }.toSet())
        familyName = family
    }

    /** Temporary failure (offline/server): lock now without dropping the pairing. */
    fun markNotReady() {
        active = null
        rawRules = emptyList()
        rawChannels = emptyList()
    }

    /** Server rejected the credentials (revoked or mismatched): force re-pairing. */
    fun markUnauthorized() {
        token = null
        familyName = null
        markNotReady()
    }

    companion object {
        private const val PREFS_NAME = "murakebe_kids_device"
        private const val KEY_DEVICE_ID = "device_id"
        private const val KEY_TOKEN = "device_token"
        private val DEVICE_ID_PATTERN = Regex("^[A-Za-z0-9_-]{16,64}$")
    }
}

private const val MAX_CHANNEL_NAME_LENGTH = 120

/** Trim, drop empty/oversized duplicates and cap at the shared rule limit. */
internal fun sanitizeKidsRules(input: List<String>): List<String> = input
    .map { it.trim() }
    .filter { it.isNotEmpty() && it.length <= Blocking.MAX_RULE_LENGTH }
    .distinct()
    .take(Blocking.MAX_BLOCK_RULES)

/** Keep only valid, unique channel ids and normalise their display names. */
internal fun sanitizeKidsChannels(input: List<KidsChannel>): List<KidsChannel> {
    val channels = ArrayList<KidsChannel>()
    val seen = HashSet<String>()
    for (channel in input) {
        val id = channel.id.trim()
        if (!Blocking.isValidChannelId(id) || !seen.add(id)) continue
        val name = channel.name.trim().take(MAX_CHANNEL_NAME_LENGTH).ifEmpty { id }
        channels.add(KidsChannel(id, name))
        if (channels.size >= Blocking.MAX_BLOCKED_CHANNELS) break
    }
    return channels
}

internal fun parseKidsRules(root: JSONObject): List<String> {
    val array = root.optJSONArray("rules") ?: return emptyList()
    val rules = ArrayList<String>()
    for (index in 0 until array.length()) {
        val raw = array.optString(index, "")
        if (raw.isNotEmpty()) rules.add(raw)
    }
    return sanitizeKidsRules(rules)
}

internal fun parseKidsChannels(root: JSONObject): List<KidsChannel> {
    val array = root.optJSONArray("channels") ?: return emptyList()
    val channels = ArrayList<KidsChannel>()
    for (index in 0 until array.length()) {
        val item = array.optJSONObject(index) ?: continue
        channels.add(KidsChannel(item.optString("id"), item.optString("name")))
    }
    return sanitizeKidsChannels(channels)
}

data class KidsPairResult(
    val ok: Boolean,
    val error: String? = null,
    val message: String? = null,
    val familyName: String? = null,
    val rules: List<String> = emptyList(),
    val channels: List<KidsChannel> = emptyList(),
)

data class KidsRefreshResult(
    val status: String,
    val message: String? = null,
    val familyName: String? = null,
    val rules: List<String> = emptyList(),
    val channels: List<KidsChannel> = emptyList(),
)

/** Talks to the Murakebe Kids Worker over HTTPS/HTTP using the paired device credentials. */
class KidsClient(private val store: KidsStore) {
    private val baseUrl = BuildConfig.KIDS_API_URL.trim().trimEnd('/')
    private val client = Http.client.newBuilder()
        .connectTimeout(12, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .writeTimeout(20, TimeUnit.SECONDS)
        .build()
    private val jsonType = "application/json; charset=utf-8".toMediaType()

    fun pair(rawCode: String): KidsPairResult {
        if (baseUrl.isEmpty()) {
            return KidsPairResult(false, "not_configured", "Family server is not configured.")
        }
        val body = JSONObject()
            .put("code", rawCode.trim())
            .put("deviceId", store.deviceId)
            .put("deviceName", deviceName())
            .toString()
        val request = Request.Builder()
            .url("$baseUrl/api/pair")
            .header("Accept", "application/json")
            .post(body.toRequestBody(jsonType))
            .build()

        val text = try {
            client.newCall(request).execute().use { response ->
                val payload = readJson(response.body.string())
                if (!response.isSuccessful) {
                    val code = payload?.optString("error")?.takeIf { it in PAIR_ERRORS }
                        ?: "server_error"
                    return KidsPairResult(false, code, payload?.optString("message"))
                }
                payload ?: return KidsPairResult(false, "server_error", "Unexpected server response.")
            }
        } catch (_: IOException) {
            return KidsPairResult(false, "network_error", "Could not reach the family server.")
        } catch (_: Exception) {
            return KidsPairResult(false, "server_error", "Unexpected server response.")
        }

        val token = text.optString("token").takeIf { it.isNotEmpty() }
            ?: return KidsPairResult(false, "server_error", "Unexpected server response.")
        val family = text.optJSONObject("family")?.optString("name")?.takeIf { it.isNotEmpty() }
        val rules = parseKidsRules(text)
        val channels = parseKidsChannels(text)
        store.token = token
        store.applyConfig(family, rules, channels)
        return KidsPairResult(true, familyName = family, rules = rules, channels = channels)
    }

    fun refresh(): KidsRefreshResult {
        if (baseUrl.isEmpty()) {
            store.markNotReady()
            return KidsRefreshResult("not_configured")
        }
        val token = store.token
        if (token.isNullOrEmpty()) {
            store.markNotReady()
            return KidsRefreshResult("unpaired")
        }
        val request = Request.Builder()
            .url("$baseUrl/api/device/config")
            .header("Accept", "application/json")
            .header("x-murakebe-device-id", store.deviceId)
            .header("x-murakebe-device-token", token)
            .get()
            .build()

        return try {
            client.newCall(request).execute().use { response ->
                val payload = readJson(response.body.string())
                when {
                    response.code == 401 -> {
                        store.markUnauthorized()
                        KidsRefreshResult("unauthorized")
                    }
                    response.isSuccessful -> {
                        val root = payload
                            ?: run {
                                store.markNotReady()
                                return KidsRefreshResult("server_error")
                            }
                        val family = root.optJSONObject("family")?.optString("name")
                            ?.takeIf { it.isNotEmpty() }
                        val rules = parseKidsRules(root)
                        val channels = parseKidsChannels(root)
                        store.applyConfig(family, rules, channels)
                        KidsRefreshResult(
                            status = "ok",
                            familyName = family,
                            rules = rules,
                            channels = channels,
                        )
                    }
                    payload?.optString("error") == "not_configured" -> {
                        store.markNotReady()
                        KidsRefreshResult("not_configured")
                    }
                    else -> {
                        store.markNotReady()
                        KidsRefreshResult("server_error")
                    }
                }
            }
        } catch (_: IOException) {
            store.markNotReady()
            KidsRefreshResult("network_error")
        } catch (_: Exception) {
            store.markNotReady()
            KidsRefreshResult("server_error")
        }
    }

    private fun deviceName(): String {
        val model = Build.MODEL?.trim().orEmpty()
        val base = if (model.isEmpty()) "Kids device" else "Kids device · $model"
        return base.take(80)
    }

    private fun readJson(body: String): JSONObject? = try {
        if (body.isBlank()) null else JSONObject(body)
    } catch (_: Exception) {
        null
    }

    companion object {
        private val PAIR_ERRORS = setOf(
            "invalid_code",
            "code_used",
            "code_expired",
            "too_many_attempts",
            "invalid_device_id",
            "not_configured",
        )
    }
}

fun List<KidsChannel>.toJsonArray(): JSONArray {
    val array = JSONArray()
    for (channel in this) {
        array.put(JSONObject().put("id", channel.id).put("name", channel.name))
    }
    return array
}
