#!/usr/bin/env bash
# Generate a Google Play upload keystore (PKCS12) and a gitignored android/keystore.properties file.
# Never commits secrets. Back up the generated keystore and passwords in your password manager.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
ANDROID_DIR="${APP_ROOT}/android"

KEYSTORE_PATH="${ANDROID_DIR}/upload-keystore.jks"
PROPERTIES_PATH="${ANDROID_DIR}/keystore.properties"
KEY_ALIAS="upload"
VALIDITY_DAYS="10000"
KEY_SIZE="4096"
DNAME=""
STORE_PASSWORD="${NITRO_UPLOAD_STORE_PASSWORD:-}"
KEY_PASSWORD="${NITRO_UPLOAD_KEY_PASSWORD:-}"
FORCE="false"
SKIP_PROPERTIES="false"

usage() {
  cat <<'EOF'
Usage: bash scripts/generate-android-keystore.sh [options]

Generates an Android upload keystore and writes gitignored android/keystore.properties.

Options:
  --keystore <path>        Output keystore path (default: android/upload-keystore.jks)
  --alias <name>           Key alias inside the keystore (default: upload)
  --dname <dn>             Distinguished Name for non-interactive runs
                           Example: "CN=Your App, OU=Mobile, O=Your Org, L=Austin, ST=TX, C=US"
  --validity <days>        Certificate validity in days (default: 10000)
  --keysize <bits>         RSA key size (default: 4096)
  --store-password <pw>    Keystore password (or set NITRO_UPLOAD_STORE_PASSWORD)
  --key-password <pw>      Key password (defaults to store password; or set NITRO_UPLOAD_KEY_PASSWORD)
  --no-properties          Create the keystore only; do not write android/keystore.properties
  --force                  Overwrite an existing keystore or keystore.properties
  -h, --help               Show this help text
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --keystore)
      KEYSTORE_PATH="$2"
      shift 2
      ;;
    --alias)
      KEY_ALIAS="$2"
      shift 2
      ;;
    --dname)
      DNAME="$2"
      shift 2
      ;;
    --validity)
      VALIDITY_DAYS="$2"
      shift 2
      ;;
    --keysize)
      KEY_SIZE="$2"
      shift 2
      ;;
    --store-password)
      STORE_PASSWORD="$2"
      shift 2
      ;;
    --key-password)
      KEY_PASSWORD="$2"
      shift 2
      ;;
    --no-properties)
      SKIP_PROPERTIES="true"
      shift
      ;;
    --force)
      FORCE="true"
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

if ! command -v keytool >/dev/null 2>&1; then
  echo "Error: keytool not found on PATH. Install a JDK (e.g. Temurin 17+) or Android Studio." >&2
  exit 1
fi

# Resolve relative keystore paths against the app root so behavior is predictable from any cwd.
if [[ "${KEYSTORE_PATH}" != /* ]]; then
  KEYSTORE_PATH="${APP_ROOT}/${KEYSTORE_PATH}"
fi

if [[ -e "${KEYSTORE_PATH}" && "${FORCE}" != "true" ]]; then
  echo "Refusing to overwrite existing keystore: ${KEYSTORE_PATH}" >&2
  echo "Pass --force only if you intentionally want to replace it." >&2
  exit 1
fi

if [[ "${SKIP_PROPERTIES}" != "true" && -e "${PROPERTIES_PATH}" && "${FORCE}" != "true" ]]; then
  echo "Refusing to overwrite existing properties file: ${PROPERTIES_PATH}" >&2
  echo "Pass --force or --no-properties." >&2
  exit 1
fi

if [[ -z "${STORE_PASSWORD}" ]]; then
  read -rsp "Enter keystore password (min 6 characters): " STORE_PASSWORD
  echo
  read -rsp "Confirm keystore password: " STORE_PASSWORD_CONFIRM
  echo
  if [[ "${STORE_PASSWORD}" != "${STORE_PASSWORD_CONFIRM}" ]]; then
    echo "Error: Passwords do not match." >&2
    exit 1
  fi
fi

if [[ ${#STORE_PASSWORD} -lt 6 ]]; then
  echo "Error: Keystore password must be at least 6 characters." >&2
  exit 1
fi

if [[ -z "${KEY_PASSWORD}" ]]; then
  KEY_PASSWORD="${STORE_PASSWORD}"
fi

mkdir -p "$(dirname "${KEYSTORE_PATH}")"
if [[ "${FORCE}" == "true" && -e "${KEYSTORE_PATH}" ]]; then
  rm -f "${KEYSTORE_PATH}"
fi

KEYTOOL_ARGS=(
  -genkeypair
  -v
  -storetype PKCS12
  -keystore "${KEYSTORE_PATH}"
  -alias "${KEY_ALIAS}"
  -keyalg RSA
  -keysize "${KEY_SIZE}"
  -validity "${VALIDITY_DAYS}"
  -storepass "${STORE_PASSWORD}"
  -keypass "${KEY_PASSWORD}"
)

if [[ -n "${DNAME}" ]]; then
  KEYTOOL_ARGS+=(-dname "${DNAME}")
fi

keytool "${KEYTOOL_ARGS[@]}"
chmod 600 "${KEYSTORE_PATH}"

if [[ "${SKIP_PROPERTIES}" != "true" ]]; then
  # Prefer a path relative to android/ when the keystore lives inside android/.
  PROP_STORE_FILE="${KEYSTORE_PATH}"
  if [[ "${KEYSTORE_PATH}" == "${ANDROID_DIR}/"* ]]; then
    PROP_STORE_FILE="${KEYSTORE_PATH#"${ANDROID_DIR}/"}"
  fi

  # Escape backslashes and leading spaces for Java .properties format.
  escape_prop() {
    local val="$1"
    val="${val//\\/\\\\}"
    val="${val//:/\\:}"
    val="${val//=/\\=}"
    printf '%s' "${val}"
  }

  umask 077
  cat > "${PROPERTIES_PATH}" <<EOF
# Local Android release signing config (gitignored; never commit).
storeFile=$(escape_prop "${PROP_STORE_FILE}")
storePassword=$(escape_prop "${STORE_PASSWORD}")
keyAlias=$(escape_prop "${KEY_ALIAS}")
keyPassword=$(escape_prop "${KEY_PASSWORD}")
EOF
  chmod 600 "${PROPERTIES_PATH}"
fi

echo
echo "Upload keystore created at: ${KEYSTORE_PATH}"
if [[ "${SKIP_PROPERTIES}" != "true" ]]; then
  echo "Wrote local signing config: ${PROPERTIES_PATH}"
fi
echo
echo "Next steps:"
echo "  1. Back up ${KEYSTORE_PATH}, alias '${KEY_ALIAS}', and both passwords in your password manager."
echo "     If you lose the upload key, you must request an upload key reset in Google Play Console."
echo "  2. Verify neither file is tracked by git: git status"
echo "  3. For GitHub Actions CI, encode the keystore and set these repository secrets:"
echo "       NITRO_UPLOAD_STORE_BASE64   -> base64 -i \"${KEYSTORE_PATH}\" | tr -d '\\n'"
echo "       NITRO_UPLOAD_STORE_PASSWORD -> (your store password)"
echo "       NITRO_UPLOAD_KEY_ALIAS      -> ${KEY_ALIAS}"
echo "       NITRO_UPLOAD_KEY_PASSWORD   -> (your key password)"
