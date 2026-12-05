package com.bmags.uglypets

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.View
import android.widget.ImageView
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast

import androidx.activity.enableEdgeToEdge
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

import com.google.android.material.button.MaterialButton
import com.google.android.material.textfield.TextInputEditText

import java.util.concurrent.Executors

import com.bmags.uglypets.auth.SessionManager
import com.bmags.uglypets.media.PhotoReader
import com.bmags.uglypets.media.SelectedPhoto
import com.bmags.uglypets.model.Pet
import com.bmags.uglypets.network.ApiClient

class AddPetActivity : AppCompatActivity() {
    private lateinit var session: SessionManager
    private lateinit var api: ApiClient

    private lateinit var photoPreview: ImageView
    private lateinit var photoInfo: TextView
    private lateinit var nameInput: TextInputEditText
    private lateinit var chooseButton: MaterialButton
    private lateinit var uploadButton: MaterialButton
    private lateinit var cancelButton: MaterialButton
    private lateinit var loadingIndicator: ProgressBar
    private lateinit var errorMessage: TextView

    private val photoWorker = Executors.newSingleThreadExecutor()

    private var selectedPhoto: SelectedPhoto? = null
    private var selectedUri: Uri? = null
    private var busy = false

    /**
     * Opens Android's system photo picker.
     */
    private val photoPicker = registerForActivityResult(
        ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri != null && ::photoPreview.isInitialized) {
            loadPhoto(uri)
        }
    }

    private val localNetworkPermission = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (::uploadButton.isInitialized) {
            setBusy(false)

            if (granted) {
                uploadPet()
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
        setContentView(R.layout.activity_add_pet)

        configureInsets()

        photoPreview = findViewById(R.id.photoPreview)
        photoInfo = findViewById(R.id.photoInfo)
        nameInput = findViewById(R.id.petNameInput)
        chooseButton = findViewById(R.id.choosePhotoButton)
        uploadButton = findViewById(R.id.uploadButton)
        cancelButton = findViewById(R.id.cancelButton)
        loadingIndicator = findViewById(R.id.loadingIndicator)
        errorMessage = findViewById(R.id.errorMessage)

        chooseButton.setOnClickListener {
            photoPicker.launch(
                PickVisualMediaRequest(
                    ActivityResultContracts.PickVisualMedia.ImageOnly
                )
            )
        }

        uploadButton.setOnClickListener {
            uploadPet()
        }

        cancelButton.setOnClickListener {
            finish()
        }

        setBusy(false)

        // Restore the selected image after an activity recreation.
        savedInstanceState?.getString("photo_uri")?.let { value ->
            loadPhoto(Uri.parse(value))
        }
    }

    private fun configureInsets() {
        val root = findViewById<View>(R.id.main)

        ViewCompat.setOnApplyWindowInsetsListener(root) {
            view, insets ->

            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or
                WindowInsetsCompat.Type.displayCutout() or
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
    }

    /**
     * Reads the selected image without blocking the UI thread.
     */
    private fun loadPhoto(uri: Uri) {
        if (busy || isFinishing) {
            return
        }

        selectedPhoto = null
        selectedUri = uri

        photoPreview.setImageResource(
            android.R.drawable.ic_menu_gallery
        )

        photoInfo.setText(R.string.photo_requirements)
        chooseButton.setText(R.string.choose_photo)

        errorMessage.visibility = View.GONE

        setBusy(true)

        val reader = PhotoReader(applicationContext)

        photoWorker.execute {
            val result = runCatching {
                reader.read(uri)
            }

            runOnUiThread {
                if (isDestroyed || isFinishing) {
                    return@runOnUiThread
                }

                result.onSuccess { photo ->
                    selectedPhoto = photo

                    photoPreview.setImageBitmap(photo.preview)

                    photoInfo.text = getString(
                        R.string.photo_selected,
                        photo.bytes.size / 1048576.0
                    )

                    chooseButton.setText(R.string.change_photo)
                }.onFailure { error ->
                    selectedUri = null

                    val message =
                        if (error is IllegalArgumentException) {
                            error.message
                        } else {
                            null
                        }

                    showError(
                        message ?: getString(
                            R.string.photo_read_error
                        )
                    )
                }

                setBusy(false)
            }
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
     * Sends the selected photo and pet name to the API.
     */
    private fun uploadPet() {
        if (busy || isFinishing) {
            return
        }

        val token = session.token

        if (token.isNullOrBlank()) {
            openLogin()
            return
        }

        val name = nameInput.text?.toString().orEmpty().trim()

        val length = name.codePointCount(0, name.length)

        if (length !in 1..40 || name.contains('\u0000')) {
            showError(getString(R.string.invalid_pet_name))
            return
        }

        val photo = selectedPhoto

        if (photo == null) {
            showError(getString(R.string.photo_required))
            return
        }

        if (!hasNetworkPermission()) {
            setBusy(true)

            localNetworkPermission.launch(
                Manifest.permission.ACCESS_LOCAL_NETWORK
            )

            return
        }

        errorMessage.visibility = View.GONE

        setBusy(true)

        api.uploadPet(
            name = name,
            photo = photo.bytes,
            mimeType = photo.mimeType,
            token = token,
            tag = this,

            onSuccess = { response ->
                setBusy(false)

                val result = runCatching {
                    Pet.fromJson(response)
                }

                result.onSuccess {
                    Toast.makeText(
                        this,
                        R.string.upload_success,
                        Toast.LENGTH_SHORT
                    ).show()

                    // Returning to the feed triggers onResume(),
                    // which automatically retrieves current data.
                    finish()
                }.onFailure {
                    showError(
                        getString(R.string.invalid_feed_response)
                    )
                }
            },

            onError = { error ->
                setBusy(false)

                if (error.statusCode == 401) {
                    Toast.makeText(
                        this,
                        R.string.session_expired,
                        Toast.LENGTH_LONG
                    ).show()

                    openLogin()
                } else {
                    showError(error.message)
                }
            }
        )
    }

    private fun setBusy(value: Boolean) {
        busy = value

        chooseButton.isEnabled = !value
        nameInput.isEnabled = !value
        cancelButton.isEnabled = !value

        uploadButton.isEnabled =
            !value && selectedPhoto != null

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

    override fun onSaveInstanceState(outState: Bundle) {
        selectedUri?.let {
            outState.putString("photo_uri", it.toString())
        }

        super.onSaveInstanceState(outState)
    }

    override fun onDestroy() {
        if (::api.isInitialized) {
            api.cancel(this)
        }

        photoWorker.shutdownNow()

        selectedPhoto = null

        super.onDestroy()
    }
}
