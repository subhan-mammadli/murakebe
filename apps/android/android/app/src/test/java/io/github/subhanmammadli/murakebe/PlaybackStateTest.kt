package io.github.subhanmammadli.murakebe

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PlaybackStateTest {
    @Test
    fun estimateAddsElapsedTimeWhilePlaying() {
        assertEquals(
            42_500L,
            PlaybackState.estimateAudioPositionMs(
                positionSeconds = 40.0,
                durationSeconds = 120.0,
                reportedAtMs = 1_000L,
                nowMs = 3_500L,
                playing = true,
            ),
        )
    }

    @Test
    fun estimateDoesNotAdvanceWhenPaused() {
        assertEquals(
            40_000L,
            PlaybackState.estimateAudioPositionMs(
                positionSeconds = 40.0,
                durationSeconds = 120.0,
                reportedAtMs = 1_000L,
                nowMs = 9_000L,
                playing = false,
            ),
        )
    }

    @Test
    fun estimateClampsToDurationAndExtrapolationCap() {
        assertEquals(
            120_000L,
            PlaybackState.estimateAudioPositionMs(
                positionSeconds = 119.0,
                durationSeconds = 120.0,
                reportedAtMs = 1_000L,
                nowMs = 60_000L,
                playing = true,
            ),
        )
        assertEquals(
            60_000L,
            PlaybackState.estimateAudioPositionMs(
                positionSeconds = 30.0,
                durationSeconds = 0.0,
                reportedAtMs = 1_000L,
                nowMs = 100_000L,
                playing = true,
            ),
        )
        assertEquals(
            30_400L,
            PlaybackState.estimateAudioPositionMs(
                positionSeconds = 30.0,
                durationSeconds = 0.0,
                reportedAtMs = 1_000L,
                nowMs = 100_000L,
                playing = true,
                maxExtrapolationMs = 400L,
            ),
        )
    }

    @Test
    fun estimateHandlesInvalidValues() {
        assertEquals(
            0L,
            PlaybackState.estimateAudioPositionMs(
                positionSeconds = Double.NaN,
                durationSeconds = -5.0,
                reportedAtMs = 0L,
                nowMs = 100L,
                playing = true,
            ),
        )
    }

    @Test
    fun acceptsOnlyLoopbackStreamUrls() {
        assertTrue(
            PlaybackState.isLocalStreamUrl(
                "http://127.0.0.1:41234/api/stream/dQw4w9WgXcQ/media?itag=140&audio=140",
            ),
        )
        assertTrue(
            PlaybackState.isLocalStreamUrl("http://localhost:8080/api/stream/abc/media?itag=18"),
        )
        assertFalse(PlaybackState.isLocalStreamUrl(""))
        assertFalse(PlaybackState.isLocalStreamUrl("https://127.0.0.1:41234/api/stream/x/media"))
        assertFalse(PlaybackState.isLocalStreamUrl("http://example.com:41234/api/stream/x/media"))
        assertFalse(PlaybackState.isLocalStreamUrl("http://127.0.0.1/api/stream/x/media"))
        assertFalse(PlaybackState.isLocalStreamUrl("http://127.0.0.1:41234/api/stream/x/manifest.mpd"))
        assertFalse(PlaybackState.isLocalStreamUrl("file:///data/local/tmp/media"))
        assertFalse(PlaybackState.isLocalStreamUrl("javascript:alert(1)"))
    }
}
