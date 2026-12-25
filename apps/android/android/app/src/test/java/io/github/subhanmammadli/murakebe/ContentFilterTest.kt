package io.github.subhanmammadli.murakebe

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ContentFilterTest {
    private val rules = Blocking.parseBlockRules(listOf("kötü"))

    private fun result(id: String, title: String, channel: String) =
        JSONObject()
            .put("id", id)
            .put("title", title)
            .put("channel", JSONObject().put("name", channel))

    @Test
    fun filtersSearchResultsByTitleAndChannelOnly() {
        val response = JSONObject()
            .put("query", "test")
            .put(
                "results",
                JSONArray()
                    .put(result("a", "güzel video", "iyi kanal").put("description", "kötü"))
                    .put(result("b", "kötü video", "iyi kanal"))
                    .put(result("c", "güzel video", "kötü kanal")),
            )

        val filtered = ContentFilter.filterSearchResponse(response, rules)
        val results = filtered.getJSONArray("results")
        assertEquals(1, results.length())
        assertEquals("a", results.getJSONObject(0).getString("id"))
    }

    @Test
    fun filtersChannelsByNameAndHandleAndScrubsMatchingDescription() {
        val response = JSONObject()
            .put(
                "results",
                JSONArray()
                    .put(JSONObject().put("id", "ok").put("name", "iyi kanal"))
                    .put(JSONObject().put("id", "desc").put("name", "kanal").put("description", "kötü"))
                    .put(JSONObject().put("id", "handle").put("name", "kanal").put("handle", "@kotu")),
            )

        val filtered = ContentFilter.filterChannelSearch(response, rules)
        val results = filtered.getJSONArray("results")
        assertEquals(2, results.length())
        assertEquals("ok", results.getJSONObject(0).getString("id"))
        val desc = results.getJSONObject(1)
        assertEquals("desc", desc.getString("id"))
        assertTrue(desc.isNull("description"))
    }

    @Test
    fun checksVideoTitleDescriptionAndChannel() {
        assertTrue(
            ContentFilter.isVideoBlocked(
                result("a", "başlık", "kanal").put("description", "kötü açıklama"),
                rules,
            ),
        )
        assertTrue(ContentFilter.isVideoBlocked(result("a", "başlık", "kötü kanal"), rules))
        assertFalse(
            ContentFilter.isVideoBlocked(
                result("a", "başlık", "kanal").put("description", "temiz açıklama"),
                rules,
            ),
        )
    }

    @Test
    fun checksPlaylistAndFiltersItsVideos() {
        val playlist = JSONObject()
            .put("title", "liste")
            .put("channel", JSONObject().put("name", "kanal"))
            .put(
                "videos",
                JSONArray()
                    .put(result("a", "güzel", "kanal"))
                    .put(result("b", "kötü", "kanal")),
            )
        val clean = JSONObject()
            .put("title", "liste")
            .put("channel", JSONObject().put("name", "kötü kanal"))
            .put("videos", JSONArray())

        assertTrue(ContentFilter.isPlaylistBlocked(clean, rules))
        assertEquals(1, ContentFilter.filterPlaylist(playlist, rules).getJSONArray("videos").length())
    }

    @Test
    fun blocksChannelPageBySummaryAndFiltersNestedLists() {
        val page = JSONObject()
            .put("name", "iyi kanal")
            .put("videos", JSONArray().put(result("a", "güzel", "kanal")).put(result("b", "kötü", "kanal")))
            .put("shorts", JSONArray().put(result("c", "kötü short", "kanal")))
            .put(
                "playlists",
                JSONArray()
                    .put(JSONObject().put("title", "temiz liste"))
                    .put(JSONObject().put("title", "kötü liste")),
            )
            .put(
                "posts",
                JSONArray()
                    .put(JSONObject().put("text", "temiz gönderi"))
                    .put(JSONObject().put("text", "kötü gönderi")),
            )

        val filtered = ContentFilter.filterChannelPage(page, rules)
        assertEquals(1, filtered.getJSONArray("videos").length())
        assertEquals(0, filtered.getJSONArray("shorts").length())
        assertEquals(1, filtered.getJSONArray("playlists").length())
        assertEquals(1, filtered.getJSONArray("posts").length())

        val blockedPage = JSONObject().put("name", "kötü kanal")
        assertTrue(ContentFilter.isChannelPageBlocked(blockedPage, rules))
    }

    @Test
    fun filtersPlaylistSearchByTitleChannelAndBlockedChannelId() {
        fun playlist(id: String, title: String, channel: String, channelId: String? = null) =
            JSONObject()
                .put("id", id)
                .put("title", title)
                .put(
                    "channel",
                    JSONObject()
                        .put("id", channelId ?: JSONObject.NULL)
                        .put("name", channel),
                )

        val response = JSONObject()
            .put("query", "test")
            .put(
                "results",
                JSONArray()
                    .put(playlist("a", "güzel liste", "iyi kanal", "UCclean"))
                    .put(playlist("b", "kötü liste", "iyi kanal", "UCclean"))
                    .put(playlist("c", "güzel liste", "kötü kanal", "UCbad"))
                    .put(playlist("d", "temiz liste", "kanal", "UCblocked")),
            )

        val filtered = ContentFilter.filterPlaylistSearch(
            response,
            rules,
            setOf("UCblocked"),
        ) { id ->
            if (id == "UCbad") ChannelProfile("kötü kanal", null, null, emptyList()) else null
        }
        val results = filtered.getJSONArray("results")
        assertEquals(1, results.length())
        assertEquals("a", results.getJSONObject(0).getString("id"))
    }

    @Test
    fun checksExternalTitleUploaderAndDescription() {
        assertTrue(ContentFilter.isExternalBlocked("kötü klip", "iyi", rules))
        assertTrue(ContentFilter.isExternalBlocked("temiz klip", "kötü", rules))
        assertTrue(ContentFilter.isExternalBlocked("temiz", "iyi", rules, "kötü açıklama"))
        assertFalse(ContentFilter.isExternalBlocked("temiz klip", "iyi", rules))
        assertFalse(ContentFilter.isExternalBlocked("kötü klip", "iyi", emptyList()))
    }

    private fun channelled(id: String, title: String, channelId: String, channelName: String = "kanal") =
        result(id, title, channelName)
            .put("channel", JSONObject().put("id", channelId).put("name", channelName))

    @Test
    fun hiddenChannelProfileRemovesItsSearchResultsAndManualIdsNeverNeedRules() {
        val response = JSONObject()
            .put(
                "results",
                JSONArray()
                    .put(channelled("a", "temiz video", "UCgood00000"))
                    .put(channelled("b", "temiz video", "UCbad000000"))
                    .put(channelled("c", "temiz video", "UCmanual0000")),
            )

        val profiles = mapOf(
            "UCgood00000" to ChannelProfile("İyi Kanal", "@iyi", null, listOf("temiz")),
            "UCbad000000" to ChannelProfile("Kanal", "@kanal", null, listOf("kötü", "kötü", "kötü")),
        )
        val filtered = ContentFilter.filterSearchResponse(
            response,
            rules,
            setOf("UCmanual0000"),
        ) { id -> profiles[id] }
        val results = filtered.getJSONArray("results")
        assertEquals(1, results.length())
        assertEquals("a", results.getJSONObject(0).getString("id"))

        val manualOnly = JSONObject()
            .put("results", JSONArray().put(channelled("d", "temiz", "UCmanual0000")))
        val filteredManual = ContentFilter.filterSearchResponse(
            manualOnly,
            emptyList(),
            setOf("UCmanual0000"),
        )
        assertEquals(0, filteredManual.getJSONArray("results").length())
    }

    @Test
    fun scrubsChannelDescriptionAndBlocksByProfileVerdict() {
        val page = JSONObject()
            .put("id", "UCgood00000")
            .put("name", "iyi kanal")
            .put("description", "kötü açıklama")
            .put("videos", JSONArray().put(result("a", "temiz", "iyi kanal")))
        val profile = ContentFilter.channelProfile(page)
        val classification = Blocking.classifyChannel(profile, rules)
        assertFalse(classification.blocked)
        assertTrue(classification.descriptionMatched)

        val filtered = ContentFilter.filterChannelPage(page, rules, emptySet(), classification.descriptionMatched)
        assertTrue(filtered.isNull("description"))
        assertEquals(1, filtered.getJSONArray("videos").length())

        val blocked = JSONObject()
            .put("id", "UCbad000000")
            .put("name", "kanal")
            .put(
                "videos",
                JSONArray()
                    .put(result("b", "kötü", "kanal"))
                    .put(result("c", "kötü video", "kanal")),
            )
        assertTrue(ContentFilter.isChannelBlocked("UCbad000000", rules) { ContentFilter.channelProfile(blocked) })
        assertTrue(ContentFilter.isChannelBlocked("UCmanual0000", emptyList(), setOf("UCmanual0000")))
        assertFalse(ContentFilter.isChannelBlocked("UCgood00000", rules) { ContentFilter.channelProfile(page) })
    }

    @Test
    fun blocksVideoAndPlaylistFromBlockedChannel() {
        val video = channelled("a", "temiz başlık", "UCbad000000")
            .put("description", "temiz")
        val blockedProfile = ChannelProfile("Kanal", null, null, listOf("kötü", "kötü", "kötü"))
        assertTrue(
            ContentFilter.isVideoBlockedForRequest(video, rules) { blockedProfile },
        )
        assertTrue(ContentFilter.isVideoBlockedForRequest(video, emptyList(), setOf("UCbad000000")))
        assertFalse(ContentFilter.isVideoBlockedForRequest(video, rules))

        val playlist = JSONObject()
            .put("title", "temiz liste")
            .put("channel", JSONObject().put("id", "UCbad000000").put("name", "kanal"))
            .put("videos", JSONArray())
        assertTrue(ContentFilter.isPlaylistBlockedForRequest(playlist, rules) { blockedProfile })
        assertTrue(ContentFilter.isPlaylistBlockedForRequest(playlist, emptyList(), setOf("UCbad000000")))
    }
}
