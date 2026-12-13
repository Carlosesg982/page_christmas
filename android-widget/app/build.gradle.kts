import java.io.File

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.carlossosa.navidadwidget"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.carlossosa.navidadwidget"
        minSdk = 24
        targetSdk = 35
        versionCode = 2
        versionName = "1.0.1"
    }

    val keystorePath = System.getenv("KEYSTORE_PATH")
    val keystoreFile = keystorePath?.takeIf { it.isNotBlank() }?.let { File(it) }
    val hasCiKeystore = keystoreFile?.exists() == true

    signingConfigs {
        if (hasCiKeystore) {
            create("ciRelease") {
                storeFile = keystoreFile
                storePassword = System.getenv("KEYSTORE_PASSWORD") ?: ""
                keyAlias = System.getenv("KEY_ALIAS") ?: ""
                keyPassword = System.getenv("KEY_PASSWORD") ?: ""
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = if (hasCiKeystore) {
                signingConfigs.getByName("ciRelease")
            } else {
                signingConfigs.getByName("debug")
            }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
}
