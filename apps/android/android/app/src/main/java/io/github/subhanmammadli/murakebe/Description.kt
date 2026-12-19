package io.github.subhanmammadli.murakebe

/**
 * Plain-text cleanup for creator descriptions, mirroring
 * `packages/shared/src/description.ts`: `<br>`/block tags become line breaks,
 * other tags are dropped and common HTML entities are decoded once. The
 * result is always displayed as text, never rendered as HTML.
 */
object Description {
    private val LINE_BREAK = Regex("<\\s*br\\s*/?\\s*>", RegexOption.IGNORE_CASE)
    private val BLOCK_TAG = Regex(
        "<\\s*/?\\s*(?:p|div|li|ul|ol|dl|dt|dd|h[1-6]|blockquote|section|article|header|footer|tr|td|th|table)\\b[^>]*>",
        RegexOption.IGNORE_CASE,
    )
    private val ANY_TAG = Regex("<[^>]*>")
    private val NUMERIC_ENTITY = Regex("&#(\\d{1,7});")
    private val HEX_ENTITY = Regex("&#x([0-9a-f]{1,6});", RegexOption.IGNORE_CASE)
    private val NAMED_ENTITY = Regex("&([a-z][a-z0-9]{1,31});", RegexOption.IGNORE_CASE)
    private val TRAILING_SPACE = Regex("[ \\t]+$")

    private val NAMED = mapOf(
        "amp" to "&",
        "lt" to "<",
        "gt" to ">",
        "quot" to "\"",
        "apos" to "'",
        "nbsp" to " ",
        "ndash" to "–",
        "mdash" to "—",
        "hellip" to "…",
        "laquo" to "«",
        "raquo" to "»",
        "lsquo" to "‘",
        "rsquo" to "’",
        "ldquo" to "“",
        "rdquo" to "”",
        "bull" to "•",
        "middot" to "·",
        "copy" to "©",
        "reg" to "®",
        "trade" to "™",
        "times" to "×",
    )

    fun clean(input: String?): String {
        if (input.isNullOrEmpty()) return ""
        var value = input.replace("\r\n", "\n").replace('\r', '\n')
        value = value.replace(LINE_BREAK, "\n")
        value = value.replace(BLOCK_TAG, "\n")
        value = value.replace(ANY_TAG, "")
        value = decodeEntities(value)
        value = value.split('\n').joinToString("\n") { it.replace(TRAILING_SPACE, "") }
        return value.replace(Regex("\n{3,}"), "\n\n").trim()
    }

    private fun decodeEntities(input: String): String {
        var value = NUMERIC_ENTITY.replace(input) { match ->
            codePoint(match.groupValues[1].toIntOrNull())
        }
        value = HEX_ENTITY.replace(value) { match ->
            codePoint(match.groupValues[1].toIntOrNull(16))
        }
        return NAMED_ENTITY.replace(value) { match ->
            NAMED[match.groupValues[1].lowercase()] ?: match.value
        }
    }

    private fun codePoint(value: Int?): String {
        if (value == null || value <= 0 || value > 0x10ffff) return ""
        if (value in 0xd800..0xdfff) return ""
        return String(Character.toChars(value))
    }
}
