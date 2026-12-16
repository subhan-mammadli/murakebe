package io.github.subhanmammadli.murakebe

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Base64

class BlockingTest {
    @Test
    fun normalizesTurkishSpellingsAndPunctuation() {
        assertEquals("islam", Blocking.normalizeText("İSLÂM"))
        assertEquals("islam", Blocking.normalizeText("ISLAM"))
        assertEquals("ilik", Blocking.normalizeText("ılık"))
        assertEquals("kuran", Blocking.normalizeText("Kur'ân"))
        assertEquals("ehl i sunnet", Blocking.normalizeText("EHL-İ SÜNNET"))
        assertEquals("cok guzel", Blocking.normalizeText("  Çok   Güzel  "))
        assertEquals("", Blocking.normalizeText("!!!"))
    }

    @Test
    fun parsesWordsQuotedPhrasesAndExceptions() {
        val rule = Blocking.parseBlockRule("\"sabah namazı\" -hacı")
        assertNotNull(rule)
        assertEquals(listOf("sabah namazi"), rule!!.terms)
        assertEquals(listOf("haci"), rule.exceptions)

        assertNull(Blocking.parseBlockRule("a"))
        assertNull(Blocking.parseBlockRule("-word"))
        assertNull(Blocking.parseBlockRule("   "))

        val deduped = Blocking.parseBlockRule("namaz NAMAZ")
        assertEquals(listOf("namaz"), deduped!!.terms)

        val quotedDash = Blocking.parseBlockRule("\"-word\"")
        assertEquals(listOf<String>(), quotedDash!!.exceptions)
        assertEquals(listOf("word"), quotedDash.terms)
    }

    @Test
    fun matchesTextAndLetsExceptionsCancelTerms() {
        val rule = Blocking.parseBlockRule("kötü -kötülük")!!
        assertTrue(Blocking.matchesBlockRule("kötü video", rule))
        assertFalse(Blocking.matchesBlockRule("kötülük üzerine", rule))

        val plain = Blocking.parseBlockRule("kötü")!!
        assertTrue(Blocking.matchesBlockRule("çok kötü bir video", plain))
        assertFalse(Blocking.matchesBlockRule("güzel bir video", plain))
    }

    @Test
    fun filtersAFieldByAnyRule() {
        val rules = Blocking.parseBlockRules(listOf("kötü"))
        assertFalse(Blocking.isBlockedByRules(listOf("başlık", "kanal", "açıklama"), rules))
        assertTrue(Blocking.isBlockedByRules(listOf("başlık", null, "çok kötü"), rules))
        assertFalse(Blocking.isBlockedByRules(emptyList(), rules))
        assertFalse(Blocking.isBlockedByRules(listOf("kötü"), emptyList()))
    }

    @Test
    fun roundTripsRulesThroughHeaderEncoding() {
        val rules = listOf("namaz", "\"kötü film\"", "ehl-i sünnet", "Osmanlı")
        val json = rules.joinToString(prefix = "[", postfix = "]") {
            "\"" + it.replace("\\", "\\\\").replace("\"", "\\\"") + "\""
        }
        val header = Base64.getUrlEncoder().withoutPadding()
            .encodeToString(json.toByteArray(Charsets.UTF_8))
        assertEquals(rules, Blocking.decodeBlockRulesHeader(header))
    }

    @Test
    fun rejectsUnreadableHeaders() {
        assertNull(Blocking.decodeBlockRulesHeader(null))
        assertNull(Blocking.decodeBlockRulesHeader(""))
        assertNull(Blocking.decodeBlockRulesHeader("!!!not-base64!!!"))
        assertNull(Blocking.decodeBlockRulesHeader("e30")) // `{}` is not an array
        assertEquals(emptyList<String>(), Blocking.decodeBlockRulesHeader("W10")) // `[]`
    }

    @Test
    fun capsNumberOfRulesAndRejectsOverlongRules() {
        val many = (0 until 250).map { "kelime$it" }
        val encodedMany = Base64.getUrlEncoder().encodeToString(
            ("[" + many.joinToString(",") { "\"$it\"" } + "]").toByteArray(),
        )
        val decoded = Blocking.decodeBlockRulesHeader(encodedMany)!!
        assertEquals(200, decoded.size)

        val long = "a".repeat(500)
        val encodedLong = Base64.getUrlEncoder()
            .encodeToString("[\"$long\"]".toByteArray())
        assertEquals(emptyList<String>(), Blocking.decodeBlockRulesHeader(encodedLong))
    }

    @Test
    fun classifiesChannelsByIdentitySampleAndDescription() {
        val rules = Blocking.parseBlockRules(listOf("minecraft"))
        fun profile(name: String = "Kanal", handle: String? = "@kanal", desc: String? = null, matches: Int, total: Int) =
            ChannelProfile(
                name = name,
                handle = handle,
                description = desc,
                items = List(matches) { "Minecraft video" } + List(total - matches) { "temiz video" },
            )

        assertTrue(Blocking.classifyChannel(profile(name = "Minecraft Dünyası", matches = 0, total = 0), rules).blocked)
        assertTrue(Blocking.classifyChannel(profile(handle = "@MinecraftTR", matches = 0, total = 0), rules).blocked)
        assertTrue(Blocking.classifyChannel(profile(matches = 3, total = 10), rules).blocked)
        assertFalse(Blocking.classifyChannel(profile(matches = 2, total = 5), rules).blocked)
        assertTrue(Blocking.classifyChannel(profile(matches = 2, total = 2), rules).blocked)
        assertFalse(Blocking.classifyChannel(profile(matches = 1, total = 1), rules).blocked)

        val descOnly = profile(desc = "Minecraft", matches = 0, total = 1)
        val verdict = Blocking.classifyChannel(descOnly, rules)
        assertFalse(verdict.blocked)
        assertTrue(verdict.descriptionMatched)
        assertTrue(Blocking.isDescriptionBlocked("Minecraft", rules))

        assertTrue(Blocking.classifyChannel(profile(desc = "Minecraft", matches = 2, total = 10), rules).blocked)
        assertFalse(Blocking.classifyChannel(profile(desc = "Minecraft", matches = 1, total = 2), rules).blocked)
        assertFalse(Blocking.classifyChannel(profile(desc = "Minecraft", matches = 2, total = 11), rules).blocked)
        assertFalse(Blocking.classifyChannel(profile(desc = "Minecraft", matches = 0, total = 5), rules).blocked)
        assertFalse(Blocking.classifyChannel(profile(name = "Minecraft", matches = 1, total = 1), emptyList()).blocked)
    }

    @Test
    fun roundTripsBlockedChannelsHeaderAndRejectsInvalidIds() {
        val channels = listOf("UCs2KeKTkPADsRCg_O0RIo_A", "UClSRQHOTv8551MUhNrtah2A")
        val json = channels.joinToString(prefix = "[", postfix = "]") { "\"$it\"" }
        val header = Base64.getUrlEncoder().withoutPadding()
            .encodeToString(json.toByteArray(Charsets.UTF_8))
        assertEquals(channels, Blocking.decodeBlockedChannelsHeader(header))
        assertNull(Blocking.decodeBlockedChannelsHeader(null))
        assertNull(Blocking.decodeBlockedChannelsHeader(""))
        assertNull(Blocking.decodeBlockedChannelsHeader("!!!"))

        val mixed = Base64.getUrlEncoder().encodeToString(
            "[\"short\",\"bad id!\",\"${channels[0]}\",\"${channels[0]}\"]".toByteArray(),
        )
        assertEquals(listOf(channels[0]), Blocking.decodeBlockedChannelsHeader(mixed))
    }
}
