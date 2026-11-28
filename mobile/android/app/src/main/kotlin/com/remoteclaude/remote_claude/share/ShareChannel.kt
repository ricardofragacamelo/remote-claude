package com.remoteclaude.remote_claude.share

import android.app.Activity
import android.content.Intent
import android.util.Log
import androidx.core.content.FileProvider
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel

/**
 * The platform's end of `remote_claude/share` — the system's share sheet (plan 18, D-53).
 *
 * `ACTION_SEND` in a chooser: a text goes as `EXTRA_TEXT`; a file of the cache's `share/` folder goes
 * as a `content://` of the app's `FileProvider`, with the read grant for whoever receives it. No
 * storage permission is ever asked. The file stays until the next share replaces it — the receiver
 * reads it after the sheet closed.
 */
class ShareChannel(private val activity: Activity) : MethodChannel.MethodCallHandler {
    override fun onMethodCall(call: MethodCall, result: MethodChannel.Result) {
        Log.d(TAG, "share.channel.call method=${call.method}")

        @Suppress("UNCHECKED_CAST")
        val request = ShareRequest.of(call.method, call.arguments as? Map<String, Any?>)
        if (request == null) {
            result.error("SHARE_INVALID", "nothing to share", null)
            return
        }
        try {
            activity.startActivity(Intent.createChooser(intentOf(request), null))
            result.success("shared")
        } catch (error: Exception) {
            Log.w(TAG, "share.channel.failed ${error.javaClass.simpleName}")
            result.error("SHARE_FAILED", error.javaClass.simpleName, null)
        }
    }

    private fun intentOf(request: ShareRequest): Intent = when (request) {
        is ShareRequest.Text -> Intent(Intent.ACTION_SEND)
            .setType("text/plain")
            .putExtra(Intent.EXTRA_TEXT, request.text)
            .putExtra(Intent.EXTRA_SUBJECT, request.subject)
        is ShareRequest.File -> Intent(Intent.ACTION_SEND)
            .setType(request.type)
            .putExtra(
                Intent.EXTRA_STREAM,
                FileProvider.getUriForFile(activity, "${activity.packageName}.share", java.io.File(request.path)),
            )
            .putExtra(Intent.EXTRA_TITLE, request.name)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }

    private companion object {
        const val TAG = "RemoteClaudeShare"
    }
}
