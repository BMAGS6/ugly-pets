package com.bmags.uglypets.model

import org.json.JSONObject

data class Pet(
    val id: Long,
    val name: String,
    val imageUrl: String,
    val owner: User,
    val voteCount: Long,
    val createdAt: String
) {
    companion object {
        fun fromJson(json: JSONObject): Pet {
            return Pet(
                id = json.getLong("id"),
                name = json.getString("name"),
                imageUrl = json.getString("imageUrl"),
                owner = User.fromJson(json.getJSONObject("owner")),
                voteCount = json.getLong("voteCount"),
                createdAt = json.getString("createdAt")
            )
        }
    }
}
