package com.margelo.nitro.app.host

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Values encrypted with AES-GCM under a key that never leaves the Android Keystore, stored as Base64 in
 * private SharedPreferences. Runs on the caller's thread; HybridHost uses one background thread.
 */
internal object SecureStore {
  private const val KEYSTORE = "AndroidKeyStore"
  private const val KEY_ALIAS = "app.host.securestore"
  private const val PREFERENCES = "app.host.securestore"
  private const val TRANSFORMATION = "AES/GCM/NoPadding"
  private const val TAG_BITS = 128

  fun get(context: Context, key: String): String? {
    val stored = preferences(context).getString(key, null) ?: return null
    val bytes = Base64.decode(stored, Base64.NO_WRAP)
    val ivLength = bytes[0].toInt()
    val iv = bytes.copyOfRange(1, 1 + ivLength)
    val cipherText = bytes.copyOfRange(1 + ivLength, bytes.size)
    val cipher = Cipher.getInstance(TRANSFORMATION)
    cipher.init(Cipher.DECRYPT_MODE, secretKey(), GCMParameterSpec(TAG_BITS, iv))
    cipher.updateAAD(key.toByteArray(Charsets.UTF_8))
    return String(cipher.doFinal(cipherText), Charsets.UTF_8)
  }

  fun set(context: Context, key: String, value: String) {
    val cipher = Cipher.getInstance(TRANSFORMATION)
    cipher.init(Cipher.ENCRYPT_MODE, secretKey())
    cipher.updateAAD(key.toByteArray(Charsets.UTF_8))
    val cipherText = cipher.doFinal(value.toByteArray(Charsets.UTF_8))
    val iv = cipher.iv
    val bytes = ByteArray(1 + iv.size + cipherText.size)
    bytes[0] = iv.size.toByte()
    iv.copyInto(bytes, 1)
    cipherText.copyInto(bytes, 1 + iv.size)
    val committed = preferences(context).edit().putString(key, Base64.encodeToString(bytes, Base64.NO_WRAP)).commit()
    check(committed) { "Secure store could not save $key." }
  }

  fun remove(context: Context, key: String) {
    val committed = preferences(context).edit().remove(key).commit()
    check(committed) { "Secure store could not remove $key." }
  }

  /** The raw stored string, for tests that check the value is not kept in plain text. */
  fun storedForm(context: Context, key: String): String? = preferences(context).getString(key, null)

  private fun preferences(context: Context) =
    context.applicationContext.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)

  private fun secretKey(): SecretKey {
    val store = KeyStore.getInstance(KEYSTORE).apply { load(null) }
    (store.getEntry(KEY_ALIAS, null) as? KeyStore.SecretKeyEntry)?.let { return it.secretKey }
    val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE)
    val spec = KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
      .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
      .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
      .setKeySize(256)
      .build()
    generator.init(spec)
    return generator.generateKey()
  }
}
