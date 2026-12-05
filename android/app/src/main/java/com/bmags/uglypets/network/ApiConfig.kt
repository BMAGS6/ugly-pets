package com.bmags.uglypets.network

/**
 * Central configuration for backend communication.
 */
object ApiConfig {
    const val BASE_URL = "http://10.0.2.2:3000"

    fun url(path: String): String {
        return BASE_URL + "/" + path.trimStart('/')
    }
}
