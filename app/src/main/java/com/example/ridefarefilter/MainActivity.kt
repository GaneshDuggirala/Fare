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
import android.view.accessibility.AccessibilityManager
import android.widget.*
import android.text.InputType

class MainActivity : Activity() {
    private val pageBg = Color.rgb(10, 18, 32)
    private val cardBg = Color.rgb(22, 34, 53)
    private val accent = Color.rgb(45, 220, 184)
    private val primaryText = Color.rgb(244, 247, 252)
    private val secondaryText = Color.rgb(166, 181, 202)

    private lateinit var serviceStatus: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        window.statusBarColor = pageBg
        window.navigationBarColor = pageBg

        val prefs = getSharedPreferences("ride_filter", MODE_PRIVATE)

        val scroll = ScrollView(this).apply {
            setBackgroundColor(pageBg)
        }

        val page = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(24), dp(20), dp(28))
        }

        scroll.addView(page)

        val brand = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }

        val logo = TextView(this).apply {
            text = "R"
            textSize = 25f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(pageBg)
            gravity = Gravity.CENTER
            background = rounded(accent, 16)
        }

        brand.addView(logo, LinearLayout.LayoutParams(dp(54), dp(54)))

        val brandWords = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(12), 0, 0, 0)
        }

        brandWords.addView(label("RIDE FARE FILTER", 13f, accent, true))
        brandWords.addView(label("Driver companion", 14f, secondaryText, false))
        brand.addView(brandWords)
        page.addView(brand)

        page.addView(
            label("Your rides.\nYour rules.", 32f, primaryText, true).apply {
                setPadding(0, dp(22), 0, dp(8))
            }
        )

        page.addView(
            label(
                "Choose a minimum fare and manage the driver apps you want to monitor.",
                15f,
                secondaryText,
                false
            ).apply {
                setPadding(0, 0, 0, dp(18))
            }
        )

        // Accessibility status
        val statusCard = card()

        statusCard.addView(label("SERVICE STATUS", 12f, secondaryText, true))

        serviceStatus = label(
            "Checking Accessibility Service…",
            16f,
            primaryText,
            true
        ).apply {
            setPadding(0, dp(10), 0, dp(12))
        }

        statusCard.addView(serviceStatus)

        statusCard.addView(
            button("Enable / check Accessibility", false) {
                AlertDialog.Builder(this)
                    .setTitle("Enable Ride Fare Filter")
                    .setMessage(
                        "Accessibility permission lets this app inspect visible text " +
                        "in supported driver apps. If Auto Accept is enabled, it may " +
                        "attempt to tap a clearly labelled Accept button when a fare " +
                        "meets your minimum. This feature is experimental."
                    )
                    .setPositiveButton("Open settings") { _, _ ->
                        startActivity(
                            Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)
                        )
                    }
                    .setNegativeButton("Cancel", null)
                    .show()
            }
        )

        page.addView(statusCard)

        // Minimum fare
        val fareCard = card()

        fareCard.addView(label("MINIMUM FARE", 12f, secondaryText, true))

        fareCard.addView(
            label(
                "Only fares at or above this amount qualify.",
                14f,
                primaryText,
                false
            ).apply {
                setPadding(0, dp(7), 0, dp(12))
            }
        )

        val fareInput = EditText(this).apply {
            setSingleLine(true)
            hint = "Example: 200"
            setHintTextColor(secondaryText)
            setTextColor(primaryText)
            textSize = 20f
            inputType = InputType.TYPE_CLASS_NUMBER
            setText(prefs.getInt("minimum_fare", 200).toString())
            background = rounded(Color.rgb(32, 47, 69), 12)
            setPadding(dp(14), dp(12), dp(14), dp(12))
        }

        fareCard.addView(
            fareInput,
            LinearLayout.LayoutParams(-1, -2).apply {
                bottomMargin = dp(12)
            }
        )

        fareCard.addView(
            button("Save minimum fare", true) {
                val amount = fareInput.text.toString().toIntOrNull()

                if (amount == null || amount !in 1..10000) {
                    fareInput.error = "Enter an amount from ₹1 to ₹10,000"
                } else {
                    prefs.edit()
                        .putInt("minimum_fare", amount)
                        .apply()

                    Toast.makeText(
                        this,
                        "Minimum fare saved: ₹$amount",
                        Toast.LENGTH_SHORT
                    ).show()
                }
            }
        )

        page.addView(fareCard)

        // Auto Accept
        val autoCard = card()

        autoCard.addView(label("AUTO ACCEPT", 12f, secondaryText, true))

        val autoSwitch = Switch(this).apply {
            text = "Auto Accept eligible offers"
            textSize = 17f
            setTextColor(primaryText)

            isChecked = prefs.getBoolean("auto_accept_enabled", false)

            setPadding(0, dp(10), 0, dp(8))

            setOnCheckedChangeListener { _, checked ->
                prefs.edit()
                    .putBoolean("auto_accept_enabled", checked)
                    .apply()

                Toast.makeText(
                    this@MainActivity,
                    if (checked) "Auto Accept ON" else "Auto Accept OFF",
                    Toast.LENGTH_SHORT
                ).show()
            }
        }

        autoCard.addView(autoSwitch)

        autoCard.addView(
            label(
                "OFF by default. When ON, the app attempts to tap a visible, " +
                "clearly labelled Accept button after detecting a fare at or " +
                "above your minimum. It cannot guarantee that a ride is accepted.",
                13f,
                secondaryText,
                false
            )
        )

        page.addView(autoCard)

        // Driver apps
        val appsCard = card()

        appsCard.addView(label("DRIVER APPS", 12f, secondaryText, true))

        appsCard.addView(appSwitch("Rapido Captain", "rapido_enabled", prefs))
        appsCard.addView(appSwitch("Uber Driver", "uber_enabled", prefs))
        appsCard.addView(appSwitch("Ola Driver", "ola_enabled", prefs))

        page.addView(appsCard)

        // Quick setup
        val toolsCard = card()

        toolsCard.addView(label("QUICK SETUP", 12f, secondaryText, true))

        toolsCard.addView(
            button("Open notification settings", false) {
                startActivity(
                    Intent(
                        Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.parse("package:$packageName")
                    )
                )
            }
        )

        toolsCard.addView(
            button("Send test notification", false) {
                FareNotifications.show(
                    this,
                    "Test fare alert",
                    "Notifications work. Minimum fare: ₹" +
                        prefs.getInt("minimum_fare", 200) + "."
                )
            }
        )

        page.addView(toolsCard)

        page.addView(
            label(
                "Important: fare detection depends on the text exposed by each app. " +
                "This is not an official feature of Rapido, Uber, or Ola. Screen " +
                "changes may cause missed or incorrect actions. Test while parked " +
                "and confirm each ride in its driver app.",
                13f,
                secondaryText,
                false
            ).apply {
                setPadding(dp(2), dp(4), dp(2), 0)
            }
        )

        setContentView(scroll)

        refreshServiceStatus()

        if (
            Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            requestPermissions(
                arrayOf(Manifest.permission.POST_NOTIFICATIONS),
                100
            )
        }
    }

    override fun onResume() {
        super.onResume()

        if (::serviceStatus.isInitialized) {
            refreshServiceStatus()
        }
    }

    private fun refreshServiceStatus() {
        val enabled = try {
            val manager =
                getSystemService(ACCESSIBILITY_SERVICE) as AccessibilityManager

            val enabledList = Settings.Secure.getString(
                contentResolver,
                Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
            ).orEmpty()

            manager.isEnabled &&
                enabledList.contains(
                    "$packageName/${RideOfferAccessibilityService::class.java.name}"
                )
        } catch (_: Exception) {
            false
        }

        serviceStatus.text = if (enabled) {
            "● Accessibility service is enabled"
        } else {
            "○ Accessibility service is not enabled"
        }

        serviceStatus.setTextColor(
            if (enabled) accent else Color.rgb(255, 190, 90)
        )
    }

    private fun appSwitch(
        title: String,
        key: String,
        prefs: android.content.SharedPreferences
    ): Switch {
        return Switch(this).apply {
            text = title
            textSize = 16f
            setTextColor(primaryText)

            isChecked = prefs.getBoolean(key, true)

            setPadding(0, dp(8), 0, dp(8))

            setOnCheckedChangeListener { _, checked ->
                prefs.edit().putBoolean(key, checked).apply()
            }
        }
    }

    private fun card() = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        setPadding(dp(16), dp(16), dp(16), dp(16))
        background = rounded(cardBg, 18)

        layoutParams = LinearLayout.LayoutParams(-1, -2).apply {
            bottomMargin = dp(14)
        }
    }

    private fun label(
        value: String,
        size: Float,
        color: Int,
        bold: Boolean
    ) = TextView(this).apply {
        text = value
        textSize = size
        setTextColor(color)

        if (bold) {
            typeface = Typeface.DEFAULT_BOLD
        }

        setLineSpacing(dp(2).toFloat(), 1f)
    }

    private fun button(
        title: String,
        primary: Boolean,
        action: () -> Unit
    ) = Button(this).apply {
        text = title
        textSize = 14f
        isAllCaps = false

        setTextColor(if (primary) pageBg else primaryText)

        background = rounded(
            if (primary) accent else Color.rgb(43, 59, 81),
            12
        )

        setOnClickListener { action() }

        layoutParams = LinearLayout.LayoutParams(-1, -2).apply {
            bottomMargin = dp(8)
        }
    }

    private fun rounded(color: Int, radius: Int) =
        GradientDrawable().apply {
            setColor(color)
            cornerRadius = dp(radius).toFloat()
        }

    private fun dp(value: Int): Int {
        return (value * resources.displayMetrics.density).toInt()
    }
}
