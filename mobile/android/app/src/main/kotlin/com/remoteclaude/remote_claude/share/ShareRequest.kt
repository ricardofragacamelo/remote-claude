package com.remoteclaude.remote_claude.share

/**
 * What `remote_claude/share` is asked (plan 18, D-53): a text with its subject, or a file of the
 * app's share folder with the name and the type it goes as. Pure, so the JVM test reads it without
 * a device.
 */
sealed class ShareRequest {
    /** A text — the markdown of the diagnostic report. */
    data class Text(val text: String, val subject: String) : ShareRequest()

    /** A file in the cache's `share/` folder — the export of the log, the report as JSON. */
    data class File(val path: String, val name: String, val type: String) : ShareRequest()

    companion object {
        /** The folder under the cache the `FileProvider` serves — and the only one it serves. */
        const val FOLDER = "share"

        /** The type a file of no known type is shared as. */
        const val ANY_TYPE = "application/octet-stream"

        /** The request of [method] in [arguments], or `null` when what it needs is missing. */
        fun of(method: String, arguments: Map<String, Any?>?): ShareRequest? = when (method) {
            "text" -> text(arguments)
            "file" -> file(arguments)
            else -> null
        }

        private fun text(arguments: Map<String, Any?>?): ShareRequest? {
            val text = arguments?.get("text") as? String
            if (text.isNullOrEmpty()) {
                return null
            }
            return Text(text, (arguments["subject"] as? String).orEmpty())
        }

        private fun file(arguments: Map<String, Any?>?): ShareRequest? {
            val path = arguments?.get("path") as? String
            val name = arguments?.get("name") as? String
            if (path.isNullOrEmpty() || name.isNullOrEmpty() || !inFolder(path)) {
                return null
            }
            val type = (arguments["type"] as? String)?.takeIf { it.contains('/') } ?: ANY_TYPE
            return File(path, name, type)
        }

        /** Whether [path] is a file of the share folder — never a way to share anything else. */
        fun inFolder(path: String): Boolean {
            val segments = path.split('/')
            return segments.size >= 2 &&
                segments[segments.size - 2] == FOLDER &&
                !segments.contains("..")
        }
    }
}
