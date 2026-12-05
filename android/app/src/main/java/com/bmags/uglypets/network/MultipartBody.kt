package com.bmags.uglypets.network

import java.io.ByteArrayOutputStream

/**
 * Encodes a pet name and photograph as multipart/form-data.
 */
internal object MultipartBody {
    fun encode(
        boundary: String,
        name: String,
        photo: ByteArray,
        mimeType: String
    ): ByteArray {
        val extension = when (mimeType) {
            "image/jpeg" -> "jpg"
            "image/png" -> "png"
            else -> throw IllegalArgumentException(
                "Unsupported image type."
            )
        }

        val output = ByteArrayOutputStream(photo.size + 512)

        fun writeText(text: String) {
            output.write(text.toByteArray(Charsets.UTF_8))
        }

        // Text field.
        writeText("--$boundary\r\n")
        writeText(
            "Content-Disposition: form-data; name=\"name\"\r\n"
        )
        writeText("Content-Type: text/plain; charset=UTF-8\r\n")
        writeText("\r\n")
        writeText(name)
        writeText("\r\n")

        // Binary photograph field.
        writeText("--$boundary\r\n")
        writeText(
            "Content-Disposition: form-data; name=\"photo\"; " +
                "filename=\"photo.$extension\"\r\n"
        )
        writeText("Content-Type: $mimeType\r\n")
        writeText("\r\n")

        // Preserve the original image bytes exactly.
        output.write(photo)

        writeText("\r\n")
        writeText("--$boundary--\r\n")

        return output.toByteArray()
    }
}
