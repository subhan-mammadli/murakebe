package io.github.subhanmammadli.murakebe

import java.text.Normalizer
import java.util.Base64
import java.util.Locale

/**
 * One parsed panel entry. Mirrors `packages/shared/src/blocking.ts`: the same
 * Turkish normalisation, quoted phrases, `-word` exceptions and header codec
 * are used by the desktop server and the Android on-device server.
 */
data class BlockRule(
    val raw: String,
    val terms: List<String>,
    val exceptions: List<String>,
)

object Blocking {
    const val BLOCK_RULES_HEADER = "x-murakebe-blocked"
    const val FILTERED_ERROR = "filtered"
    const val FILTERED_MESSAGE = "This content is filtered."
    const val MIN_TERM_LENGTH = 3
    const val MAX_BLOCK_RULES = 200
    const val MAX_RULE_LENGTH = 200
    private const val MAX_HEADER_LENGTH = 16_000

    private val APOSTROPHES = Regex("['’‘`´]")
    private val MARKS = Regex("\\p{M}+")
    private val NOT_WORD = Regex("[^a-z0-9]+")
    private val SPACES = Regex(" +")
    private val TOKEN = Regex("\"([^\"]*)\"|(\\S+)")

    /** `İSLÂM`, `islam` and `ISLAM` all normalize to `islam`. */
    fun normalizeText(input: String): String {
        var value = input
            .replace('İ', 'i')
            .replace('I', 'i')
            .replace('ı', 'i')
        value = Normalizer.normalize(value, Normalizer.Form.NFD)
        value = MARKS.replace(value, "")
        value = APOSTROPHES.replace(value, "")
        value = value.lowercase(Locale.ROOT)
        value = NOT_WORD.replace(value, " ")
        return SPACES.replace(value.trim(), " ")
    }

    private fun contains(haystack: String, needle: String): Boolean {
        if (needle.isEmpty()) return false
        if (haystack.contains(needle)) return true
        val compactHaystack = haystack.replace(" ", "")
        val compactNeedle = needle.replace(" ", "")
        return compactNeedle.isNotEmpty() && compactHaystack.contains(compactNeedle)
    }

    fun parseBlockRule(raw: String): BlockRule? {
        val terms = LinkedHashSet<String>()
        val exceptions = LinkedHashSet<String>()

        for (match in TOKEN.findAll(raw)) {
            val quoted = match.groups[1]?.value
            val bare = match.groups[2]?.value
            if (quoted == null && bare == null) continue

            val isException = quoted == null && bare != null && bare.startsWith("-")
            val body = if (isException) (bare ?: "").substring(1) else (quoted ?: bare ?: "")
            val normalized = normalizeText(body)
            if (normalized.length < MIN_TERM_LENGTH) continue

            if (isException) exceptions.add(normalized) else terms.add(normalized)
        }

        if (terms.isEmpty()) return null
        return BlockRule(raw.trim(), terms.toList(), exceptions.toList())
    }

    fun parseBlockRules(raws: List<String>): List<BlockRule> =
        raws.take(MAX_BLOCK_RULES).mapNotNull { raw ->
            parseBlockRule(raw.take(MAX_RULE_LENGTH))
        }

    fun matchesBlockRule(text: String, rule: BlockRule): Boolean {
        val normalized = normalizeText(text)
        if (normalized.isEmpty()) return false
        for (exception in rule.exceptions) {
            if (contains(normalized, exception)) return false
        }
        for (term in rule.terms) {
            if (contains(normalized, term)) return true
        }
        return false
    }

    fun isBlockedByRules(fields: List<String?>, rules: List<BlockRule>): Boolean {
        if (rules.isEmpty()) return false
        return fields.any { field ->
            !field.isNullOrEmpty() && rules.any { rule -> matchesBlockRule(field, rule) }
        }
    }

    /**
     * Decode base64url(JSON(string[])) from the local-only request header.
     * Malformed input yields null; the caller then filters nothing.
     */
    fun decodeBlockRulesHeader(value: String?): List<String>? {
        if (value.isNullOrEmpty()) return null
        val trimmed = value.trim()
        if (trimmed.isEmpty() || trimmed.length > MAX_HEADER_LENGTH) return null

        val bytes = try {
            val unpadded = trimmed.substringBefore('=')
            Base64.getUrlDecoder().decode(unpadded)
        } catch (_: IllegalArgumentException) {
            return null
        }

        val parsed = parseJsonStringArray(String(bytes, Charsets.UTF_8)) ?: return null
        val rules = ArrayList<String>()
        for (item in parsed) {
            if (item == null) continue
            val rule = item.trim()
            if (rule.isEmpty() || rule.length > MAX_RULE_LENGTH) continue
            rules.add(rule)
            if (rules.size >= MAX_BLOCK_RULES) break
        }
        return rules
    }

    /**
     * Minimal JSON parser for the header payload. Non-string array entries are
     * skipped, matching `decodeBlockRulesHeader` in the shared TypeScript core.
     */
    private fun parseJsonStringArray(text: String): List<String?>? {
        val parser = JsonParser(text)
        return parser.parseStringArray()
    }

    private class JsonParser(private val text: String) {
        private var index = 0

        fun parseStringArray(): List<String?>? {
            skipWhitespace()
            if (peek() != '[') return null
            index++
            val values = ArrayList<String?>()
            skipWhitespace()
            if (peek() == ']') {
                index++
                skipWhitespace()
                return if (index == text.length) values else null
            }
            while (true) {
                skipWhitespace()
                if (peek() == '"') {
                    val value = parseString() ?: return null
                    values.add(value)
                } else {
                    if (!skipValue()) return null
                    values.add(null)
                }
                skipWhitespace()
                when (peek()) {
                    ',' -> {
                        index++
                    }

                    ']' -> {
                        index++
                        skipWhitespace()
                        return if (index == text.length) values else null
                    }

                    else -> return null
                }
            }
        }

        private fun skipValue(): Boolean {
            skipWhitespace()
            return when (peek()) {
                '"' -> parseString() != null
                '{' -> skipObject()
                '[' -> skipArray()
                't' -> consumeLiteral("true")
                'f' -> consumeLiteral("false")
                'n' -> consumeLiteral("null")
                '-', in '0'..'9' -> skipNumber()
                else -> false
            }
        }

        private fun skipObject(): Boolean {
            if (peek() != '{') return false
            index++
            skipWhitespace()
            if (peek() == '}') {
                index++
                return true
            }
            while (true) {
                skipWhitespace()
                if (peek() != '"' || parseString() == null) return false
                skipWhitespace()
                if (peek() != ':') return false
                index++
                if (!skipValue()) return false
                skipWhitespace()
                when (peek()) {
                    ',' -> index++
                    '}' -> {
                        index++
                        return true
                    }

                    else -> return false
                }
            }
        }

        private fun skipArray(): Boolean {
            if (peek() != '[') return false
            index++
            skipWhitespace()
            if (peek() == ']') {
                index++
                return true
            }
            while (true) {
                if (!skipValue()) return false
                skipWhitespace()
                when (peek()) {
                    ',' -> index++
                    ']' -> {
                        index++
                        return true
                    }

                    else -> return false
                }
            }
        }

        private fun skipNumber(): Boolean {
            val start = index
            if (peek() == '-') index++
            if (peek() == '0') {
                index++
            } else if (peek() in '1'..'9') {
                while (peek() in '0'..'9') index++
            } else {
                return false
            }
            if (peek() == '.') {
                index++
                if (peek() !in '0'..'9') return false
                while (peek() in '0'..'9') index++
            }
            if (peek() == 'e' || peek() == 'E') {
                index++
                if (peek() == '+' || peek() == '-') index++
                if (peek() !in '0'..'9') return false
                while (peek() in '0'..'9') index++
            }
            return index > start
        }

        private fun consumeLiteral(value: String): Boolean {
            if (!text.startsWith(value, index)) return false
            index += value.length
            return true
        }

        private fun parseString(): String? {
            if (peek() != '"') return null
            index++
            val builder = StringBuilder()
            while (index < text.length) {
                val char = text[index++]
                when (char) {
                    '"' -> return builder.toString()
                    '\\' -> {
                        if (index >= text.length) return null
                        when (val escaped = text[index++]) {
                            '"' -> builder.append('"')
                            '\\' -> builder.append('\\')
                            '/' -> builder.append('/')
                            'b' -> builder.append('\b')
                            'f' -> builder.append('\u000C')
                            'n' -> builder.append('\n')
                            'r' -> builder.append('\r')
                            't' -> builder.append('\t')
                            'u' -> {
                                if (index + 4 > text.length) return null
                                val code = text.substring(index, index + 4).toIntOrNull(16)
                                    ?: return null
                                builder.append(code.toChar())
                                index += 4
                            }

                            else -> return null
                        }
                    }

                    else -> {
                        if (char < ' ') return null
                        builder.append(char)
                    }
                }
            }
            return null
        }

        private fun peek(): Char = if (index < text.length) text[index] else '\u0000'

        private fun skipWhitespace() {
            while (index < text.length && text[index] in " \t\r\n") index++
        }
    }
}
