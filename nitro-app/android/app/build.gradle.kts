plugins {
  id("com.android.application")
  id("org.jetbrains.kotlin.android")
  id("com.margelo.nitroui")
}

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
  }
  buildTypes {
    getByName("debug") {
      signingConfig = signingConfigs.getByName("debug")
    }
    getByName("release") {
      isMinifyEnabled = true
      isShrinkResources = true
      proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
      // Caution! In production, you need to generate your own keystore file.
      // See https://developer.android.com/studio/publish/app-signing.
      signingConfig = signingConfigs.getByName("debug")
    }
  }
  androidResources {
    noCompress += listOf("mp4", "m4v", "mov", "webm", "m4a", "mp3", "wav", "aac")
  }
  sourceSets["main"].assets.srcDir(layout.buildDirectory.dir("generated/bundledMedia"))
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
