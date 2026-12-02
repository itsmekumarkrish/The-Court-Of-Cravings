# Myfoodcart Android App

Native Android app wrapping **Myfoodcart Master Hub** (`https://myfoodcart-hub.vercel.app/master/`), with built-in native Bluetooth 58mm thermal printing (`MyfoodcartPrinterBridge`), gallery/camera upload support for Menu Manager, and new-order sound playback.

## Features
- Opens **Myfoodcart Master Hub** directly so owners/staff can switch across all outlets (**The Court Of Cravings**, **Talab Cafe**, etc.), POS, Kitchen, Menu Manager, Reports, and QR Stands.
- **Direct Bluetooth Thermal Printing:** Pair your 58mm Bluetooth printer (e.g., SEZNIK Veer) once in Android Bluetooth Settings, then connect inside POS / Kitchen — no RawBT required (RawBT links and `127.0.0.1:40213` WebSocket remain supported as backup).
- **Native Photo Picker:** Upload dish photos and outlet logos directly from Gallery/Camera inside Menu Manager.

## Building the APK via GitHub Actions
1. Push this repository to GitHub.
2. Open the **Actions** tab → **Build Myfoodcart Android APK** (triggers automatically on push, or click **Run workflow**).
3. Download the `myfoodcart-android-debug-apk` artifact zip, extract `app-debug.apk`, and install on Android phones/tablets.
