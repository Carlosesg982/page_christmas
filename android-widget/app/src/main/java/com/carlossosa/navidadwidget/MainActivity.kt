package com.carlossosa.navidadwidget

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.widget.Button
import android.widget.TextView
import android.widget.Toast
import java.util.Locale

class MainActivity : Activity() {

    private lateinit var tvBadge: TextView
    private lateinit var tvTitle: TextView
    private lateinit var tvCountdownMain: TextView
    private lateinit var tvCountdownSub: TextView
    private lateinit var fireworksOverlay: FireworksOverlayView

    private val handler = Handler(Looper.getMainLooper())
    private val ticker = object : Runnable {
        override fun run() {
            updateCountdownUi()
            handler.postDelayed(this, 1000L)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        tvBadge = findViewById(R.id.tv_badge)
        tvTitle = findViewById(R.id.tv_title)
        tvCountdownMain = findViewById(R.id.tv_countdown_main)
        tvCountdownSub = findViewById(R.id.tv_countdown_sub)
        fireworksOverlay = findViewById(R.id.fireworks_overlay)

        findViewById<Button>(R.id.btn_pin_widget).setOnClickListener {
            requestPinWidget()
        }

        findViewById<Button>(R.id.btn_launch_fireworks).setOnClickListener {
            fireworksOverlay.launchSalvo()
        }

        findViewById<Button>(R.id.btn_open_web).setOnClickListener {
            openWebCountdown()
        }

        updateCountdownUi()
        handleFireworksIntent(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleFireworksIntent(intent)
    }

    override fun onResume() {
        super.onResume()
        updateCountdownUi()
        ChristmasWidgetProvider.refreshAllWidgets(this)
        handler.removeCallbacks(ticker)
        handler.postDelayed(ticker, 1000L)
    }

    override fun onPause() {
        handler.removeCallbacks(ticker)
        super.onPause()
    }

    private fun handleFireworksIntent(intent: Intent?) {
        if (intent?.getBooleanExtra(EXTRA_LAUNCH_FIREWORKS, false) == true) {
            intent.removeExtra(EXTRA_LAUNCH_FIREWORKS)
            fireworksOverlay.post {
                fireworksOverlay.launchSalvo()
            }
        }
    }

    private fun updateCountdownUi() {
        val state = ChristmasCountdown.calculate()
        tvBadge.text = "✨ Rumbo a Navidad ${state.targetYear} ✨"
        tvTitle.text = "🎄 Navidad ${state.targetYear}"

        if (!state.isChristmasDay) {
            val dayLabel = if (state.days == 1L) "DÍA" else "DÍAS"
            val timeFormatted = String.format(
                Locale.US,
                "%02d:%02d:%02d",
                state.hours,
                state.minutes,
                state.seconds
            )
            tvCountdownMain.text = "${state.days} $dayLabel • $timeFormatted"
            tvCountdownSub.text = "¡Ya casi es Navidad!"
        } else {
            tvCountdownMain.text = "¡Hoy es Navidad!"
            tvCountdownSub.text = "¡Feliz Navidad a todos!"
        }
    }

    private fun requestPinWidget() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val appWidgetManager = AppWidgetManager.getInstance(this)
            val provider = ComponentName(this, ChristmasWidgetProvider::class.java)
            if (appWidgetManager.isRequestPinAppWidgetSupported) {
                val pinned = appWidgetManager.requestPinAppWidget(provider, null, null)
                if (!pinned) {
                    showManualWidgetToast()
                }
                return
            }
        }
        showManualWidgetToast()
    }

    private fun showManualWidgetToast() {
        Toast.makeText(
            this,
            getString(R.string.manual_pin_toast),
            Toast.LENGTH_LONG
        ).show()
    }

    private fun openWebCountdown() {
        val url = getString(R.string.web_countdown_url)
        val browserIntent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
        try {
            startActivity(browserIntent)
        } catch (_: ActivityNotFoundException) {
            Toast.makeText(
                this,
                "No se encontró un navegador para abrir $url",
                Toast.LENGTH_SHORT
            ).show()
        }
    }

    companion object {
        const val EXTRA_LAUNCH_FIREWORKS = "launch_fireworks"
    }
}
