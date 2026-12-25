// The Floe Android app: opens the Floe site in Chrome as a Trusted Web Activity and adds home screen widgets.
import java.net.URI

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// The site the app opens. Change it with -PfloeUrl=https://... if Floe moves.
val floeUrl = (findProperty("floeUrl") as String?) ?: "https://floe.ethantam.dev/"
val floeHost: String = URI(floeUrl).host

// The version follows the web app's package.json, so both read the same.
val webVersion: String = Regex("\"version\"\\s*:\\s*\"([0-9.]+)\"")
    .find(rootProject.file("../package.json").readText())?.groupValues?.get(1) ?: "0.0.0"
val versionParts = webVersion.split(".").map { it.toIntOrNull() ?: 0 } + listOf(0, 0, 0)

// Release builds are signed with the key from the CI variables FLOE_KEYSTORE (a file) and FLOE_KEY_PASS.
// Without them the build falls back to the debug key, which installs but can't feed the widgets
// (Chrome only links the app to the site when the key matches /.well-known/assetlinks.json).
val keystore: String? = System.getenv("FLOE_KEYSTORE")?.takeIf { it.isNotBlank() && file(it).exists() }

android {
    namespace = "dev.ethantam.floe"
    compileSdk = 35

    defaultConfig {
        applicationId = "dev.ethantam.floe"
        minSdk = 26
        targetSdk = 35
        versionCode = versionParts[0] * 10000 + versionParts[1] * 100 + versionParts[2]
        versionName = webVersion
        buildConfigField("String", "FLOE_URL", "\"$floeUrl\"")
        manifestPlaceholders["floeHost"] = floeHost
        resValue("string", "floe_host", floeHost)
    }

    signingConfigs {
        if (keystore != null) {
            create("floe") {
                storeFile = file(keystore)
                storePassword = System.getenv("FLOE_KEY_PASS")
                keyAlias = System.getenv("FLOE_KEY_ALIAS") ?: "floe"
                keyPassword = System.getenv("FLOE_KEY_PASS")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.findByName("floe") ?: signingConfigs.getByName("debug")
        }
    }

    buildFeatures { buildConfig = true }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("androidx.browser:browser:1.8.0")
    implementation("androidx.core:core-ktx:1.13.1")
}
