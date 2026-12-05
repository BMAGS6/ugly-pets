package com.bmags.uglypets.auth

import android.content.Context
import com.bmags.uglypets.model.User

/**
 * Manages the application's persistent authentication session.
 *
 * Passwords are never stored on the client.
 */
class SessionManager(context: Context) {
    private val preferences = context.applicationContext
        .getSharedPreferences(
            "ugly_pets_session",
            Context.MODE_PRIVATE
        )

    val token: String?
        get() = preferences.getString("token", null)

    val username: String?
        get() = preferences.getString("username", null)

    val userId: Long
        get() = preferences.getLong("user_id", -1)

    val isSignedIn: Boolean
        get() = !token.isNullOrBlank()

    fun save(token: String, user: User) {
        preferences.edit()
            .putString("token", token)
            .putString("username", user.username)
            .putLong("user_id", user.id)
            .apply()
    }

    fun clear() {
        preferences.edit().clear().apply()
    }
}
