# ALONE — Native Android Personal AI Assistant (Kotlin + Jetpack Compose)

This directory contains the native Android Studio project for **ALONE**, built with Kotlin, Jetpack Compose, Material 3, Firebase AI Logic, Room, DataStore, WorkManager, `SpeechRecognizer`, `TextToSpeech`, and Android System Intents.

## Build Instructions

1. Open `/android-project` in **Android Studio Ladybug (2024.2+)** or newer.
2. Create a Firebase project in the Firebase Console, register Android package `com.alone.assistant`, enable **Firebase AI Logic** (Gemini Developer API) and **App Check** (Play Integrity), and place your `google-services.json` inside `app/`.
3. Never hardcode API keys in `BuildConfig` or Kotlin files. Firebase AI Logic routes requests securely via your Firebase project and App Check token.
4. Sync Gradle and run on an Android emulator or physical device (API 26+, targetSdk 35).

## Permissions & Privacy

- `RECORD_AUDIO`: Requested only when the user taps the microphone or explicitly enables background wake-phrase monitoring.
- `POST_NOTIFICATIONS`: Used for scheduled study reminders and the foreground microphone status notification.
- `FOREGROUND_SERVICE` / `FOREGROUND_SERVICE_MICROPHONE`: Required on Android 14+ if the user opts into active microphone monitoring, displaying a persistent notification with an immediate **Stop** button.
- `com.android.alarm.permission.SET_ALARM`: Allows `AlarmClock.ACTION_SET_ALARM` and `ACTION_SET_TIMER`.
- `SCHEDULE_EXACT_ALARM`: Optional exact timing for MBBS study reminders via `AlarmManager` / `WorkManager`.

## Android Capability & Restriction Notes

- **Supported directly via Android Intents**: Launching installed apps (`PackageManager`), YouTube, Google Maps, Browser, Camera, Settings, Dialer (`ACTION_DIAL`), SMS draft (`ACTION_SENDTO`), Alarms & Timers (`AlarmClock`), Media Volume (`AudioManager`), Share Sheet (`ACTION_SEND`), and Battery status (`BatteryManager`).
- **Restricted by Android 10+**: Third-party apps cannot silently toggle Wi-Fi, Bluetooth, or mobile data. ALONE uses `Settings.Panel.ACTION_INTERNET_CONNECTIVITY` / `ACTION_WIFI` so the user toggles them in one tap inside Android's official panel.
- **Sensitive Actions**: Placing calls, sending messages, deleting records, or saving memories always prompt for explicit user confirmation first.
