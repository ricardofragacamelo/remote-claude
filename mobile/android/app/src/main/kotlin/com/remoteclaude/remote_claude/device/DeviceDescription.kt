package com.remoteclaude.remote_claude.device

/**
 * What the phone says about itself on every registration (plan 17, B-15), with no Android in it —
 * so it is tested on the JVM alone.
 *
 * The model as its maker names it ("Pixel 8") and the system with its version ("Android 15"). A
 * value the system leaves blank is left out rather than sent empty — the backend refuses an empty
 * one — and a long one is cut to the contract's limit, so a nicety never costs the registration.
 */
object DeviceDescription {
    const val MODEL = "model"
    const val OS_VERSION = "osVersion"

    /** `maxLength` of `model` in `device-register.schema.json`. */
    const val MODEL_LIMIT = 100

    /** `maxLength` of `osVersion` in `device-register.schema.json`. */
    const val OS_VERSION_LIMIT = 50

    /**
     * @param model `Build.MODEL`
     * @param release `Build.VERSION.RELEASE`
     */
    fun of(model: String?, release: String?): Map<String, String> {
        val description = mutableMapOf<String, String>()

        model?.trim()?.takeIf { it.isNotEmpty() }?.let { description[MODEL] = it.take(MODEL_LIMIT) }
        release?.trim()?.takeIf { it.isNotEmpty() }?.let {
            description[OS_VERSION] = "Android $it".take(OS_VERSION_LIMIT)
        }

        return description
    }
}
