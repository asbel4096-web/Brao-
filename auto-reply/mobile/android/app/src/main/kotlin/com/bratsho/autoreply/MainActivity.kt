package com.bratsho.autoreply

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel("replies", getString(R.string.channel_replies), NotificationManager.IMPORTANCE_HIGH)
            getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }
    }

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "com.bratsho.autoreply/open").setMethodCallHandler { call, result ->
            if (call.method == "post") result.success(openPost(call.arguments as String)) else result.notImplemented()
        }
    }

    /** Opens a post in the app it belongs to. Never in a browser: without the app the answer is false. */
    private fun openPost(link: String): Boolean {
        val uri = Uri.parse(link)
        val apps = if (uri.host?.endsWith("instagram.com") == true) listOf("com.instagram.android") else listOf("com.facebook.katana", "com.facebook.lite")
        return apps.any {
            try {
                startActivity(Intent(Intent.ACTION_VIEW, uri).setPackage(it))
                true
            } catch (_: ActivityNotFoundException) {
                false
            }
        }
    }
}
