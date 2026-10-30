package com.example.ridefarefilter

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.accessibility.AccessibilityManager
import android.widget.*

/** Clean, minimal, programmatic UI. No external UI libraries required. */
class MainActivity : Activity() {
    private val bg = Color.rgb(250, 250, 248)
    private val surface = Color.WHITE
    private val ink = Color.rgb(25, 42, 52)
    private val muted = Color.rgb(95, 111, 120)
    private val teal = Color.rgb(0, 128, 120)
    private val paleTeal = Color.rgb(225, 243, 239)
    private val line = Color.rgb(226, 231, 231)
    private val orange = Color.rgb(181, 103, 0)
    private lateinit var content: LinearLayout
    private lateinit var navHome: TextView
    private lateinit var navOffers: TextView
    private lateinit var navSettings: TextView
    private var currentPage = "home"
    private val prefs by lazy { getSharedPreferences("ride_filter", MODE_PRIVATE) }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = bg
        window.navigationBarColor = bg
        window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
        buildShell()
        showHome()
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 100)
        }
    }

    private fun buildShell() {
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setBackgroundColor(bg) }
        val toolbar = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; setPadding(dp(20), dp(12), dp(20), dp(12)); setBackgroundColor(surface) }
        val brand = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        brand.addView(text("Ride Fare Filter", 19f, ink, true))
        brand.addView(text("Driver companion", 12f, muted, false))
        toolbar.addView(brand, LinearLayout.LayoutParams(0, -2, 1f))
        val gear = text("⚙", 23f, ink, false).apply { gravity = Gravity.CENTER; setPadding(dp(12), dp(4), dp(4), dp(4)); contentDescription = "Settings"; setOnClickListener { showSettings() } }
        toolbar.addView(gear)
        root.addView(toolbar)
        val divider = View(this).apply { setBackgroundColor(line) }
        root.addView(divider, LinearLayout.LayoutParams(-1, dp(1)))
        val scroll = ScrollView(this).apply { isFillViewport = true; clipToPadding = false }
        content = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(18), dp(18), dp(18), dp(24)) }
        scroll.addView(content)
        root.addView(scroll, LinearLayout.LayoutParams(-1, 0, 1f))
        val bottom = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER; setPadding(dp(8), dp(8), dp(8), dp(8)); setBackgroundColor(surface) }
        navHome = navItem("⌂\nHome") { showHome() }
        navOffers = navItem("▤\nOffers") { showOffers() }
        navSettings = navItem("⚙\nSettings") { showSettings() }
        bottom.addView(navHome, LinearLayout.LayoutParams(0, dp(52), 1f)); bottom.addView(navOffers, LinearLayout.LayoutParams(0, dp(52), 1f)); bottom.addView(navSettings, LinearLayout.LayoutParams(0, dp(52), 1f))
        root.addView(View(this).apply { setBackgroundColor(line) }, LinearLayout.LayoutParams(-1, dp(1)))
        root.addView(bottom)
        setContentView(root)
    }

    private fun navItem(label: String, action: () -> Unit) = text(label, 12f, muted, true).apply {
        gravity = Gravity.CENTER; setOnClickListener { action() }
    }
    private fun updateNav(page: String) {
        currentPage = page
        listOf("home" to navHome, "offers" to navOffers, "settings" to navSettings).forEach { (key, view) -> view.setTextColor(if (key == page) teal else muted) }
    }
    private fun reset(title: String, subtitle: String? = null, page: String = currentPage) {
        content.removeAllViews(); updateNav(page)
        if (title.isNotBlank()) content.addView(text(title, 25f, ink, true), params(bottom = 4))
        if (subtitle != null) content.addView(text(subtitle, 14f, muted, false), params(bottom = 18))
    }
    private fun showHome() {
        reset("Ride Fare Filter", "Only the offers that meet your rules.", "home")
        val enabled = isAccessibilityEnabled()
        val status = card()
        status.addView(text(if (enabled) "●  Accessibility enabled" else "●  Accessibility setup needed", 15f, if (enabled) teal else orange, true))
        status.addView(text(if (enabled) "Service is active and monitoring supported screens." else "Enable the service to detect readable ride offers.", 13f, muted, false), params(top = 5))
        status.addView(button("Open accessibility settings", false) { explainAccessibility() }, params(top = 12))
        content.addView(status, params(bottom = 14))

        val fare = card(); fare.addView(text("Minimum fare", 16f, ink, true)); fare.addView(text("Only offers at or above this amount qualify.", 13f, muted, false), params(top = 4, bottom = 10))
        val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        row.addView(text("₹", 18f, teal, true), LinearLayout.LayoutParams(dp(28), -2))
        val input = EditText(this).apply { setSingleLine(true); textSize = 17f; setTextColor(ink); setHintTextColor(muted); hint = "200"; inputType = android.text.InputType.TYPE_CLASS_NUMBER; setText(prefs.getInt("minimum_fare", 200).toString()); background = outlineBg(); setPadding(dp(12), dp(10), dp(12), dp(10)) }
        row.addView(input, LinearLayout.LayoutParams(0, dp(48), 1f))
        fare.addView(row)
        fare.addView(button("Save minimum fare", true) {
            val value = input.text.toString().toIntOrNull()
            if (value == null || value < 1) input.error = "Enter an amount greater than zero" else { prefs.edit().putInt("minimum_fare", value).apply(); toast("Minimum fare saved: ₹$value") }
        }, params(top = 10))
        content.addView(fare, params(bottom = 14))

        val auto = card(); auto.addView(text("Auto Accept", 16f, ink, true))
        val switchRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; setPadding(0, dp(8), 0, dp(4)) }
        switchRow.addView(text("Automatically tap a visible Accept button", 14f, ink, false), LinearLayout.LayoutParams(0, -2, 1f))
        val toggle = Switch(this).apply { isChecked = prefs.getBoolean("auto_accept_enabled", false); setOnCheckedChangeListener { _, checked -> prefs.edit().putBoolean("auto_accept_enabled", checked).apply(); toast(if (checked) "Auto Accept enabled" else "Auto Accept disabled") } }
        switchRow.addView(toggle); auto.addView(switchRow)
        auto.addView(text("Experimental. Rapido screen layouts can change. Always verify the ride in the driver app.", 12f, muted, false))
        content.addView(auto, params(bottom = 18))

        content.addView(sectionTitle("Supported apps"), params(bottom = 4))
        appToggle("Rapido Captain", "app_rapido_enabled", true)
        appToggle("Uber Driver", "app_uber_enabled", true)
        appToggle("Ola Driver", "app_ola_enabled", true)
        content.addView(button("View recent offers", false) { showOffers() }, params(top = 12, bottom = 8))
        content.addView(button("Send test notification", false) { FareNotifications.show(this, "Test notification", "Ride Fare Filter notifications are working.") }, params(bottom = 8))
        content.addView(text("Note: notifications use Android's system layout. This app sets the notification accent and text, but Android controls the final appearance.", 12f, muted, false), params(top = 6))
    }

    private fun appToggle(label: String, key: String, default: Boolean) {
        val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; setPadding(dp(2), dp(12), dp(2), dp(12)) }
        val labels = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        labels.addView(text(label, 15f, ink, true)); labels.addView(text(if (prefs.getBoolean(key, default)) "Monitoring enabled" else "Monitoring paused", 12f, muted, false), params(top = 3))
        row.addView(labels, LinearLayout.LayoutParams(0, -2, 1f))
        row.addView(Switch(this).apply { isChecked = prefs.getBoolean(key, default); setOnCheckedChangeListener { _, checked -> prefs.edit().putBoolean(key, checked).apply(); labels.getChildAt(1).let { (it as TextView).text = if (checked) "Monitoring enabled" else "Monitoring paused" } } })
        content.addView(row); content.addView(View(this).apply { setBackgroundColor(line) }, LinearLayout.LayoutParams(-1, dp(1)))
    }

    private fun showOffers() {
        reset("Recent offers", "Qualifying offers detected on supported driver screens.", "offers")
        val box = card(); box.gravity = Gravity.CENTER
        box.addView(text("▤", 38f, muted, true).apply { gravity = Gravity.CENTER })
        box.addView(text("No qualifying offers yet", 17f, ink, true).apply { gravity = Gravity.CENTER }, params(top = 10))
        box.addView(text("Eligible offers will appear here when a supported driver app exposes readable fare details.", 13f, muted, false).apply { gravity = Gravity.CENTER }, params(top = 8))
        content.addView(box)
        content.addView(text("Example", 13f, muted, true), params(top = 20, bottom = 8))
        val sample = card(); sample.addView(text("Rapido Captain  ·  Example only", 14f, ink, true)); sample.addView(text("₹240   •   Above minimum", 13f, teal, true), params(top = 6)); sample.addView(text("Live offer history is not saved in this UI build yet.", 12f, muted, false), params(top = 4)); content.addView(sample)
    }

    private fun showSettings() {
        reset("Settings", "Manage permissions and app preferences.", "settings")
        val permissions = card(); permissions.addView(text("Required permissions", 17f, ink, true)); permissions.addView(text("These permissions let the app inspect supported driver screens and show fare alerts.", 13f, muted, false), params(top = 6, bottom = 10))
        settingsRow(permissions, "Accessibility service", if (isAccessibilityEnabled()) "Enabled" else "Not enabled", "Open settings") { startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)) }
        settingsRow(permissions, "Notifications", if (Build.VERSION.SDK_INT < 33 || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) "Allowed or not required" else "Not allowed", "Open settings") { startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))) }
        content.addView(permissions, params(bottom = 14))
        val auto = card(); auto.addView(text("Auto Accept", 17f, ink, true)); auto.addView(text("Only attempts a tap when enabled, a fare meets your minimum, and an accessible Accept button is visible. A tap does not guarantee that the platform accepted the ride.", 13f, muted, false), params(top = 6)); auto.addView(button(if (prefs.getBoolean("auto_accept_enabled", false)) "Turn Auto Accept off" else "Review Auto Accept settings", false) { showHome() }, params(top = 10)); content.addView(auto, params(bottom = 14))
        val license = card(); license.addView(text("License access", 17f, ink, true)); license.addView(text("The one-key / one-device activation screen is a UI placeholder. Secure activation requires a server-side license API; a local-only key check can be bypassed.", 13f, muted, false), params(top = 6)); license.addView(button("Open license activation screen", true) { showLicense() }, params(top = 10)); content.addView(license, params(bottom = 14))
        content.addView(button("Send test notification", false) { FareNotifications.show(this, "Test notification", "Ride Fare Filter notifications are working.") })
    }

    private fun showLicense() {
        reset("Activate access", "Enter the one-time key provided by the seller.", "settings")
        val card = card(); card.gravity = Gravity.CENTER_HORIZONTAL
        card.addView(text("◇", 42f, teal, true).apply { gravity = Gravity.CENTER })
        card.addView(text("Enter your license key", 18f, ink, true).apply { gravity = Gravity.CENTER }, params(top = 8))
        card.addView(text("One key · One device · Expiry starts on activation", 13f, muted, false).apply { gravity = Gravity.CENTER }, params(top = 6, bottom = 14))
        val input = EditText(this).apply { setSingleLine(true); hint = "RFF-XXXX-XXXX-XXXX"; textSize = 15f; setTextColor(ink); background = outlineBg(); setPadding(dp(12), dp(10), dp(12), dp(10)) }
        card.addView(input, LinearLayout.LayoutParams(-1, dp(50)))
        card.addView(button("Activate key", true) { AlertDialog.Builder(this).setTitle("Server setup required").setMessage("This screen is ready for the UI, but key activation is not secure until a license API is connected. Do not accept or unlock keys using only local app code.").setPositiveButton("OK", null).show() }, params(top = 12))
        content.addView(card)
    }

    private fun settingsRow(parent: LinearLayout, title: String, status: String, actionText: String, action: () -> Unit) {
        val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; setPadding(0, dp(10), 0, dp(10)) }
        val column = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }; column.addView(text(title, 14f, ink, true)); column.addView(text(status, 12f, if (status == "Enabled") teal else muted, false), params(top = 3)); row.addView(column, LinearLayout.LayoutParams(0, -2, 1f)); row.addView(button(actionText, false, action), LinearLayout.LayoutParams(-2, dp(42))); parent.addView(row)
    }
    private fun explainAccessibility() { AlertDialog.Builder(this).setTitle("Enable Ride Fare Filter").setMessage("Open Accessibility settings, select Ride Fare Filter, and enable the service. It reads visible text in supported driver apps to detect offers.").setPositiveButton("Open settings") { _, _ -> startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)) }.setNegativeButton("Cancel", null).show() }
    private fun isAccessibilityEnabled(): Boolean {
        val manager = getSystemService(ACCESSIBILITY_SERVICE) as AccessibilityManager
        val enabled = Settings.Secure.getString(contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES).orEmpty()
        return manager.isEnabled && enabled.contains(packageName, ignoreCase = true)
    }
    private fun card() = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(16), dp(16), dp(16), dp(16)); background = rounded(surface, 14); elevation = dp(1).toFloat() }
    private fun sectionTitle(value: String) = text(value, 17f, ink, true)
    private fun text(value: String, size: Float, color: Int, bold: Boolean) = TextView(this).apply { text = value; textSize = size; setTextColor(color); if (bold) typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL) else typeface = Typeface.create("sans-serif", Typeface.NORMAL) }
    private fun button(value: String, primary: Boolean, action: () -> Unit) = Button(this).apply { text = value; textSize = 14f; isAllCaps = false; minHeight = dp(44); setTextColor(if (primary) Color.WHITE else teal); background = rounded(if (primary) teal else paleTeal, 9); setPadding(dp(12), dp(4), dp(12), dp(4)); setOnClickListener { action() } }
    private fun outlineBg() = GradientDrawable().apply { setColor(surface); setCornerRadius(dp(8).toFloat()); setStroke(dp(1), line) }
    private fun rounded(color: Int, radius: Int) = GradientDrawable().apply { setColor(color); cornerRadius = dp(radius).toFloat() }
    private fun params(top: Int = 0, bottom: Int = 0) = LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(top); bottomMargin = dp(bottom) }
    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()
    private fun toast(s: String) = Toast.makeText(this, s, Toast.LENGTH_SHORT).show()
    override fun onResume() { super.onResume(); if (::content.isInitialized && currentPage == "home") showHome() }
}
