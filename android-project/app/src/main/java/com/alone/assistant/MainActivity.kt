package com.alone.assistant

import android.Manifest
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.alone.assistant.ai.GeminiRepository
import com.alone.assistant.device.DeviceControlManager
import com.alone.assistant.voice.VoiceAssistantManager
import kotlinx.coroutines.launch

private val DeepNavy = Color(0xFF070B14)
private val SurfaceNavy = Color(0xFF0D1424)
private val ElectricCyan = Color(0xFF22D3EE)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme(
                colorScheme = darkColorScheme(
                    primary = ElectricCyan,
                    background = DeepNavy,
                    surface = SurfaceNavy,
                    onBackground = Color(0xFFF1F5F9),
                    onSurface = Color(0xFFF1F5F9)
                )
            ) {
                AloneRootScreen()
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AloneRootScreen() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val deviceControl = remember { DeviceControlManager(context) }
    val voiceManager = remember { VoiceAssistantManager(context) }
    val geminiRepo = remember { GeminiRepository() }

    var selectedTab by remember { mutableIntStateOf(0) }
    var promptText by remember { mutableStateOf("") }
    var assistantReply by remember {
        mutableStateOf("ALONE is ready. Tap Speak or enter a command in English or Urdu.")
    }
    var isListening by remember { mutableStateOf(false) }

    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { grants ->
        val micGranted = grants[Manifest.permission.RECORD_AUDIO] == true
        if (micGranted) {
            isListening = true
            voiceManager.startListening(
                languageTag = "en-US",
                onResult = { spoken ->
                    isListening = false
                    promptText = spoken
                    scope.launch {
                        assistantReply = geminiRepo.sendPrompt(spoken, deviceControl)
                        voiceManager.speak(assistantReply)
                    }
                },
                onError = { err ->
                    isListening = false
                    assistantReply = err
                }
            )
        } else {
            assistantReply = "Microphone permission is required for voice commands."
        }
    }

    DisposableEffect(Unit) {
        onDispose { voiceManager.shutdown() }
    }

    Scaffold(
        containerColor = DeepNavy,
        topBar = {
            TopAppBar(
                title = { Text("ALONE", fontWeight = FontWeight.Bold) },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = SurfaceNavy,
                    titleContentColor = Color.White
                )
            )
        },
        bottomBar = {
            NavigationBar(containerColor = SurfaceNavy) {
                val items = listOf(
                    "Home" to Icons.Default.Home,
                    "Chat" to Icons.Default.ChatBubble,
                    "Tasks" to Icons.Default.CheckCircle,
                    "Medical" to Icons.Default.School,
                    "Settings" to Icons.Default.Settings
                )
                items.forEachIndexed { index, (label, icon) ->
                    NavigationBarItem(
                        selected = selectedTab == index,
                        onClick = { selectedTab = index },
                        icon = { Icon(icon, contentDescription = label) },
                        label = { Text(label) }
                    )
                }
            }
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(20.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(20.dp)
        ) {
            val battery = deviceControl.getBatteryPercentage()
            Text(
                text = "Battery: ${battery?.let { "$it%" } ?: "Unavailable"}",
                style = MaterialTheme.typography.bodySmall,
                color = Color(0xFF94A3B8)
            )

            Box(
                modifier = Modifier
                    .size(160.dp)
                    .clip(CircleShape)
                    .background(if (isListening) ElectricCyan else SurfaceNavy),
                contentAlignment = Alignment.Center
            ) {
                IconButton(
                    onClick = {
                        if (isListening) {
                            voiceManager.stopListening()
                            isListening = false
                        } else {
                            val perms = mutableListOf(Manifest.permission.RECORD_AUDIO)
                            if (Build.VERSION.SDK_INT >= 33) {
                                perms.add(Manifest.permission.POST_NOTIFICATIONS)
                            }
                            permissionLauncher.launch(perms.toTypedArray())
                        }
                    },
                    modifier = Modifier.size(120.dp)
                ) {
                    Icon(
                        imageVector = Icons.Default.Mic,
                        contentDescription = "Tap to Speak",
                        tint = if (isListening) DeepNavy else ElectricCyan,
                        modifier = Modifier.size(48.dp)
                    )
                }
            }

            Card(
                colors = CardDefaults.cardColors(containerColor = SurfaceNavy),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = assistantReply,
                    modifier = Modifier.padding(16.dp),
                    color = Color(0xFFE2E8F0)
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                OutlinedTextField(
                    value = promptText,
                    onValueChange = { promptText = it },
                    placeholder = { Text("Ask ALONE...") },
                    modifier = Modifier.weight(1f)
                )
                Button(
                    onClick = {
                        val query = promptText.trim()
                        if (query.isNotEmpty()) {
                            promptText = ""
                            scope.launch {
                                assistantReply = geminiRepo.sendPrompt(query, deviceControl)
                            }
                        }
                    }
                ) {
                    Text("Send")
                }
            }
        }
    }
}
