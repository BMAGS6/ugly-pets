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

import com.bmags.uglypets.adapter.LeaderboardAdapter
import com.bmags.uglypets.auth.SessionManager
import com.bmags.uglypets.model.Pet
import com.bmags.uglypets.network.ApiClient
import com.bmags.uglypets.network.ApiError

class LeaderboardActivity : AppCompatActivity() {
    private lateinit var session: SessionManager
    private lateinit var api: ApiClient
    private lateinit var adapter: LeaderboardAdapter

    private lateinit var refreshButton: MaterialButton
    private lateinit var loadingIndicator: ProgressBar
    private lateinit var errorMessage: TextView
    private lateinit var emptyMessage: TextView

    private var busy = false

    private val localNetworkPermission =
        registerForActivityResult(
            ActivityResultContracts.RequestPermission()
        ) { granted ->
            if (::adapter.isInitialized) {
                if (granted) {
                    loadLeaderboard()
                } else {
                    showError(
                        getString(R.string.local_network_required)
                    )
                }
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
        setContentView(R.layout.activity_leaderboard)

        configureInsets()

        refreshButton = findViewById(R.id.refreshButton)
        loadingIndicator = findViewById(R.id.loadingIndicator)
        errorMessage = findViewById(R.id.errorMessage)
        emptyMessage = findViewById(R.id.emptyMessage)

        adapter = LeaderboardAdapter()

        findViewById<RecyclerView>(R.id.leaderboardList).apply {
            layoutManager = LinearLayoutManager(
                this@LeaderboardActivity
            )

            adapter = this@LeaderboardActivity.adapter
        }

        findViewById<MaterialButton>(R.id.backButton)
            .setOnClickListener {
                finish()
            }

        refreshButton.setOnClickListener {
            if (hasNetworkPermission()) {
                loadLeaderboard()
            } else {
                localNetworkPermission.launch(
                    Manifest.permission.ACCESS_LOCAL_NETWORK
                )
            }
        }
    }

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

    override fun onResume() {
        super.onResume()

        if (::adapter.isInitialized) {
            loadLeaderboard()
        }
    }

    /**
     * Retrieves fresh rankings whenever the screen is opened.
     */
    private fun loadLeaderboard() {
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
            path = "/api/leaderboard",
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
                        getString(
                            R.string.invalid_leaderboard_response
                        )
                    )
                }
            },

            onError = { error ->
                setBusy(false)
                handleApiError(error)
            }
        )
    }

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
