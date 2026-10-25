package com.example.ridefarefilter

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.Gravity
import android.view.ViewGroup
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast

class MainActivity : Activity() {
    private lateinit var fareInput: EditText

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val prefs = getSharedPreferences("ride_filter", MODE_PRIVATE)

        val layout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(28, 32, 28, 24)
        }

        val title = TextView(this).apply {
            text = "Ride Fare Filter"
            textSize = 26f
            setPadding(0, 0, 0, 12)
        }
        val intro = TextView(this).apply {
            text = "Get a notification when visible ride-offer text contains a fare at or above your minimum. This test build does not auto-accept rides."
            textSize = 16f
            setPadding(0, 0, 0, 20)
        }
        fareInput = EditText(this).apply {
            hint = "Minimum fare in ₹ (example: 200)"
            inputType = android.text.InputType.TYPE_CLASS_NUMBER
            setText(prefs.getInt("minimum_fare", 200).toString())
        }
        val save = Button(this).apply {
            text = "Save minimum fare"
            setOnClickListener {
                val value = fareInput.text.toString().toIntOrNull()
                if (value == null || value < 1) {
                    fareInput.error = "Enter a fare greater than zero"
                } else {
                    prefs.edit().putInt("minimum_fare", value).apply()
                    Toast.makeText(this@MainActivity, "Minimum fare saved: ₹$value", Toast.LENGTH_SHORT).show()
                }
            }
        }
        val accessibility = Button(this).apply {
            text = "Enable Accessibility Service"
            setOnClickListener {
                AlertDialog.Builder(this@MainActivity)
                    .setTitle("Enable Ride Fare Filter")
                    .setMessage("Android will open Accessibility settings. Select Ride Fare Filter and turn it on. The service reads visible screen text to detect fares; it does not tap or accept rides.")
                    .setPositiveButton("Open settings") { _, _ ->
                        startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
                    }
                    .setNegativeButton("Cancel", null)
                    .show()
            }
        }
        val notification = Button(this).apply {
            text = "Open app notification settings"
            setOnClickListener {
                startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")))
            }
        }
        val test = Button(this).apply {
            text = "Send test notification"
            setOnClickListener {
                FareNotifications.show(this@MainActivity, "Test fare alert", "Test notification is working. Minimum fare: ₹${prefs.getInt("minimum_fare", 200)}")
            }
        }
        val note = TextView(this).apply {
            text = "\nTesting tips:\n• Enable the service above.\n• Open a driver app and observe an incoming offer while safely parked.\n• Detection only works when the offer's fare is exposed as readable screen text.\n• Never use this while driving. App layouts and platform rules may limit detection."
            textSize = 14f
            setPadding(0, 14, 0, 0)
        }

        listOf(title, intro, fareInput, save, accessibility, notification, test, note).forEach {
            layout.addView(it, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                bottomMargin = 10
            })
        }
        setContentView(layout)

        if (Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 100)
        }
    }
}
