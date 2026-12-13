package com.carlossosa.navidadwidget

import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.os.SystemClock
import android.util.AttributeSet
import android.view.View
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.random.Random

class FireworksOverlayView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
    defStyleAttr: Int = 0
) : View(context, attrs, defStyleAttr) {

    private data class Particle(
        var x: Float,
        var y: Float,
        var vx: Float,
        var vy: Float,
        val color: Int,
        val radius: Float,
        val lifeSeconds: Float,
        var ageSeconds: Float = 0f
    )

    private val palette = intArrayOf(
        0xFFF0C243.toInt(), // Dorado brillante
        0xFFFCE8A6.toInt(), // Champagne
        0xFFD32F2F.toInt(), // Carmesí festivo
        0xFF2E7D42.toInt(), // Pino esmeralda
        0xFFFFFDF9.toInt()  // Blanco cálido
    )

    private val particles = mutableListOf<Particle>()
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.FILL
    }

    private var lastFrameMillis = 0L
    private var isAnimating = false

    init {
        isClickable = false
        isFocusable = false
    }

    fun launchSalvo() {
        val delays = longArrayOf(0L, 260L, 540L, 860L, 1180L)
        for (delay in delays) {
            postDelayed({
                if (isAttachedToWindow) {
                    spawnRandomBurst()
                }
            }, delay)
        }
    }

    private fun spawnRandomBurst() {
        val w = width.toFloat()
        val h = height.toFloat()
        if (w <= 0f || h <= 0f) {
            post { spawnRandomBurst() }
            return
        }

        val cx = w * (0.18f + Random.nextFloat() * 0.64f)
        val cy = h * (0.16f + Random.nextFloat() * 0.42f)
        val density = resources.displayMetrics.density
        val count = 34
        val mainColor = palette[Random.nextInt(palette.size)]

        for (i in 0 until count) {
            val angle = (2.0 * PI * i / count) + (Random.nextDouble() - 0.5) * 0.25
            val speed = (85f + Random.nextFloat() * 175f) * density
            val particleColor = if (Random.nextFloat() < 0.7f) {
                mainColor
            } else {
                palette[Random.nextInt(palette.size)]
            }
            particles.add(
                Particle(
                    x = cx,
                    y = cy,
                    vx = (cos(angle) * speed).toFloat(),
                    vy = (sin(angle) * speed).toFloat(),
                    color = particleColor,
                    radius = (2.2f + Random.nextFloat() * 2.4f) * density,
                    lifeSeconds = 0.95f + Random.nextFloat() * 0.55f
                )
            )
        }

        if (!isAnimating) {
            isAnimating = true
            lastFrameMillis = SystemClock.elapsedRealtime()
            postInvalidateOnAnimation()
        }
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        if (particles.isEmpty()) {
            isAnimating = false
            return
        }

        val now = SystemClock.elapsedRealtime()
        val dt = min(0.05f, max(0.001f, (now - lastFrameMillis) / 1000f))
        lastFrameMillis = now

        val gravity = 210f * resources.displayMetrics.density
        val iterator = particles.iterator()

        while (iterator.hasNext()) {
            val p = iterator.next()
            p.ageSeconds += dt
            if (p.ageSeconds >= p.lifeSeconds) {
                iterator.remove()
                continue
            }

            p.vx *= 0.97f
            p.vy = p.vy * 0.97f + gravity * dt
            p.x += p.vx * dt
            p.y += p.vy * dt

            val progress = p.ageSeconds / p.lifeSeconds
            val alpha = ((1f - progress) * 255f).toInt().coerceIn(0, 255)
            paint.color = p.color
            paint.alpha = alpha
            canvas.drawCircle(p.x, p.y, p.radius * (1f - progress * 0.35f), paint)
        }

        if (particles.isNotEmpty()) {
            postInvalidateOnAnimation()
        } else {
            isAnimating = false
        }
    }

    override fun onDetachedFromWindow() {
        removeCallbacks(null)
        particles.clear()
        isAnimating = false
        super.onDetachedFromWindow()
    }
}
