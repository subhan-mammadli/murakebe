package io.github.subhanmammadli.murakebe

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaMetadata
import android.media.MediaPlayer
import android.media.session.MediaSession
import android.media.session.PlaybackState as SystemPlaybackState
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.util.Log
import android.view.KeyEvent

/**
 * Keeps playback alive while murakebe is in the background or the screen is
 * off. The audio normally comes from the WebView; this service holds a partial
 * wake lock, a foreground media-playback notification and a native MediaSession
 * so the lock screen, notification and headset buttons can play/pause and
 * (lock screen) seek.
 *
 * Video mode: PiP is owned by MainActivity; the service only keeps audio going
 * while the PiP window is alive. Closing the PiP window while playing hands the
 * sound over to a native [MediaPlayer] streaming the local audio-only loopback
 * URL, so audio keeps going after the Activity/WebView is gone.
 * Music mode: no PiP is entered, the screen may turn off, and the media session
 * stays resumable while paused.
 *
 * Swiping the task away from recents stops playback and releases everything.
 */
class PlaybackService : Service() {
    private var wakeLock: PowerManager.WakeLock? = null
    private var session: MediaSession? = null
    private var noisyReceiver: BroadcastReceiver? = null

    private var nativePlayer: MediaPlayer? = null
    private var nativePrepared = false
    private var nativeShouldPlay = true
    private var idleStopRunnable: Runnable? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        instance = this
        ensureChannel()
        ensureSession()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_HANDOFF -> {
                if (PlaybackState.nativeAudio && nativePlayer == null) startNativeAudio()
            }
            ACTION_TOGGLE -> togglePlayback()
            ACTION_PAUSE -> pausePlayback()
            ACTION_PLAY -> playPlayback()
            ACTION_STOP -> {
                stopEverything()
                return START_NOT_STICKY
            }
        }
        if (isActive()) {
            refresh()
        } else {
            stopPlayback()
        }
        return START_NOT_STICKY
    }

    private fun isActive(): Boolean =
        PlaybackState.playing ||
            (PlaybackState.musicMode && PlaybackState.session) ||
            PlaybackState.isNativeActive()

    private fun ensureChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = getSystemService(NotificationManager::class.java) ?: return
        val channel = NotificationChannel(
            CHANNEL_ID,
            getString(R.string.playback_channel_name),
            NotificationManager.IMPORTANCE_LOW,
        ).apply {
            description = getString(R.string.playback_channel_description)
            setShowBadge(false)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        }
        manager.createNotificationChannel(channel)
    }

    private fun ensureSession() {
        if (session != null) return
        val created = MediaSession(this, "murakebe")
        created.setCallback(object : MediaSession.Callback() {
            override fun onPlay() {
                playPlayback()
            }

            override fun onPause() {
                pausePlayback()
            }

            override fun onStop() {
                stopEverything()
            }

            override fun onSeekTo(pos: Long) {
                seekPlayback(pos / 1000.0)
            }

            @Suppress("DEPRECATION")
            override fun onMediaButtonEvent(mediaButtonIntent: Intent): Boolean {
                val key = mediaButtonIntent.getParcelableExtra<KeyEvent>(Intent.EXTRA_KEY_EVENT)
                if (key != null && key.action == KeyEvent.ACTION_DOWN) {
                    when (key.keyCode) {
                        KeyEvent.KEYCODE_MEDIA_PLAY -> {
                            playPlayback()
                            return true
                        }
                        KeyEvent.KEYCODE_MEDIA_PAUSE -> {
                            pausePlayback()
                            return true
                        }
                        KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE,
                        KeyEvent.KEYCODE_HEADSETHOOK,
                        -> {
                            togglePlayback()
                            return true
                        }
                        KeyEvent.KEYCODE_MEDIA_STOP -> {
                            stopEverything()
                            return true
                        }
                    }
                }
                return super.onMediaButtonEvent(mediaButtonIntent)
            }
        })
        session = created
        if (noisyReceiver == null) {
            val receiver = object : BroadcastReceiver() {
                override fun onReceive(context: Context?, intent: Intent?) {
                    if (intent?.action == AudioManager.ACTION_AUDIO_BECOMING_NOISY) {
                        // Headphones unplugged: pause instead of blasting the speaker.
                        pausePlayback()
                    }
                }
            }
            val filter = IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY)
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED)
                } else {
                    registerReceiver(receiver, filter)
                }
                noisyReceiver = receiver
            } catch (error: Exception) {
                Log.w(TAG, "could not register audio receiver", error)
            }
        }
    }

    private fun refresh() {
        cancelIdleStop()
        if (!isActive()) {
            stopPlayback()
            return
        }
        ensureChannel()
        ensureSession()

        val native = PlaybackState.nativeAudio
        val playing = if (native) PlaybackState.nativePlaying else PlaybackState.playing
        val activeForWake =
            if (native) PlaybackState.nativePlaying || PlaybackState.nativePreparing else playing
        val title = PlaybackState.title.ifBlank { getString(R.string.app_name) }
        val subtitle = when {
            native -> PlaybackState.channel.takeIf {
                it.isNotBlank() && PlaybackState.musicMode
            } ?: getString(R.string.playback_audio_only)
            PlaybackState.musicMode -> PlaybackState.channel.ifBlank {
                getString(R.string.playback_audio_only)
            }
            else -> getString(R.string.playback_continues)
        }
        val positionMs = if (native) {
            currentNativePositionMs()
        } else {
            (PlaybackState.positionSeconds.coerceAtLeast(0.0) * 1000).toLong()
        }
        val durationMs = if (native) {
            val playerDuration = if (nativePrepared) {
                try {
                    nativePlayer?.duration?.toLong() ?: 0L
                } catch (_: Exception) {
                    0L
                }
            } else {
                0L
            }
            (playerDuration.takeIf { it > 0L } ?: PlaybackState.nativeDurationMs)
                .coerceAtLeast(0L)
        } else {
            (PlaybackState.durationSeconds.coerceAtLeast(0.0) * 1000).toLong()
        }
        val sessionState = when {
            native && PlaybackState.nativePreparing -> SystemPlaybackState.STATE_BUFFERING
            playing -> SystemPlaybackState.STATE_PLAYING
            else -> SystemPlaybackState.STATE_PAUSED
        }
        val showsPause = if (native) {
            PlaybackState.nativePlaying || (PlaybackState.nativePreparing && nativeShouldPlay)
        } else {
            playing
        }

        val mediaSession = session
        if (mediaSession != null) {
            try {
                mediaSession.isActive = true
                mediaSession.setMetadata(
                    MediaMetadata.Builder()
                        .putString(MediaMetadata.METADATA_KEY_TITLE, title)
                        .putString(MediaMetadata.METADATA_KEY_ARTIST, subtitle)
                        .putLong(MediaMetadata.METADATA_KEY_DURATION, durationMs)
                        .build(),
                )
                mediaSession.setPlaybackState(
                    SystemPlaybackState.Builder()
                        .setActions(
                            SystemPlaybackState.ACTION_PLAY or
                                SystemPlaybackState.ACTION_PAUSE or
                                SystemPlaybackState.ACTION_PLAY_PAUSE or
                                SystemPlaybackState.ACTION_SEEK_TO or
                                SystemPlaybackState.ACTION_STOP,
                        )
                        .setState(
                            sessionState,
                            positionMs,
                            if (playing) 1f else 0f,
                        )
                        .build(),
                )
            } catch (error: Exception) {
                Log.w(TAG, "could not update media session", error)
            }
        }

        val open = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val toggle = PendingIntent.getService(
            this,
            1,
            Intent(this, PlaybackService::class.java).setAction(ACTION_TOGGLE),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val stopIntent = PendingIntent.getService(
            this,
            2,
            Intent(this, PlaybackService::class.java).setAction(ACTION_STOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val notification: Notification = Notification.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_playback)
            .setContentTitle(title)
            .setContentText(subtitle)
            .setContentIntent(open)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setCategory(Notification.CATEGORY_TRANSPORT)
            .addAction(
                Notification.Action.Builder(
                    if (showsPause) android.R.drawable.ic_media_pause
                    else android.R.drawable.ic_media_play,
                    getString(if (showsPause) R.string.playback_pause else R.string.playback_play),
                    toggle,
                ).build(),
            )
            .addAction(
                Notification.Action.Builder(
                    android.R.drawable.ic_menu_close_clear_cancel,
                    getString(R.string.playback_stop),
                    stopIntent,
                ).build(),
            )
            .setStyle(
                Notification.MediaStyle()
                    .setMediaSession(mediaSession?.sessionToken)
                    .setShowActionsInCompactView(0, 1),
            )
            .build()

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(
                    NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK,
                )
            } else {
                startForeground(NOTIFICATION_ID, notification)
            }
        } catch (error: Exception) {
            // Foreground start can be refused from the background; do not leak a wake lock.
            Log.w(TAG, "could not start foreground playback", error)
            stopPlayback()
            return
        }

        if (activeForWake) acquireWakeLock() else releaseWakeLock()
    }

    private fun playerCommand(command: String) {
        MurakebePlugin.deliverMediaCommand(command)
    }

    private fun playerSeek(seconds: Double) {
        MurakebePlugin.deliverMediaCommand("seek", seconds)
    }

    private fun playPlayback() {
        if (PlaybackState.nativeAudio) {
            playNativeAudio()
            return
        }
        playerCommand("play")
    }

    private fun pausePlayback() {
        if (PlaybackState.nativeAudio) {
            pauseNativeAudio()
            return
        }
        playerCommand("pause")
    }

    private fun togglePlayback() {
        if (PlaybackState.nativeAudio) {
            val active = PlaybackState.nativePlaying ||
                (PlaybackState.nativePreparing && nativeShouldPlay)
            if (active) pauseNativeAudio() else playNativeAudio()
            return
        }
        playerCommand(if (PlaybackState.playing) "pause" else "play")
    }

    private fun seekPlayback(seconds: Double) {
        if (PlaybackState.nativeAudio) {
            seekNativeAudio(seconds)
            return
        }
        playerSeek(seconds)
    }

    private fun stopEverything() {
        releaseNativeAudio()
        PlaybackState.clearNativeAudio()
        PlaybackState.clearPlayingSnapshot()
        PlaybackState.playing = false
        PlaybackState.session = false
        playerCommand("pause")
        stopPlayback()
    }

    private fun startNativeAudio() {
        releaseNativeAudio()
        val url = PlaybackState.audioUrl
        if (!PlaybackState.isLocalStreamUrl(url)) {
            Log.w(TAG, "native handoff skipped: no local audio source")
            finishNativePlayback()
            return
        }

        val player = MediaPlayer()
        nativePlayer = player
        nativePrepared = false
        nativeShouldPlay = true
        PlaybackState.nativeAudio = true
        PlaybackState.handoffPending = false
        PlaybackState.nativePreparing = true
        PlaybackState.nativePlaying = false
        PlaybackState.nativeStartedAtMs = SystemClock.elapsedRealtime()
        Log.i(TAG, "native audio preparing at ${PlaybackState.nativePositionMs}ms")

        try {
            player.setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build(),
            )
            player.setOnPreparedListener { prepared ->
                if (nativePlayer !== prepared) return@setOnPreparedListener
                nativePrepared = true
                PlaybackState.nativePreparing = false
                val duration = try {
                    prepared.duration.toLong()
                } catch (_: Exception) {
                    0L
                }
                if (duration > 0L) PlaybackState.nativeDurationMs = duration
                val maxStart = if (duration > 0L) {
                    (duration - 250L).coerceAtLeast(0L)
                } else {
                    PlaybackState.nativePositionMs
                }
                val target = PlaybackState.nativePositionMs.coerceIn(0L, maxStart)
                if (target > 0L) {
                    try {
                        prepared.seekTo(target.coerceAtMost(Int.MAX_VALUE.toLong()).toInt())
                    } catch (_: Exception) {
                        // Starts from the beginning if the origin refuses the seek.
                    }
                }
                if (nativeShouldPlay) {
                    try {
                        prepared.start()
                        PlaybackState.nativePlaying = true
                        Log.i(TAG, "native audio started")
                    } catch (error: Exception) {
                        Log.w(TAG, "native audio could not start", error)
                        PlaybackState.nativePlaying = false
                    }
                } else {
                    PlaybackState.nativePlaying = false
                }
                refresh()
            }
            player.setOnCompletionListener { completed ->
                if (nativePlayer !== completed) return@setOnCompletionListener
                finishNativePlayback()
            }
            player.setOnErrorListener { failed, what, extra ->
                if (nativePlayer !== failed) return@setOnErrorListener true
                Log.w(TAG, "native audio error $what/$extra")
                finishNativePlayback()
                true
            }
            player.setOnSeekCompleteListener { seeked ->
                if (nativePlayer === seeked) {
                    PlaybackState.nativePositionMs = currentNativePositionMs()
                    refresh()
                }
            }
            player.setDataSource(url)
            player.prepareAsync()
        } catch (error: Exception) {
            Log.w(TAG, "could not start native audio", error)
            finishNativePlayback()
        }
    }

    private fun playNativeAudio() {
        val player = nativePlayer
        if (player == null) {
            if (PlaybackState.nativeAudio) {
                PlaybackState.nativePreparing = true
                startNativeAudio()
            }
            return
        }
        nativeShouldPlay = true
        if (nativePrepared) {
            try {
                if (!player.isPlaying) player.start()
                PlaybackState.nativePlaying = true
            } catch (error: Exception) {
                Log.w(TAG, "native audio could not resume", error)
                PlaybackState.nativePlaying = false
            }
        }
        refresh()
    }

    private fun pauseNativeAudio() {
        nativeShouldPlay = false
        val player = nativePlayer
        if (nativePrepared && player != null) {
            try {
                if (player.isPlaying) player.pause()
            } catch (error: Exception) {
                Log.w(TAG, "native audio could not pause", error)
            }
            PlaybackState.nativePositionMs = currentNativePositionMs()
        }
        PlaybackState.nativePlaying = false
        refresh()
    }

    private fun seekNativeAudio(seconds: Double) {
        val safeSeconds = if (seconds.isFinite() && seconds > 0.0) seconds else 0.0
        var targetMs = (safeSeconds * 1000.0).toLong().coerceAtLeast(0L)
        val durationMs = PlaybackState.nativeDurationMs
        if (durationMs > 0L) targetMs = targetMs.coerceAtMost(durationMs)
        PlaybackState.nativePositionMs = targetMs
        val player = nativePlayer
        if (player != null && nativePrepared) {
            try {
                player.seekTo(targetMs.coerceAtMost(Int.MAX_VALUE.toLong()).toInt())
            } catch (error: Exception) {
                Log.w(TAG, "native audio could not seek", error)
            }
        }
        refresh()
    }

    private fun currentNativePositionMs(): Long {
        val player = nativePlayer
        if (player == null || !nativePrepared) {
            return PlaybackState.nativePositionMs.coerceAtLeast(0L)
        }
        return try {
            player.currentPosition.toLong().coerceAtLeast(0L)
        } catch (_: Exception) {
            PlaybackState.nativePositionMs.coerceAtLeast(0L)
        }
    }

    private fun currentNativeDurationMs(): Long {
        val player = nativePlayer
        if (player != null && nativePrepared) {
            try {
                val duration = player.duration.toLong()
                if (duration > 0L) return duration
            } catch (_: Exception) {
                // Fall back to the last known duration.
            }
        }
        return PlaybackState.nativeDurationMs.coerceAtLeast(0L)
    }

    /** True when the native player is playing or about to start playing. */
    private fun nativeIsPlayingIntent(): Boolean =
        PlaybackState.nativePlaying ||
            (PlaybackState.nativePreparing && nativeShouldPlay)

    /** The native stream ended or failed: release it and stop the session. */
    private fun finishNativePlayback() {
        releaseNativeAudio()
        PlaybackState.clearNativeAudio()
        PlaybackState.clearPlayingSnapshot()
        PlaybackState.playing = false
        PlaybackState.session = false
        stopPlayback()
    }

    private fun releaseNativeAudio() {
        val player = nativePlayer
        nativePlayer = null
        nativePrepared = false
        nativeShouldPlay = true
        PlaybackState.nativePreparing = false
        PlaybackState.nativePlaying = false
        if (player != null) {
            try {
                player.setOnPreparedListener(null)
                player.setOnCompletionListener(null)
                player.setOnErrorListener(null)
                player.setOnSeekCompleteListener(null)
            } catch (_: Exception) {
                // Listeners are already cleared.
            }
            try {
                if (player.isPlaying) player.stop()
            } catch (_: Exception) {
                // Not started or already released.
            }
            try {
                player.reset()
            } catch (_: Exception) {
                // Already reset.
            }
            try {
                player.release()
            } catch (_: Exception) {
                // Already released.
            }
        }
    }

    private fun acquireWakeLock() {
        if (wakeLock?.isHeld == true) return
        val power = getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return
        wakeLock = power
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "murakebe:playback")
            .apply {
                setReferenceCounted(false)
                acquire(6 * 60 * 60 * 1000L)
            }
    }

    private fun releaseWakeLock() {
        wakeLock?.let { lock ->
            if (lock.isHeld) lock.release()
        }
        wakeLock = null
    }

    private fun cancelIdleStop() {
        idleStopRunnable?.let { handler.removeCallbacks(it) }
        idleStopRunnable = null
    }

    /**
     * A JS pause while PiP is open may be the WebView dying with the PiP
     * window rather than the user pausing. Wait a beat before tearing down the
     * foreground service so a PiP-close handoff can still take over.
     */
    private fun scheduleIdleStop(delayMs: Long = IDLE_STOP_DELAY_MS) {
        cancelIdleStop()
        val runnable = Runnable {
            idleStopRunnable = null
            val now = SystemClock.elapsedRealtime()
            val active = PlaybackState.playing ||
                (PlaybackState.musicMode && PlaybackState.session) ||
                PlaybackState.isNativeActive()
            if (active) return@Runnable
            if (PlaybackState.pipExitPending &&
                now < PlaybackState.handoffTaskRemovalGraceUntilMs
            ) {
                // The Activity is still resolving the PiP exit (handoff or
                // resume); keep the foreground service alive until it does.
                scheduleIdleStop()
                return@Runnable
            }
            stopPlayback()
        }
        idleStopRunnable = runnable
        handler.postDelayed(runnable, delayMs)
    }

    private fun stopPlayback() {
        cancelIdleStop()
        releaseNativeAudio()
        PlaybackState.clearNativeAudio()
        PlaybackState.clearPlayingSnapshot()
        releaseWakeLock()
        try {
            session?.isActive = false
        } catch (error: Exception) {
            Log.w(TAG, "could not deactivate media session", error)
        }
        try {
            stopForeground(STOP_FOREGROUND_REMOVE)
        } catch (_: Exception) {
            // Not in foreground (or already stopped).
        }
        stopSelf()
        handler.post { MurakebePlugin.releaseServerIfDetached() }
    }

    /**
     * Swiping the app from recents ends playback instead of leaking a session.
     * When a video PiP task is removed while its video is playing, this is the
     * PiP window closing: hand audio over to the native player even if
     * MainActivity has not seen its own PiP-exit callback yet.
     */
    override fun onTaskRemoved(rootIntent: Intent?) {
        val now = SystemClock.elapsedRealtime()
        if (PlaybackState.inPip || PlaybackState.pipExitPending) {
            if (!PlaybackState.musicMode &&
                (PlaybackState.isNativeActive() || PlaybackState.preparePipHandoff(now))
            ) {
                Log.i(TAG, "PiP task removed: handing playback to native audio")
                MurakebePlugin.deliverMediaCommand("pause")
                if (PlaybackState.nativeAudio && nativePlayer == null) {
                    startNativeAudio()
                }
                if (nativePlayer != null) refresh()
                super.onTaskRemoved(rootIntent)
                return
            }
            stopEverything()
            super.onTaskRemoved(rootIntent)
            return
        }
        val grace = PlaybackState.handoffTaskRemovalGraceUntilMs
        val keepForHandoff = now < grace &&
            (PlaybackState.handoffPending || PlaybackState.nativeAudio)
        if (keepForHandoff) {
            super.onTaskRemoved(rootIntent)
            return
        }
        stopEverything()
        super.onTaskRemoved(rootIntent)
    }

    override fun onDestroy() {
        cancelIdleStop()
        releaseNativeAudio()
        PlaybackState.clearNativeAudio()
        releaseWakeLock()
        noisyReceiver?.let { receiver ->
            try {
                unregisterReceiver(receiver)
            } catch (_: Exception) {
                // Already unregistered.
            }
        }
        noisyReceiver = null
        try {
            session?.isActive = false
            session?.release()
        } catch (_: Exception) {
            // Session already released.
        }
        session = null
        if (instance === this) instance = null
        MurakebePlugin.releaseServerIfDetached()
        super.onDestroy()
    }

    companion object {
        private const val TAG = "PlaybackService"
        private const val CHANNEL_ID = "playback"
        private const val NOTIFICATION_ID = 4101
        private const val IDLE_STOP_DELAY_MS = 450L
        private const val TAKEOVER_IDLE_STOP_MS = 3_000L
        private const val ACTION_START = "io.github.subhanmammadli.murakebe.START"
        private const val ACTION_HANDOFF = "io.github.subhanmammadli.murakebe.HANDOFF"
        private const val ACTION_TOGGLE = "io.github.subhanmammadli.murakebe.TOGGLE"
        private const val ACTION_PAUSE = "io.github.subhanmammadli.murakebe.PAUSE"
        private const val ACTION_PLAY = "io.github.subhanmammadli.murakebe.PLAY"
        private const val ACTION_STOP = "io.github.subhanmammadli.murakebe.STOP"

        private val handler = Handler(Looper.getMainLooper())

        @Volatile
        private var instance: PlaybackService? = null

        /**
         * Start, refresh or stop the service from the current [PlaybackState].
         * Always marshalled onto the main thread.
         */
        fun sync(context: Context) {
            val app = context.applicationContext
            handler.post {
                val now = SystemClock.elapsedRealtime()
                val active =
                    PlaybackState.playing ||
                        (PlaybackState.musicMode && PlaybackState.session) ||
                        PlaybackState.isNativeActive()
                val existing = instance
                if (!active) {
                    if (existing != null && PlaybackState.canDeferIdleStop(now)) {
                        existing.scheduleIdleStop()
                    } else {
                        existing?.stopPlayback() ?: app.stopService(
                            Intent(app, PlaybackService::class.java),
                        )
                    }
                    return@post
                }
                existing?.cancelIdleStop()
                if (existing != null) {
                    existing.refresh()
                    return@post
                }
                if (PlaybackState.handoffPending && !PlaybackState.nativeAudio) return@post
                startForegroundService(app, ACTION_START)
            }
        }

        fun stop(context: Context) {
            val app = context.applicationContext
            handler.post {
                val existing = instance
                if (existing != null) {
                    existing.stopPlayback()
                } else {
                    app.stopService(Intent(app, PlaybackService::class.java))
                }
            }
        }

        /**
         * Hands live video playback over to the native audio player when the
         * PiP window is closed. Caller (MainActivity) already verified the
         * playback state; the URL comes from the loopback server only.
         */
        fun handoff(context: Context) {
            val app = context.applicationContext
            if (!PlaybackState.isNativeActive() &&
                !PlaybackState.preparePipHandoff(SystemClock.elapsedRealtime())
            ) {
                Log.w(TAG, "native handoff skipped: playback not eligible")
                return
            }

            val start = Runnable {
                if (!PlaybackState.nativeAudio) return@Runnable
                val existing = instance
                if (existing != null) {
                    if (existing.nativePlayer == null) existing.startNativeAudio()
                    if (existing.nativePlayer != null) existing.refresh()
                    return@Runnable
                }
                val intent = Intent(app, PlaybackService::class.java).setAction(ACTION_HANDOFF)
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        app.startForegroundService(intent)
                    } else {
                        app.startService(intent)
                    }
                } catch (error: Exception) {
                    Log.w(TAG, "could not start native audio handoff", error)
                    PlaybackState.clearNativeAudio()
                    PlaybackState.clearPlayingSnapshot()
                    PlaybackState.playing = false
                    PlaybackState.session = false
                    MurakebePlugin.releaseServerIfDetached()
                }
            }
            // MainActivity calls this on the UI thread while the PiP task is
            // being removed; start immediately instead of racing a posted task
            // against task removal.
            if (Looper.myLooper() == Looper.getMainLooper()) {
                start.run()
            } else {
                handler.post(start)
            }
        }

        /** JS started playing again: release the native player without touching JS state. */
        fun releaseNativeForTakeover() {
            handler.post {
                val existing = instance
                if (existing != null) {
                    existing.releaseNativeAudio()
                    existing.refresh()
                }
            }
        }

        /**
         * Current native position in milliseconds. Call from the main thread
         * while the native player is alive; falls back to the handoff estimate.
         */
        fun nativePositionMs(): Long =
            instance?.currentNativePositionMs() ?: PlaybackState.nativePositionMs.coerceAtLeast(0L)

        /** Current native duration in milliseconds, or the last known duration. */
        fun nativeDurationMs(): Long =
            instance?.currentNativeDurationMs() ?: PlaybackState.nativeDurationMs.coerceAtLeast(0L)

        /** Whether native audio is playing (or preparing to play) right now. */
        fun nativeIsPlaying(): Boolean =
            instance?.nativeIsPlayingIntent() ?: PlaybackState.nativePlaying

        /**
         * Releases the native MediaPlayer immediately (runs on the main thread
         * when called there) without refreshing or stopping the service. Used
         * when the reopened app explicitly takes playback back into the WebView;
         * the service keeps a short idle stop in case the WebView never reports.
         */
        fun releaseNativeImmediately() {
            val release = Runnable {
                val existing = instance ?: return@Runnable
                existing.releaseNativeAudio()
                existing.scheduleIdleStop(TAKEOVER_IDLE_STOP_MS)
            }
            if (Looper.myLooper() == Looper.getMainLooper()) {
                release.run()
            } else {
                handler.post(release)
            }
        }

        private fun startForegroundService(app: Context, action: String) {
            val intent = Intent(app, PlaybackService::class.java).setAction(action)
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    app.startForegroundService(intent)
                } else {
                    app.startService(intent)
                }
            } catch (error: Exception) {
                // Background start restrictions on newer Android versions.
                Log.w(TAG, "could not start playback service", error)
            }
        }
    }
}
