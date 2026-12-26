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
import android.media.AudioManager
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState as SystemPlaybackState
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.util.Log
import android.view.KeyEvent

/**
 * Keeps playback alive while murakebe is in the background or the screen is
 * off. The audio itself comes from the WebView; this service holds a partial
 * wake lock, a foreground media-playback notification and a native
 * MediaSession so the lock screen, notification and headset buttons can
 * play/pause and (lock screen) seek.
 *
 * Video mode: PiP is owned by MainActivity; the service only keeps audio
 * going while the PiP window is alive.
 * Music mode: no PiP is entered, the screen may turn off, and the media
 * session stays resumable while paused.
 *
 * Swiping the task away from recents stops playback and releases everything.
 */
class PlaybackService : Service() {
    private var wakeLock: PowerManager.WakeLock? = null
    private var session: MediaSession? = null
    private var noisyReceiver: BroadcastReceiver? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        instance = this
        ensureChannel()
        ensureSession()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_TOGGLE -> sendCommand(if (PlaybackState.playing) "pause" else "play")
            ACTION_PAUSE -> sendCommand("pause")
            ACTION_PLAY -> sendCommand("play")
            ACTION_STOP -> {
                sendCommand("pause")
                stopPlayback()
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
        PlaybackState.playing || (PlaybackState.musicMode && PlaybackState.session)

    private fun ensureChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = getSystemService(NotificationManager::class.java) ?: return
        val channel = NotificationChannel(
            CHANNEL_ID,
            "Playback",
            NotificationManager.IMPORTANCE_LOW,
        ).apply {
            description = "Background playback"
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
                sendCommand("play")
            }

            override fun onPause() {
                sendCommand("pause")
            }

            override fun onStop() {
                sendCommand("pause")
                handler.post { stopPlayback() }
            }

            override fun onSeekTo(pos: Long) {
                sendSeek(pos / 1000.0)
            }

            @Suppress("DEPRECATION")
            override fun onMediaButtonEvent(mediaButtonIntent: Intent): Boolean {
                val key = mediaButtonIntent.getParcelableExtra<KeyEvent>(Intent.EXTRA_KEY_EVENT)
                if (key != null && key.action == KeyEvent.ACTION_DOWN) {
                    when (key.keyCode) {
                        KeyEvent.KEYCODE_MEDIA_PLAY -> {
                            sendCommand("play")
                            return true
                        }
                        KeyEvent.KEYCODE_MEDIA_PAUSE -> {
                            sendCommand("pause")
                            return true
                        }
                        KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE,
                        KeyEvent.KEYCODE_HEADSETHOOK,
                        -> {
                            sendCommand(if (PlaybackState.playing) "pause" else "play")
                            return true
                        }
                        KeyEvent.KEYCODE_MEDIA_STOP -> {
                            sendCommand("pause")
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
                        sendCommand("pause")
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
        if (!isActive()) {
            stopPlayback()
            return
        }
        ensureChannel()
        ensureSession()

        val playing = PlaybackState.playing
        val title = PlaybackState.title.ifBlank { "murakebe" }
        val subtitle = when {
            PlaybackState.channel.isNotBlank() && PlaybackState.musicMode -> PlaybackState.channel
            PlaybackState.musicMode -> "Ses olarak oynatılıyor"
            else -> "Oynatma sürüyor"
        }
        val positionMs = (PlaybackState.positionSeconds.coerceAtLeast(0.0) * 1000).toLong()
        val durationMs = (PlaybackState.durationSeconds.coerceAtLeast(0.0) * 1000).toLong()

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
                            if (playing) SystemPlaybackState.STATE_PLAYING
                            else SystemPlaybackState.STATE_PAUSED,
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
                    if (playing) android.R.drawable.ic_media_pause
                    else android.R.drawable.ic_media_play,
                    if (playing) "Duraklat" else "Oynat",
                    toggle,
                ).build(),
            )
            .setStyle(
                Notification.MediaStyle()
                    .setMediaSession(mediaSession?.sessionToken)
                    .setShowActionsInCompactView(0),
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

        if (playing) acquireWakeLock() else releaseWakeLock()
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

    private fun sendCommand(command: String) {
        MurakebePlugin.deliverMediaCommand(command)
    }

    private fun sendSeek(seconds: Double) {
        MurakebePlugin.deliverMediaCommand("seek", seconds)
    }

    private fun stopPlayback() {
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
    }

    /** Swiping the app from recents ends playback instead of leaking a session. */
    override fun onTaskRemoved(rootIntent: Intent?) {
        sendCommand("pause")
        PlaybackState.playing = false
        PlaybackState.session = false
        stopPlayback()
        super.onTaskRemoved(rootIntent)
    }

    override fun onDestroy() {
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
        super.onDestroy()
    }

    companion object {
        private const val TAG = "PlaybackService"
        private const val CHANNEL_ID = "playback"
        private const val NOTIFICATION_ID = 4101
        private const val ACTION_START = "io.github.subhanmammadli.murakebe.START"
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
                val active =
                    PlaybackState.playing || (PlaybackState.musicMode && PlaybackState.session)
                val existing = instance
                if (!active) {
                    existing?.stopPlayback()
                    return@post
                }
                if (existing != null) {
                    existing.refresh()
                    return@post
                }
                val intent = Intent(app, PlaybackService::class.java).setAction(ACTION_START)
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
    }
}
