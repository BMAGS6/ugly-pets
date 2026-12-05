package com.bmags.uglypets

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.view.View
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast

import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView

import com.android.volley.Request
import com.google.android.material.button.MaterialButton

import com.bmags.uglypets.adapter.PetAdapter
import com.bmags.uglypets.auth.SessionManager
import com.bmags.uglypets.model.Pet
import com.bmags.uglypets.network.ApiClient
import com.bmags.uglypets.network.ApiError

class FeedActivity : AppCompatActivity() {
    private lateinit var session: SessionManager
    private lateinit var api: ApiClient
    private lateinit var adapter: PetAdapter

    private lateinit var refreshButton: MaterialButton
    private lateinit var loadingIndicator: ProgressBar
    private lateinit var errorMessage: TextView
    private lateinit var emptyMessage: TextView

    private var busy = false

    private val localNetworkPermission =
        registerForActivityResult(
            ActivityResultContracts.RequestPermission()
        ) { granted ->
            if (granted) {
                loadFeed()
            } else if (::errorMessage.isInitialized) {
                showError(
                    getString(R.string.local_network_required)
                )
            }
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        session = SessionManager(this)
        api = ApiClient(this)

        if (!session.isSignedIn) {
            openLogin()
            return
        }

        enableEdgeToEdge()
        setContentView(R.layout.activity_feed)

        configureInsets()

        refreshButton = findViewById(R.id.refreshButton)
        loadingIndicator = findViewById(R.id.loadingIndicator)
        errorMessage = findViewById(R.id.errorMessage)
        emptyMessage = findViewById(R.id.emptyMessage)

        findViewById<TextView>(R.id.welcomeMessage).text =
            getString(
                R.string.welcome_user,
                session.username.orEmpty()
            )

        adapter = PetAdapter { pet ->
            voteForPet(pet)
        }

        findViewById<RecyclerView>(R.id.petList).apply {
            layoutManager = LinearLayoutManager(this@FeedActivity)
            adapter = this@FeedActivity.adapter
        }

        refreshButton.setOnClickListener {
            if (hasNetworkPermission()) {
                loadFeed()
            } else {
                localNetworkPermission.launch(
                    Manifest.permission.ACCESS_LOCAL_NETWORK
                )
            }
        }

        findViewById<MaterialButton>(R.id.addPetButton)
            .setOnClickListener {
                startActivity(
                    Intent(this, AddPetActivity::class.java)
                )
            }

        findViewById<MaterialButton>(R.id.leaderboardButton)
            .setOnClickListener {
                startActivity(
                    Intent(this, LeaderboardActivity::class.java)
                )
            }

        findViewById<MaterialButton>(R.id.signOutButton)
            .setOnClickListener {
                openLogin()
            }
    }

    /**
     * Preserves layout padding while accounting for system bars.
     */
    private fun configureInsets() {
        val root = findViewById<View>(R.id.main)

        val left = root.paddingLeft
        val top = root.paddingTop
        val right = root.paddingRight
        val bottom = root.paddingBottom

        ViewCompat.setOnApplyWindowInsetsListener(root) {
            view, insets ->

            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or
                WindowInsetsCompat.Type.displayCutout()
            )

            view.setPadding(
                left + bars.left,
                top + bars.top,
                right + bars.right,
                bottom + bars.bottom
            )

            insets
        }
    }

    private fun hasNetworkPermission(): Boolean {
        return Build.VERSION.SDK_INT < 37 ||
            ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.ACCESS_LOCAL_NETWORK
            ) == PackageManager.PERMISSION_GRANTED
    }

    /**
     * Refresh automatically whenever the feed is reopened.
     */
    override fun onResume() {
        super.onResume()

        if (::adapter.isInitialized) {
            loadFeed()
        }
    }

    /**
     * Retrieves the current pet feed from the server.
     */
    private fun loadFeed() {
        if (busy || isFinishing || !::adapter.isInitialized) {
            return
        }

        val token = session.token

        if (token.isNullOrBlank()) {
            openLogin()
            return
        }

        if (!hasNetworkPermission()) {
            showError(
                getString(R.string.local_network_required)
            )
            return
        }

        errorMessage.visibility = View.GONE
        setBusy(true)

        api.request(
            method = Request.Method.GET,
            path = "/api/pets",
            tag = this,
            token = token,

            onSuccess = { response ->
                setBusy(false)

                val result = runCatching {
                    val items = response.getJSONArray("items")

                    List(items.length()) { index ->
                        Pet.fromJson(items.getJSONObject(index))
                    }
                }

                result.onSuccess { pets ->
                    adapter.submitPets(pets)

                    emptyMessage.visibility =
                        if (pets.isEmpty()) {
                            View.VISIBLE
                        } else {
                            View.GONE
                        }
                }.onFailure {
                    showError(
                        getString(R.string.invalid_feed_response)
                    )
                }
            },

            onError = { error ->
                setBusy(false)
                handleApiError(error)
            }
        )
    }

    /**
     * Casts an ugly vote and updates the affected pet
     * using the authoritative server response.
     */
    private fun voteForPet(pet: Pet) {
        if (busy || isFinishing) {
            return
        }

        val token = session.token

        if (token.isNullOrBlank()) {
            openLogin()
            return
        }

        if (!hasNetworkPermission()) {
            showError(
                getString(R.string.local_network_required)
            )
            return
        }

        errorMessage.visibility = View.GONE
        setBusy(true)

        api.request(
            method = Request.Method.PUT,
            path = "/api/pets/${pet.id}/vote",
            tag = this,
            token = token,

            onSuccess = { response ->
                setBusy(false)

                val result = runCatching {
                    Pet.fromJson(response).also { updated ->
                        require(updated.id == pet.id)
                    }
                }

                result.onSuccess { updated ->
                    adapter.updatePet(updated)
                }.onFailure {
                    showError(
                        getString(R.string.invalid_feed_response)
                    )
                }
            },

            onError = { error ->
                setBusy(false)
                handleApiError(error)
            }
        )
    }

    /**
     * Handles errors without crashing the application.
     */
    private fun handleApiError(error: ApiError) {
        if (error.statusCode == 401) {
            Toast.makeText(
                this,
                R.string.session_expired,
                Toast.LENGTH_LONG
            ).show()

            openLogin()
            return
        }

        showError(error.message)
    }

    private fun setBusy(value: Boolean) {
        busy = value

        refreshButton.isEnabled = !value
        adapter.setVotingEnabled(!value)

        loadingIndicator.visibility =
            if (value) View.VISIBLE else View.GONE
    }

    private fun showError(message: String) {
        errorMessage.text = message
        errorMessage.visibility = View.VISIBLE
    }

    private fun openLogin() {
        api.cancel(this)
        session.clear()

        val intent = Intent(this, MainActivity::class.java)
            .addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK or
                Intent.FLAG_ACTIVITY_CLEAR_TASK
            )

        startActivity(intent)
        finish()
    }

    override fun onStop() {
        if (::api.isInitialized) {
            api.cancel(this)
        }

        if (::adapter.isInitialized) {
            setBusy(false)
        }

        super.onStop()
    }
}
