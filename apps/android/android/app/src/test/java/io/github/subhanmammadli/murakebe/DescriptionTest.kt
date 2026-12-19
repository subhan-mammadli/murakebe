package io.github.subhanmammadli.murakebe

import org.junit.Assert.assertEquals
import org.junit.Test

class DescriptionTest {
    @Test
    fun turnsBreaksAndBlocksIntoSingleLineBreaks() {
        assertEquals(
            "Birinci\nİkinci\nÜçüncü\nParagraf",
            Description.clean("Birinci<br>İkinci<br/>Üçüncü<p>Paragraf</p>"),
        )
    }

    @Test
    fun decodesEntitiesOnce() {
        assertEquals("A & B \"test\" 'x'", Description.clean("A &amp; B &quot;test&quot; &#39;x&#39;"))
        assertEquals("😀 😀", Description.clean("&#x1F600; &#128512;"))
        assertEquals("&lt;b&gt;", Description.clean("&amp;lt;b&amp;gt;"))
        assertEquals("Bilinmeyen &foo; kalır", Description.clean("Bilinmeyen &foo; kalır"))
    }

    @Test
    fun stripsTagsButKeepsText() {
        assertEquals(
            "Kalın metin bağlantı",
            Description.clean("<b>Kalın</b> metin <a href=\"https://example.com\">bağlantı</a>"),
        )
    }

    @Test
    fun collapsesBlankLinesAndHandlesEmptyInput() {
        assertEquals("a\n\nb", Description.clean("\n\n  a  \n\n\n\nb\n\n"))
        assertEquals("", Description.clean(null))
        assertEquals("", Description.clean("   "))
    }
}
