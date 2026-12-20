import java.io.FileInputStream
import java.util.Properties
import org.gradle.api.GradleException

plugins {
  id("com.android.application")
  id("org.jetbrains.kotlin.android")
  id("com.margelo.nitroui")
}

val keystorePropertiesFile = rootProject.file("keystore.properties")
val keystoreProperties = Properties().apply {
  if (keystorePropertiesFile.isFile) {
    FileInputStream(keystorePropertiesFile).use { load(it) }
  }
}

fun signingProp(envName: String, propName: String): String? {
  val fromEnv = System.getenv(envName)?.trim()
  if (!fromEnv.isNullOrEmpty()) return fromEnv
  val fromFile = keystoreProperties.getProperty(propName)?.trim()
  if (!fromFile.isNullOrEmpty()) return fromFile
  return null
}

val releaseStoreFilePath = signingProp("NITRO_UPLOAD_STORE_FILE", "storeFile")
val releaseStorePassword = signingProp("NITRO_UPLOAD_STORE_PASSWORD", "storePassword")
val releaseKeyAlias = signingProp("NITRO_UPLOAD_KEY_ALIAS", "keyAlias")
val releaseKeyPassword = signingProp("NITRO_UPLOAD_KEY_PASSWORD", "keyPassword")

val releaseSigningFields = mapOf(
  "NITRO_UPLOAD_STORE_FILE / storeFile" to releaseStoreFilePath,
  "NITRO_UPLOAD_STORE_PASSWORD / storePassword" to releaseStorePassword,
  "NITRO_UPLOAD_KEY_ALIAS / keyAlias" to releaseKeyAlias,
  "NITRO_UPLOAD_KEY_PASSWORD / keyPassword" to releaseKeyPassword,
)

val hasAnyReleaseSigning = releaseSigningFields.values.any { it != null }
val hasCompleteReleaseSigning = releaseSigningFields.values.all { it != null }

val allowDebugSigning =
  System.getenv("NITRO_ALLOW_DEBUG_SIGNING")?.trim().equals("true", ignoreCase = true) ||
    project.findProperty("nitroAllowDebugSigning")?.toString()?.trim().equals("true", ignoreCase = true)

fun resolveKeystoreFile(path: String): File {
  val direct = File(path)
  if (direct.isAbsolute) return direct
  val fromRoot = rootProject.file(path)
  if (fromRoot.exists()) return fromRoot
  val fromApp = project.file(path)
  if (fromApp.exists()) return fromApp
  return fromRoot
}

val resolvedReleaseStoreFile = releaseStoreFilePath?.let { resolveKeystoreFile(it) }

android {
  namespace = "com.example.templatenitro"
  compileSdk = 36
  ndkVersion = "29.0.14206865"
  defaultConfig {
    applicationId = "com.mrmeg.template.nitro"
    minSdk = 26
    targetSdk = 36
    versionCode = 1
    versionName = "1.0"
  }
  signingConfigs {
    getByName("debug") {
      storeFile = file("debug.keystore")
      storePassword = "android"
      keyAlias = "androiddebugkey"
      keyPassword = "android"
    }
    if (hasCompleteReleaseSigning) {
      create("release") {
        storeFile = resolvedReleaseStoreFile
        storePassword = releaseStorePassword
        keyAlias = releaseKeyAlias
        keyPassword = releaseKeyPassword
      }
    }
  }
  buildTypes {
    getByName("debug") {
      signingConfig = signingConfigs.getByName("debug")
    }
    getByName("release") {
      isMinifyEnabled = true
      isShrinkResources = true
      proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
      signingConfig = when {
        hasCompleteReleaseSigning -> signingConfigs.getByName("release")
        allowDebugSigning -> signingConfigs.getByName("debug")
        else -> null
      }
    }
  }
  androidResources {
    noCompress += listOf("mp4", "m4v", "mov", "webm", "m4a", "mp3", "wav", "aac")
  }
  sourceSets["main"].assets.srcDir(layout.buildDirectory.dir("generated/bundledMedia"))
}

val releaseSigningTasks = setOf(
  "assembleRelease",
  "bundleRelease",
  "packageRelease",
  "packageReleaseBundle",
  "signReleaseBundle",
  "validateSigningRelease",
)

gradle.taskGraph.whenReady {
  val requestingRelease = allTasks.any { task ->
    task.project == project && (
      task.name in releaseSigningTasks ||
        task.name.startsWith("publishRelease")
      )
  }
  if (!requestingRelease) return@whenReady

  if (hasCompleteReleaseSigning) {
    if (resolvedReleaseStoreFile == null || !resolvedReleaseStoreFile.isFile) {
      throw GradleException(
        "Android release keystore file not found at: ${resolvedReleaseStoreFile?.absolutePath ?: releaseStoreFilePath}\n" +
          "Verify NITRO_UPLOAD_STORE_FILE or storeFile in android/keystore.properties, " +
          "or generate a new upload keystore with: bash scripts/generate-android-keystore.sh",
      )
    }
    return@whenReady
  }

  if (allowDebugSigning) {
    logger.lifecycle(
      "WARNING: Signing Android release build with debug.keystore because " +
        "NITRO_ALLOW_DEBUG_SIGNING=true / -PnitroAllowDebugSigning=true was set. " +
        "Do not upload debug-signed builds to Google Play.",
    )
    return@whenReady
  }

  val missing = releaseSigningFields.filterValues { it == null }.keys.joinToString("\n  - ")
  val detail = if (hasAnyReleaseSigning) {
    "Partial Android release signing configuration detected. Missing:\n  - $missing\n\n"
  } else {
    "Android release signing is not configured.\n\n"
  }

  throw GradleException(
    detail +
      "Configure signing with one of:\n" +
      "  1. Environment variables (recommended for CI):\n" +
      "       NITRO_UPLOAD_STORE_FILE\n" +
      "       NITRO_UPLOAD_STORE_PASSWORD\n" +
      "       NITRO_UPLOAD_KEY_ALIAS\n" +
      "       NITRO_UPLOAD_KEY_PASSWORD\n" +
      "  2. Local gitignored android/keystore.properties (storeFile, storePassword, keyAlias, keyPassword).\n" +
      "     Generate one with:\n" +
      "       bash scripts/generate-android-keystore.sh\n" +
      "  3. For local release-mode smoke testing on a personal device only, opt in explicitly:\n" +
      "       NITRO_ALLOW_DEBUG_SIGNING=true  (or Gradle flag -PnitroAllowDebugSigning=true)",
  )
}

val copyBundledMedia = tasks.register<Sync>("copyBundledMedia") {
  from(file("../../../assets/media")) {
    include("*.mp4", "*.m4v", "*.mov", "*.webm", "*.m4a", "*.mp3", "*.wav", "*.aac")
  }
  into(layout.buildDirectory.dir("generated/bundledMedia/media"))
}

tasks.named("preBuild") {
  dependsOn(copyBundledMedia)
}

dependencies {
  val runtime = project(":runtime")
  implementation(runtime)
}
