package com.alone.assistant.device

import android.content.Context
import android.content.Intent
import android.media.AudioManager
import android.net.Uri
import android.os.BatteryManager
import android.os.Build
import android.provider.AlarmClock
import android.provider.MediaStore
import android.provider.Settings

class DeviceControlManager(private val context: Context) {

    fun openAppByName(appName: String): String {
        val lower = appName.lowercase().trim()
        return when {
            lower.contains("youtube") -> launchPackageOrUrl("com.google.android.youtube", "https://www.youtube.com", "YouTube")
            lower.contains("maps") -> launchPackageOrUrl("com.google.android.apps.maps", "https://maps.google.com", "Google Maps")
            lower.contains("camera") -> openCamera()
            lower.contains("wifi") || lower.contains("wi-fi") -> openWifiSettingsPanel()
            lower.contains("bluetooth") -> openSettings(Settings.ACTION_BLUETOOTH_SETTINGS, "Bluetooth Settings")
            lower.contains("settings") -> openSettings(Settings.ACTION_SETTINGS, "System Settings")
            lower.contains(".") -> launchPackage(lower, appName)
            else -> "Could not map '$appName' to a known Android package."
        }
    }

    fun launchPackage(packageName: String, label: String): String {
        val intent = context.packageManager.getLaunchIntentForPackage(packageName)
            ?: return "$label ($packageName) is not installed on this device."
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(intent)
        return "Opened $label."
    }

    private fun launchPackageOrUrl(pkg: String, fallbackUrl: String, label: String): String {
        val launch = context.packageManager.getLaunchIntentForPackage(pkg)
        val intent = launch ?: Intent(Intent.ACTION_VIEW, Uri.parse(fallbackUrl))
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(intent)
        return "Opened $label."
    }

    fun openCamera(): String {
        val intent = Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        return if (intent.resolveActivity(context.packageManager) != null) {
            context.startActivity(intent)
            "Opened camera."
        } else {
            "No camera application available."
        }
    }

    fun openWifiSettingsPanel(): String {
        val action = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            Settings.Panel.ACTION_WIFI
        } else {
            Settings.ACTION_WIFI_SETTINGS
        }
        val intent = Intent(action).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
        context.startActivity(intent)
        return "Android restricts silent Wi-Fi toggling. Opened the system Wi-Fi panel."
    }

    fun openSettings(action: String, label: String): String {
        val intent = Intent(action).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
        context.startActivity(intent)
        return "Opened $label."
    }

    fun openDialer(phoneNumber: String): String {
        val intent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:$phoneNumber")).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        return "Opened dialer with $phoneNumber (user confirmation required to call)."
    }

    fun prepareSms(recipient: String, message: String): String {
        val intent = Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:$recipient")).apply {
            putExtra("sms_body", message)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        return "Prepared SMS draft for $recipient."
    }

    fun setAlarm(hour: Int, minute: Int, label: String): String {
        val intent = Intent(AlarmClock.ACTION_SET_ALARM).apply {
            putExtra(AlarmClock.EXTRA_HOUR, hour)
            putExtra(AlarmClock.EXTRA_MINUTES, minute)
            putExtra(AlarmClock.EXTRA_MESSAGE, label)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        return "Requested alarm at %02d:%02d (%s).".format(hour, minute, label)
    }

    fun createTimer(seconds: Int, label: String): String {
        val intent = Intent(AlarmClock.ACTION_SET_TIMER).apply {
            putExtra(AlarmClock.EXTRA_LENGTH, seconds)
            putExtra(AlarmClock.EXTRA_MESSAGE, label)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        return "Started timer for $seconds seconds ($label)."
    }

    fun adjustMediaVolume(direction: Int): String {
        val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        audio.adjustStreamVolume(
            AudioManager.STREAM_MUSIC,
            direction,
            AudioManager.FLAG_SHOW_UI
        )
        return "Adjusted media volume."
    }

    fun shareText(text: String): String {
        val shareIntent = Intent.createChooser(
            Intent(Intent.ACTION_SEND).apply {
                type = "text/plain"
                putExtra(Intent.EXTRA_TEXT, text)
            },
            "Share via"
        ).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
        context.startActivity(shareIntent)
        return "Opened Android share sheet."
    }

    fun getBatteryPercentage(): Int? {
        val bm = context.getSystemService(Context.BATTERY_SERVICE) as BatteryManager
        val pct = bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)
        return if (pct in 0..100) pct else null
    }
}
