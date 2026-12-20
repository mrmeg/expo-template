internal import CryptoKit
internal import Foundation

enum UpdateVerificationError: Error, LocalizedError {
  case invalidPublicKey(String)
  case invalidSignature(String)
  case missingSignature
  case signatureMismatch
  case hashMismatch(expected: String, actual: String, label: String)
  case sizeMismatch(expected: Int64, actual: Int64, label: String)

  var errorDescription: String? {
    switch self {
    case .invalidPublicKey(let detail):
      return "Invalid Ed25519 public key: \(detail)"
    case .invalidSignature(let detail):
      return "Invalid Ed25519 signature: \(detail)"
    case .missingSignature:
      return "Manifest signature is required when a public key is configured."
    case .signatureMismatch:
      return "Manifest Ed25519 signature verification failed."
    case .hashMismatch(let expected, let actual, let label):
      return "SHA-256 mismatch for \(label): expected \(expected), got \(actual)."
    case .sizeMismatch(let expected, let actual, let label):
      return "Size mismatch for \(label): expected \(expected) bytes, got \(actual) bytes."
    }
  }
}

/// Cryptographic verification helpers using Apple CryptoKit (SHA-256 and Ed25519).
enum UpdateVerifier {
  /// ASN.1 SubjectPublicKeyInfo header for a 32-byte Ed25519 public key.
  private static let ed25519SpkiPrefix: [UInt8] = [
    0x30, 0x2A, 0x30, 0x05, 0x06, 0x03, 0x2B, 0x65, 0x70, 0x03, 0x21, 0x00,
  ]

  static func sha256Hex(of data: Data) -> String {
    let digest = SHA256.hash(data: data)
    return digest.map { String(format: "%02x", $0) }.joined()
  }

  static func sha256Hex(ofFileAt url: URL) throws -> (hash: String, size: Int64) {
    let handle = try FileHandle(forReadingFrom: url)
    defer { try? handle.close() }
    var hasher = SHA256()
    var totalSize: Int64 = 0
    while true {
      let chunk = try handle.read(upToCount: 65_536) ?? Data()
      if chunk.isEmpty { break }
      hasher.update(data: chunk)
      totalSize += Int64(chunk.count)
    }
    let digest = hasher.finalize()
    let hex = digest.map { String(format: "%02x", $0) }.joined()
    return (hex, totalSize)
  }

  static func verifySHA256(fileAt url: URL, expectedHex: String, expectedSize: Int64?, label: String) throws {
    let normalizedExpected = expectedHex.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    let (actualHex, actualSize) = try sha256Hex(ofFileAt: url)
    if let expectedSize, actualSize != expectedSize {
      throw UpdateVerificationError.sizeMismatch(expected: expectedSize, actual: actualSize, label: label)
    }
    if actualHex != normalizedExpected {
      throw UpdateVerificationError.hashMismatch(expected: normalizedExpected, actual: actualHex, label: label)
    }
  }

  /// Accepts either a raw 32-byte Ed25519 public key or a 44-byte SPKI DER-encoded Ed25519 public key.
  static func decodeRawPublicKey(base64: String) throws -> Data {
    let cleaned = base64
      .replacingOccurrences(of: "-----BEGIN PUBLIC KEY-----", with: "")
      .replacingOccurrences(of: "-----END PUBLIC KEY-----", with: "")
      .components(separatedBy: .whitespacesAndNewlines)
      .joined()
    guard let decoded = Data(base64Encoded: cleaned) else {
      throw UpdateVerificationError.invalidPublicKey("value is not valid base64")
    }
    if decoded.count == 32 {
      return decoded
    }
    if decoded.count == 44 && decoded.prefix(ed25519SpkiPrefix.count).elementsEqual(ed25519SpkiPrefix) {
      return Data(decoded.suffix(32))
    }
    throw UpdateVerificationError.invalidPublicKey(
      "expected 32-byte raw or 44-byte SPKI DER key, got \(decoded.count) bytes"
    )
  }

  static func verifyEd25519(message: Data, signatureBase64: String, publicKeyBase64: String) throws -> Bool {
    let rawKey = try decodeRawPublicKey(base64: publicKeyBase64)
    let cleanedSig = signatureBase64.components(separatedBy: .whitespacesAndNewlines).joined()
    guard let signature = Data(base64Encoded: cleanedSig), signature.count == 64 else {
      throw UpdateVerificationError.invalidSignature("expected 64-byte base64 Ed25519 signature")
    }
    let publicKey = try Curve25519.Signing.PublicKey(rawRepresentation: rawKey)
    return publicKey.isValidSignature(signature, for: message)
  }
}
