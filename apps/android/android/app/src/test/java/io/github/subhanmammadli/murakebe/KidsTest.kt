package io.github.subhanmammadli.murakebe

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class KidsTest {
    @Test
    fun sanitizesRulesAndDropsDuplicates() {
        val rules = sanitizeKidsRules(
            listOf(" minecraft ", "", "minecraft", "BoraLo", "x".repeat(Blocking.MAX_RULE_LENGTH + 1)),
        )
        assertEquals(listOf("minecraft", "BoraLo"), rules)
    }

    @Test
    fun capsRulesAtTheSharedLimit() {
        val many = (0 until Blocking.MAX_BLOCK_RULES + 20).map { "kelime$it" }
        assertEquals(Blocking.MAX_BLOCK_RULES, sanitizeKidsRules(many).size)
    }

    @Test
    fun keepsOnlyValidUniqueChannels() {
        val channels = sanitizeKidsChannels(
            listOf(
                KidsChannel("UCs2KeKTkPADsRCg_O0RIo_A", "  BoraLo Ailesi  "),
                KidsChannel("UCs2KeKTkPADsRCg_O0RIo_A", "duplicate"),
                KidsChannel("short", "bad"),
                KidsChannel("UClSRQHOTv8551MUhNrtah2A", "   "),
            ),
        )
        assertEquals(2, channels.size)
        assertEquals("BoraLo Ailesi", channels[0].name)
        assertEquals("UClSRQHOTv8551MUhNrtah2A", channels[1].name)
    }

    @Test
    fun parsesWorkerConfigPayload() {
        val payload = JSONObject(
            """
            {
              "family": { "name": "Ailemiz" },
              "rules": ["minecraft", "", "minecraft", "BoraLo"],
              "channels": [
                { "id": "UCs2KeKTkPADsRCg_O0RIo_A", "name": "BoraLo Ailesi" },
                { "id": "short", "name": "bad" }
              ]
            }
            """.trimIndent(),
        )
        assertEquals(listOf("minecraft", "BoraLo"), parseKidsRules(payload))
        assertEquals(
            listOf(KidsChannel("UCs2KeKTkPADsRCg_O0RIo_A", "BoraLo Ailesi")),
            parseKidsChannels(payload),
        )
    }

    @Test
    fun treatsMissingArraysAsEmpty() {
        val payload = JSONObject("{}")
        assertTrue(parseKidsRules(payload).isEmpty())
        assertTrue(parseKidsChannels(payload).isEmpty())
    }
}
