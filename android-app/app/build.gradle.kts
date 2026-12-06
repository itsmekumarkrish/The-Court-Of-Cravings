plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.myfoodcart.app"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.myfoodcart.app"
        minSdk = 26
        targetSdk = 34
        versionCode = 2
        versionName = "1.1.0"
    }

    flavorDimensions += "brand"
    productFlavors {
        create("myfoodcart") {
            dimension = "brand"
            applicationId = "com.myfoodcart.app"
            resValue("string", "app_name", "Myfoodcart")
            buildConfigField("String", "APP_BASE_URL", "\"https://myfoodcart-hub.vercel.app/master/\"")
            buildConfigField("String", "APP_LOADING_TEXT", "\"Loading Myfoodcart...\"")
        }
        create("talabCafe") {
            dimension = "brand"
            applicationId = "com.myfoodcart.talabcafe"
            resValue("string", "app_name", "Talab Cafe")
            buildConfigField("String", "APP_BASE_URL", "\"https://myfoodcart-hub.vercel.app/u/talab-cafe-4827/\"")
            buildConfigField("String", "APP_LOADING_TEXT", "\"Loading Talab Cafe...\"")
        }
        create("talabCafeKitchen") {
            dimension = "brand"
            applicationId = "com.myfoodcart.talabcafe.kitchen"
            resValue("string", "app_name", "Talab Cafe Kitchen")
            buildConfigField("String", "APP_BASE_URL", "\"https://myfoodcart-hub.vercel.app/u/talab-cafe-4827/?view=kitchen\"")
            buildConfigField("String", "APP_LOADING_TEXT", "\"Loading Talab Cafe Kitchen...\"")
        }
        create("talabCafePos") {
            dimension = "brand"
            applicationId = "com.myfoodcart.talabcafe.pos"
            resValue("string", "app_name", "Talab Cafe POS")
            buildConfigField("String", "APP_BASE_URL", "\"https://myfoodcart-hub.vercel.app/u/talab-cafe-4827/?view=pos\"")
            buildConfigField("String", "APP_LOADING_TEXT", "\"Loading Talab Cafe POS...\"")
        }
        create("mysuruExpress") {
            dimension = "brand"
            applicationId = "com.myfoodcart.mysuruexpress"
            resValue("string", "app_name", "Mysuru Express")
            buildConfigField("String", "APP_BASE_URL", "\"https://myfoodcart-hub.vercel.app/u/mysuru-express/\"")
            buildConfigField("String", "APP_LOADING_TEXT", "\"Loading Mysuru Express...\"")
        }
        create("mysuruExpressReports") {
            dimension = "brand"
            applicationId = "com.myfoodcart.mysuruexpress.reports"
            resValue("string", "app_name", "Mysuru Express Reports")
            buildConfigField("String", "APP_BASE_URL", "\"https://myfoodcart-hub.vercel.app/u/mysuru-express/?view=reports\"")
            buildConfigField("String", "APP_LOADING_TEXT", "\"Loading Mysuru Express Reports...\"")
        }
        create("mysuruExpressKitchen") {
            dimension = "brand"
            applicationId = "com.myfoodcart.mysuruexpress.kitchen"
            resValue("string", "app_name", "Mysuru Express Kitchen")
            buildConfigField("String", "APP_BASE_URL", "\"https://myfoodcart-hub.vercel.app/u/mysuru-express/?view=kitchen\"")
            buildConfigField("String", "APP_LOADING_TEXT", "\"Loading Mysuru Express Kitchen...\"")
        }
        create("mysuruExpressPos") {
            dimension = "brand"
            applicationId = "com.myfoodcart.mysuruexpress.pos"
            resValue("string", "app_name", "Mysuru Express POS")
            buildConfigField("String", "APP_BASE_URL", "\"https://myfoodcart-hub.vercel.app/u/mysuru-express/?view=pos\"")
            buildConfigField("String", "APP_LOADING_TEXT", "\"Loading Mysuru Express POS...\"")
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        buildConfig = true
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.activity:activity-ktx:1.9.2")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("com.google.android.material:material:1.12.0")
}
