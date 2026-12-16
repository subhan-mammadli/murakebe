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
    fun filtersChannelsBySummaryFields() {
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
        assertEquals(1, results.length())
        assertEquals("ok", results.getJSONObject(0).getString("id"))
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
    fun checksExternalTitleAndUploader() {
        assertTrue(ContentFilter.isExternalBlocked("kötü klip", "iyi", rules))
        assertTrue(ContentFilter.isExternalBlocked("temiz klip", "kötü", rules))
        assertFalse(ContentFilter.isExternalBlocked("temiz klip", "iyi", rules))
        assertFalse(ContentFilter.isExternalBlocked("kötü klip", "iyi", emptyList()))
    }
}
