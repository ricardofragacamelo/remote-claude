package com.remoteclaude.remote_claude.device

import android.os.Build
import android.util.Log
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel

/**
 * The platform's end of `remote_claude/device` — the description `PlatformDeviceReportDataSource`
 * reads on every registration (plan 17, B-15). No plugin: two fields of `Build` are all it needs.
 */
class DeviceChannel : MethodChannel.MethodCallHandler {
    override fun onMethodCall(call: MethodCall, result: MethodChannel.Result) {
        Log.d(TAG, "device.channel.call method=${call.method}")

        if (call.method != "describe") {
            result.notImplemented()
            return
        }

        val description = DeviceDescription.of(Build.MODEL, Build.VERSION.RELEASE)
        Log.d(TAG, "device.channel.described fields=${description.keys}")
        result.success(description)
    }

    private companion object {
        const val TAG = "remote_claude.device"
    }
}
