plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// The version follows the web app's package.json, so both read the same.
val webVersion: String = Regex("\"version\"\\s*:\\s*\"([0-9.]+)\"")
    .find(rootProject.file("../package.json").readText())?.groupValues?.get(1) ?: "0.0.0"
val versionParts = webVersion.split(".").map { it.toIntOrNull() ?: 0 } + listOf(0, 0, 0)

// Release builds are signed with the key from the CI variables FLOE_KEYSTORE (a file) and FLOE_KEY_PASS.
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
    implementation(project(":core"))
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.7.3")
    implementation("androidx.core:core-ktx:1.13.1")
}
