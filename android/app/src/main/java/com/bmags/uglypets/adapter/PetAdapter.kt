package com.bmags.uglypets.adapter

import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.ImageView
import android.widget.TextView

import androidx.recyclerview.widget.RecyclerView

import com.google.android.material.button.MaterialButton
import com.squareup.picasso.Picasso

import com.bmags.uglypets.R
import com.bmags.uglypets.model.Pet
import com.bmags.uglypets.network.ApiConfig

/**
 * Displays pet records and forwards vote requests
 * to the activity.
 */
class PetAdapter(
    private val onVote: (Pet) -> Unit
) : RecyclerView.Adapter<PetAdapter.PetViewHolder>() {

    private val pets = mutableListOf<Pet>()
    private var votingEnabled = true

    class PetViewHolder(view: View) :
        RecyclerView.ViewHolder(view) {

        val photo: ImageView =
            view.findViewById(R.id.petPhoto)

        val name: TextView =
            view.findViewById(R.id.petName)

        val owner: TextView =
            view.findViewById(R.id.petOwner)

        val voteCount: TextView =
            view.findViewById(R.id.petVoteCount)

        val voteButton: MaterialButton =
            view.findViewById(R.id.voteButton)
    }

    override fun onCreateViewHolder(
        parent: ViewGroup,
        viewType: Int
    ): PetViewHolder {
        val view = LayoutInflater.from(parent.context)
            .inflate(R.layout.item_pet, parent, false)

        return PetViewHolder(view)
    }

    override fun getItemCount(): Int = pets.size

    override fun onBindViewHolder(
        holder: PetViewHolder,
        position: Int
    ) {
        val pet = pets[position]
        val context = holder.itemView.context

        holder.name.text = pet.name

        holder.owner.text = context.getString(
            R.string.pet_owner,
            pet.owner.username
        )

        holder.voteCount.text = context.getString(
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

        holder.voteButton.isEnabled = votingEnabled

        holder.voteButton.setOnClickListener {
            val current = holder.bindingAdapterPosition

            if (votingEnabled &&
                current != RecyclerView.NO_POSITION
            ) {
                onVote(pets[current])
            }
        }
    }

    /**
     * Replaces the entire feed with current server data.
     */
    fun submitPets(items: List<Pet>) {
        pets.clear()
        pets.addAll(items)
        notifyDataSetChanged()
    }

    /**
     * Updates only the pet affected by a successful vote.
     */
    fun updatePet(pet: Pet) {
        val index = pets.indexOfFirst { it.id == pet.id }

        if (index != -1) {
            pets[index] = pet
            notifyItemChanged(index)
        }
    }

    fun setVotingEnabled(enabled: Boolean) {
        if (votingEnabled == enabled) {
            return
        }

        votingEnabled = enabled

        if (itemCount > 0) {
            notifyItemRangeChanged(0, itemCount)
        }
    }

    override fun onViewRecycled(holder: PetViewHolder) {
        Picasso.get().cancelRequest(holder.photo)

        holder.photo.setImageDrawable(null)
        holder.voteButton.setOnClickListener(null)

        super.onViewRecycled(holder)
    }
}
