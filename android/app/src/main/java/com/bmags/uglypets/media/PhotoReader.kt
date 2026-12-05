package com.bmags.uglypets.media

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri

import java.io.ByteArrayOutputStream

import com.bmags.uglypets.R

data class SelectedPhoto(
    val bytes: ByteArray,
    val mimeType: String,
    val preview: Bitmap
)

class PhotoReader(context: Context) {
    private val appContext = context.applicationContext

    companion object {
        const val MAX_PHOTO_SIZE = 5 * 1024 * 1024

        private const val MAX_IMAGE_PIXELS = 64_000_000L
        private const val PREVIEW_SIZE = 1024

        private val pngSignature = byteArrayOf(
            0x89.toByte(), 0x50, 0x4E, 0x47,
            0x0D, 0x0A, 0x1A, 0x0A
        )

        private val jpegSignature = byteArrayOf(
            0xFF.toByte(), 0xD8.toByte(), 0xFF.toByte()
        )
    }

    /**
     * Reads and inspects a selected photograph.
     *
     * Call from a background thread.
     */
    fun read(uri: Uri): SelectedPhoto {
        val bytes = readBytes(uri)

        val mimeType = when {
            hasSignature(bytes, pngSignature) -> "image/png"
            hasSignature(bytes, jpegSignature) -> "image/jpeg"
            else -> fail(R.string.invalid_photo_type)
        }

        val preview = decodePreview(bytes)

        return SelectedPhoto(
            bytes = bytes,
            mimeType = mimeType,
            preview = preview
        )
    }

    private fun readBytes(uri: Uri): ByteArray {
        val input = appContext.contentResolver.openInputStream(uri)
            ?: fail(R.string.photo_read_error)

        return input.use { stream ->
            val output = ByteArrayOutputStream()
            val buffer = ByteArray(8192)

            while (true) {
                if (Thread.currentThread().isInterrupted) {
                    throw InterruptedException()
                }

                val count = stream.read(buffer)

                if (count == -1) {
                    break
                }

                if (count > MAX_PHOTO_SIZE - output.size()) {
                    fail(R.string.photo_too_large)
                }

                output.write(buffer, 0, count)
            }

            output.toByteArray()
        }
    }

    private fun hasSignature(
        bytes: ByteArray,
        signature: ByteArray
    ): Boolean {
        if (bytes.size < signature.size) {
            return false
        }

        return signature.indices.all { index ->
            bytes[index] == signature[index]
        }
    }

    private fun decodePreview(bytes: ByteArray): Bitmap {
        // Inspect dimensions without allocating a full bitmap.
        val bounds = BitmapFactory.Options().apply {
            inJustDecodeBounds = true
        }

        BitmapFactory.decodeByteArray(
            bytes,
            0,
            bytes.size,
            bounds
        )

        val width = bounds.outWidth
        val height = bounds.outHeight

        if (width <= 0 || height <= 0) {
            fail(R.string.invalid_photo_type)
        }

        if (width.toLong() * height > MAX_IMAGE_PIXELS) {
            fail(R.string.photo_dimensions_error)
        }

        var sampleSize = 1

        while (maxOf(width, height) / sampleSize > PREVIEW_SIZE) {
            sampleSize *= 2
        }

        val options = BitmapFactory.Options().apply {
            inSampleSize = sampleSize
        }

        return BitmapFactory.decodeByteArray(
            bytes,
            0,
            bytes.size,
            options
        ) ?: fail(R.string.invalid_photo_type)
    }

    private fun fail(message: Int): Nothing {
        throw IllegalArgumentException(
            appContext.getString(message)
        )
    }
}
