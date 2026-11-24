package com.odyssey.tracker

import android.app.Activity
import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONObject

/**
 * PERF-21: the header and bottom tabs drawn above the WebView.
 *
 * They live outside the WebView's rendered surface, so the page can keep its
 * edge stretch while this chrome stays still. Colours, active tab and the day
 * badge are pushed from the web shell through `updateNativeChrome`, which reads
 * the same CSS tokens the web chrome uses.
 */
class OdysseyChromeOverlay(
    context: Context,
    private val onRoute: (String) -> Unit,
    private val onProfile: () -> Unit
) : FrameLayout(context) {

    private val header = LinearLayout(context).apply { orientation = LinearLayout.HORIZONTAL }
    private val nav = LinearLayout(context).apply { orientation = LinearLayout.HORIZONTAL }
    private val title = TextView(context).apply {
        text = "Odyssey"
        textSize = 18f
        setTypeface(null, Typeface.BOLD)
    }
    private val days = TextView(context).apply { textSize = 13f }
    private val avatar = TextView(context).apply {
        text = "●"
        textSize = 20f
        gravity = Gravity.CENTER
    }
    private val tabs = mutableListOf<Pair<String, TextView>>()

    init {
        val density = resources.displayMetrics.density
        fun dp(value: Int) = (value * density).toInt()
        val statusBarId = resources.getIdentifier("status_bar_height", "dimen", "android")
        val statusBar = if (statusBarId > 0) resources.getDimensionPixelSize(statusBarId) else 0

        isClickable = false
        background = null

        header.apply {
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(14), statusBar + dp(6), dp(14), dp(6))
            addView(title, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))
            addView(days, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT))
            addView(avatar, LinearLayout.LayoutParams(dp(34), dp(34)).apply { leftMargin = dp(10) })
        }
        addView(header, LayoutParams(LayoutParams.MATCH_PARENT, statusBar + dp(56)).apply {
            gravity = Gravity.TOP
        })

        val routes = arrayOf(
            "/planner" to "▣\nSchedule",
            "/habits" to "✓\nHabits",
            "/journey" to "◇\nJourney",
            "/stats" to "▤\nStats",
            "/focus" to "◎\nFocus"
        )
        for ((route, label) in routes) {
            val tab = TextView(context).apply {
                text = label
                textSize = 11f
                gravity = Gravity.CENTER
                isClickable = true
                setOnClickListener { onRoute(route) }
            }
            tabs.add(route to tab)
            nav.addView(tab, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.MATCH_PARENT, 1f))
        }
        nav.setPadding(0, dp(6), 0, dp(12))
        addView(nav, LayoutParams(LayoutParams.MATCH_PARENT, dp(65)).apply {
            gravity = Gravity.BOTTOM
        })

        avatar.setOnClickListener { onProfile() }
        visibility = View.GONE
    }

    fun update(json: String) {
        try {
            val data = JSONObject(json)
            val activity = context as? Activity ?: return
            activity.runOnUiThread {
                visibility = if (data.optBoolean("visible", false)) View.VISIBLE else View.GONE
                if (visibility != View.VISIBLE) return@runOnUiThread

                val surface = color(data.optString("surface"), Color.WHITE)
                val surfaceLowest = color(data.optString("surfaceLowest"), Color.WHITE)
                val onSurface = color(data.optString("onSurface"), Color.BLACK)
                val muted = color(data.optString("onSurfaceVariant"), onSurface)
                val primary = color(data.optString("primary"), Color.BLUE)
                val onPrimary = color(data.optString("onPrimary"), Color.WHITE)

                header.setBackgroundColor(surface)
                nav.setBackgroundColor(surfaceLowest)
                title.setTextColor(onSurface)
                days.setTextColor(onSurface)
                days.text = "🔥 ${data.optInt("days", 0)}"
                avatar.setBackgroundColor(primary)
                avatar.setTextColor(onPrimary)

                val active = data.optString("activeRoute", "")
                for ((route, tab) in tabs) {
                    val selected = route == active
                    tab.setTextColor(if (selected) primary else muted)
                    tab.setTypeface(null, if (selected) Typeface.BOLD else Typeface.NORMAL)
                }
            }
        } catch (e: Exception) {
            // An unreadable payload leaves the last good chrome on screen.
        }
    }

    private fun color(raw: String?, fallback: Int): Int = try {
        if (raw.isNullOrBlank()) fallback else Color.parseColor(raw)
    } catch (_: Exception) {
        fallback
    }
}
