package com.bmags.uglypets

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.view.View
import android.widget.ProgressBar
import android.widget.TextView

import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

import com.google.android.material.button.MaterialButton
import com.google.android.material.textfield.TextInputEditText

import com.bmags.uglypets.auth.SessionManager
import com.bmags.uglypets.model.User
import com.bmags.uglypets.network.ApiClient

class MainActivity : AppCompatActivity() {
    private lateinit var session: SessionManager
    private lateinit var api: ApiClient

    private lateinit var usernameInput: TextInputEditText
    private lateinit var passwordInput: TextInputEditText
    private lateinit var signInButton: MaterialButton
    private lateinit var registerButton: MaterialButton
    private lateinit var loadingIndicator: ProgressBar
    private lateinit var errorMessage: TextView

    private var pendingRegistration: Boolean? = null
    private var busy = false

    private val localNetworkPermission =
        registerForActivityResult(
            ActivityResultContracts.RequestPermission()
        ) { granted ->
            val register = pendingRegistration
            pendingRegistration = null

            setBusy(false)

            if (granted && register != null) {
                authenticate(register)
            } else if (!granted) {
                showError(
                    getString(R.string.local_network_required)
                )
            }
        }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        session = SessionManager(this)
        api = ApiClient(this)

        if (session.isSignedIn) {
            openFeed()
            return
        }

        enableEdgeToEdge()
        setContentView(R.layout.activity_main)

        ViewCompat.setOnApplyWindowInsetsListener(
            findViewById(R.id.main)
        ) { view, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or
                WindowInsetsCompat.Type.ime()
            )

            view.setPadding(
                bars.left,
                bars.top,
                bars.right,
                bars.bottom
            )

            insets
        }

        usernameInput = findViewById(R.id.usernameInput)
        passwordInput = findViewById(R.id.passwordInput)
        signInButton = findViewById(R.id.signInButton)
        registerButton = findViewById(R.id.registerButton)
        loadingIndicator = findViewById(R.id.loadingIndicator)
        errorMessage = findViewById(R.id.errorMessage)

        signInButton.setOnClickListener {
            authenticate(false)
        }

        registerButton.setOnClickListener {
            authenticate(true)
        }
    }

    private fun authenticate(register: Boolean) {
        if (busy) {
            return
        }

        val username = usernameInput.text?.toString().orEmpty()
        val password = passwordInput.text?.toString().orEmpty()

        if (username.isEmpty() || password.isEmpty()) {
            showError(getString(R.string.credentials_required))
            return
        }

        errorMessage.visibility = View.GONE

        // Android 17 introduces local network runtime permissions.
        if (Build.VERSION.SDK_INT >= 37 &&
            ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.ACCESS_LOCAL_NETWORK
            ) != PackageManager.PERMISSION_GRANTED
        ) {
            pendingRegistration = register
            setBusy(true)

            localNetworkPermission.launch(
                Manifest.permission.ACCESS_LOCAL_NETWORK
            )

            return
        }

        setBusy(true)

        api.authenticate(
            register = register,
            username = username,
            password = password,
            tag = this,

            onSuccess = { response ->
                setBusy(false)

                val result = runCatching {
                    val token = response.getString("token")
                    val user = User.fromJson(
                        response.getJSONObject("user")
                    )

                    require(token.isNotBlank())
                    require(user.id > 0)
                    require(user.username.isNotBlank())

                    token to user
                }

                result.onSuccess { (token, user) ->
                    session.save(token, user)
                    passwordInput.text?.clear()

                    openFeed()
                }.onFailure {
                    showError(
                        getString(R.string.invalid_server_response)
                    )
                }
            },

            onError = { error ->
                setBusy(false)
                showError(error.message)
            }
        )
    }

    private fun setBusy(value: Boolean) {
        busy = value

        usernameInput.isEnabled = !value
        passwordInput.isEnabled = !value
        signInButton.isEnabled = !value
        registerButton.isEnabled = !value

        loadingIndicator.visibility =
            if (value) View.VISIBLE else View.GONE
    }

    private fun showError(message: String) {
        errorMessage.text = message
        errorMessage.visibility = View.VISIBLE
    }

    private fun openFeed() {
        val intent = Intent(this, FeedActivity::class.java)
            .addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK or
                Intent.FLAG_ACTIVITY_CLEAR_TASK
            )

        startActivity(intent)
        finish()
    }

    override fun onDestroy() {
        if (::api.isInitialized) {
            api.cancel(this)
        }

        super.onDestroy()
    }
}
