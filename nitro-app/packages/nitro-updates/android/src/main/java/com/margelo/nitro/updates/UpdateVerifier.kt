package com.margelo.nitro.updates

import android.os.Build
import android.util.Base64
import java.io.File
import java.io.FileInputStream
import java.math.BigInteger
import java.security.KeyFactory
import java.security.MessageDigest
import java.security.Signature
import java.security.spec.X509EncodedKeySpec

/** Cryptographic verification helpers for SHA-256 and RFC 8032 Ed25519 (API 26+). */
internal object UpdateVerifier {
  /** ASN.1 SubjectPublicKeyInfo header for a 32-byte Ed25519 public key. */
  private val ED25519_SPKI_PREFIX = byteArrayOf(
    0x30, 0x2A, 0x30, 0x05, 0x06, 0x03, 0x2B, 0x65, 0x70, 0x03, 0x21, 0x00,
  )

  fun sha256Hex(bytes: ByteArray): String {
    val digest = MessageDigest.getInstance("SHA-256").digest(bytes)
    return toHex(digest)
  }

  fun sha256File(file: File): Pair<String, Long> {
    val digest = MessageDigest.getInstance("SHA-256")
    val buffer = ByteArray(65_536)
    var total = 0L
    FileInputStream(file).use { input ->
      while (true) {
        val read = input.read(buffer)
        if (read <= 0) break
        digest.update(buffer, 0, read)
        total += read
      }
    }
    return toHex(digest.digest()) to total
  }

  fun verifySha256(file: File, expectedHex: String, expectedSize: Long?, label: String) {
    val normalizedExpected = expectedHex.trim().lowercase()
    val (actualHex, actualSize) = sha256File(file)
    if (expectedSize != null && actualSize != expectedSize) {
      throw IllegalArgumentException(
        "Size mismatch for $label: expected $expectedSize bytes, got $actualSize bytes."
      )
    }
    if (actualHex != normalizedExpected) {
      throw IllegalArgumentException(
        "SHA-256 mismatch for $label: expected $normalizedExpected, got $actualHex."
      )
    }
  }

  /** Accepts either a raw 32-byte Ed25519 public key or a 44-byte SPKI DER public key. */
  fun decodeRawPublicKey(base64: String): ByteArray {
    val cleaned = base64
      .replace("-----BEGIN PUBLIC KEY-----", "")
      .replace("-----END PUBLIC KEY-----", "")
      .replace(Regex("\\s+"), "")
    val decoded = Base64.decode(cleaned, Base64.DEFAULT)
    if (decoded.size == 32) return decoded
    if (decoded.size == 44 && decoded.copyOfRange(0, ED25519_SPKI_PREFIX.size).contentEquals(ED25519_SPKI_PREFIX)) {
      return decoded.copyOfRange(ED25519_SPKI_PREFIX.size, 44)
    }
    throw IllegalArgumentException(
      "Invalid Ed25519 public key: expected 32-byte raw or 44-byte SPKI DER key, got ${decoded.size} bytes."
    )
  }

  fun verifyEd25519(message: ByteArray, signatureBase64: String, publicKeyBase64: String): Boolean {
    val rawKey = decodeRawPublicKey(publicKeyBase64)
    val cleanedSig = signatureBase64.replace(Regex("\\s+"), "")
    val signatureBytes = try {
      Base64.decode(cleanedSig, Base64.DEFAULT)
    } catch (_: IllegalArgumentException) {
      return false
    }
    if (signatureBytes.size != 64) return false

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      try {
        val spki = ByteArray(ED25519_SPKI_PREFIX.size + rawKey.size)
        System.arraycopy(ED25519_SPKI_PREFIX, 0, spki, 0, ED25519_SPKI_PREFIX.size)
        System.arraycopy(rawKey, 0, spki, ED25519_SPKI_PREFIX.size, rawKey.size)
        val publicKey = KeyFactory.getInstance("Ed25519").generatePublic(X509EncodedKeySpec(spki))
        val verifier = Signature.getInstance("Ed25519")
        verifier.initVerify(publicKey)
        verifier.update(message)
        return verifier.verify(signatureBytes)
      } catch (_: Exception) {
        // Fall through to pure-Kotlin RFC 8032 verifier if the device JCA provider lacks Ed25519.
      }
    }

    return Ed25519Verifier.verify(rawKey, message, signatureBytes)
  }

  private fun toHex(bytes: ByteArray): String {
    val sb = StringBuilder(bytes.size * 2)
    for (b in bytes) {
      sb.append(String.format("%02x", b.toInt() and 0xFF))
    }
    return sb.toString()
  }
}

/**
 * Zero-dependency pure-Kotlin RFC 8032 Ed25519 signature verifier for Android API 26+.
 */
internal object Ed25519Verifier {
  private val ZERO = BigInteger.ZERO
  private val ONE = BigInteger.ONE
  private val P = BigInteger("57896044618658097711785492504343953926634992332820282019728792003956564819949")
  private val L = BigInteger("7237005577332262213973186563042994240857116359379907606001950938285454250989")
  private val D = BigInteger("37095705934669439343138083508754565189542113879843219016388785533085940283555")
  private val TWO_D = D.shiftLeft(1).mod(P)
  private val SQRT_M1 = BigInteger("19681161376707505956807079304988542015446066515923890162744021073123829784752")
  private val P_MINUS_5_DIV_8 = P.subtract(BigInteger.valueOf(5)).shiftRight(3)
  private val BASE_X = BigInteger("15112221349535400772501151409588531511454012693041857206046113283949847762202")
  private val BASE_Y = BigInteger("46316835694926478169428394003475163141307993866256225615783033603165251855960")

  private data class ExtendedPoint(
    val x: BigInteger,
    val y: BigInteger,
    val z: BigInteger,
    val t: BigInteger,
  )

  private val IDENTITY = ExtendedPoint(ZERO, ONE, ONE, ZERO)
  private val BASE_POINT = ExtendedPoint(BASE_X, BASE_Y, ONE, BASE_X.multiply(BASE_Y).mod(P))

  fun verify(publicKey: ByteArray, message: ByteArray, signature: ByteArray): Boolean {
    if (publicKey.size != 32 || signature.size != 64) return false

    val rBytes = signature.copyOfRange(0, 32)
    val sBytes = signature.copyOfRange(32, 64)
    val s = fromLittleEndian(sBytes)
    if (s >= L) return false

    val aPoint = decodePoint(publicKey) ?: return false
    val rPoint = decodePoint(rBytes) ?: return false

    val sha512 = MessageDigest.getInstance("SHA-512")
    sha512.update(rBytes)
    sha512.update(publicKey)
    sha512.update(message)
    val k = fromLittleEndian(sha512.digest()).mod(L)

    val lhs = scalarMul(BASE_POINT, s)
    val rhs = pointAdd(rPoint, scalarMul(aPoint, k))
    return pointEquals(lhs, rhs)
  }

  private fun decodePoint(encoded: ByteArray): ExtendedPoint? {
    if (encoded.size != 32) return null
    val sign = (encoded[31].toInt() ushr 7) and 1
    val yBytes = encoded.copyOf()
    yBytes[31] = (yBytes[31].toInt() and 0x7F).toByte()
    val y = fromLittleEndian(yBytes)
    if (y >= P) return null

    val y2 = y.multiply(y).mod(P)
    val u = y2.subtract(ONE).mod(P)
    val v = D.multiply(y2).add(ONE).mod(P)
    val v2 = v.multiply(v).mod(P)
    val v3 = v2.multiply(v).mod(P)
    val v7 = v3.multiply(v3).mod(P).multiply(v).mod(P)
    val uv7 = u.multiply(v7).mod(P)

    var x = u.multiply(v3).mod(P).multiply(uv7.modPow(P_MINUS_5_DIV_8, P)).mod(P)
    val vx2 = v.multiply(x).mod(P).multiply(x).mod(P)
    if (vx2 != u) {
      if (vx2 == P.subtract(u).mod(P)) {
        x = x.multiply(SQRT_M1).mod(P)
      } else {
        return null
      }
    }

    if (x == ZERO && sign == 1) return null
    if (x.testBit(0) != (sign == 1)) {
      x = P.subtract(x).mod(P)
    }

    return ExtendedPoint(x, y, ONE, x.multiply(y).mod(P))
  }

  private fun pointAdd(p1: ExtendedPoint, p2: ExtendedPoint): ExtendedPoint {
    val a = p1.y.subtract(p1.x).multiply(p2.y.subtract(p2.x)).mod(P)
    val b = p1.y.add(p1.x).multiply(p2.y.add(p2.x)).mod(P)
    val c = p1.t.multiply(TWO_D).mod(P).multiply(p2.t).mod(P)
    val d = p1.z.shiftLeft(1).multiply(p2.z).mod(P)
    val e = b.subtract(a).mod(P)
    val f = d.subtract(c).mod(P)
    val g = d.add(c).mod(P)
    val h = b.add(a).mod(P)
    return ExtendedPoint(
      x = e.multiply(f).mod(P),
      y = g.multiply(h).mod(P),
      z = f.multiply(g).mod(P),
      t = e.multiply(h).mod(P),
    )
  }

  private fun scalarMul(point: ExtendedPoint, scalar: BigInteger): ExtendedPoint {
    var result = IDENTITY
    var addend = point
    var k = scalar
    while (k.signum() > 0) {
      if (k.testBit(0)) {
        result = pointAdd(result, addend)
      }
      addend = pointAdd(addend, addend)
      k = k.shiftRight(1)
    }
    return result
  }

  private fun pointEquals(p1: ExtendedPoint, p2: ExtendedPoint): Boolean {
    val xMatch = p1.x.multiply(p2.z).mod(P) == p2.x.multiply(p1.z).mod(P)
    val yMatch = p1.y.multiply(p2.z).mod(P) == p2.y.multiply(p1.z).mod(P)
    return xMatch && yMatch
  }

  private fun fromLittleEndian(bytes: ByteArray): BigInteger {
    val bigEndian = ByteArray(bytes.size)
    for (i in bytes.indices) {
      bigEndian[bytes.size - 1 - i] = bytes[i]
    }
    return BigInteger(1, bigEndian)
  }
}
