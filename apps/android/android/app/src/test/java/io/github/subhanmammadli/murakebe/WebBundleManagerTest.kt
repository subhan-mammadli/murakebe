package io.github.subhanmammadli.murakebe

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.io.IOException
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

class WebBundleManagerTest {
    @get:Rule
    val temp = TemporaryFolder()

    private val sha = "A".repeat(64)

    private fun manifestJson(
        channel: String = "stable",
        url: String = "bundle.zip",
        size: Long = 1234,
        sha256: String = sha,
        bundleVersion: Long = 5,
        minAppVersion: String = "0.1.6",
        version: String = "0.1.7",
    ): String = """
        {
          "schema": 1,
          "channel": "$channel",
          "version": "$version",
          "bundleVersion": $bundleVersion,
          "minAppVersion": "$minAppVersion",
          "publishedAt": "2026-12-26T12:00:00Z",
          "url": "$url",
          "size": $size,
          "sha256": "$sha256"
        }
    """.trimIndent()

    private fun writeZip(file: File, entries: List<Pair<String, ByteArray>>) {
        ZipOutputStream(file.outputStream()).use { out ->
            for ((name, bytes) in entries) {
                out.putNextEntry(ZipEntry(name))
                out.write(bytes)
                out.closeEntry()
            }
        }
    }

    private fun expectIOException(block: () -> Unit) {
        try {
            block()
            fail("Expected IOException")
        } catch (_: IOException) {
            // expected
        }
    }

    @Test
    fun parsesManifestAndResolvesRelativeBundleUrl() {
        val manifest = parseBundleManifest(
            manifestJson(),
            WebBundleManager.STABLE_MANIFEST_URL,
        )
        assertEquals(5L, manifest.bundleVersion)
        assertEquals("0.1.7", manifest.version)
        assertEquals("0.1.6", manifest.minAppVersion)
        assertEquals("stable", manifest.channel)
        assertEquals(
            "https://subhan-mammadli.github.io/murakebe/updates/bundle.zip",
            manifest.url,
        )
        assertEquals(sha.lowercase(), manifest.sha256)
        assertEquals(1234L, manifest.size)
    }

    @Test
    fun rejectsMalformedOrInsecureManifests() {
        val base = WebBundleManager.STABLE_MANIFEST_URL
        expectBundleError { parseBundleManifest(manifestJson(url = "http://example.com/bundle.zip"), base) }
        expectBundleError { parseBundleManifest(manifestJson(url = "../bundle.zip"), base) }
        expectBundleError { parseBundleManifest(manifestJson(size = 0), base) }
        expectBundleError { parseBundleManifest(manifestJson(sha256 = "short"), base) }
        expectBundleError { parseBundleManifest(manifestJson(bundleVersion = 0), base) }
        expectBundleError { parseBundleManifest(manifestJson(channel = "nightly"), base) }
        expectBundleError { parseBundleManifest(manifestJson(version = "latest"), base) }
        expectBundleError { parseBundleManifest("not json", base) }
        // Loopback http is allowed for local tests only.
        val loopback = parseBundleManifest(manifestJson(url = "http://127.0.0.1:8787/bundle.zip"), base)
        assertEquals("http://127.0.0.1:8787/bundle.zip", loopback.url)
    }

    private fun expectBundleError(block: () -> Unit) {
        try {
            block()
            fail("Expected BundleCheckException")
        } catch (_: BundleCheckException) {
            // expected
        }
    }

    @Test
    fun verifiesEd25519Signature() {
        val publicKey = "JXpaQqOKlOHJLHsM9JjLnRlMqm95DL7U8rgkDH0dRzk="
        val signature =
            "zZEUse786gdCFaU3BByU0rd5CjjipDn+T83nprqa0884rJQ+qOP4DlWA96oqAmIW0WClW+lAijYTPE2EYDqFCw=="
        val message = "murakebe-web-bundle-test".toByteArray()
        assertTrue(verifyEd25519(publicKey, message, signature))
        assertTrue(verifyEd25519(publicKey, message, "$signature\n"))
        assertFalse(verifyEd25519(publicKey, "tampered".toByteArray(), signature))
        assertFalse(verifyEd25519(WebBundleManager.UPDATE_PUBLIC_KEY_BASE64, message, signature))
        assertFalse(verifyEd25519(publicKey, message, "not-base64!!!"))
        assertFalse(verifyEd25519("short", message, signature))
    }

    @Test
    fun computesSha256() {
        assertEquals(
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
            sha256Hex("abc".toByteArray()),
        )
        val file = temp.newFile("hash.bin").apply { writeBytes("abc".toByteArray()) }
        assertEquals(
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
            sha256Hex(file),
        )
    }

    @Test
    fun blocksDowngradesAndIncompatibleApps() {
        assertTrue(shouldApplyBundle(5, 2, 4, "0.1.7", "0.1.6"))
        assertTrue(shouldApplyBundle(5, 2, 4, "0.1.6", "0.1.6"))
        assertFalse(shouldApplyBundle(5, 5, 0, "0.1.7", "0.1.6"))
        assertFalse(shouldApplyBundle(5, 6, 0, "0.1.7", "0.1.6"))
        assertFalse(shouldApplyBundle(4, 2, 4, "0.1.7", "0.1.6"))
        assertFalse(shouldApplyBundle(5, 2, 5, "0.1.7", "0.1.6"))
        assertFalse(shouldApplyBundle(5, 2, 4, "0.1.5", "0.1.6"))
    }

    @Test
    fun comparesSemver() {
        assertEquals(1, compareSemver("0.1.7", "0.1.6"))
        assertEquals(0, compareSemver("v0.1.7", "0.1.7"))
        assertEquals(-1, compareSemver("0.1.6", "0.1.7"))
        assertEquals(1, compareSemver("0.10.0", "0.2.0"))
        assertEquals(0, compareSemver("1.2.3-beta", "1.2.3"))
    }

    @Test
    fun extractsSafeZip() {
        val zip = temp.newFile("bundle.zip")
        writeZip(
            zip,
            listOf(
                "index.html" to "<html></html>".toByteArray(),
                "assets/index-abc.js" to "console.log('ok')".toByteArray(),
            ),
        )
        val target = File(temp.root, "extracted")
        safeExtractZip(zip, target)
        assertTrue(File(target, "index.html").isFile)
        assertTrue(File(target, "assets/index-abc.js").isFile)
    }

    @Test
    fun rejectsUnsafeZipEntries() {
        val cases = listOf(
            "../evil.txt",
            "assets/../../evil.txt",
            "/evil.txt",
            "assets\\evil.txt",
        )
        for ((index, name) in cases.withIndex()) {
            val zip = temp.newFile("bad-$index.zip")
            writeZip(zip, listOf(name to "x".toByteArray()))
            val target = File(temp.root, "bad-target-$index")
            expectIOException { safeExtractZip(zip, target) }
            assertFalse(File(temp.root, "evil.txt").exists())
        }
    }

    @Test
    fun rejectsZipBombsAndTooManyEntries() {
        val zip = temp.newFile("big.zip")
        writeZip(zip, listOf("big.bin" to ByteArray(4096) { 1 }))
        expectIOException {
            safeExtractZip(zip, File(temp.root, "big-target"), maxBytes = 1024)
        }

        val many = temp.newFile("many.zip")
        writeZip(
            many,
            listOf(
                "a.txt" to "a".toByteArray(),
                "b.txt" to "b".toByteArray(),
                "c.txt" to "c".toByteArray(),
            ),
        )
        expectIOException {
            safeExtractZip(many, File(temp.root, "many-target"), maxEntries = 2)
        }
    }

    @Test
    fun validatesExtractedBundleContents() {
        val dir = temp.newFolder("bundle")
        File(dir, "bundle-version.json").writeText("""{"bundleVersion":5}""")
        File(dir, "index.html").writeText(
            """<script type="module" src="/assets/index-abc.js"></script>""" +
                """<link rel="stylesheet" href="/assets/index-abc.css">""",
        )
        val assets = File(dir, "assets").apply { mkdirs() }
        File(assets, "index-abc.js").writeText("console.log('ok')")
        assertFalse(bundleDirectoryIsUsable(dir, 5L))

        File(assets, "index-abc.css").writeText("body{}")
        assertTrue(bundleDirectoryIsUsable(dir, 5L))
        assertTrue(bundleDirectoryIsUsable(dir, null))
        assertFalse(bundleDirectoryIsUsable(dir, 6L))

        File(assets, "index-abc.css").delete()
        assertFalse(bundleDirectoryIsUsable(dir, 5L))
    }

    @Test
    fun parsesBundleVersionAndAssets() {
        assertEquals(7L, parseBundleVersionJson("""{"bundleVersion":7}"""))
        assertEquals(0L, parseBundleVersionJson("not json"))
        assertEquals(0L, parseBundleVersionJson("""{"bundleVersion":-2}"""))
        assertEquals(
            listOf("/assets/index-a.js", "/assets/index-a.css"),
            referencedAssets(
                """<script src="/assets/index-a.js"></script><link href="/assets/index-a.css">""",
            ),
        )
    }

    @Test
    fun roundTripsActivePointer() {
        val pointer = ActivePointer("b5", 5L, "0.1.7")
        val parsed = parsePointer(encodePointer(pointer))
        assertNotNull(parsed)
        assertEquals(pointer, parsed)
        assertNull(parsePointer("""{"dir":"b5","bundleVersion":4,"version":"0.1.7"}"""))
        assertNull(parsePointer("""{"dir":"../b5","bundleVersion":5,"version":"0.1.7"}"""))
        assertNull(parsePointer("""{"dir":"b5","bundleVersion":5,"version":"latest"}"""))
    }
}
