package io.github.subhanmammadli.murakebe

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

class PlaybackStateTest {
    @Before
    fun resetPlaybackState() {
        PlaybackState.playing = false
        PlaybackState.musicMode = false
        PlaybackState.session = false
        PlaybackState.title = ""
        PlaybackState.channel = ""
        PlaybackState.videoId = ""
        PlaybackState.audioId = ""
        PlaybackState.audioUrl = ""
        PlaybackState.positionSeconds = 0.0
        PlaybackState.durationSeconds = 0.0
        PlaybackState.reportedAtMs = 0L
        PlaybackState.inPip = false
        PlaybackState.pipExitPending = false
        PlaybackState.lastPlayingSnapshot = null
        PlaybackState.clearNativeAudio()
        PlaybackState.nativeStartedAtMs = 0L
        PlaybackState.nativePositionMs = 0L
        PlaybackState.nativeDurationMs = 0L
    }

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

    @Test
    fun prepareHandoffUsesLivePlayingReport() {
        PlaybackState.playing = true
        PlaybackState.videoId = "dQw4w9WgXcQ"
        PlaybackState.audioId = "140"
        PlaybackState.title = "Test video"
        PlaybackState.channel = "Test channel"
        PlaybackState.audioUrl = "http://127.0.0.1:41234/api/stream/dQw4w9WgXcQ/media?itag=140"
        PlaybackState.positionSeconds = 10.0
        PlaybackState.durationSeconds = 100.0
        PlaybackState.reportedAtMs = 1_000L

        assertTrue(PlaybackState.preparePipHandoff(nowMs = 3_000L))
        assertTrue(PlaybackState.nativeAudio)
        assertTrue(PlaybackState.handoffPending)
        assertTrue(PlaybackState.isNativeActive())
        assertFalse(PlaybackState.pipExitPending)
        assertEquals("dQw4w9WgXcQ", PlaybackState.videoId)
        assertEquals("140", PlaybackState.audioId)
        assertEquals(12_000L, PlaybackState.nativePositionMs)
        assertEquals(100_000L, PlaybackState.nativeDurationMs)
        assertEquals(8_000L, PlaybackState.handoffTaskRemovalGraceUntilMs)
    }

    @Test
    fun prepareHandoffFallsBackToRecentSnapshotWhenPauseRacesClose() {
        PlaybackState.playing = true
        PlaybackState.videoId = "dQw4w9WgXcQ"
        PlaybackState.audioId = "140"
        PlaybackState.title = "Snapshot video"
        PlaybackState.channel = "Snapshot channel"
        PlaybackState.audioUrl = "http://127.0.0.1:41234/api/stream/dQw4w9WgXcQ/media?itag=140"
        PlaybackState.positionSeconds = 30.0
        PlaybackState.durationSeconds = 120.0
        PlaybackState.reportedAtMs = 1_000L
        PlaybackState.recordPlayingSnapshot(nowMs = 1_100L)

        // The WebView pause lands first and clears the live playing report.
        PlaybackState.playing = false
        PlaybackState.videoId = ""
        PlaybackState.audioId = ""
        PlaybackState.title = ""
        PlaybackState.audioUrl = ""

        assertTrue(PlaybackState.preparePipHandoff(nowMs = 1_300L))
        assertTrue(PlaybackState.nativeAudio)
        assertEquals(30_300L, PlaybackState.nativePositionMs)
        assertEquals("dQw4w9WgXcQ", PlaybackState.videoId)
        assertEquals("140", PlaybackState.audioId)
        assertEquals("Snapshot video", PlaybackState.title)
        assertEquals("Snapshot channel", PlaybackState.channel)
        assertEquals(120.0, PlaybackState.durationSeconds, 0.0)
    }

    @Test
    fun prepareHandoffRejectsStaleSnapshotMusicModeAndForeignUrl() {
        PlaybackState.playing = true
        PlaybackState.audioUrl = "http://127.0.0.1:41234/api/stream/dQw4w9WgXcQ/media?itag=140"
        PlaybackState.recordPlayingSnapshot(nowMs = 1_000L)
        PlaybackState.playing = false

        // Too old: the user paused PiP for a while before closing it.
        assertFalse(PlaybackState.preparePipHandoff(nowMs = 5_000L))
        assertFalse(PlaybackState.nativeAudio)

        PlaybackState.musicMode = true
        assertFalse(PlaybackState.preparePipHandoff(nowMs = 1_200L))
        assertFalse(PlaybackState.nativeAudio)

        PlaybackState.musicMode = false
        PlaybackState.playing = true
        PlaybackState.audioUrl = "https://example.com/audio.m4a"
        assertFalse(PlaybackState.preparePipHandoff(nowMs = 1_200L))
        assertFalse(PlaybackState.nativeAudio)
    }

    @Test
    fun defersIdleStopOnlyForRecentPiPPlaybackOrActiveExitWindow() {
        PlaybackState.inPip = true
        PlaybackState.playing = true
        PlaybackState.audioUrl = "http://127.0.0.1:41234/api/stream/dQw4w9WgXcQ/media?itag=140"
        PlaybackState.recordPlayingSnapshot(nowMs = 1_000L)
        PlaybackState.playing = false

        assertTrue(PlaybackState.canDeferIdleStop(nowMs = 1_300L))
        assertFalse(PlaybackState.canDeferIdleStop(nowMs = 1_500L))

        PlaybackState.inPip = false
        PlaybackState.pipExitPending = true
        PlaybackState.handoffTaskRemovalGraceUntilMs = 6_000L
        assertTrue(PlaybackState.canDeferIdleStop(nowMs = 1_300L))
        assertFalse(PlaybackState.canDeferIdleStop(nowMs = 6_000L))

        PlaybackState.pipExitPending = false
        PlaybackState.inPip = true
        PlaybackState.playing = true
        PlaybackState.recordPlayingSnapshot(nowMs = 1_000L)
        PlaybackState.playing = false
        PlaybackState.musicMode = true
        assertFalse(PlaybackState.canDeferIdleStop(nowMs = 1_100L))
    }
}
