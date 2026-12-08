package com.odyssey.tracker

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.widget.FrameLayout
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity

/**
 * MainActivity: Smart Native Hybrid Shell for Odyssey.
 *
 * RAPID PROTOTYPING & INSTANT PRODUCTION DEPLOYMENTS:
 * This Activity loads your live Vercel deployment URL inside an optimized Android WebView
 * while injecting native bridge interfaces (WallpaperManager, Background Hourly Updates).
 *
 * Benefits:
 * 1. You push code to GitHub -> Vercel deploys in ~30 seconds.
 * 2. Opening the APK immediately serves the newest Vercel code over the air.
 * 3. Zero APK rebuilds needed when iterating on UI, habits, charts, or logic.
 * 4. The native bridge allows the Vercel site to silently update the phone's lockscreen.
 */
class MainActivity : AppCompatActivity() {

    companion object {
        const val EXTRA_OPEN_HOUR_EDIT = "EXTRA_OPEN_HOUR_EDIT"
        const val EXTRA_OPEN_FOCUS = "EXTRA_OPEN_FOCUS"
        private const val PERMISSION_REQUEST_CODE = 8821
    }

    private lateinit var webView: WebView
    private lateinit var chromeOverlay: OdysseyChromeOverlay
    private var pendingOpenHour: Int = -1
    private var pendingOpenFocus: Boolean = false
    private var filePathCallback: android.webkit.ValueCallback<Array<Uri>>? = null



    private val fileChooserLauncher = registerForActivityResult(
        androidx.activity.result.contract.ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (filePathCallback != null) {
            val uris = if (result.resultCode == RESULT_OK && result.data != null) {
                val dataUri = result.data?.data
                val clipData = result.data?.clipData
                when {
                    dataUri != null -> arrayOf(dataUri)
                    clipData != null -> (0 until clipData.itemCount).map { clipData.getItemAt(it).uri }.toTypedArray()
                    else -> null
                }
            } else {
                null
            }
            filePathCallback?.onReceiveValue(uris)
            filePathCallback = null
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // OLED dark system bars matching Odyssey aesthetic
        window.statusBarColor = Color.BLACK
        window.navigationBarColor = Color.BLACK

        // Ensure notification channels are created
        OdysseyCadenceNotificationWorker.ensureNotificationChannel(this)
        OdysseyHabitReminderWorker.ensureChannel(this)
        OdysseyFocusTimerService.ensureChannel(this)
        // A background session survives a killed process; restore its own end
        // time once the app opens instead of starting a fresh countdown.
        OdysseyFocusTimerService.resumeIfRunning(this)

        // Request POST_NOTIFICATIONS permission on Android 13+ (API 33+)
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.TIRAMISU) {
            if (checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS), PERMISSION_REQUEST_CODE)
            }
        }

        // Schedule next cadence notification alarm if enabled or first run
        val prefs = getSharedPreferences("odyssey_prefs", Context.MODE_PRIVATE)
        // BP-1 fallback tier: if counting is on but Accessibility is off, the
        // usage-stats polling service keeps enforcing limits (it stands down by
        // itself once Accessibility is enabled). Counting itself is exact-only.
        if (prefs.getBoolean("reels_counting_enabled", false)) {
            OdysseyFallbackReelService.start(this)
        }
        val notificationsEnabled = prefs.getBoolean("cadence_notifications_enabled", true)
        if (notificationsEnabled) {
            OdysseyCadenceNotificationWorker.scheduleNextCadenceNotification(this)
            OdysseyHabitReminderWorker.armHabitReminders(this)
        }

        // One-time migration (runs once, first launch after the wallpaper
        // removal update): if the user's own lock/home wallpaper was saved as
        // an "alternate", restore it to the system now, then clean up every
        // wallpaper preference key and backup file. Gated on
        // `wallpaper_migration_done` so it never re-applies afterwards.
        restoreUserWallpaperOnce(prefs)

        pendingOpenHour = intent.getIntExtra(EXTRA_OPEN_HOUR_EDIT, -1)
        pendingOpenFocus = intent.getBooleanExtra(EXTRA_OPEN_FOCUS, false)

        val defaultUrl = getString(R.string.default_vercel_url)
        var targetUrl = intent.getStringExtra("TARGET_URL") ?: prefs.getString("live_vercel_url", defaultUrl) ?: defaultUrl

        if (pendingOpenHour in 0..23) {
            val delimiter = if (targetUrl.contains("?")) "&" else "?"
            targetUrl = "$targetUrl${delimiter}openHour=$pendingOpenHour"
        }
        if (pendingOpenFocus) {
            val delimiter = if (targetUrl.contains("?")) "&" else "?"
            targetUrl = "$targetUrl${delimiter}openFocus=1"
        }

        webView = WebView(this).apply {
            setBackgroundColor(Color.BLACK)
            // PERF-21: the page keeps its edge stretch; the chrome now lives in
            // a native overlay above this surface, so it cannot stretch.
            overScrollMode = View.OVER_SCROLL_ALWAYS

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                allowFileAccess = true
                cacheMode = WebSettings.LOAD_DEFAULT
                mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
                useWideViewPort = true
                loadWithOverviewMode = true
                userAgentString = "$userAgentString OdysseyNativeShell/1.0"
            }

            // Injects Odyssey Wallpaper Bridge into window.OdysseyAndroid and window.Android
            val bridge = OdysseyWallpaperBridge(this@MainActivity, this@MainActivity)
            addJavascriptInterface(bridge, "OdysseyAndroid")
            addJavascriptInterface(bridge, "Android")

            setDownloadListener { url, _, _, _, _ ->
                try {
                    val downloadIntent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    startActivity(downloadIntent)
                } catch (e: Exception) {
                    android.util.Log.e("OdysseyNative", "Failed to handle download: ${e.message}")
                }
            }

            webViewClient = object : WebViewClient() {
                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    if (pendingOpenHour in 0..23) {
                        val js = "(function(){ setTimeout(function(){ window.dispatchEvent(new CustomEvent('odyssey:open-hour-edit', { detail: { hour: $pendingOpenHour } })); }, 600); })();"
                        view?.evaluateJavascript(js, null)
                        pendingOpenHour = -1
                    }
                    if (pendingOpenFocus) {
                        val js = "(function(){ setTimeout(function(){ window.dispatchEvent(new CustomEvent('odyssey:open-focus')); }, 600); })();"
                        view?.evaluateJavascript(js, null)
                        pendingOpenFocus = false
                    }
                }

                override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                    val url = request?.url?.toString() ?: return false
                    // APK downloads always open externally in system downloader/browser
                    if (url.endsWith(".apk") || url.contains("/downloads/")) {
                        return try {
                            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                            true
                        } catch (e: Exception) {
                            false
                        }
                    }
                    // Keep internal app navigation within WebView
                    if (url.contains("vercel.app") || url.contains("localhost") || url.startsWith("file://")) {
                        return false
                    }
                    // External links open in device browser
                    return try {
                        startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                        true
                    } catch (e: Exception) {
                        false
                    }
                }
            }

            webChromeClient = object : WebChromeClient() {
                override fun onShowFileChooser(
                    webView: WebView?,
                    filePathCallback: android.webkit.ValueCallback<Array<Uri>>?,
                    fileChooserParams: FileChooserParams?
                ): Boolean {
                    this@MainActivity.filePathCallback?.onReceiveValue(null)
                    this@MainActivity.filePathCallback = filePathCallback

                    val chooserIntent = try {
                        val pickIntent = Intent(Intent.ACTION_PICK, android.provider.MediaStore.Images.Media.EXTERNAL_CONTENT_URI).apply {
                            type = "image/*"
                        }
                        Intent.createChooser(pickIntent, "Select File")
                    } catch (e: Exception) {
                        fileChooserParams?.createIntent() ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                            type = "image/*"
                            addCategory(Intent.CATEGORY_OPENABLE)
                        }
                    }

                    return try {
                        fileChooserLauncher.launch(chooserIntent)
                        true
                    } catch (e: Exception) {
                        try {
                            val fallbackIntent = fileChooserParams?.createIntent() ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                                type = "image/*"
                            }
                            fileChooserLauncher.launch(fallbackIntent)
                            true
                        } catch (e2: Exception) {
                            this@MainActivity.filePathCallback?.onReceiveValue(null)
                            this@MainActivity.filePathCallback = null
                            false
                        }
                    }
                }
            }
        }

        val root = FrameLayout(this)
        root.addView(webView, FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ))
        chromeOverlay = OdysseyChromeOverlay(
            this,
            onRoute = { route ->
                webView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('odyssey:navigate', { detail: { route: '$route' } }));",
                    null
                )
            },
            onProfile = {
                webView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('odyssey:open-profile'));",
                    null
                )
            }
        )
        root.addView(chromeOverlay, FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ))
        setContentView(root)

        // Navigate WebView history on back press
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack()
                } else {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                }
            }
        })

        webView.loadUrl(targetUrl)
    }

    /** Called from the JS bridge on its own thread; the overlay hops to UI. */
    fun updateChrome(json: String) {
        runOnUiThread {
            if (!::chromeOverlay.isInitialized) return@runOnUiThread
            chromeOverlay.update(json)
            // Only confirm when the native bars are actually visible. On a cold
            // start the first update can be for "/", where the shell has no
            // chrome; confirming there would hide the web bars too early.
            val visible = try {
                org.json.JSONObject(json).optBoolean("visible", false)
            } catch (_: Exception) {
                false
            }
            if (visible) {
                webView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('odyssey:chrome-ready'));",
                    null
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleOpenHourIntent(intent)
        if (intent.getBooleanExtra(EXTRA_OPEN_FOCUS, false)) {
            webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('odyssey:open-focus'));",
                null
            )
        }
    }

    private fun handleOpenHourIntent(intent: Intent) {
        val hour = intent.getIntExtra(EXTRA_OPEN_HOUR_EDIT, -1)
        if (hour in 0..23) {
            val js = "window.dispatchEvent(new CustomEvent('odyssey:open-hour-edit', { detail: { hour: $hour } }));"
            webView.evaluateJavascript(js, null)
        }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == PERMISSION_REQUEST_CODE) {
            if (grantResults.isNotEmpty() && grantResults[0] == android.content.pm.PackageManager.PERMISSION_GRANTED) {
                OdysseyCadenceNotificationWorker.scheduleNextCadenceNotification(this)
                OdysseyHabitReminderWorker.armHabitReminders(this)
            }
        }
    }

    override fun onResume() {
        super.onResume()
        // Payment-hide: bring the exact tier back now that the user is here,
        // and let the watcher verify the bind (recovery path if it fails).
        if (getSharedPreferences("odyssey_prefs", MODE_PRIVATE).getBoolean("payment_hidden", false)) {
            EnforcementStore.setServiceComponentEnabled(this, true)
            OdysseyFallbackReelService.start(this)
        }
        webView.onResume()
        // Resume the WebView's shared timers too — onPause() below suspends
        // them, and onResume() alone does not restart them.
        webView.resumeTimers()
    }

    override fun onPause() {
        // Pause the WebView's shared timers (JS timers across ALL WebViews in
        // this process). webView.onPause() only pauses the layout/parsing for
        // THIS WebView, so a running setInterval inside the page kept waking
        // the CPU while the app sat in the background.
        webView.pauseTimers()
        webView.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        webView.destroy()
        super.onDestroy()
    }

    /**
     * One-time migration for the wallpaper-removal update: put the user's own
     * lock/home wallpaper back if Odyssey had saved one as an "alternate",
     * then wipe every wallpaper preference key and backup file.
     *
     * Gated on `wallpaper_migration_done` so it runs exactly once — a user who
     * later changes their wallpaper in the system picker must never have
     * Odyssey's stale copy re-applied over it.
     */
    private fun restoreUserWallpaperOnce(prefs: android.content.SharedPreferences) {
        if (prefs.getBoolean("wallpaper_migration_done", false)) return

        var restored = false
        try {
            val wallpaperManager = android.app.WallpaperManager.getInstance(this)

            for (target in arrayOf("lock", "home")) {
                try {
                    // Same lookup order the old bridge used: the per-target
                    // disk file first, then the base64 preference key.
                    val file = java.io.File(filesDir, "custom_restoration_wallpaper_${target}.png")
                    val bitmap = if (file.exists()) {
                        android.graphics.BitmapFactory.decodeFile(file.absolutePath)
                    } else {
                        val key = if (target == "home") "alternate_home_wallpaper" else "alternate_lock_wallpaper"
                        val base64 = prefs.getString(key, "") ?: ""
                        if (base64.isNotBlank()) {
                            val clean = if (base64.contains(",")) base64.substringAfter(",") else base64
                            val bytes = android.util.Base64.decode(clean.trim(), android.util.Base64.DEFAULT)
                            android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
                        } else null
                    }

                    if (bitmap != null) {
                        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.N) {
                            val flag = if (target == "home") android.app.WallpaperManager.FLAG_SYSTEM
                            else android.app.WallpaperManager.FLAG_LOCK
                            wallpaperManager.setBitmap(bitmap, null, true, flag)
                        } else {
                            wallpaperManager.setBitmap(bitmap)
                        }
                        restored = true
                    }
                } catch (e: Exception) {
                    android.util.Log.w("OdysseyNative", "Wallpaper restore ($target) failed: ${e.message}")
                }
            }

            // If neither alternate existed, fall back to the pre-Odyssey
            // backup bitmap the wallpaper engine saved on first apply.
            if (!restored) {
                val backupFile = java.io.File(filesDir, "previous_user_wallpaper.png")
                if (backupFile.exists()) {
                    val backupBitmap = android.graphics.BitmapFactory.decodeFile(backupFile.absolutePath)
                    if (backupBitmap != null) {
                        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.N) {
                            try { wallpaperManager.setBitmap(backupBitmap, null, true, android.app.WallpaperManager.FLAG_LOCK) } catch (_: Exception) {}
                            try { wallpaperManager.setBitmap(backupBitmap, null, true, android.app.WallpaperManager.FLAG_SYSTEM) } catch (_: Exception) {}
                        } else {
                            wallpaperManager.setBitmap(backupBitmap)
                        }
                        backupFile.delete()
                        restored = true
                    }
                }
            }

            // Clean up every wallpaper preference key and backup file, whether
            // or not anything was restored — the feature is gone either way.
            prefs.edit().remove("wallpaper_enabled")
                .remove("hourly_auto_update_enabled")
                .remove("alternate_lock_wallpaper")
                .remove("alternate_home_wallpaper")
                .apply()
            for (target in arrayOf("lock", "home")) {
                java.io.File(filesDir, "custom_restoration_wallpaper_${target}.png").delete()
            }

            android.util.Log.d("OdysseyNative", "Wallpaper migration done (restored=$restored)")
        } catch (e: Exception) {
            android.util.Log.e("OdysseyNative", "Wallpaper migration failed: ${e.message}", e)
        } finally {
            // Mark done even on failure: a broken restore must not retry on
            // every launch, and the keys/files are already deleted.
            prefs.edit().putBoolean("wallpaper_migration_done", true).apply()
        }
    }
}

