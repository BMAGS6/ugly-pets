package com.bmags.uglypets.adapter

import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.ImageView
import android.widget.TextView

import androidx.recyclerview.widget.RecyclerView

import com.squareup.picasso.Picasso

import com.bmags.uglypets.R
import com.bmags.uglypets.model.Pet
import com.bmags.uglypets.network.ApiConfig

/**
 * Displays pets in the ranking order supplied by the server.
 */
class LeaderboardAdapter :
    RecyclerView.Adapter<LeaderboardAdapter.RankedPetViewHolder>() {

    private val pets = mutableListOf<Pet>()

    class RankedPetViewHolder(view: View) :
        RecyclerView.ViewHolder(view) {

        val rank: TextView =
            view.findViewById(R.id.petRank)

        val photo: ImageView =
            view.findViewById(R.id.rankedPetPhoto)

        val name: TextView =
            view.findViewById(R.id.rankedPetName)

        val owner: TextView =
            view.findViewById(R.id.rankedPetOwner)

        val votes: TextView =
            view.findViewById(R.id.rankedPetVotes)
    }

    override fun onCreateViewHolder(
        parent: ViewGroup,
        viewType: Int
    ): RankedPetViewHolder {
        val view = LayoutInflater.from(parent.context)
            .inflate(R.layout.item_leaderboard, parent, false)

        return RankedPetViewHolder(view)
    }

    override fun getItemCount(): Int = pets.size

    override fun onBindViewHolder(
        holder: RankedPetViewHolder,
        position: Int
    ) {
        val pet = pets[position]
        val context = holder.itemView.context

        // The API already returns pets in ranked order.
        holder.rank.text = context.getString(
            R.string.leaderboard_rank,
            position + 1
        )

        holder.name.text = pet.name

        holder.owner.text = context.getString(
            R.string.pet_owner,
            pet.owner.username
        )

        holder.votes.text = context.getString(
            R.string.pet_vote_count,
            pet.voteCount
        )

        holder.photo.contentDescription = context.getString(
            R.string.pet_photo_description,
            pet.name
        )

        Picasso.get()
            .load(ApiConfig.url(pet.imageUrl))
            .placeholder(android.R.drawable.ic_menu_gallery)
            .error(android.R.drawable.ic_menu_report_image)
            .fit()
            .centerInside()
            .into(holder.photo)
    }

    fun submitPets(items: List<Pet>) {
        pets.clear()
        pets.addAll(items)

        notifyDataSetChanged()
    }

    override fun onViewRecycled(holder: RankedPetViewHolder) {
        Picasso.get().cancelRequest(holder.photo)

        holder.photo.setImageDrawable(null)

        super.onViewRecycled(holder)
    }
}
