package io.github.subhanmammadli.murakebe

import org.json.JSONArray
import org.json.JSONObject

/**
 * Applies parsed blocking rules to the JSON produced by [Extractors] and
 * [ExternalExtractor]. Field choices mirror `apps/server/src/filter.ts`.
 */
object ContentFilter {
    fun isSearchResultBlocked(item: JSONObject, rules: List<BlockRule>): Boolean =
        Blocking.isBlockedByRules(
            listOf(
                stringField(item, "title"),
                channelName(item),
            ),
            rules,
        )

    fun isChannelSummaryBlocked(item: JSONObject, rules: List<BlockRule>): Boolean =
        Blocking.isBlockedByRules(
            listOf(
                stringField(item, "name"),
                stringField(item, "handle"),
                stringField(item, "description"),
            ),
            rules,
        )

    fun isChannelPageBlocked(page: JSONObject, rules: List<BlockRule>): Boolean =
        isChannelSummaryBlocked(page, rules)

    fun filterChannelPage(page: JSONObject, rules: List<BlockRule>): JSONObject {
        if (rules.isEmpty()) return page
        page.put(
            "videos",
            filterItems(page.optJSONArray("videos")) { isSearchResultBlocked(it, rules) },
        )
        page.put(
            "shorts",
            filterItems(page.optJSONArray("shorts")) { isSearchResultBlocked(it, rules) },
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

    fun isPlaylistBlocked(playlist: JSONObject, rules: List<BlockRule>): Boolean =
        Blocking.isBlockedByRules(
            listOf(
                stringField(playlist, "title"),
                stringField(playlist, "description"),
                channelName(playlist),
            ),
            rules,
        )

    fun filterPlaylist(playlist: JSONObject, rules: List<BlockRule>): JSONObject {
        if (rules.isEmpty()) return playlist
        playlist.put(
            "videos",
            filterItems(playlist.optJSONArray("videos")) { isSearchResultBlocked(it, rules) },
        )
        return playlist
    }

    fun isVideoBlocked(video: JSONObject, rules: List<BlockRule>): Boolean =
        Blocking.isBlockedByRules(
            listOf(
                stringField(video, "title"),
                stringField(video, "description"),
                channelName(video),
            ),
            rules,
        )

    fun isExternalBlocked(
        title: String?,
        uploader: String?,
        rules: List<BlockRule>,
    ): Boolean = Blocking.isBlockedByRules(listOf(title, uploader), rules)

    fun filterSearchResponse(response: JSONObject, rules: List<BlockRule>): JSONObject {
        if (rules.isEmpty()) return response
        response.put(
            "results",
            filterItems(response.optJSONArray("results")) {
                isSearchResultBlocked(it, rules)
            },
        )
        return response
    }

    fun filterChannelSearch(response: JSONObject, rules: List<BlockRule>): JSONObject {
        if (rules.isEmpty()) return response
        response.put(
            "results",
            filterItems(response.optJSONArray("results")) {
                isChannelSummaryBlocked(it, rules)
            },
        )
        return response
    }

    fun filterVideoPage(page: JSONObject, rules: List<BlockRule>): JSONObject {
        if (rules.isEmpty()) return page
        page.put(
            "videos",
            filterItems(page.optJSONArray("videos")) { isSearchResultBlocked(it, rules) },
        )
        return page
    }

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

    private fun stringField(node: JSONObject, key: String): String? =
        node.opt(key) as? String

    private fun channelName(node: JSONObject): String? =
        (node.opt("channel") as? JSONObject)?.opt("name") as? String
}
