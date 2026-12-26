package io.github.subhanmammadli.murakebe

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.text.TextUtils
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.webkit.DownloadListener
import android.webkit.SslErrorHandler
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat

/**
 * Small in-app browser overlay so links stay inside murakebe instead of
 * jumping to Firefox/Chrome. It opens http(s) pages only, blocks file/content
 * and intent schemes, forwards mailto/tel/sms/geo to their apps, and cancels
 * SSL errors. The web layer passes the current NISBET palette and labels so
 * the overlay matches the app language and theme.
 */
class InAppBrowserActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private lateinit var titleView: TextView
    private lateinit var progress: ProgressBar
    private lateinit var errorView: LinearLayout
    private lateinit var errorTitleView: TextView
    private lateinit var errorBodyView: TextView
    private lateinit var retryButton: Button

    private var bgColor = 0
    private var surfaceColor = 0
    private var textPrimary = 0
    private var textSecondary = 0
    private var hairlineColor = 0
    private var onSurfaceText = 0

    private lateinit var labelBack: String
    private lateinit var labelClose: String
    private lateinit var labelRetry: String
    private lateinit var labelErrorTitle: String
    private lateinit var labelErrorBody: String
    private var dark = true
    private var currentUrl = ""

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        bgColor = parseColor(intent.getStringExtra(EXTRA_BACKGROUND), FALLBACK_BACKGROUND)
        surfaceColor = parseColor(intent.getStringExtra(EXTRA_SURFACE), FALLBACK_SURFACE)
        textPrimary = parseColor(intent.getStringExtra(EXTRA_TEXT), FALLBACK_TEXT)
        textSecondary = parseColor(intent.getStringExtra(EXTRA_MUTED), FALLBACK_MUTED)
        hairlineColor = parseColor(intent.getStringExtra(EXTRA_LINE), FALLBACK_LINE)
        onSurfaceText = parseColor(intent.getStringExtra(EXTRA_SURFACE_TEXT), FALLBACK_SURFACE_TEXT)
        dark = intent.getBooleanExtra(EXTRA_DARK, true)

        labelBack = intent.getStringExtra(EXTRA_LABEL_BACK) ?: getString(R.string.browser_back)
        labelClose = intent.getStringExtra(EXTRA_LABEL_CLOSE) ?: getString(R.string.browser_close)
        labelRetry = intent.getStringExtra(EXTRA_LABEL_RETRY) ?: getString(R.string.browser_retry)
        labelErrorTitle = intent.getStringExtra(EXTRA_LABEL_ERROR_TITLE)
            ?: getString(R.string.browser_error_title)
        labelErrorBody = intent.getStringExtra(EXTRA_LABEL_ERROR_BODY)
            ?: getString(R.string.browser_error_body)

        val initialUrl = intent.getStringExtra(EXTRA_URL)?.trim().orEmpty()
        if (!isWebUrl(initialUrl)) {
            finish()
            return
        }

        configureWindow()
        setContentView(buildLayout())
        configureWebView()
        loadPage(initialUrl)
    }

    private fun configureWindow() {
        window.statusBarColor = surfaceColor
        window.navigationBarColor = bgColor
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val controller = WindowCompat.getInsetsController(window, window.decorView)
        controller.isAppearanceLightStatusBars = !dark
        controller.isAppearanceLightNavigationBars = !dark
    }

    private fun buildLayout(): View {
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(bgColor)
        }

        val topBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(surfaceColor)
            minimumHeight = dp(56)
            setPadding(dp(4), 0, dp(4), 0)
        }

        val back = actionLabel("‹", labelBack, 28f, textPrimary).apply {
            setOnClickListener { goBack() }
        }
        titleView = TextView(this).apply {
            textSize = 15f
            setTextColor(textPrimary)
            typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
            setPadding(dp(4), 0, dp(4), 0)
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        }
        val close = actionLabel("✕", labelClose, 18f, textSecondary).apply {
            setOnClickListener { finish() }
        }
        topBar.addView(back)
        topBar.addView(titleView)
        topBar.addView(close)

        val divider = View(this).apply {
            setBackgroundColor(hairlineColor)
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                dp(1).coerceAtLeast(1),
            )
        }

        progress = ProgressBar(
            this,
            null,
            android.R.attr.progressBarStyleHorizontal,
        ).apply {
            max = 100
            progressTintList = ColorStateList.valueOf(textSecondary)
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                dp(2).coerceAtLeast(1),
            )
            visibility = View.GONE
        }

        val content = FrameLayout(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                0,
                1f,
            )
            setBackgroundColor(bgColor)
        }

        webView = WebView(this).apply {
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT,
            )
            setBackgroundColor(bgColor)
        }

        errorView = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(dp(28), dp(28), dp(28), dp(28))
            setBackgroundColor(bgColor)
            visibility = View.GONE
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT,
            )
        }
        errorTitleView = TextView(this).apply {
            text = labelErrorTitle
            textSize = 19f
            setTextColor(textPrimary)
            typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
            gravity = Gravity.CENTER
        }
        errorBodyView = TextView(this).apply {
            text = labelErrorBody
            textSize = 13.5f
            setTextColor(textSecondary)
            gravity = Gravity.CENTER
            setLineSpacing(0f, 1.35f)
            setPadding(0, dp(8), 0, dp(20))
        }
        retryButton = Button(this).apply {
            text = labelRetry
            isAllCaps = false
            textSize = 14f
            setTextColor(onSurfaceText)
            backgroundTintList = ColorStateList.valueOf(surfaceColor)
            minHeight = dp(48)
            minimumHeight = dp(48)
            setPadding(dp(22), 0, dp(22), 0)
            setOnClickListener {
                if (currentUrl.isNotEmpty()) {
                    errorView.visibility = View.GONE
                    webView.visibility = View.VISIBLE
                    loadPage(currentUrl)
                }
            }
        }
        errorView.addView(errorTitleView)
        errorView.addView(errorBodyView)
        errorView.addView(retryButton)

        content.addView(webView)
        content.addView(errorView)
        root.addView(topBar)
        root.addView(divider)
        root.addView(progress)
        root.addView(content)

        ViewCompat.setOnApplyWindowInsetsListener(root) { _, insets ->
            val safe = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout(),
            )
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            root.setPadding(safe.left, 0, safe.right, maxOf(safe.bottom, ime.bottom))
            topBar.setPadding(dp(4), safe.top, dp(4), 0)
            insets
        }
        return root
    }

    private fun actionLabel(glyph: String, description: String, size: Float, color: Int) =
        TextView(this).apply {
            text = glyph
            contentDescription = description
            textSize = size
            gravity = Gravity.CENTER
            setTextColor(color)
            layoutParams = LinearLayout.LayoutParams(dp(48), dp(48))
            isClickable = true
            isFocusable = true
        }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView() {
        val settings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.allowFileAccess = false
        settings.allowContentAccess = false
        settings.javaScriptCanOpenWindowsAutomatically = true
        settings.setSupportMultipleWindows(false)
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        settings.builtInZoomControls = true
        settings.displayZoomControls = false
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            settings.safeBrowsingEnabled = true
        }
        webView.overScrollMode = View.OVER_SCROLL_IF_CONTENT_SCROLLS

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?,
            ): Boolean {
                val url = request?.url?.toString() ?: return false
                return handleNavigation(url)
            }

            @Deprecated("Deprecated in Java")
            override fun shouldOverrideUrlLoading(view: WebView?, url: String?): Boolean {
                if (url == null) return false
                return handleNavigation(url)
            }

            override fun onPageStarted(view: WebView?, url: String?, favicon: android.graphics.Bitmap?) {
                super.onPageStarted(view, url, favicon)
                if (url != null) currentUrl = url
                errorView.visibility = View.GONE
                webView.visibility = View.VISIBLE
                progress.visibility = View.VISIBLE
                progress.progress = 0
                titleView.text = hostOf(currentUrl)
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                if (url != null) currentUrl = url
                progress.visibility = View.GONE
                val pageTitle = view?.title?.trim().orEmpty()
                titleView.text = pageTitle.ifEmpty { hostOf(currentUrl) }
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?,
            ) {
                super.onReceivedError(view, request, error)
                if (request?.isForMainFrame == true) {
                    progress.visibility = View.GONE
                    errorView.visibility = View.VISIBLE
                    webView.visibility = View.INVISIBLE
                }
            }

            override fun onReceivedSslError(
                view: WebView?,
                handler: SslErrorHandler?,
                error: android.net.http.SslError?,
            ) {
                handler?.cancel()
                progress.visibility = View.GONE
                errorView.visibility = View.VISIBLE
                webView.visibility = View.INVISIBLE
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                super.onProgressChanged(view, newProgress)
                progress.progress = newProgress
                progress.visibility = if (newProgress in 1..99) {
                    View.VISIBLE
                } else {
                    View.GONE
                }
            }

            override fun onReceivedTitle(view: WebView?, title: String?) {
                super.onReceivedTitle(view, title)
                val clean = title?.trim().orEmpty()
                if (clean.isNotEmpty()) titleView.text = clean
            }
        }

        webView.setDownloadListener(
            DownloadListener { url, _, _, _, _ ->
                if (url.startsWith("http://") || url.startsWith("https://")) openExternal(url)
            },
        )

        onBackPressedDispatcher.addCallback(
            this,
            object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    goBack()
                }
            },
        )
    }

    private fun handleNavigation(url: String): Boolean {
        val uri = try {
            Uri.parse(url)
        } catch (_: Exception) {
            return true
        }
        val scheme = uri.scheme?.lowercase()
        if (scheme == "http" || scheme == "https") return false
        if (scheme == "mailto" || scheme == "tel" || scheme == "sms" || scheme == "geo") {
            openExternal(url)
        }
        // file:, content:, intent:, javascript: and unknown schemes never load here.
        return true
    }

    private fun openExternal(url: String) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
        } catch (_: ActivityNotFoundException) {
            // No handler for this scheme; stay in the browser.
        } catch (_: Exception) {
            // Malformed or refused intent; ignore.
        }
    }

    private fun loadPage(url: String) {
        currentUrl = url
        titleView.text = hostOf(url)
        if (::webView.isInitialized) webView.loadUrl(url)
    }

    private fun goBack() {
        if (::webView.isInitialized && webView.canGoBack()) {
            webView.goBack()
            return
        }
        finish()
    }

    override fun onPause() {
        if (::webView.isInitialized) {
            webView.onPause()
            webView.evaluateJavascript(
                "document.querySelectorAll('video,audio').forEach(function(el){el.pause();});",
                null,
            )
        }
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        if (::webView.isInitialized) webView.onResume()
    }

    override fun onDestroy() {
        if (::webView.isInitialized) {
            try {
                (webView.parent as? ViewGroup)?.removeView(webView)
                webView.stopLoading()
                webView.loadUrl("about:blank")
                webView.removeAllViews()
                webView.destroy()
            } catch (_: Exception) {
                // WebView already torn down.
            }
        }
        super.onDestroy()
    }

    private fun isWebUrl(raw: String): Boolean {
        if (raw.isEmpty()) return false
        return try {
            val uri = Uri.parse(raw)
            val scheme = uri.scheme?.lowercase()
            (scheme == "http" || scheme == "https") && !uri.host.isNullOrBlank()
        } catch (_: Exception) {
            false
        }
    }

    private fun hostOf(raw: String): String {
        return try {
            val uri = Uri.parse(raw)
            val host = uri.host.orEmpty().removePrefix("www.")
            if (host.isNotEmpty()) host else raw
        } catch (_: Exception) {
            raw
        }
    }

    private fun parseColor(raw: String?, fallback: Int): Int {
        if (raw.isNullOrBlank()) return fallback
        return try {
            Color.parseColor(raw.trim())
        } catch (_: Exception) {
            fallback
        }
    }

    private fun dp(value: Int): Int =
        (value * resources.displayMetrics.density + 0.5f).toInt()

    companion object {
        const val EXTRA_URL = "url"
        const val EXTRA_BACKGROUND = "background"
        const val EXTRA_SURFACE = "surface"
        const val EXTRA_TEXT = "text"
        const val EXTRA_MUTED = "muted"
        const val EXTRA_LINE = "line"
        const val EXTRA_SURFACE_TEXT = "surfaceText"
        const val EXTRA_DARK = "dark"
        const val EXTRA_LABEL_BACK = "labelBack"
        const val EXTRA_LABEL_CLOSE = "labelClose"
        const val EXTRA_LABEL_RETRY = "labelRetry"
        const val EXTRA_LABEL_ERROR_TITLE = "labelErrorTitle"
        const val EXTRA_LABEL_ERROR_BODY = "labelErrorBody"

        private val FALLBACK_BACKGROUND = Color.parseColor("#090E17")
        private val FALLBACK_SURFACE = Color.parseColor("#101A2A")
        private val FALLBACK_TEXT = Color.parseColor("#EFEBDB")
        private val FALLBACK_MUTED = Color.parseColor("#9AA6B8")
        private val FALLBACK_LINE = Color.parseColor("#C5A862")
        private val FALLBACK_SURFACE_TEXT = Color.parseColor("#090E17")
    }
}
