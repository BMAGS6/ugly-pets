package com.bmags.uglypets

import android.content.Intent
import android.os.Bundle
import android.widget.TextView

import androidx.activity.enableEdgeToEdge
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

import com.google.android.material.button.MaterialButton
import com.bmags.uglypets.auth.SessionManager

class FeedActivity : AppCompatActivity() {
    private lateinit var session: SessionManager

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        session = SessionManager(this)

        if (!session.isSignedIn) {
            openLogin()
            return
        }

        enableEdgeToEdge()
        setContentView(R.layout.activity_feed)

        val root = findViewById<android.view.View>(R.id.main)
        val padding = root.paddingLeft

        ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars()
            )

            view.setPadding(
                padding + bars.left,
                padding + bars.top,
                padding + bars.right,
                padding + bars.bottom
            )

            insets
        }

        findViewById<TextView>(R.id.welcomeMessage).text =
            getString(
                R.string.welcome_user,
                session.username.orEmpty()
            )

        findViewById<MaterialButton>(R.id.signOutButton)
            .setOnClickListener {
                session.clear()
                openLogin()
            }
    }

    private fun openLogin() {
        val intent = Intent(this, MainActivity::class.java)
            .addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK or
                Intent.FLAG_ACTIVITY_CLEAR_TASK
            )

        startActivity(intent)
        finish()
    }
}
