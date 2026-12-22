package com.ridepilot.driver.store

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Supplies the encryption key for the on-device MMKV database (settings, rides, expenses).
 *
 * The 16-character data key is random, generated on first launch, and stored only in wrapped form:
 * AES-GCM encrypted with a non-exportable key that lives in the Android Keystore. If the Keystore
 * is unusable on a device the key is kept unwrapped and `protected = false` is reported to the UI
 * so the Privacy screen can say so honestly.
 */
object SecureKey {
    private const val ALIAS = "ridepilot_storage_wrap_v1"
    private const val PREFS = "ridepilot_secure"
    private const val WRAPPED = "wrapped"
    private const val PLAIN = "plain"

    data class Result(val key: String, val hardwareProtected: Boolean)

    @Synchronized
    fun getOrCreate(ctx: Context): Result {
        val prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        prefs.getString(WRAPPED, null)?.let { w ->
            runCatching { return Result(unwrap(w), true) }
            // Wrapped key unreadable (Keystore reset). Fall through and mint a new one: old data is unrecoverable by design.
            prefs.edit().remove(WRAPPED).apply()
        }
        prefs.getString(PLAIN, null)?.let { return Result(it, false) }

        val key = randomKey()
        return try {
            prefs.edit().putString(WRAPPED, wrap(key)).apply()
            Result(key, true)
        } catch (_: Throwable) {
            prefs.edit().putString(PLAIN, key).apply()
            Result(key, false)
        }
    }

    private fun randomKey(): String {
        val bytes = ByteArray(12)
        SecureRandom().nextBytes(bytes)
        return Base64.encodeToString(bytes, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING).take(16)
    }

    private fun secretKey(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getKey(ALIAS, null) as? SecretKey)?.let { return it }
        val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        gen.init(
            KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build(),
        )
        return gen.generateKey()
    }

    private fun wrap(plain: String): String {
        val c = Cipher.getInstance("AES/GCM/NoPadding")
        c.init(Cipher.ENCRYPT_MODE, secretKey())
        val ct = c.doFinal(plain.toByteArray(Charsets.UTF_8))
        return Base64.encodeToString(c.iv, Base64.NO_WRAP) + ":" + Base64.encodeToString(ct, Base64.NO_WRAP)
    }

    private fun unwrap(wrapped: String): String {
        val (iv, ct) = wrapped.split(':').let { Base64.decode(it[0], Base64.NO_WRAP) to Base64.decode(it[1], Base64.NO_WRAP) }
        val c = Cipher.getInstance("AES/GCM/NoPadding")
        c.init(Cipher.DECRYPT_MODE, secretKey(), GCMParameterSpec(128, iv))
        return String(c.doFinal(ct), Charsets.UTF_8)
    }
}
