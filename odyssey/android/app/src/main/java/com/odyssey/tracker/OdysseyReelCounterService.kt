package com.odyssey.tracker

import android.accessibilityservice.AccessibilityService
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.SharedPreferences
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Rect
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.Gravity
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.TextView
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

/**
 * BP-1: opt-in short-form reel scroll counter.
 *
 * Watches a fixed set of short-video packages and counts ONLY short-form video
 * swipes (YouTube Shorts, Instagram Reels, TikTok, Facebook Reels, Snapchat
 * Spotlight) — never long-form videos, general app feeds, or ads.
 *
 * Uses structural container view IDs / pager class names only; never reads
 * node text, captions, titles, or screenshots (ADR 0013).
 *
 * Screen state is latched with hysteresis: a confirmed short-form player stays
 * latched through transient unreadable trees and needs repeated negative probes
 * before it clears, so the bubble does not flicker while a video plays.
 *
 * Counting: one increment per short per continuous session. Where scroll events
 * carry the visible page index (`toIndex`), a page already counted is never
 * counted again. Where they do not (YouTube reports -1), counting happens at
 * settle: a structural fingerprint of the settled page (view IDs, classes and
 * geometry — never text) must differ from every short counted this session.
 * A too-short swipe settles back onto the same page, so its fingerprint is
 * already counted and nothing increments.
 *
 * P8F-8: keeps the live-count bubble visible full-time while in a short-form
 * player, and hides it immediately when switching to long-form or another app.
 */
/** True while the Accessibility service is bound (exact tier live). */
@Volatile
var odysseyAccessibilityBound = false

class OdysseyReelCounterService : AccessibilityService() {

    private companion object {
        private const val TAG = "OdysseyReelCounter"
        private const val PREFS = "odyssey_prefs"
        private const val KEY_ENABLED = "reels_counting_enabled"
        private const val KEY_TODAY_COUNT = "reels_today_count"
        private const val KEY_TODAY_DATE = "reels_today_date"
        private const val KEY_BY_APP = "reels_today_by_app"
        private const val KEY_BY_HOUR = "reels_today_by_hour"
        private const val KEY_BUBBLE_ENABLED = "reels_bubble_enabled"
        private const val KEY_HIDE_FROM_PAYMENTS = "reels_hide_from_payments"
        private const val KEY_COUNTED_FPS = "reels_counted_fps"
        private const val KEY_HEARTBEAT = "a11y_heartbeat_at"

        /** Scroll events closer than this belong to one swipe; a longer gap starts a new one. */
        private const val BURST_GAP_MS = 650L

        /** Hard floor between two counts, even across separate swipes. */
        private const val MIN_COUNT_GAP_MS = 600L

        /** Trust a confirmed short-form screen this long when the tree goes unreadable. */
        private const val CONFIRM_TTL_MS = 4000L

        /** Minimum interval between full accessibility-tree probes. */
        private const val PROBE_THROTTLE_MS = 900L

        /** Node budget for one probe walk; short-form containers sit near the root. */
        private const val PROBE_NODE_LIMIT = 2500

        /** Consecutive negative probes needed before a latched screen is released. */
        private const val NEGATIVE_STREAK_LIMIT = 3

        /** A latched screen is never released sooner than this after confirmation. */
        private const val NEGATIVE_CLEAR_AFTER_MS = 1500L

        /** Cap on remembered counted pages per session. */
        private const val MAX_COUNTED_PAGES = 1000

        /** Quiet time after the last scroll event before a page is fingerprinted. */
        private const val SETTLE_QUIET_MS = 500L

        /** Reels cooldown after the daily limit, before borrowed reels resume. */
        private const val REELS_COOLDOWN_MS = 5 * 60 * 1000L

        /** Cap on remembered page fingerprints per session. */
        private const val MAX_COUNTED_FINGERPRINTS = 500

        /** Node budget for one page fingerprint. */
        private const val FINGERPRINT_NODE_LIMIT = 3000

        private const val PKG_TIKTOK_1 = "com.zhiliaoapp.musically"
        private const val PKG_TIKTOK_2 = "com.ss.android.ugc.trill"
        private const val PKG_YOUTUBE = "com.google.android.youtube"
        private const val PKG_INSTAGRAM = "com.instagram.android"
        private const val PKG_SNAPCHAT = "com.snapchat.android"
        private const val PKG_FACEBOOK = "com.facebook.katana"

        private val TRACKED_PACKAGES = setOf(
            PKG_TIKTOK_1,
            PKG_TIKTOK_2,
            PKG_YOUTUBE,
            PKG_INSTAGRAM,
            PKG_SNAPCHAT,
            PKG_FACEBOOK,
        )

        /**
         * Payment/banking packages for the opt-in hide toggle (public package
         * names). The segment check also catches regional pay apps whose
         * package contains a `pay` segment (PhonePe, Paytm, ...). Only ever
         * consulted when the user opts in, so a rare false positive merely
         * disables counting until the user re-enables the service.
         */
        private val PAYMENT_PACKAGES = setOf(
            "com.google.android.apps.wallet",
            "com.google.android.apps.googlepay",
            "com.phonepe.app",
            "net.one97.paytm",
            "com.samsung.android.spay",
        )

        private fun isPaymentPackage(pkg: String): Boolean {
            if (pkg in PAYMENT_PACKAGES) return true
            return pkg.split('.').any { it.contains("pay", ignoreCase = true) }
        }

        /**
         * Substrings of the view-ID segment that only exist inside a short-form
         * player. Whole segments, never generic words: YouTube's home feed can
         * carry a Shorts *shelf* (`reel_shelf`), which must not match.
         */
        private val YOUTUBE_SHORTS_MARKERS = arrayOf(
            "reel_recycler",
            "reel_watch",
            "reel_player",
            "reel_pager",
            "shorts_player",
            "shorts_feed",
            "shorts_pager",
            "shorts_while",
        )
        private val INSTAGRAM_REELS_MARKERS = arrayOf(
            "clips_viewer",
            "clips_video",
            "clips_media",
            "clips_caption",
            "clips_root",
            "reel_viewer",
        )
        private val TIKTOK_FEED_MARKERS = arrayOf(
            "feed_pager",
            "feed_recycler",
            "main_feed",
            "reel_container",
        )
        private val FACEBOOK_REELS_MARKERS = arrayOf(
            "reel_viewer",
            "reels_viewer",
            "reels_pager",
            "clips_viewer",
            "video_home_pager",
        )
        private val SNAPCHAT_SPOTLIGHT_MARKERS = arrayOf(
            "spotlight",
        )

        /** Full resource names searched first; the platform search is exhaustive. */
        private val EXACT_POSITIVE_IDS: Map<String, Array<String>> = mapOf(
            PKG_YOUTUBE to arrayOf(
                "com.google.android.youtube:id/reel_recycler",
                "com.google.android.youtube:id/reel_watch_player",
                "com.google.android.youtube:id/reel_player_page_container",
                "com.google.android.youtube:id/reel_player_page_content",
                "com.google.android.youtube:id/reel_watch_fragment_root",
                "com.google.android.youtube:id/reel_watch_pager_view_pager",
            ),
            PKG_INSTAGRAM to arrayOf(
                "com.instagram.android:id/clips_viewer_view_pager",
                "com.instagram.android:id/clips_video_container",
                "com.instagram.android:id/clips_viewer_root",
                "com.instagram.android:id/clips_media_component",
            ),
        )

        /**
         * Whole-player roots whose subtree includes the title/channel/like
         * overlay alongside the page content. Fingerprinting only the page
         * content is identical for every short, so identity comes from here.
         */
        private val FRAGMENT_SEGMENTS: Map<String, Array<String>> = mapOf(
            PKG_YOUTUBE to arrayOf(
                "reel_watch_fragment_root",
                "reel_player_overlay_root",
            ),
        )

        /**
         * YouTube ad-only view IDs (mined from the app's resource table): an
         * organic Short never inflates the sponsored region, an ad always does.
         */
        private val AD_EXACT_IDS: Map<String, Array<String>> = mapOf(
            PKG_YOUTUBE to arrayOf(
                "com.google.android.youtube:id/sponsored_text",
                "com.google.android.youtube:id/sponsored_region",
                "com.google.android.youtube:id/sponsored_icon",
                "com.google.android.youtube:id/sponsored_gradient_view",
                "com.google.android.youtube:id/advertiser",
                "com.google.android.youtube:id/advertiser_name_or_website",
            ),
        )

        /**
         * Scroll sources that are never the short-form pager: comment sheets,
         * profile grids, inboxes, search, stories, DMs.
         */
        private val NEGATIVE_SOURCE_MARKERS = arrayOf(
            "comment",
            "engagement",
            "profile",
            "search",
            "inbox",
            "chat",
            "message",
            "story",
            "grid",
            "explore",
            "notification",
            "activity",
            "settings",
            "draft",
            "editor",
        )

        /**
         * Segments of the exact player containers above. Event-source evidence
         * for YouTube/Instagram must match by equality: substring matching
         * also hits the home feed's Shorts shelf (`reel_shelf_recycler`) and
         * latches the bubble on the home feed.
         */
        private val EXACT_SHORT_SEGMENTS = setOf(
            "reel_recycler",
            "reel_watch_player",
            "reel_player_page_container",
            "reel_player_page_content",
            "reel_watch_fragment_root",
            "reel_watch_pager_view_pager",
            "reel_player_overlay_root",
            "clips_viewer_view_pager",
            "clips_video_container",
            "clips_viewer_root",
            "clips_media_component",
        )

        /**
         * Long-form YouTube watch page segments, matched by equality: substring
         * matching would also hit Shorts' own `reel_watch_player`.
         */
        private val LONG_FORM_SEGMENTS = setOf(
            "watch_player",
            "next_gen_watch_layout",
        )

        /** Full resource names for the long-form watch page veto (see probeScreen). */
        private val YOUTUBE_LONG_FORM_IDS = arrayOf(
            "com.google.android.youtube:id/watch_player",
            "com.google.android.youtube:id/next_gen_watch_layout",
        )

        private fun markersFor(pkg: String): Array<String> = when (pkg) {
            PKG_YOUTUBE -> YOUTUBE_SHORTS_MARKERS
            PKG_INSTAGRAM -> INSTAGRAM_REELS_MARKERS
            PKG_TIKTOK_1, PKG_TIKTOK_2 -> TIKTOK_FEED_MARKERS
            PKG_FACEBOOK -> FACEBOOK_REELS_MARKERS
            PKG_SNAPCHAT -> SNAPCHAT_SPOTLIGHT_MARKERS
            else -> emptyArray()
        }

        private fun isTransientSystemWindow(pkg: String): Boolean {
            return pkg == "com.android.systemui" ||
                pkg == "android" ||
                pkg.contains("inputmethod") ||
                pkg.contains("keyboard")
        }

        private fun isPagerClass(className: String): Boolean {
            return className.contains("ViewPager", ignoreCase = true) ||
                className.contains("Pager", ignoreCase = true)
        }

        /** The part after `:id/`; marker matching happens on this, never the package. */
        private fun segmentOf(resourceId: String): String =
            resourceId.substringAfter(":id/", resourceId)

        /** Ad markers are whole tokens (`ad`, `ads`) or sponsored/advertiser segments. */
        private fun hasAdMarker(segment: String): Boolean {
            if (segment.contains("sponsored", ignoreCase = true) ||
                segment.contains("advertiser", ignoreCase = true)
            ) {
                return true
            }
            return segment.split('_').any { it.equals("ad", true) || it.equals("ads", true) }
        }

        private fun todayString(): String =
            SimpleDateFormat("yyyy-MM-dd", Locale.getDefault()).format(Date())
    }

    private enum class Screen { SHORT_FORM, AD_FORM, LONG_FORM, NOT_SHORT_FORM, UNKNOWN }

    private lateinit var prefs: SharedPreferences

    // --- D10 enforcement (block / delay / limit / milestone overlays) ---
    private lateinit var blockOverlay: BlockOverlayController
    private var currentFgPkg: String? = null
    private var delayPassedPkg: String? = null
    private val enforcementRunnables = mutableListOf<Runnable>()

    // --- Overlay bubble (P8F-8) ---
    private var windowManager: WindowManager? = null
    private var bubbleView: TextView? = null
    private var bubbleAdded = false

    // --- Screen state (latched, with hysteresis) ---
    private var shortFormLatched = false
    private var latchedPkg: String? = null
    private var latchedAt = 0L
    private var negativeStreak = 0

    private var probePkg: String? = null
    private var probeAt = 0L
    private var probeResult = Screen.UNKNOWN

    private var retryPkg: String? = null

    private val mainHandler = Handler(Looper.getMainLooper())

    private val retryProbe = Runnable {
        val pkg = retryPkg ?: return@Runnable
        if (prefs.getBoolean(KEY_ENABLED, false) && pkg in TRACKED_PACKAGES) {
            applyScreenState(pkg, probeScreen(pkg), allowRetry = false)
        }
    }

    private val recheckClear = Runnable {
        if (shortFormLatched && negativeStreak >= NEGATIVE_STREAK_LIMIT &&
            System.currentTimeMillis() - latchedAt >= NEGATIVE_CLEAR_AFTER_MS
        ) {
            clearLatch("negative probes")
        }
    }

    private val prefListener = SharedPreferences.OnSharedPreferenceChangeListener { _, key ->
        if (key == KEY_ENABLED || key == KEY_BUBBLE_ENABLED) {
            mainHandler.post { refreshBubble() }
        } else if (key == KEY_TODAY_COUNT && bubbleAdded) {
            mainHandler.post {
                bubbleView?.text = prefs.getInt(KEY_TODAY_COUNT, 0).toString()
            }
        }
    }

    // --- Swipe / page state ---
    private var lastScrollAt = 0L
    private var lastCountedAt = 0L

    /** Page indices already counted (or ad-suppressed) in this continuous session. */
    private val countedPages = LinkedHashSet<Int>()
    private var countedPagePkg: String? = null

    /** Page fingerprints counted today (persisted), for settle-time identity (index-less pagers). */
    private val countedFingerprints = LinkedHashSet<Int>()
    private var fingerprintsLoaded = false

    /** Last *probe-evidenced* short-form confirmation; gates the unreadable-tree shortcut. */
    private var lastPositiveAt = 0L
    private var lastPositivePkg: String? = null
    private var lastHeartbeatWrite = 0L
    private var pendingSettlePkg: String? = null
    private var settleRetried = false
    private val settleCheck = Runnable { evaluateSettle() }

    private val screenOffReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action != Intent.ACTION_SCREEN_OFF) return
            clearLatch("screen off")
        }
    }

    private var receiverRegistered = false

    override fun onServiceConnected() {
        odysseyAccessibilityBound = true
        prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        blockOverlay = BlockOverlayController(
            service = this,
            handler = mainHandler,
            onCloseApp = { performGlobalAction(GLOBAL_ACTION_HOME) },
            onUrgent = { pkg ->
                val app = EnforcementStore.load(this).apps[pkg]
                if (app != null) {
                    blockOverlay.showBorrowOffer(
                        pkg,
                        appLabel(pkg),
                        EnforcementStore.borrowRemainingMinutes(this, pkg, app),
                    )
                }
            },
            onBorrow = { pkg ->
                val app = EnforcementStore.load(this).apps[pkg]
                if (app != null) {
                    EnforcementStore.grantBorrow(this, pkg, app)
                }
                blockOverlay.hideOverlay()
            },
            onDelayPassed = { pkg ->
                delayPassedPkg = pkg
                EnforcementStore.load(this).apps[pkg]?.let { scheduleEnforcementTimers(pkg, it) }
            },
        )
        prefs.registerOnSharedPreferenceChangeListener(prefListener)
        lastHeartbeatWrite = 0L
        beatHeartbeat()
        maybeResetDateIfStale()
        registerScreenOffReceiver()
        Log.d(TAG, "Reel counter service connected. Enabled=${prefs.getBoolean(KEY_ENABLED, false)}")
        // Exact tier is live: the fallback tier stands down immediately.
        try {
            stopService(Intent(this, OdysseyFallbackReelService::class.java))
        } catch (_: Exception) {
            // Already stopped; nothing to clean up.
        }
        // The service may (re)connect while a player is already on screen.
        val fg = rootInActiveWindow?.packageName?.toString()
        if (fg != null && fg in TRACKED_PACKAGES) {
            applyScreenState(fg, probeScreen(fg), allowRetry = true)
        }
        // Rebound while an enforceable app is already in front (e.g. restored
        // by the fallback watcher after a payment app): enforce immediately.
        if (fg != null && fg != packageName && !isTransientSystemWindow(fg)) {
            evaluateEnforcement(fg, EnforcementStore.load(this), entered = true)
        }
    }

    /** Bound-heartbeat for the watcher's verified turn-on loop (throttled writes). */
    private fun beatHeartbeat() {
        if (!::prefs.isInitialized) return
        val now = System.currentTimeMillis()
        if (now - lastHeartbeatWrite < 5000L) return
        lastHeartbeatWrite = now
        prefs.edit().putLong(KEY_HEARTBEAT, now).apply()
    }

    private fun registerScreenOffReceiver() {
        try {
            val filter = IntentFilter(Intent.ACTION_SCREEN_OFF)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(screenOffReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
            } else {
                @Suppress("DEPRECATION")
                registerReceiver(screenOffReceiver, filter)
            }
            receiverRegistered = true
        } catch (e: Exception) {
            Log.w(TAG, "screen-off receiver not registered: ${e.message}")
        }
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event == null) return
        beatHeartbeat()

        // Re-check opt-in on every event: mid-session toggle takes effect immediately.
        if (!prefs.getBoolean(KEY_ENABLED, false)) {
            if (shortFormLatched) clearLatch("counting disabled")
            hideBubble()
            return
        }

        when (event.eventType) {
            AccessibilityEvent.TYPE_VIEW_SCROLLED -> handleScrollEvent(event)
            AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED -> handleWindowStateChanged(event)
            AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED,
            AccessibilityEvent.TYPE_WINDOWS_CHANGED -> handleWindowContentChanged(event)
        }
    }

    // -------------------------------------------------------------------------
    // Screen detection
    // -------------------------------------------------------------------------

    private fun handleWindowStateChanged(event: AccessibilityEvent) {
        val pkg = event.packageName?.toString()
            ?: rootInActiveWindow?.packageName?.toString()
            ?: return

        if (pkg == packageName) return // our own bubble window; never a screen change

        // Launchpad pre-off (owner design): home screen, Recents/shade and
        // intent choosers are the moments *before* the next app starts, so
        // switching off here means a payment app tapped next finds no enabled
        // Accessibility service at its startup check — even on first launch.
        if (EnforcementStore.isLaunchpadPackage(pkg)) {
            Log.d(TAG, "launchpad foreground ($pkg); hiding service component (pre-off)")
            clearLatch("launchpad")
            EnforcementStore.setServiceComponentEnabled(this, false)
            OdysseyFallbackReelService.start(this)
            return
        }

        if (isTransientSystemWindow(pkg)) {
            // Status bar, keyboard, system dialogs: hide the bubble but keep the
            // short-form latch so returning to the player restores it.
            hideBubble()
            return
        }

        val settings = EnforcementStore.load(this)
        if (EnforcementStore.isHideTarget(this, settings, pkg)) {
            // Hide while a payment app is in front: disable our own service
            // component so resolved-enabled lists no longer return us; the
            // fallback tier keeps enforcing meanwhile, and opening any
            // non-payment app re-enables the component (no Settings trip).
            Log.d(TAG, "payment app foreground ($pkg); hiding service component")
            clearLatch("payment app")
            EnforcementStore.setServiceComponentEnabled(this, false)
            OdysseyFallbackReelService.start(this)
            return
        }

        val fgChanged = pkg != currentFgPkg
        if (fgChanged) {
            cancelEnforcementRunnables()
            if (delayPassedPkg != null && delayPassedPkg != pkg) delayPassedPkg = null
            currentFgPkg = pkg
        }
        if (evaluateEnforcement(pkg, settings, fgChanged)) {
            hideBubble()
            return
        }

        if (pkg !in TRACKED_PACKAGES) {
            clearLatch("left tracked app")
            return
        }

        maybeResetDateIfStale()
        // A new window/activity landed: probe immediately, bypassing the cache.
        probeAt = 0L
        applyScreenState(pkg, probeScreen(pkg), allowRetry = true)
    }

    private fun handleWindowContentChanged(event: AccessibilityEvent) {
        val pkg = event.packageName?.toString() ?: return
        if (event.eventType == AccessibilityEvent.TYPE_WINDOWS_CHANGED &&
            pkg != packageName && !isTransientSystemWindow(pkg)
        ) {
            // Windows-changed arrives as windows are created, earlier than
            // window-state: evaluate enforcement now so blocks/delays land
            // before the app's first frame settles.
            val settings = EnforcementStore.load(this)
            if (EnforcementStore.isLaunchpadPackage(pkg)) {
                Log.d(TAG, "launchpad foreground ($pkg); hiding service component (pre-off)")
                clearLatch("launchpad")
                EnforcementStore.setServiceComponentEnabled(this, false)
                OdysseyFallbackReelService.start(this)
                return
            }
            if (EnforcementStore.isHideTarget(this, settings, pkg)) {
                Log.d(TAG, "payment app foreground ($pkg); hiding service component")
                clearLatch("payment app")
                EnforcementStore.setServiceComponentEnabled(this, false)
                OdysseyFallbackReelService.start(this)
                return
            }
            val fgChanged = pkg != currentFgPkg
            if (fgChanged) {
                cancelEnforcementRunnables()
                if (delayPassedPkg != null && delayPassedPkg != pkg) delayPassedPkg = null
                currentFgPkg = pkg
            }
            if (evaluateEnforcement(pkg, settings, fgChanged)) {
                hideBubble()
                return
            }
        }
        if (pkg !in TRACKED_PACKAGES) return

        val segment = segmentOf(event.source?.viewIdResourceName ?: "")
        if (isNegativeSource(segment)) return

        val now = System.currentTimeMillis()
        if (segment in LONG_FORM_SEGMENTS) {
            applyScreenState(pkg, Screen.LONG_FORM, allowRetry = false)
            return
        }
        if (hasAdMarker(segment) || isShortsSourceSegment(pkg, segment)) {
            // Event-source evidence alone can come from nodes composed behind
            // the watch player; a throttled probe vetoes latching on long-form.
            val probed = probeThrottled(pkg, now)
            if (probed == Screen.LONG_FORM || probed == Screen.NOT_SHORT_FORM) {
                applyScreenState(pkg, probed, allowRetry = false)
                return
            }
            confirmLatch(pkg, now)
            return
        }

        // Content churn inside the player does not need a tree probe; only look
        // for a screen change, and never release the latch on one probe.
        applyScreenState(pkg, probeThrottled(pkg, now), allowRetry = false)
    }

    private fun handleScrollEvent(event: AccessibilityEvent) {
        val pkg = event.packageName?.toString() ?: return
        if (pkg !in TRACKED_PACKAGES) return

        // Ignore purely horizontal scrolls (story/tab carousels) on API 28+.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            if (event.scrollDeltaX != 0 && event.scrollDeltaY == 0) return
        }

        val now = System.currentTimeMillis()
        val segment = segmentOf(event.source?.viewIdResourceName ?: "")
        val from = event.fromIndex
        val to = event.toIndex
        val dy = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) event.scrollDeltaY else 0
        val cls = event.className?.toString()?.substringAfterLast('.') ?: ""
        Log.d(TAG, "scroll-event pkg=$pkg seg=$segment cls=$cls dy=$dy from=$from to=$to")

        // Comment sheets, profiles and inboxes scroll over the player but are
        // not the player: suppress this scroll, keep the latch (the Short is
        // still behind the sheet, and the bubble must not flicker).
        if (isNegativeSource(segment)) {
            lastScrollAt = now
            Log.d(TAG, "scroll suppressed(negative-source) pkg=$pkg seg=$segment from=$from to=$to")
            return
        }

        if (segment in LONG_FORM_SEGMENTS) {
            lastScrollAt = now
            applyScreenState(pkg, Screen.LONG_FORM, allowRetry = false)
            Log.d(TAG, "scroll suppressed(long-form) pkg=$pkg seg=$segment from=$from to=$to")
            return
        }

        if (hasAdMarker(segment)) {
            val probed = probeThrottled(pkg, now)
            if (probed == Screen.LONG_FORM || probed == Screen.NOT_SHORT_FORM) {
                lastScrollAt = now
                applyScreenState(pkg, probed, allowRetry = false)
                Log.d(TAG, "scroll suppressed(ad-source-long-form) pkg=$pkg seg=$segment from=$from to=$to")
                return
            }
            confirmLatch(pkg, now)
            markPageSeen(pkg, to)
            lastScrollAt = now
            Log.d(TAG, "scroll suppressed(ad-source) pkg=$pkg seg=$segment from=$from to=$to")
            return
        }

        val sourceIsShorts = isShortsSourceSegment(pkg, segment)

        // Multi-card feeds (Home, Search, Subscriptions) show 2+ items at once;
        // Shorts/Reels pagers show one item per page. Only trust this signal when
        // the source is not already a proven short-form container: a fast fling
        // through Reels can legitimately report a 2+ index jump.
        if (!sourceIsShorts && from >= 0 && to >= 0 && (to - from) >= 2) {
            lastScrollAt = now
            registerNegative(pkg, now)
            Log.d(TAG, "scroll suppressed(multi-card) pkg=$pkg seg=$segment from=$from to=$to")
            return
        }

        var detection = if (sourceIsShorts) Screen.SHORT_FORM else detectFromClass(pkg, event)
        if (detection == Screen.UNKNOWN) {
            detection = probeThrottled(pkg, now)
        }
        if (detection == Screen.UNKNOWN && isRecentlyConfirmed(pkg, now)) {
            // Mid-swipe the tree can be unreadable (root null during a pager
            // transition). A swipe that started in a confirmed player belongs
            // to that player; dropping it is how counts went missing.
            detection = Screen.SHORT_FORM
        }

        when (detection) {
            Screen.SHORT_FORM -> {
                maybeResetDateIfStale()
                if (::blockOverlay.isInitialized && blockOverlay.isShowing()) {
                    lastScrollAt = now
                } else if (reelsCooldownGate()) {
                    lastScrollAt = now
                    Log.d(TAG, "scroll suppressed(cooldown) pkg=$pkg")
                } else {
                    confirmLatch(pkg, now)
                    when {
                        to >= 0 -> considerCount(pkg, from, to, now)
                        pkg == PKG_TIKTOK_1 || pkg == PKG_TIKTOK_2 -> considerCount(pkg, from, to, now)
                        else -> scheduleSettleCheck(pkg)
                    }
                }
            }
            Screen.AD_FORM -> {
                confirmLatch(pkg, now)
                markPageSeen(pkg, to)
                lastScrollAt = now
                Log.d(TAG, "scroll suppressed(ad-screen) pkg=$pkg seg=$segment from=$from to=$to")
            }
            Screen.LONG_FORM -> {
                lastScrollAt = now
                applyScreenState(pkg, Screen.LONG_FORM, allowRetry = false)
                Log.d(TAG, "scroll suppressed(long-form-screen) pkg=$pkg seg=$segment from=$from to=$to")
            }
            Screen.NOT_SHORT_FORM -> {
                lastScrollAt = now
                registerNegative(pkg, now)
                Log.d(TAG, "scroll suppressed(not-short) pkg=$pkg seg=$segment from=$from to=$to")
            }
            Screen.UNKNOWN -> {
                lastScrollAt = now
                Log.d(TAG, "scroll suppressed(unknown) pkg=$pkg seg=$segment from=$from to=$to")
            }
        }
    }

    /** Cheap class-name check for packages whose resource IDs are not stable. */
    private fun detectFromClass(pkg: String, event: AccessibilityEvent): Screen {
        val className = event.className?.toString().orEmpty()
        return when (pkg) {
            // YouTube/Instagram have stable container IDs. Counting on a generic
            // RecyclerView would count the home feed, so stay fail-closed.
            PKG_YOUTUBE, PKG_INSTAGRAM -> Screen.UNKNOWN

            // TikTok IDs are obfuscated; its whole feed is the full-screen pager,
            // so any vertical scroll that is not a known sub-screen counts.
            PKG_TIKTOK_1, PKG_TIKTOK_2 -> Screen.SHORT_FORM

            // Facebook/Snapchat: only pager-like scroll sources.
            PKG_FACEBOOK, PKG_SNAPCHAT ->
                if (isPagerClass(className)) Screen.SHORT_FORM else Screen.UNKNOWN

            else -> Screen.UNKNOWN
        }
    }

    /**
     * Looks for a short-form container in the active window. Exact ID searches
     * run first (the platform search is exhaustive); a breadth-first segment
     * walk is the fallback for renamed IDs. Fails closed for YouTube/Instagram
     * when the tree clearly has IDs but none are short-form containers.
     *
     * Owner rule: the bubble is Shorts/Reels-only. A *visible* long-form watch
     * page (watch_player / next_gen_watch_layout) vetoes every reel_* node —
     * YouTube keeps the Shorts player and shelf nodes composed in the tree
     * behind the watch player, and invisible nodes must never latch the
     * bubble on a long-form video. Positive evidence likewise requires the
     * node center to be on screen.
     */
    private fun probeScreen(pkg: String): Screen {
        val result = probeScreenUncached(pkg)
        probePkg = pkg
        probeAt = System.currentTimeMillis()
        probeResult = result
        return result
    }

    private fun probeScreenUncached(pkg: String): Screen {
        val roots = windowRoots()
        if (roots.isEmpty()) return Screen.UNKNOWN

        // Long-form veto first: a visible watch page beats any reel_* evidence.
        if (pkg == PKG_YOUTUBE) {
            for (root in roots) {
                for (fullId in YOUTUBE_LONG_FORM_IDS) {
                    try {
                        if (root.findAccessibilityNodeInfosByViewId(fullId)
                            .any { nodeCenterOnScreen(it) }
                        ) {
                            return Screen.LONG_FORM
                        }
                    } catch (_: Exception) {
                        // Stale tree; the walk below decides.
                    }
                }
            }
        }

        // Exact searches run in every window: ad overlays and install cards can
        // steal the active window while the player window stays behind them.
        // Only hits whose center is on screen count as short-form evidence.
        EXACT_POSITIVE_IDS[pkg]?.let { exactIds ->
            for (root in roots) {
                for (fullId in exactIds) {
                    try {
                        if (root.findAccessibilityNodeInfosByViewId(fullId)
                            .any { nodeCenterOnScreen(it) && nodeIsPlayerSized(it) }
                        ) {
                            return Screen.SHORT_FORM
                        }
                    } catch (_: Exception) {
                        // Node tree stale during transition; the walk below decides.
                    }
                }
            }
        }

        val markers = markersFor(pkg)
        var idsSeen = 0
        var sawAd = false
        var sawLongForm = false
        var sawShort = false

        for (root in roots) {
            var visited = 0
            val queue = ArrayDeque<AccessibilityNodeInfo>()
            queue.addLast(root)
            while (queue.isNotEmpty() && visited < PROBE_NODE_LIMIT) {
                val node = queue.removeFirst()
                visited++
                try {
                    val id = node.viewIdResourceName
                    if (id != null) {
                        idsSeen++
                        val segment = segmentOf(id)
                        // No early return on a marker: a later node in the same
                        // tree can still be the visible watch player, and an
                        // off-screen reel node proves nothing on its own.
                        when {
                            segment in LONG_FORM_SEGMENTS && nodeCenterOnScreen(node) ->
                                sawLongForm = true
                            hasAdMarker(segment) && nodeCenterOnScreen(node) ->
                                sawAd = true
                            markers.any { segment.contains(it, ignoreCase = true) } &&
                                nodeCenterOnScreen(node) && nodeIsPlayerSized(node) -> sawShort = true
                        }
                    }
                    for (i in 0 until node.childCount) {
                        node.getChild(i)?.let { queue.addLast(it) }
                    }
                } catch (_: Exception) {
                    // Node tree went stale mid-walk; stop searching this root.
                    break
                }
            }
        }

        return when {
            sawLongForm -> Screen.LONG_FORM
            sawAd -> Screen.AD_FORM
            sawShort -> Screen.SHORT_FORM
            pkg == PKG_YOUTUBE || pkg == PKG_INSTAGRAM ->
                if (idsSeen >= 5) Screen.NOT_SHORT_FORM else Screen.UNKNOWN
            else -> Screen.UNKNOWN
        }
    }

    private fun probeThrottled(pkg: String, now: Long): Screen {
        if (probePkg == pkg && now - probeAt < PROBE_THROTTLE_MS) return probeResult
        return probeScreen(pkg)
    }

    /** Roots of every window, so ad overlays in their own window are searched too. */
    private fun windowRoots(): List<AccessibilityNodeInfo> {
        val roots = mutableListOf<AccessibilityNodeInfo>()
        val seenWindowIds = mutableSetOf<Int>()
        try {
            windows?.forEach { window ->
                val root = window.root ?: return@forEach
                if (seenWindowIds.add(root.windowId)) roots.add(root)
            }
        } catch (_: Exception) {
            // Window list unavailable; the active root below still gets searched.
        }
        rootInActiveWindow?.let { root ->
            if (seenWindowIds.add(root.windowId)) roots.add(root)
        }
        return roots
    }

    /**
     * True when a visible sponsored/advertiser node is on screen in any window.
     * Only called at the moment a count is about to happen, so the tree search
     * cost is paid at most once per counted swipe.
     */
    private fun isAdOnScreen(pkg: String): Boolean {
        val diagnostics = mutableListOf<String>()
        var found = false
        for (root in windowRoots()) {
            AD_EXACT_IDS[pkg]?.forEach { fullId ->
                try {
                    val hits = root.findAccessibilityNodeInfosByViewId(fullId)
                    if (hits.isNotEmpty()) {
                        diagnostics.add("exact:${segmentOf(fullId)}=${hits.size}")
                        if (hits.any { nodeCenterOnScreen(it) }) found = true
                    }
                } catch (_: Exception) {
                    // Stale tree; treat as no ad evidence from this root.
                }
            }

            // Generic fallback for other packages / renamed IDs. Off-screen pages
            // stay composed in the tree, so only markers whose centre is actually
            // on the display count as "the ad is showing".
            var visited = 0
            val queue = ArrayDeque<AccessibilityNodeInfo>()
            queue.addLast(root)
            while (queue.isNotEmpty() && visited < 1500) {
                val node = queue.removeFirst()
                visited++
                try {
                    val id = node.viewIdResourceName
                    if (id != null) {
                        val segment = segmentOf(id)
                        if (hasAdMarker(segment) ||
                            segment.contains("delegat", ignoreCase = true) ||
                            segment.contains("install", ignoreCase = true)
                        ) {
                            if (diagnostics.size < 40) diagnostics.add(segment)
                        }
                        if (!found && hasAdMarker(segment) && nodeCenterOnScreen(node)) {
                            found = true
                        }
                    }
                    // Sponsored/Ad badge labels: the one text exception, owner-directed
                    // BrainPal parity. Used only as a boolean ad signal at count time;
                    // never stored, logged, or read for content (ADR 0013 otherwise).
                    if (!found) {
                        val label = (node.text ?: node.contentDescription ?: "").toString().trim()
                        if ((label.startsWith("Sponsored", ignoreCase = true) ||
                                label.equals("Ad", ignoreCase = true)) &&
                            nodeCenterOnScreen(node)
                        ) {
                            found = true
                        }
                    }
                    for (i in 0 until node.childCount) {
                        node.getChild(i)?.let { queue.addLast(it) }
                    }
                } catch (_: Exception) {
                    // Stale tree mid-walk: stop searching this root.
                    break
                }
            }
        }
        Log.d(TAG, "adcheck pkg=$pkg found=$found diags=${diagnostics.take(40).joinToString(",")}")
        return found
    }

    /**
     * Player-sized on screen: a Shorts/Reels page container covers most of
     * the display; home-feed shelf thumbnails are small rectangles. This is
     * what keeps the bubble (and counting) off the YouTube home feed.
     */
    private fun nodeIsPlayerSized(node: AccessibilityNodeInfo): Boolean {
        val rect = Rect()
        try {
            node.getBoundsInScreen(rect)
        } catch (_: Exception) {
            return false
        }
        if (rect.isEmpty()) return false
        val metrics = resources.displayMetrics
        return rect.width() >= (metrics.widthPixels * 0.55f).toInt() &&
            rect.height() >= (metrics.heightPixels * 0.45f).toInt()
    }

    private fun nodeCenterOnScreen(node: AccessibilityNodeInfo): Boolean {
        val rect = Rect()
        try {
            node.getBoundsInScreen(rect)
        } catch (_: Exception) {
            return false
        }
        if (rect.isEmpty) return false
        val cx = (rect.left + rect.right) / 2
        val cy = (rect.top + rect.bottom) / 2
        val metrics = resources.displayMetrics
        return cx in 0..metrics.widthPixels && cy in 0..metrics.heightPixels
    }

    private fun appLabel(pkg: String): String =
        try {
            packageManager.getApplicationLabel(packageManager.getApplicationInfo(pkg, 0)).toString()
        } catch (_: Exception) {
            pkg
        }

    /**
     * D10 enforcement on foreground change (ADR 0014): Focus-session block,
     * Need Friction launch delay, Distracting daily limit, milestone nudges.
     * Returns true when an overlay took over (counting is suppressed).
     */
    private fun evaluateEnforcement(
        pkg: String,
        settings: EnforcementStore.Settings,
        entered: Boolean,
    ): Boolean {
        if (!::blockOverlay.isInitialized) return false
        val app = settings.apps[pkg]
        if (app == null) {
            if (blockOverlay.isShowing() &&
                blockOverlay.currentMode() != BlockOverlayController.Mode.COOLDOWN
            ) {
                blockOverlay.hideOverlay()
            }
            return false
        }
        val label = appLabel(pkg)

        if (EnforcementStore.focusActive(this) &&
            app.category == "Distracting" &&
            pkg !in settings.focusAllowed &&
            !app.allowFocusSession
        ) {
            blockOverlay.showFocusBlock(pkg, label)
            Log.d(TAG, "enforcement focus-block pkg=$pkg")
            return true
        }

        if (app.category == "Need Friction" && delayPassedPkg != pkg) {
            blockOverlay.showDelay(pkg, label, app.allowSkipDelay)
            Log.d(TAG, "enforcement launch-delay pkg=$pkg")
            return true
        }

        if (app.category == "Distracting") {
            val usedMs = EnforcementStore.todayUsedMs(this, pkg)
            if (usedMs >= EnforcementStore.effectiveLimitMs(this, pkg, app)) {
                EnforcementStore.recordBorrowUsed(this, pkg, app, usedMs)
                if (EnforcementStore.borrowRemainingMinutes(this, pkg, app) > 0) {
                    blockOverlay.showLimit(pkg, label)
                } else {
                    blockOverlay.showHardLock(
                        pkg,
                        label,
                        "Daily limit reached. This app is locked until tomorrow.",
                    )
                }
                Log.d(TAG, "enforcement daily-limit pkg=$pkg usedMs=$usedMs")
                return true
            }
        }

        if (entered) {
            scheduleEnforcementTimers(pkg, app)
        }
        return false
    }

    private fun cancelEnforcementRunnables() {
        enforcementRunnables.forEach { mainHandler.removeCallbacks(it) }
        enforcementRunnables.clear()
    }

    private fun scheduleEnforcementTimers(pkg: String, app: EnforcementStore.AppEnforcement) {
        val usedAtEntry = EnforcementStore.todayUsedMs(this, pkg)
        if (app.category == "Distracting") {
            val remainingMs = EnforcementStore.effectiveLimitMs(this, pkg, app) - usedAtEntry
            if (remainingMs > 0) {
                val limitRunnable = Runnable {
                    if (currentFgPkg == pkg) {
                        evaluateEnforcement(pkg, EnforcementStore.load(this), entered = false)
                    }
                }
                enforcementRunnables.add(limitRunnable)
                mainHandler.postDelayed(limitRunnable, remainingMs)
            }
        }
        val first = milestoneCandidates(app).firstOrNull() ?: return
        scheduleMilestoneAt(pkg, app, first)
    }

    private fun scheduleMilestoneAt(pkg: String, app: EnforcementStore.AppEnforcement, minutes: Int) {
        val delayMs = minutes * 60_000L - EnforcementStore.todayUsedMs(this, pkg)
        if (delayMs <= 0L) {
            nextMilestoneAfter(minutes, app)?.let { scheduleMilestoneAt(pkg, app, it) }
            return
        }
        val runnable = Runnable {
            if (currentFgPkg == pkg && !blockOverlay.isShowing()) {
                blockOverlay.showMilestone(
                    "You are using this app for ${formatMinutes(minutes)}. Is it productive or not?",
                )
            }
            nextMilestoneAfter(minutes, app)?.let { scheduleMilestoneAt(pkg, app, it) }
        }
        enforcementRunnables.add(runnable)
        mainHandler.postDelayed(runnable, delayMs)
    }

    private fun milestoneCandidates(app: EnforcementStore.AppEnforcement): List<Int> {
        // Always on for Distracting/Need Friction (owner decision): the
        // per-app nudge toggles were removed from Manage App.
        return listOf(5, 10, 30, 60, 90, 120)
    }

    private fun nextMilestoneAfter(minutes: Int, app: EnforcementStore.AppEnforcement): Int? {
        milestoneCandidates(app).firstOrNull { it > minutes }?.let { return it }
        return minutes + 30
    }

    private fun formatMinutes(minutes: Int): String {
        if (minutes < 60) return "$minutes min"
        val hours = minutes / 60
        val rest = minutes % 60
        return if (rest == 0) "$hours hour" else "$hours hour $rest min"
    }

    /** True while a reels cooldown is running; shows the cooldown overlay. */
    private fun reelsCooldownGate(): Boolean {
        if (!::blockOverlay.isInitialized) return false
        val until = EnforcementStore.cooldownUntil(this)
        if (until > System.currentTimeMillis()) {
            blockOverlay.showCooldown(until)
            hideBubble()
            return true
        }
        return false
    }

    /**
     * Limit bookkeeping after each counted reel: hitting the effective limit
     * starts a 5-minute cooldown; reels beyond it are borrowed from tomorrow
     * (capped at half of tomorrow's limit, then cooldown until midnight).
     */
    private fun afterReelCounted() {
        try {
            val now = System.currentTimeMillis()
            val count = prefs.getInt(KEY_TODAY_COUNT, 0)
            val effective = EnforcementStore.reelsEffectiveLimit(this)
            if (count > effective) {
                val borrowed = count - effective
                EnforcementStore.setReelsBorrowedToday(this, borrowed)
                val cap = EnforcementStore.reelsBorrowCap(this)
                val midnight = EnforcementStore.midnightTonight()
                if (borrowed >= cap && EnforcementStore.cooldownUntil(this) < midnight) {
                    EnforcementStore.setCooldownUntil(this, midnight)
                    if (::blockOverlay.isInitialized) blockOverlay.showCooldown(midnight)
                    hideBubble()
                }
            } else if (count == effective) {
                val until = EnforcementStore.cooldownUntil(this)
                if (until <= now) {
                    val end = now + REELS_COOLDOWN_MS
                    EnforcementStore.setCooldownUntil(this, end)
                    if (::blockOverlay.isInitialized) blockOverlay.showCooldown(end)
                    hideBubble()
                }
            }
        } catch (_: Exception) {
            // Enforcement bookkeeping must never break counting.
        }
    }

    private fun applyScreenState(pkg: String, detection: Screen, allowRetry: Boolean) {
        when (detection) {
            Screen.SHORT_FORM, Screen.AD_FORM -> {
                // Only probe-evidenced confirmations feed the unreadable-tree
                // shortcut in handleScrollEvent; shortcut-derived latches must
                // not extend their own TTL (home-feed scrolling after Shorts).
                val now = System.currentTimeMillis()
                lastPositiveAt = now
                lastPositivePkg = pkg
                if (!reelsCooldownGate()) confirmLatch(pkg, now)
            }
            // A visible watch page is conclusive, unlike generic churn: drop
            // the latch (and bubble) now instead of after the negative streak.
            Screen.LONG_FORM -> clearLatch("long-form watch page")
            Screen.NOT_SHORT_FORM -> registerNegative(pkg, System.currentTimeMillis())
            Screen.UNKNOWN -> {
                if (allowRetry) {
                    // The tree is often still building right after a window change.
                    retryPkg = pkg
                    mainHandler.removeCallbacks(retryProbe)
                    mainHandler.postDelayed(retryProbe, 450L)
                }
            }
        }
    }

    private fun isNegativeSource(segment: String): Boolean =
        NEGATIVE_SOURCE_MARKERS.any { segment.contains(it, ignoreCase = true) }

    /**
     * Event-source evidence: YouTube/Instagram require an exact player segment
     * (substring matching latches on the home feed's Shorts shelf); packages
     * with obfuscated IDs keep substring markers.
     */
    private fun isShortsSourceSegment(pkg: String, segment: String): Boolean =
        if (pkg == PKG_YOUTUBE || pkg == PKG_INSTAGRAM) {
            segment in EXACT_SHORT_SEGMENTS
        } else {
            markersFor(pkg).any { segment.contains(it, ignoreCase = true) }
        }

    private fun isRecentlyConfirmed(pkg: String, now: Long): Boolean =
        shortFormLatched && lastPositivePkg == pkg && lastPositiveAt > 0L &&
            now - lastPositiveAt <= CONFIRM_TTL_MS

    /** Confirmed short-form (or ad) screen: latch on, restart the release clock, show the bubble. */
    private fun confirmLatch(pkg: String, now: Long) {
        latchedAt = now
        negativeStreak = 0
        mainHandler.removeCallbacks(recheckClear)
        if (countedPagePkg != pkg) {
            countedPages.clear()
            countedPagePkg = pkg
        }
        if (!shortFormLatched || latchedPkg != pkg) {
            latchedPkg = pkg
            shortFormLatched = true
            retryPkg = null
            mainHandler.removeCallbacks(retryProbe)
            Log.d(TAG, "short-form screen entered: $pkg")
        }
        // Always re-assert: a transient window (status bar, keyboard) hides the
        // bubble without clearing the latch, and only this call brings it back.
        refreshBubble()
    }

    /**
     * One negative sighting never releases the latch: playback churn makes
     * single probes unreliable, and releasing on them flickered the bubble.
     */
    private fun registerNegative(pkg: String, now: Long) {
        negativeStreak++
        if (!shortFormLatched) return
        if (negativeStreak < NEGATIVE_STREAK_LIMIT) return
        val heldFor = now - latchedAt
        if (heldFor >= NEGATIVE_CLEAR_AFTER_MS) {
            clearLatch("negative probes")
        } else {
            mainHandler.removeCallbacks(recheckClear)
            mainHandler.postDelayed(
                recheckClear,
                (NEGATIVE_CLEAR_AFTER_MS - heldFor + 100L).coerceAtLeast(100L),
            )
        }
    }

    private fun clearLatch(reason: String) {
        mainHandler.removeCallbacks(recheckClear)
        mainHandler.removeCallbacks(retryProbe)
        if (shortFormLatched) {
            Log.d(TAG, "short-form screen left ($reason)")
        }
        shortFormLatched = false
        latchedPkg = null
        latchedAt = 0L
        lastPositiveAt = 0L
        lastPositivePkg = null
        negativeStreak = 0
        flushSession()
        refreshBubble()
    }

    // -------------------------------------------------------------------------
    // Counting
    // -------------------------------------------------------------------------

    /**
     * Counts a confirmed short-form scroll unless it is the same short again,
     * part of the current swipe burst, inside the hard floor, or an ad.
     */
    private fun considerCount(pkg: String, from: Int, to: Int, now: Long) {
        if (to >= 0 && countedPages.contains(to)) {
            lastScrollAt = now
            Log.d(TAG, "count suppressed(same-page) pkg=$pkg from=$from to=$to")
            return
        }
        if (now - lastScrollAt < BURST_GAP_MS && lastCountedAt > 0L) {
            // Same swipe: its fling is still emitting scroll events.
            lastScrollAt = now
            Log.d(TAG, "count suppressed(burst) pkg=$pkg from=$from to=$to")
            return
        }
        if (now - lastCountedAt < MIN_COUNT_GAP_MS && lastCountedAt > 0L) {
            lastScrollAt = now
            Log.d(TAG, "count suppressed(floor) pkg=$pkg from=$from to=$to")
            return
        }
        if (isAdOnScreen(pkg)) {
            if (to >= 0) addCountedPage(to)
            lastScrollAt = now
            Log.d(TAG, "count suppressed(ad) pkg=$pkg from=$from to=$to")
            return
        }

        lastScrollAt = now
        lastCountedAt = now
        if (to >= 0) addCountedPage(to)
        incrementCount(pkg)
        Log.d(TAG, "counted pkg=$pkg from=$from to=$to")
    }

    /**
     * Index-less pagers (YouTube reports -1): count at settle by page identity.
     * A structural fingerprint of the settled player page (view-ID segments,
     * classes, geometry — never node text) identifies the short, so a swipe
     * that settles back onto the same short recounts nothing and a revisit
     * within the session is recognised too.
     */
    private fun scheduleSettleCheck(pkg: String) {
        pendingSettlePkg = pkg
        settleRetried = false
        mainHandler.removeCallbacks(settleCheck)
        mainHandler.postDelayed(settleCheck, SETTLE_QUIET_MS)
    }

    private fun evaluateSettle() {
        val pkg = pendingSettlePkg ?: return
        if (!prefs.getBoolean(KEY_ENABLED, false) || pkg !in TRACKED_PACKAGES) return
        val now = System.currentTimeMillis()
        val fingerprint = pageFingerprint(pkg)
        if (fingerprint == null) {
            // Tree still transitioning; one retry, then drop. Exact-only
            // counting (owner decision): never guess-count a page we could
            // not identify — a missed reel beats a double-counted revisit.
            if (!settleRetried) {
                settleRetried = true
                mainHandler.postDelayed(settleCheck, 600L)
            } else {
                settleRetried = false
                pendingSettlePkg = null
                Log.d(TAG, "settle dropped(no-fingerprint) pkg=$pkg")
            }
            return
        }
        settleRetried = false
        pendingSettlePkg = null
        ensureFingerprintsLoaded()
        if (countedFingerprints.contains(fingerprint)) {
            Log.d(TAG, "settle suppressed(same-page) pkg=$pkg fp=$fingerprint")
            return
        }
        if (isAdOnScreen(pkg)) {
            addCountedFingerprint(fingerprint)
            Log.d(TAG, "settle suppressed(ad) pkg=$pkg fp=$fingerprint")
            return
        }
        if (lastCountedAt > 0L && now - lastCountedAt < MIN_COUNT_GAP_MS) {
            // Another short turned inside the floor window: re-check shortly
            // rather than dropping this page entirely.
            pendingSettlePkg = pkg
            mainHandler.postDelayed(settleCheck, MIN_COUNT_GAP_MS)
            Log.d(TAG, "settle deferred(floor) pkg=$pkg fp=$fingerprint")
            return
        }
        addCountedFingerprint(fingerprint)
        lastCountedAt = now
        lastScrollAt = now
        incrementCount(pkg)
        Log.d(TAG, "settle counted pkg=$pkg fp=$fingerprint")
    }

    /**
     * Counted fingerprints persist for the day in prefs: the service is
     * unbound/rebound whenever the component toggles (payment/launchpad
     * pre-off), and without persistence a toggle would forget every Short
     * counted today and recount revisits after each rebind.
     */
    private fun ensureFingerprintsLoaded() {
        if (fingerprintsLoaded) return
        fingerprintsLoaded = true
        if (prefs.getString(KEY_TODAY_DATE, "") != todayString()) return
        val raw = prefs.getString(KEY_COUNTED_FPS, null) ?: return
        raw.split(',').mapNotNull { it.trim().toIntOrNull() }
            .forEach { countedFingerprints.add(it) }
    }

    private fun persistFingerprints() {
        prefs.edit().putString(KEY_COUNTED_FPS, countedFingerprints.joinToString(",")).apply()
    }

    private fun addCountedFingerprint(fingerprint: Int) {
        ensureFingerprintsLoaded()
        countedFingerprints.add(fingerprint)
        while (countedFingerprints.size > MAX_COUNTED_FINGERPRINTS) {
            val eldest = countedFingerprints.iterator()
            if (!eldest.hasNext()) break
            eldest.next()
            eldest.remove()
        }
        persistFingerprints()
    }

    /**
     * Rolling hash over (segment, class, bounds) of the visible player page.
     * Playback-varying subtrees (captions, progress, paused overlays) are
     * skipped so the same short fingerprints identically on every settle.
     */
    private fun pageFingerprint(pkg: String): Int? {
        val markers = markersFor(pkg)
        val fragmentSegments = FRAGMENT_SEGMENTS[pkg]
        for (root in windowRoots()) {
            if (fragmentSegments != null) {
                val fragment = findBySegment(root, fragmentSegments)
                if (fragment != null) return fingerprintOf(fragment)
            }
            val container = findPlayerContainer(root, markers) ?: continue
            val page = visiblePageChild(container) ?: container
            return fingerprintOf(page)
        }
        return null
    }

    private fun findBySegment(
        root: AccessibilityNodeInfo,
        segments: Array<String>,
    ): AccessibilityNodeInfo? {
        var visited = 0
        val queue = ArrayDeque<AccessibilityNodeInfo>()
        queue.addLast(root)
        while (queue.isNotEmpty() && visited < PROBE_NODE_LIMIT) {
            val node = queue.removeFirst()
            visited++
            try {
                val id = node.viewIdResourceName
                if (id != null && segmentOf(id) in segments) return node
                for (i in 0 until node.childCount) {
                    node.getChild(i)?.let { queue.addLast(it) }
                }
            } catch (_: Exception) {
                break
            }
        }
        return null
    }

    private fun findPlayerContainer(
        root: AccessibilityNodeInfo,
        markers: Array<String>,
    ): AccessibilityNodeInfo? {
        var visited = 0
        val queue = ArrayDeque<AccessibilityNodeInfo>()
        queue.addLast(root)
        while (queue.isNotEmpty() && visited < PROBE_NODE_LIMIT) {
            val node = queue.removeFirst()
            visited++
            try {
                val id = node.viewIdResourceName
                if (id != null) {
                    val segment = segmentOf(id)
                    if (markers.any { segment.contains(it, ignoreCase = true) } &&
                        nodeCenterOnScreen(node)
                    ) {
                        return node
                    }
                }
                for (i in 0 until node.childCount) {
                    node.getChild(i)?.let { queue.addLast(it) }
                }
            } catch (_: Exception) {
                break
            }
        }
        return null
    }

    /** For pagers, the visible page child; for single-page containers, the container itself. */
    private fun visiblePageChild(container: AccessibilityNodeInfo): AccessibilityNodeInfo? {
        var best: AccessibilityNodeInfo? = null
        var bestArea = -1L
        val rect = Rect()
        for (i in 0 until container.childCount) {
            val child = container.getChild(i) ?: continue
            try {
                child.getBoundsInScreen(rect)
            } catch (_: Exception) {
                continue
            }
            if (rect.isEmpty || !nodeCenterOnScreen(child)) continue
            val area = rect.width().toLong() * rect.height().toLong()
            if (area > bestArea) {
                bestArea = area
                best = child
            }
        }
        return best
    }

    private fun fingerprintOf(page: AccessibilityNodeInfo): Int {
        var hash = 1
        var visited = 0
        val queue = ArrayDeque<AccessibilityNodeInfo>()
        queue.addLast(page)
        val rect = Rect()
        while (queue.isNotEmpty() && visited < FINGERPRINT_NODE_LIMIT) {
            val node = queue.removeFirst()
            visited++
            try {
                val segment = node.viewIdResourceName?.let { segmentOf(it) } ?: ""
                if (isFingerprintExcluded(segment)) {
                    continue // captions/progress/paused state change during playback
                }
                val simpleClass = node.className?.toString()?.substringAfterLast('.') ?: ""
                try {
                    node.getBoundsInScreen(rect)
                } catch (_: Exception) {
                    rect.setEmpty()
                }
                hash = 31 * hash + segment.hashCode()
                hash = 31 * hash + simpleClass.hashCode()
                hash = 31 * hash + rect.left
                hash = 31 * hash + rect.top
                hash = 31 * hash + rect.right
                hash = 31 * hash + rect.bottom
                hash = 31 * hash + node.childCount
                for (i in 0 until node.childCount) {
                    node.getChild(i)?.let { queue.addLast(it) }
                }
            } catch (_: Exception) {
                break
            }
        }
        return hash
    }

    private fun isFingerprintExcluded(segment: String): Boolean {
        return segment.contains("subtitle", ignoreCase = true) ||
            segment.contains("caption", ignoreCase = true) ||
            segment.contains("engagement", ignoreCase = true) ||
            segment.contains("paused", ignoreCase = true) ||
            segment.contains("time_bar", ignoreCase = true) ||
            segment.contains("progress_bar", ignoreCase = true)
    }

    private fun markPageSeen(pkg: String, to: Int) {
        if (countedPagePkg != pkg) {
            countedPages.clear()
            countedPagePkg = pkg
        }
        if (to >= 0) addCountedPage(to)
    }

    private fun addCountedPage(to: Int) {
        countedPages.add(to)
        while (countedPages.size > MAX_COUNTED_PAGES) {
            val eldest = countedPages.iterator()
            if (!eldest.hasNext()) break
            eldest.next()
            eldest.remove()
        }
    }

    private fun flushSession() {
        lastScrollAt = 0L
        lastCountedAt = 0L
        countedPages.clear()
        countedPagePkg = null
        // countedFingerprints deliberately NOT cleared: they persist for the
        // day across latch releases and bind cycles (see ensureFingerprintsLoaded).
        pendingSettlePkg = null
        settleRetried = false
        mainHandler.removeCallbacks(settleCheck)
    }

    private fun incrementCount(pkg: String) {
        maybeResetDateIfStale()
        val current = prefs.getInt(KEY_TODAY_COUNT, 0) + 1
        val byApp = incrementJsonMap(prefs.getString(KEY_BY_APP, null), pkg)
        val hourKey = Calendar.getInstance().get(Calendar.HOUR_OF_DAY).toString()
        val byHour = incrementJsonMap(prefs.getString(KEY_BY_HOUR, null), hourKey)

        prefs.edit()
            .putInt(KEY_TODAY_COUNT, current)
            .putString(KEY_BY_APP, byApp)
            .putString(KEY_BY_HOUR, byHour)
            .apply()

        if (bubbleAdded) bubbleView?.text = current.toString()
        afterReelCounted()
    }

    private fun incrementJsonMap(raw: String?, key: String): String {
        val obj = try {
            if (raw.isNullOrBlank()) JSONObject() else JSONObject(raw)
        } catch (_: Exception) {
            JSONObject()
        }
        obj.put(key, obj.optInt(key, 0) + 1)
        return obj.toString()
    }

    private fun maybeResetDateIfStale() {
        val today = todayString()
        val stored = prefs.getString(KEY_TODAY_DATE, "")
        if (stored != today) {
            prefs.edit()
                .putInt(KEY_TODAY_COUNT, 0)
                .putString(KEY_TODAY_DATE, today)
                .putString(KEY_BY_APP, "{}")
                .putString(KEY_BY_HOUR, "{}")
                .putString(KEY_COUNTED_FPS, "")
                .apply()
            countedFingerprints.clear()
            fingerprintsLoaded = false
            flushSession()
            Log.d(TAG, "Date changed from '$stored' to '$today'; count reset.")
        }
    }

    override fun onInterrupt() {
        clearLatch("interrupted")
        Log.d(TAG, "Reel counter service interrupted.")
    }

    // -------------------------------------------------------------------------
    // Live-count bubble (P8F-8)
    // -------------------------------------------------------------------------

    /**
     * Shows the bubble only while counting + bubble opt-in + overlay grant are
     * all on AND a short-form player is latched on screen.
     */
    private fun refreshBubble() {
        if (::blockOverlay.isInitialized &&
            (blockOverlay.isShowing() || blockOverlay.isMilestoneShowing())
        ) {
            hideBubble()
            return
        }
        val countingEnabled = prefs.getBoolean(KEY_ENABLED, false)
        val bubbleEnabled = prefs.getBoolean(KEY_BUBBLE_ENABLED, false)
        val overlayGranted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            android.provider.Settings.canDrawOverlays(this)
        } else true

        if (countingEnabled && bubbleEnabled && overlayGranted && shortFormLatched) {
            showBubble()
        } else {
            hideBubble()
        }
    }

    private fun showBubble() {
        val countText = prefs.getInt(KEY_TODAY_COUNT, 0).toString()
        if (bubbleAdded) {
            bubbleView?.text = countText
            return
        }
        try {
            if (windowManager == null) {
                windowManager = getSystemService(Context.WINDOW_SERVICE) as WindowManager
            }
            val params = WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.WRAP_CONTENT,
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)
                    WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                else
                    @Suppress("DEPRECATION") WindowManager.LayoutParams.TYPE_PHONE,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                    WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
                PixelFormat.TRANSLUCENT
            )
            params.gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
            params.x = 0
            params.y = 80

            val density = resources.displayMetrics.density
            val pill = GradientDrawable().apply {
                shape = GradientDrawable.RECTANGLE
                cornerRadius = 18f * density
                setColor(0xFF6C00FF.toInt())
            }

            val tv = TextView(this).apply {
                text = countText
                setTextColor(Color.WHITE)
                textSize = 14f
                setPadding((14 * density).toInt(), (8 * density).toInt(), (14 * density).toInt(), (8 * density).toInt())
                background = pill
                contentDescription = "Reels watched today: $countText"
            }
            // Consume touches only inside the pill; taps outside fall through
            // to the app underneath (ADR 0015).
            tv.setOnTouchListener { v, event ->
                event.x in 0f..v.width.toFloat() && event.y in 0f..v.height.toFloat()
            }
            windowManager?.addView(tv, params)
            bubbleView = tv
            bubbleAdded = true
        } catch (e: Exception) {
            Log.e(TAG, "showBubble failed: ${e.message}")
            bubbleAdded = false
        }
    }

    private fun hideBubble() {
        try {
            if (bubbleAdded && bubbleView != null) {
                windowManager?.removeView(bubbleView)
            }
        } catch (_: Exception) {
        } finally {
            bubbleView = null
            bubbleAdded = false
        }
    }

    override fun onUnbind(intent: Intent?): Boolean {
        odysseyAccessibilityBound = false
        // Tier hand-off: if counting is on, the fallback tier takes over
        // immediately (payment-hide, Settings toggle-off, or system unbind).
        if (::prefs.isInitialized && prefs.getBoolean(KEY_ENABLED, false)) {
            OdysseyFallbackReelService.start(this)
        }
        return super.onUnbind(intent)
    }

    override fun onDestroy() {
        if (::prefs.isInitialized) {
            prefs.unregisterOnSharedPreferenceChangeListener(prefListener)
        }
        if (receiverRegistered) {
            try {
                unregisterReceiver(screenOffReceiver)
            } catch (_: Exception) {
            }
            receiverRegistered = false
        }
        mainHandler.removeCallbacks(retryProbe)
        mainHandler.removeCallbacks(recheckClear)
        cancelEnforcementRunnables()
        odysseyAccessibilityBound = false
        if (::blockOverlay.isInitialized) blockOverlay.hideAll()
        shortFormLatched = false
        hideBubble()
        flushSession()
        super.onDestroy()
    }
}
