package com.bmags.uglypets.network

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Test

class MultipartBodyTest {
    @Test
    fun encodesMultipartHeadersAndPreservesBinaryData() {
        val photo = byteArrayOf(
            0x89.toByte(),
            0x50,
            0x4E,
            0x47,
            0x00,
            0xFF.toByte()
        )

        val body = MultipartBody.encode(
            boundary = "TestBoundary",
            name = "Scruffy",
            photo = photo,
            mimeType = "image/png"
        )

        val header = (
            "--TestBoundary\r\n" +
            "Content-Disposition: form-data; name=\"name\"\r\n" +
            "Content-Type: text/plain; charset=UTF-8\r\n" +
            "\r\n" +
            "Scruffy\r\n" +
            "--TestBoundary\r\n" +
            "Content-Disposition: form-data; name=\"photo\"; " +
            "filename=\"photo.png\"\r\n" +
            "Content-Type: image/png\r\n" +
            "\r\n"
        ).toByteArray(Charsets.UTF_8)

        val footer = "\r\n--TestBoundary--\r\n"
            .toByteArray(Charsets.UTF_8)

        assertArrayEquals(
            header + photo + footer,
            body
        )
    }

    @Test
    fun encodesUnicodePetNamesAsUtf8() {
        val name = "Café"

        val body = MultipartBody.encode(
            boundary = "TestBoundary",
            name = name,
            photo = byteArrayOf(1, 2, 3),
            mimeType = "image/jpeg"
        )

        val text = String(body, Charsets.UTF_8)

        assertEquals(
            true,
            text.contains("\r\n\r\n$name\r\n")
        )

        assertEquals(
            true,
            text.contains("filename=\"photo.jpg\"")
        )
    }

    @Test(expected = IllegalArgumentException::class)
    fun rejectsUnsupportedImageTypes() {
        MultipartBody.encode(
            boundary = "TestBoundary",
            name = "Scruffy",
            photo = byteArrayOf(1, 2, 3),
            mimeType = "image/webp"
        )
    }
}
