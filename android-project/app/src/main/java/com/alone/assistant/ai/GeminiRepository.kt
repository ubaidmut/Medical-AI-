package com.alone.assistant.ai

import com.alone.assistant.device.DeviceControlManager
import com.google.firebase.Firebase
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.FunctionDeclaration
import com.google.firebase.ai.type.GenerativeBackend
import com.google.firebase.ai.type.Schema
import com.google.firebase.ai.type.Tool
import com.google.firebase.ai.type.content

class GeminiRepository {

    private val openAppTool = FunctionDeclaration(
        name = "open_app",
        description = "Launch an installed Android app such as YouTube, Google Maps, Camera, or Settings.",
        parameters = mapOf("appName" to Schema.string("Name or package of the app to open"))
    )

    private val setTimerTool = FunctionDeclaration(
        name = "create_timer",
        description = "Start a countdown timer via Android AlarmClock intent.",
        parameters = mapOf(
            "seconds" to Schema.integer("Duration in seconds"),
            "label" to Schema.string("Timer label")
        )
    )

    private val model = Firebase.ai(backend = GenerativeBackend.googleAI()).generativeModel(
        modelName = "gemini-2.5-flash",
        systemInstruction = content {
            text(
                """
                You are ALONE, a JARVIS-inspired personal AI assistant for Android.
                - Speak English and Urdu naturally (understand Roman Urdu). Do not respond in Hindi unless requested.
                - Be concise by default, thorough when requested.
                - For MBBS medical topics, distinguish established medical facts from uncertainty and never diagnose real patients.
                - Only confirm device actions after the Android Intent call succeeds.
                """.trimIndent()
            )
        },
        tools = listOf(Tool.functionDeclarations(listOf(openAppTool, setTimerTool)))
    )

    suspend fun sendPrompt(prompt: String, deviceControl: DeviceControlManager): String {
        return try {
            val response = model.generateContent(prompt)
            val call = response.functionCalls.firstOrNull()
            if (call != null) {
                when (call.name) {
                    "open_app" -> {
                        val appName = call.args["appName"]?.toString()?.trim('"') ?: ""
                        deviceControl.openAppByName(appName)
                    }
                    "create_timer" -> {
                        val secs = call.args["seconds"]?.toString()?.toIntOrNull() ?: 60
                        val label = call.args["label"]?.toString()?.trim('"') ?: "ALONE Timer"
                        deviceControl.createTimer(secs, label)
                    }
                    else -> response.text ?: "Unsupported tool call."
                }
            } else {
                response.text ?: "No response generated."
            }
        } catch (e: Exception) {
            "Unable to reach Gemini via Firebase AI Logic: ${e.localizedMessage ?: "Unknown error"}"
        }
    }
}
