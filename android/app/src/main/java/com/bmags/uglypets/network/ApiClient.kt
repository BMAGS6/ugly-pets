package com.bmags.uglypets.network

import android.content.Context

import com.android.volley.DefaultRetryPolicy
import com.android.volley.NoConnectionError
import com.android.volley.ParseError
import com.android.volley.Request
import com.android.volley.RequestQueue
import com.android.volley.TimeoutError
import com.android.volley.VolleyError
import com.android.volley.toolbox.JsonObjectRequest
import com.android.volley.toolbox.Volley

import org.json.JSONObject

data class ApiError(
    val statusCode: Int?,
    val message: String
)

/**
 * Centralized asynchronous HTTP client.
 *
 * A single request queue is shared across the application.
 */
class ApiClient(context: Context) {
    private val queue = getQueue(context)

    companion object {
        private var sharedQueue: RequestQueue? = null

        @Synchronized
        private fun getQueue(context: Context): RequestQueue {
            return sharedQueue
                ?: Volley.newRequestQueue(context.applicationContext)
                    .also { sharedQueue = it }
        }

        private fun parseError(error: VolleyError): ApiError {
            val response = error.networkResponse

            val serverMessage = response?.data?.let { data ->
                runCatching {
                    JSONObject(String(data, Charsets.UTF_8))
                        .optString("error")
                        .takeIf { it.isNotBlank() }
                }.getOrNull()
            }

            val message = serverMessage ?: when {
                error is TimeoutError ->
                    "The server did not respond in time."

                error is NoConnectionError ->
                    "Unable to connect to the server."

                error is ParseError ->
                    "The server returned an invalid response."

                response == null ->
                    "A network error occurred."

                else ->
                    "Request failed (HTTP ${response.statusCode})."
            }

            return ApiError(response?.statusCode, message)
        }
    }

    /**
     * Sends an asynchronous JSON request.
     */
    fun request(
        method: Int,
        path: String,
        tag: Any,
        body: JSONObject? = null,
        token: String? = null,
        onSuccess: (JSONObject) -> Unit,
        onError: (ApiError) -> Unit
    ) {
        val request = object : JsonObjectRequest(
            method,
            ApiConfig.url(path),
            body,
            { response -> onSuccess(response) },
            { error -> onError(parseError(error)) }
        ) {
            override fun getHeaders(): MutableMap<String, String> {
                val headers = mutableMapOf(
                    "Accept" to "application/json"
                )

                if (token != null) {
                    headers["Authorization"] = "Bearer $token"
                }

                return headers
            }
        }

        request.setTag(tag)
        request.setShouldCache(false)

        request.setRetryPolicy(
            DefaultRetryPolicy(
                10_000,
                0,
                DefaultRetryPolicy.DEFAULT_BACKOFF_MULT
            )
        )

        queue.add(request)
    }

    fun authenticate(
        register: Boolean,
        username: String,
        password: String,
        tag: Any,
        onSuccess: (JSONObject) -> Unit,
        onError: (ApiError) -> Unit
    ) {
        val path = if (register) {
            "/api/auth/register"
        } else {
            "/api/auth/login"
        }

        val body = JSONObject()
            .put("username", username)
            .put("password", password)

        request(
            method = Request.Method.POST,
            path = path,
            tag = tag,
            body = body,
            onSuccess = onSuccess,
            onError = onError
        )
    }

    /**
     * Uploads a pet photograph using multipart/form-data.
     */
    fun uploadPet(
        name: String,
        photo: ByteArray,
        mimeType: String,
        token: String,
        tag: Any,
        onSuccess: (JSONObject) -> Unit,
        onError: (ApiError) -> Unit
    ) {
        val request = MultipartRequest(
            url = ApiConfig.url("/api/pets"),
            token = token,
            name = name,
            photo = photo,
            mimeType = mimeType,
            onSuccess = { response -> onSuccess(response) },
            onError = { error -> onError(parseError(error)) }
        )

        request.setTag(tag)
        request.setShouldCache(false)

        request.setRetryPolicy(
            DefaultRetryPolicy(
                30_000,
                0,
                DefaultRetryPolicy.DEFAULT_BACKOFF_MULT
            )
        )

        queue.add(request)
    }

    fun cancel(tag: Any) {
        queue.cancelAll(tag)
    }
}
