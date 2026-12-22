package com.ridepilot.driver.bridge

import android.Manifest
import android.app.Activity
import android.content.ComponentName
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.PowerManager
import android.provider.MediaStore
import android.provider.Settings
import android.service.notification.NotificationListenerService
import android.view.HapticFeedbackConstants
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.ridepilot.driver.alert.Alerts
import com.ridepilot.driver.detect.OfferAccessibilityService
import com.ridepilot.driver.detect.OfferNotificationListener
import com.ridepilot.driver.detect.RidePilotEvents
import com.ridepilot.driver.engine.Classification
import com.ridepilot.driver.engine.Offer
import com.ridepilot.driver.engine.OfferParser
import com.ridepilot.driver.engine.Platform
import com.ridepilot.driver.engine.Source
import com.ridepilot.driver.store.Captures
import com.ridepilot.driver.store.ConfigStore
import com.ridepilot.driver.store.Health
import com.ridepilot.driver.store.OfferInbox
import com.ridepilot.driver.store.SecureKey
import org.json.JSONArray
import org.json.JSONObject

/**
 * The only JS-visible native surface. Everything is promise based and returns JSON strings so the
 * contract is trivial to mock in tests (src/native/RidePilotNative.ts).
 */
class RidePilotModule(private val rc: ReactApplicationContext) : ReactContextBaseJavaModule(rc), ActivityEventListener {
    private var pickPromise: Promise? = null

    init {
        RidePilotEvents.reactContext = rc
        rc.addActivityEventListener(this)
    }

    override fun getName() = "RidePilotNative"

    override fun invalidate() {
        rc.removeActivityEventListener(this)
        if (RidePilotEvents.reactContext === rc) RidePilotEvents.reactContext = null
        super.invalidate()
    }

    /* ---------------- platform + permission detection ---------------- */

    @ReactMethod
    fun getPlatformInfo(promise: Promise) = guard(promise) {
        val pm = rc.packageManager
        val arr = JSONArray()
        Platform.values().forEach { p ->
            var installedPkg: String? = null
            var version: String? = null
            // Any installed app that belongs to this platform's driver family, not only the known ids.
            val family = runCatching { pm.getInstalledApplications(0).map { it.packageName }.filter { Platform.fromPackage(it) == p } }.getOrDefault(emptyList())
            for (pkg in (p.packages + family)) {
                try {
                    @Suppress("DEPRECATION")
                    val info = pm.getPackageInfo(pkg, 0)
                    installedPkg = pkg
                    version = info.versionName
                    break
                } catch (_: PackageManager.NameNotFoundException) { }
            }
            arr.put(
                JSONObject().put("id", p.id).put("packageName", installedPkg ?: p.packages.first())
                    .put("installed", installedPkg != null).put("versionName", version ?: JSONObject.NULL)
                    .put("launchable", installedPkg != null && pm.getLaunchIntentForPackage(installedPkg) != null),
            )
        }
        arr.toString()
    }

    private fun isEnabledListener(cls: Class<*>): Boolean {
        val flat = Settings.Secure.getString(rc.contentResolver, "enabled_notification_listeners") ?: return false
        val me = ComponentName(rc, cls).flattenToString()
        return flat.split(':').any { it.equals(me, ignoreCase = true) }
    }

    private fun isEnabledAccessibility(): Boolean {
        val flat = Settings.Secure.getString(rc.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: return false
        val me = ComponentName(rc, OfferAccessibilityService::class.java).flattenToString()
        val short = ComponentName(rc, OfferAccessibilityService::class.java).flattenToShortString()
        return flat.split(':').any { it.equals(me, true) || it.equals(short, true) }
    }

    @ReactMethod
    fun getPermissionStatus(promise: Promise) = guard(promise) {
        val pm = rc.getSystemService(Context.POWER_SERVICE) as PowerManager
        val notif = if (Build.VERSION.SDK_INT >= 33)
            ContextCompat.checkSelfPermission(rc, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        else NotificationManagerCompat.from(rc).areNotificationsEnabled()
        JSONObject()
            .put("notificationListener", isEnabledListener(OfferNotificationListener::class.java))
            .put("accessibility", isEnabledAccessibility())
            .put("postNotifications", notif && NotificationManagerCompat.from(rc).areNotificationsEnabled())
            .put("batteryUnrestricted", pm.isIgnoringBatteryOptimizations(rc.packageName))
            .put("sdk", Build.VERSION.SDK_INT)
            .put("manufacturer", Build.MANUFACTURER ?: "")
            .put("model", Build.MODEL ?: "")
            .put("needsRestrictedSettingsStep", Build.VERSION.SDK_INT >= 33)
            .toString()
    }

    @ReactMethod
    fun openSettings(kind: String, promise: Promise) = guard(promise) {
        val intents = ArrayList<Intent>()
        when (kind) {
            "notificationListener" -> {
                if (Build.VERSION.SDK_INT >= 30) {
                    intents.add(
                        Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS).putExtra(
                            Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME,
                            ComponentName(rc, OfferNotificationListener::class.java).flattenToString(),
                        ),
                    )
                }
                intents.add(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
            }
            "accessibility" -> intents.add(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
            "appNotifications" -> intents.add(
                Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, rc.packageName),
            )
            "battery" -> {
                intents.add(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
                intents.add(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${rc.packageName}")))
            }
            "appDetails" -> intents.add(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${rc.packageName}")))
            "autostart" -> intents.addAll(autostartIntents())
            else -> if (kind.startsWith("platform:")) {
                val p = Platform.fromId(kind.removePrefix("platform:"))
                p?.packages?.forEach { intents.add(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$it"))) }
            }
        }
        val ok = intents.any { start(it) }
        ok.toString()
    }

    private fun autostartIntents(): List<Intent> = listOf(
        "com.miui.securitycenter" to "com.miui.permcenter.autostart.AutoStartManagementActivity",
        "com.coloros.safecenter" to "com.coloros.safecenter.permission.startup.StartupAppListActivity",
        "com.oppo.safe" to "com.oppo.safe.permission.startup.StartupAppListActivity",
        "com.vivo.permissionmanager" to "com.vivo.permissionmanager.activity.BgStartUpManagerActivity",
        "com.iqoo.secure" to "com.iqoo.secure.ui.phoneoptimize.AddWhiteListActivity",
        "com.huawei.systemmanager" to "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity",
        "com.samsung.android.lool" to "com.samsung.android.sm.ui.battery.BatteryActivity",
        "com.transsion.phonemaster" to "com.cyin.himgr.autostart.AutoStartActivity",
    ).map { (pkg, cls) -> Intent().setComponent(ComponentName(pkg, cls)) } +
        listOf(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${rc.packageName}")))

    private fun start(i: Intent): Boolean {
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        return try {
            if (i.resolveActivity(rc.packageManager) == null && i.component == null) false else { rc.startActivity(i); true }
        } catch (_: Exception) { false }
    }

    @ReactMethod
    fun getBatteryGuidance(promise: Promise) = guard(promise) {
        val m = (Build.MANUFACTURER ?: "").lowercase()
        val steps = ArrayList<String>()
        steps.add("Open Battery settings for RidePilot and choose Unrestricted (or Don't optimise).")
        when {
            "xiaomi" in m || "redmi" in m || "poco" in m ->
                steps.add("Xiaomi / Redmi / POCO: Security → Permissions → Autostart → enable RidePilot, and set Battery saver to No restrictions.")
            "oppo" in m || "realme" in m || "oneplus" in m ->
                steps.add("Oppo / Realme / OnePlus: Settings → Battery → App battery management → RidePilot → Allow background activity and Auto-launch.")
            "vivo" in m || "iqoo" in m ->
                steps.add("Vivo / iQOO: Settings → Battery → Background power consumption → RidePilot → Allow. Also enable Autostart.")
            "samsung" in m ->
                steps.add("Samsung: Settings → Battery → Background usage limits → remove RidePilot from Sleeping apps; add it to Never sleeping apps.")
            "huawei" in m || "honor" in m ->
                steps.add("Huawei / Honor: Settings → Apps → App launch → RidePilot → Manage manually (allow auto-launch, secondary launch, run in background).")
            "tecno" in m || "infinix" in m || "itel" in m ->
                steps.add("Tecno / Infinix / itel: Phone Master → Auto-start management → enable RidePilot.")
            else -> steps.add("If alerts stop after a while, look for \"Autostart\" or \"Background activity\" in your phone's battery settings.")
        }
        steps.add("Lock RidePilot in the recent-apps list so the system's cleaner does not close it.")
        JSONObject().put("manufacturer", Build.MANUFACTURER ?: "").put("steps", JSONArray(steps)).toString()
    }

    /** Key for the encrypted on-device database. Never logged, never leaves the process. */
    @ReactMethod
    fun getStorageKey(promise: Promise) = guard(promise) {
        val r = SecureKey.getOrCreate(rc)
        JSONObject().put("key", r.key).put("hardwareProtected", r.hardwareProtected).toString()
    }

    /* ---------------- config / inbox / health ---------------- */

    @ReactMethod
    fun syncConfig(json: String, promise: Promise) = guard(promise) {
        ConfigStore.parse(json) // validate before storing: never persist something native cannot read
        ConfigStore.save(rc, json)
        "true"
    }

    @ReactMethod
    fun drainInbox(promise: Promise) = guard(promise) { OfferInbox.drain(rc) }

    @ReactMethod
    fun getHealth(promise: Promise) = guard(promise) { Health.toJson(rc).toString() }

    @ReactMethod
    fun resetHealth(promise: Promise) = guard(promise) { Health.reset(rc); "true" }

    @ReactMethod
    fun ensureListenerBound(promise: Promise) = guard(promise) {
        if (isEnabledListener(OfferNotificationListener::class.java) && Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            NotificationListenerService.requestRebind(ComponentName(rc, OfferNotificationListener::class.java))
            "true"
        } else "false"
    }

    /* ---------------- parsing / lab ---------------- */

    /** Parses pasted text exactly like a live notification would be, without storing or alerting. */
    @ReactMethod
    fun parseText(platformId: String, text: String, promise: Promise) = guard(promise) {
        val platform = Platform.fromId(platformId) ?: Platform.RAPIDO
        val c = OfferParser.classify(platform, Source.NOTIFICATION, listOf(text), System.currentTimeMillis())
        val o = JSONObject()
        when (c) {
            is Classification.IsOffer -> o.put("kind", "offer").put("offer", c.offer.toJson())
            is Classification.Withdrawn -> o.put("kind", "withdrawn").put("reason", c.reason)
            is Classification.NotOffer -> o.put("kind", "not_offer").put("reason", c.reason)
        }
        o.toString()
    }

    @ReactMethod
    fun getCaptures(promise: Promise) = guard(promise) { Captures.list(rc) }

    @ReactMethod
    fun clearCaptures(promise: Promise) = guard(promise) { Captures.clear(rc); "true" }

    /* ---------------- app actions ---------------- */

    @ReactMethod
    fun launchPlatformApp(platformId: String, promise: Promise) = guard(promise) {
        val p = Platform.fromId(platformId)
        val intent = p?.packages?.firstNotNullOfOrNull { rc.packageManager.getLaunchIntentForPackage(it) }
        if (intent == null) "false" else { intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); rc.startActivity(intent); "true" }
    }

    @ReactMethod
    fun postAlert(channel: String, title: String, text: String, link: String, promise: Promise) = guard(promise) {
        val ch = when (channel) {
            "target" -> Alerts.CH_TARGET
            "integration" -> Alerts.CH_INTEGRATION
            else -> Alerts.CH_REVIEW
        }
        Alerts.post(rc, ch, 900 + channel.hashCode().and(0xFF), title, text, link)
        Alerts.canPost(rc).toString()
    }

    /** Runs a *clearly simulated* offer through the real pipeline so the driver can verify alerts. */
    @ReactMethod
    fun simulateOffer(platformId: String, text: String, promise: Promise) = guard(promise) {
        val p = Platform.fromId(platformId) ?: Platform.RAPIDO
        val outcome = com.ridepilot.driver.detect.OfferPipeline.handle(rc, p, Source.SIMULATION, listOf(text))
        outcome.name
    }

    @ReactMethod
    fun haptic(kind: String) {
        val v = rc.currentActivity?.window?.decorView ?: return
        val c = when (kind) {
            "success" -> if (Build.VERSION.SDK_INT >= 30) HapticFeedbackConstants.CONFIRM else HapticFeedbackConstants.VIRTUAL_KEY
            "error" -> if (Build.VERSION.SDK_INT >= 30) HapticFeedbackConstants.REJECT else HapticFeedbackConstants.LONG_PRESS
            "select" -> HapticFeedbackConstants.CLOCK_TICK
            else -> HapticFeedbackConstants.VIRTUAL_KEY
        }
        v.performHapticFeedback(c)
    }

    /* ---------------- backup / restore ---------------- */

    @ReactMethod
    fun saveToDownloads(fileName: String, mime: String, content: String, promise: Promise) = guard(promise) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val values = ContentValues().apply {
                put(MediaStore.Downloads.DISPLAY_NAME, fileName)
                put(MediaStore.Downloads.MIME_TYPE, mime)
                put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/RidePilot")
            }
            val uri = rc.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                ?: error("Could not create the file in Downloads")
            rc.contentResolver.openOutputStream(uri)?.use { it.write(content.toByteArray(Charsets.UTF_8)) }
            "Downloads/RidePilot/$fileName"
        } else {
            val dir = rc.getExternalFilesDir(null) ?: error("No storage available")
            val f = java.io.File(dir, fileName)
            f.writeText(content)
            f.absolutePath
        }
    }

    @ReactMethod
    fun pickTextFile(promise: Promise) {
        val activity = rc.currentActivity
        if (activity == null) { promise.reject("E_NO_ACTIVITY", "No foreground activity"); return }
        pickPromise?.reject("E_CANCELLED", "Superseded")
        pickPromise = promise
        val i = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
            .putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("application/json", "text/plain", "application/octet-stream"))
        try { activity.startActivityForResult(i, REQ_PICK) } catch (e: Exception) {
            pickPromise = null
            promise.reject("E_PICK", e.message, e)
        }
    }

    override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode != REQ_PICK) return
        val p = pickPromise ?: return
        pickPromise = null
        val uri = data?.data
        if (resultCode != Activity.RESULT_OK || uri == null) { p.resolve(null); return }
        try {
            val text = rc.contentResolver.openInputStream(uri)?.use { s ->
                val bytes = s.readNBytesCompat(MAX_IMPORT_BYTES + 1)
                if (bytes.size > MAX_IMPORT_BYTES) error("That file is too large to be a RidePilot backup")
                String(bytes, Charsets.UTF_8)
            }
            p.resolve(text)
        } catch (e: Exception) { p.reject("E_READ", e.message, e) }
    }

    override fun onNewIntent(intent: Intent) = Unit

    private fun java.io.InputStream.readNBytesCompat(max: Int): ByteArray {
        val out = java.io.ByteArrayOutputStream()
        val buf = ByteArray(8192)
        while (out.size() < max) {
            val n = read(buf, 0, minOf(buf.size, max - out.size()))
            if (n < 0) break
            out.write(buf, 0, n)
        }
        return out.toByteArray()
    }

    @ReactMethod fun addListener(eventName: String) = Unit
    @ReactMethod fun removeListeners(count: Double) = Unit

    private inline fun guard(promise: Promise, block: () -> String) {
        try { promise.resolve(block()) } catch (t: Throwable) {
            Health.noteError(rc, "bridge: ${t.message}")
            promise.reject("E_NATIVE", t.message ?: t.javaClass.simpleName, t)
        }
    }

    companion object {
        private const val REQ_PICK = 7301
        private const val MAX_IMPORT_BYTES = 8 * 1024 * 1024
    }
}
