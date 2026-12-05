package com.bmags.uglypets.model

import org.json.JSONObject

data class User(
    val id: Long,
    val username: String
) {
    companion object {
        fun fromJson(json: JSONObject): User {
            return User(
                id = json.getLong("id"),
                username = json.getString("username")
            )
        }
    }
}
