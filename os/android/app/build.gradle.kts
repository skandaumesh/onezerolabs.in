import java.util.Properties
import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Push needs Firebase's settings file. Without it the app still builds and works,
// and checks for news by itself every 15 minutes instead.
if (file("google-services.json").exists()) {
    apply(plugin = "com.google.gms.google-services")
}

// The signing key lives outside the repository (see .gitignore).
val signing = Properties().apply {
    val file = rootProject.file("keystore.properties")
    if (file.exists()) file.inputStream().use { load(it) }
}

android {
    namespace = "com.onezerolabs.os"
    compileSdk = 36

    defaultConfig {
        applicationId = "in.onezerolabs.os"
        minSdk = 26
        targetSdk = 36
        versionCode = 3
        versionName = "1.0.2"
        manifestPlaceholders["cleartext"] = "false"
    }

    // Two apps from one code base: the founders' OS, and the employees' Team app.
    // They install side by side, each with its own name and address.
    flavorDimensions += "audience"
    productFlavors {
        create("founders") {
            dimension = "audience"
            applicationId = "in.onezerolabs.os"
            buildConfigField("String", "BASE_URL", "\"https://cofounders.onezerolabs.in\"")
            buildConfigField("String", "START_PATH", "\"/\"")
            buildConfigField("boolean", "TEAM", "false")
        }
        create("team") {
            dimension = "audience"
            applicationId = "in.onezerolabs.team"
            buildConfigField("String", "BASE_URL", "\"https://team.onezerolabs.in\"")
            buildConfigField("String", "START_PATH", "\"/team\"")
            buildConfigField("boolean", "TEAM", "true")
        }
    }

    signingConfigs {
        if (!signing.isEmpty) {
            create("release") {
                storeFile = rootProject.file(signing.getProperty("storeFile"))
                storePassword = signing.getProperty("storePassword")
                keyAlias = signing.getProperty("keyAlias")
                keyPassword = signing.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        // A test build installs beside the real one and talks to a test server.
        debug {
            // Normally a test build installs beside the real app. With -PozlSameId it takes the
            // real app's name, for testing push when Firebase only knows the real app.
            if (project.findProperty("ozlSameId") == null) applicationIdSuffix = ".test"
            versionNameSuffix = "-test"
            val testUrl = (project.findProperty("ozlTestUrl") as String?) ?: "http://10.0.2.2:3200"
            buildConfigField("String", "BASE_URL", "\"$testUrl\"")
            manifestPlaceholders["cleartext"] = "true"
        }
        release {
            isMinifyEnabled = false
            signingConfigs.findByName("release")?.let { signingConfig = it }
        }
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

// The name under the icon: "OZL OS" or "OZL Team", with "Test" on a test build.
androidComponents {
    onVariants { variant ->
        val name = (if (variant.flavorName == "team") "OZL Team" else "OZL OS") + if (variant.buildType == "debug") " Test" else ""
        variant.resValues.put(variant.makeResValueKey("string", "app_name"), com.android.build.api.variant.ResValue(name, null))
    }
}

// Push works only for an app Firebase knows about. Any other build leaves Firebase out
// and checks for news every 15 minutes instead, so it still builds and still reminds.
val firebaseApps = file("google-services.json").takeIf { it.exists() }?.readText() ?: ""
tasks.configureEach {
    val match = Regex("process(Founders|Team)(Debug|Release)GoogleServices").matchEntire(name) ?: return@configureEach
    val id = (if (match.groupValues[1] == "Team") "in.onezerolabs.team" else "in.onezerolabs.os") +
        if (match.groupValues[2] == "Debug" && project.findProperty("ozlSameId") == null) ".test" else ""
    if ("\"$id\"" !in firebaseApps) enabled = false
}

kotlin {
    compilerOptions {
        jvmTarget.set(JvmTarget.JVM_17)
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.16.0")
    implementation("androidx.activity:activity-ktx:1.10.1")
    // Firebase brings an old Fragment library; the result APIs above need 1.3 or later.
    implementation("androidx.fragment:fragment-ktx:1.8.6")
    implementation("androidx.work:work-runtime-ktx:2.10.1")
    implementation(platform("com.google.firebase:firebase-bom:33.15.0"))
    implementation("com.google.firebase:firebase-messaging")
}
