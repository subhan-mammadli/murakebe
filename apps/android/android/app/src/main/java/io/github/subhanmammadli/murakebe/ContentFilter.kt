package io.github.subhanmammadli.murakebe

import org.json.JSONArray
import org.json.JSONObject

/**
 * Applies parsed blocking rules to the JSON produced by [Extractors] and
 * [ExternalExtractor]. Field choices mirror `apps/server/src/filter.ts`.
 */
object ContentFilter {
    fun isSearchResultBlocked(
        item: JSONObject,
        rules: List<BlockRule>,
        channels: Set<String> = emptySet(),
    ): Boolean {
        val channelId = channelId(item)
        if (channelId != null && channelId in channels) return true
        return Blocking.isBlockedByRules(
            listOf(
                stringField(item, "title"),
                channelName(item),
            ),
            rules,
        )
    }

    fun isChannelSummaryBlocked(item: JSONObject, rules: List<BlockRule>): Boolean =
        Blocking.isBlockedByRules(
            listOf(
                stringField(item, "name"),
                stringField(item, "handle"),
            ),
            rules,
        )

    fun channelProfile(page: JSONObject): ChannelProfile =
        ChannelProfile(
            name = stringField(page, "name"),
            handle = stringField(page, "handle"),
            description = stringField(page, "description"),
            items = fieldValues(page.optJSONArray("videos"), "title") +
                fieldValues(page.optJSONArray("shorts"), "title") +
                fieldValues(page.optJSONArray("playlists"), "title") +
                fieldValues(page.optJSONArray("posts"), "text"),
        )

    fun classifyChannelPage(page: JSONObject, rules: List<BlockRule>): ChannelClassification =
        Blocking.classifyChannel(channelProfile(page), rules)

    fun isChannelPageBlocked(
        page: JSONObject,
        rules: List<BlockRule>,
        channels: Set<String> = emptySet(),
    ): Boolean {
        val id = stringField(page, "id")
        if (id != null && id in channels) return true
        return Blocking.classifyChannel(channelProfile(page), rules).blocked
    }

    fun filterChannelPage(
        page: JSONObject,
        rules: List<BlockRule>,
        channels: Set<String> = emptySet(),
        descriptionMatched: Boolean = Blocking.isDescriptionBlocked(
            stringField(page, "description"),
            rules,
        ),
    ): JSONObject {
        if (rules.isEmpty() && channels.isEmpty()) return page
        if (descriptionMatched) page.put("description", JSONObject.NULL)
        page.put(
            "videos",
            filterItems(page.optJSONArray("videos")) {
                isSearchResultBlocked(it, rules, channels)
            },
        )
        page.put(
            "shorts",
            filterItems(page.optJSONArray("shorts")) {
                isSearchResultBlocked(it, rules, channels)
            },
        )
        page.put(
            "playlists",
            filterItems(page.optJSONArray("playlists")) { item ->
                Blocking.isBlockedByRules(listOf(stringField(item, "title")), rules)
            },
        )
        page.put(
            "posts",
            filterItems(page.optJSONArray("posts")) { item ->
                Blocking.isBlockedByRules(listOf(stringField(item, "text")), rules)
            },
        )
        return page
    }

    fun isPlaylistBlocked(
        playlist: JSONObject,
        rules: List<BlockRule>,
        channels: Set<String> = emptySet(),
        channelBlocked: Boolean = false,
    ): Boolean {
        val channelId = channelId(playlist)
        if (channelId != null && channelId in channels) return true
        if (channelBlocked) return true
        return Blocking.isBlockedByRules(
            listOf(
                stringField(playlist, "title"),
                stringField(playlist, "description"),
                channelName(playlist),
            ),
            rules,
        )
    }

    fun isPlaylistBlockedForRequest(
        playlist: JSONObject,
        rules: List<BlockRule>,
        channels: Set<String> = emptySet(),
        profileLookup: (String) -> ChannelProfile? = { null },
    ): Boolean {
        if (isPlaylistBlocked(playlist, rules, channels)) return true
        return isChannelBlocked(channelId(playlist), rules, channels, profileLookup)
    }

    fun filterPlaylist(
        playlist: JSONObject,
        rules: List<BlockRule>,
        channels: Set<String> = emptySet(),
    ): JSONObject {
        if (rules.isEmpty() && channels.isEmpty()) return playlist
        playlist.put(
            "videos",
            filterItems(playlist.optJSONArray("videos")) {
                isSearchResultBlocked(it, rules, channels)
            },
        )
        return playlist
    }

    fun isVideoBlocked(
        video: JSONObject,
        rules: List<BlockRule>,
        channels: Set<String> = emptySet(),
        channelBlocked: Boolean = false,
    ): Boolean {
        val channelId = channelId(video)
        if (channelId != null && channelId in channels) return true
        if (channelBlocked) return true
        return Blocking.isBlockedByRules(
            listOf(
                stringField(video, "title"),
                stringField(video, "description"),
                channelName(video),
            ),
            rules,
        )
    }

    fun isVideoBlockedForRequest(
        video: JSONObject,
        rules: List<BlockRule>,
        channels: Set<String> = emptySet(),
        profileLookup: (String) -> ChannelProfile? = { null },
    ): Boolean {
        if (isVideoBlocked(video, rules, channels)) return true
        return isChannelBlocked(channelId(video), rules, channels, profileLookup)
    }

    fun isChannelBlocked(
        channelId: String?,
        rules: List<BlockRule>,
        channels: Set<String> = emptySet(),
        profileLookup: (String) -> ChannelProfile? = { null },
    ): Boolean {
        if (channelId == null) return false
        if (channelId in channels) return true
        if (rules.isEmpty()) return false
        val profile = try {
            profileLookup(channelId)
        } catch (_: Exception) {
            null
        } ?: return false
        return Blocking.classifyChannel(profile, rules).blocked
    }

    fun isExternalBlocked(
        title: String?,
        uploader: String?,
        rules: List<BlockRule>,
        description: String? = null,
    ): Boolean = Blocking.isBlockedByRules(listOf(title, uploader, description), rules)

    fun remainingSearchChannelIds(
        response: JSONObject,
        rules: List<BlockRule>,
        channels: Set<String> = emptySet(),
    ): List<String> {
        val ids = LinkedHashSet<String>()
        val array = response.optJSONArray("results") ?: return emptyList()
        for (index in 0 until array.length()) {
            val item = array.optJSONObject(index) ?: continue
            if (isSearchResultBlocked(item, rules, channels)) continue
            channelId(item)?.let { ids.add(it) }
        }
        return ids.toList()
    }

    fun remainingChannelSearchIds(
        response: JSONObject,
        rules: List<BlockRule>,
        channels: Set<String> = emptySet(),
    ): List<String> {
        val ids = LinkedHashSet<String>()
        val array = response.optJSONArray("results") ?: return emptyList()
        for (index in 0 until array.length()) {
            val item = array.optJSONObject(index) ?: continue
            val id = stringField(item, "id") ?: continue
            if (id in channels) continue
            if (isChannelSummaryBlocked(item, rules)) continue
            ids.add(id)
        }
        return ids.toList()
    }

    fun remainingPlaylistSearchIds(
        response: JSONObject,
        rules: List<BlockRule>,
        channels: Set<String> = emptySet(),
    ): List<String> {
        val ids = LinkedHashSet<String>()
        val array = response.optJSONArray("results") ?: return emptyList()
        for (index in 0 until array.length()) {
            val item = array.optJSONObject(index) ?: continue
            if (isSearchResultBlocked(item, rules, channels)) continue
            channelId(item)?.let { ids.add(it) }
        }
        return ids.toList()
    }

    fun filterPlaylistSearch(
        response: JSONObject,
        rules: List<BlockRule>,
        channels: Set<String> = emptySet(),
        profileLookup: (String) -> ChannelProfile? = { null },
    ): JSONObject {
        if (rules.isEmpty() && channels.isEmpty()) return response

        val base = JSONArray()
        val array = response.optJSONArray("results")
        if (array != null) {
            for (index in 0 until array.length()) {
                val item = array.optJSONObject(index) ?: continue
                if (!isSearchResultBlocked(item, rules, channels)) base.put(item)
            }
        }
        if (rules.isEmpty() || base.length() == 0) {
            response.put("results", base)
            return response
        }

        val blockedIds = HashSet<String>()
        val seen = HashSet<String>()
        for (index in 0 until base.length()) {
            val id = channelId(base.optJSONObject(index) ?: continue) ?: continue
            if (!seen.add(id)) continue
            val profile = try {
                profileLookup(id)
            } catch (_: Exception) {
                null
            } ?: continue
            if (Blocking.classifyChannel(profile, rules).blocked) blockedIds.add(id)
        }

        val filtered = JSONArray()
        for (index in 0 until base.length()) {
            val item = base.optJSONObject(index) ?: continue
            val id = channelId(item)
            if (id != null && id in blockedIds) continue
            filtered.put(item)
        }
        response.put("results", filtered)
        return response
    }

    fun filterSearchResponse(
        response: JSONObject,
        rules: List<BlockRule>,
        channels: Set<String> = emptySet(),
        profileLookup: (String) -> ChannelProfile? = { null },
    ): JSONObject {
        if (rules.isEmpty() && channels.isEmpty()) return response

        val base = JSONArray()
        val array = response.optJSONArray("results")
        if (array != null) {
            for (index in 0 until array.length()) {
                val item = array.optJSONObject(index) ?: continue
                if (!isSearchResultBlocked(item, rules, channels)) base.put(item)
            }
        }
        if (rules.isEmpty() || base.length() == 0) {
            response.put("results", base)
            return response
        }

        val blockedIds = HashSet<String>()
        val seen = HashSet<String>()
        for (index in 0 until base.length()) {
            val id = channelId(base.optJSONObject(index) ?: continue) ?: continue
            if (!seen.add(id)) continue
            val profile = try {
                profileLookup(id)
            } catch (_: Exception) {
                null
            } ?: continue
            if (Blocking.classifyChannel(profile, rules).blocked) blockedIds.add(id)
        }

        val filtered = JSONArray()
        for (index in 0 until base.length()) {
            val item = base.optJSONObject(index) ?: continue
            val id = channelId(item)
            if (id != null && id in blockedIds) continue
            filtered.put(item)
        }
        response.put("results", filtered)
        return response
    }

    fun filterChannelSearch(
        response: JSONObject,
        rules: List<BlockRule>,
        channels: Set<String> = emptySet(),
        profileLookup: (String) -> ChannelProfile? = { null },
    ): JSONObject {
        if (rules.isEmpty() && channels.isEmpty()) return response

        val filtered = JSONArray()
        val array = response.optJSONArray("results")
        if (array != null) {
            for (index in 0 until array.length()) {
                val item = array.optJSONObject(index) ?: continue
                val id = stringField(item, "id")
                if (id != null && id in channels) continue
                if (isChannelSummaryBlocked(item, rules)) continue

                var descriptionMatched = false
                if (rules.isNotEmpty()) {
                    val profile = if (id != null) {
                        try {
                            profileLookup(id)
                        } catch (_: Exception) {
                            null
                        }
                    } else {
                        null
                    }
                    val classification = profile?.let { Blocking.classifyChannel(it, rules) }
                    if (classification?.blocked == true) continue
                    descriptionMatched = classification?.descriptionMatched == true ||
                        Blocking.isDescriptionBlocked(stringField(item, "description"), rules)
                }
                if (descriptionMatched) item.put("description", JSONObject.NULL)
                filtered.put(item)
            }
        }
        response.put("results", filtered)
        return response
    }

    fun filterVideoPage(
        page: JSONObject,
        rules: List<BlockRule>,
        channels: Set<String> = emptySet(),
    ): JSONObject {
        if (rules.isEmpty() && channels.isEmpty()) return page
        page.put(
            "videos",
            filterItems(page.optJSONArray("videos")) {
                isSearchResultBlocked(it, rules, channels)
            },
        )
        return page
    }

    /** Public for the native download bridge, which checks metadata outside the server. */
    fun channelIdOf(node: JSONObject): String? = channelId(node)

    private fun filterItems(
        array: JSONArray?,
        blocked: (JSONObject) -> Boolean,
    ): JSONArray {
        val filtered = JSONArray()
        if (array == null) return filtered
        for (index in 0 until array.length()) {
            val item = array.opt(index)
            if (item is JSONObject) {
                if (!blocked(item)) filtered.put(item)
            } else if (item != null && item != JSONObject.NULL) {
                filtered.put(item)
            }
        }
        return filtered
    }

    private fun fieldValues(array: JSONArray?, key: String): List<String?> {
        val values = ArrayList<String?>()
        if (array == null) return values
        for (index in 0 until array.length()) {
            val item = array.optJSONObject(index) ?: continue
            values.add(stringField(item, key))
        }
        return values
    }

    private fun stringField(node: JSONObject, key: String): String? =
        node.opt(key) as? String

    private fun channelName(node: JSONObject): String? =
        (node.opt("channel") as? JSONObject)?.opt("name") as? String

    private fun channelId(node: JSONObject): String? =
        (node.opt("channel") as? JSONObject)?.opt("id") as? String
}
