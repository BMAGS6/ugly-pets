package com.bmags.uglypets.network

import java.util.UUID

import com.android.volley.Request
import com.android.volley.Response
import com.android.volley.toolbox.JsonObjectRequest

import org.json.JSONObject

/**
 * Uploads a photograph while retaining Volley's existing
 * JSON response parsing and asynchronous request handling.
 */
internal class MultipartRequest(
    url: String,
    private val token: String,
    private val name: String,
    private val photo: ByteArray,
    private val mimeType: String,
    onSuccess: Response.Listener<JSONObject>,
    onError: Response.ErrorListener
) : JsonObjectRequest(
    Request.Method.POST,
    url,
    null,
    onSuccess,
    onError
) {
    private val boundary = "UglyPets-${UUID.randomUUID()}"

    private val multipartData by lazy {
        MultipartBody.encode(
            boundary,
            name,
            photo,
            mimeType
        )
    }

    override fun getBodyContentType(): String {
        return "multipart/form-data; boundary=$boundary"
    }

    override fun getBody(): ByteArray {
        return multipartData
    }

    override fun getHeaders(): MutableMap<String, String> {
        return mutableMapOf(
            "Accept" to "application/json",
            "Authorization" to "Bearer $token"
        )
    }
}
