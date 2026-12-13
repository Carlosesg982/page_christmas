package com.carlossosa.navidadwidget

import java.util.Calendar
import kotlin.math.max

object ChristmasCountdown {

    private const val MILLIS_PER_SECOND = 1000L
    private const val MILLIS_PER_MINUTE = 60L * MILLIS_PER_SECOND
    private const val MILLIS_PER_HOUR = 60L * MILLIS_PER_MINUTE
    private const val MILLIS_PER_DAY = 24L * MILLIS_PER_HOUR

    data class State(
        val targetYear: Int,
        val isChristmasDay: Boolean,
        val days: Long,
        val remainingMillisInDay: Long,
        val hours: Int,
        val minutes: Int,
        val seconds: Int,
        val nextMidnightMillis: Long
    )

    fun calculate(nowMillis: Long = System.currentTimeMillis()): State {
        val now = Calendar.getInstance().apply {
            timeInMillis = nowMillis
        }

        val currentYear = now.get(Calendar.YEAR)
        val currentMonth = now.get(Calendar.MONTH)
        val currentDay = now.get(Calendar.DAY_OF_MONTH)

        val isChristmasDay = currentYear >= 2026 &&
            currentMonth == Calendar.DECEMBER &&
            currentDay == 25

        val targetYear = when {
            currentYear < 2026 -> 2026
            currentMonth == Calendar.DECEMBER && currentDay > 25 -> currentYear + 1
            else -> currentYear
        }

        val nextMidnightMillis = (now.clone() as Calendar).apply {
            add(Calendar.DAY_OF_YEAR, 1)
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }.timeInMillis

        if (isChristmasDay) {
            return State(
                targetYear = targetYear,
                isChristmasDay = true,
                days = 0L,
                remainingMillisInDay = 0L,
                hours = 0,
                minutes = 0,
                seconds = 0,
                nextMidnightMillis = nextMidnightMillis
            )
        }

        val targetCalendar = Calendar.getInstance().apply {
            set(Calendar.YEAR, targetYear)
            set(Calendar.MONTH, Calendar.DECEMBER)
            set(Calendar.DAY_OF_MONTH, 25)
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }

        val diffMillis = max(0L, targetCalendar.timeInMillis - nowMillis)
        val days = diffMillis / MILLIS_PER_DAY
        val remainingMillisInDay = diffMillis % MILLIS_PER_DAY
        val hours = (remainingMillisInDay / MILLIS_PER_HOUR).toInt()
        val minutes = ((remainingMillisInDay % MILLIS_PER_HOUR) / MILLIS_PER_MINUTE).toInt()
        val seconds = ((remainingMillisInDay % MILLIS_PER_MINUTE) / MILLIS_PER_SECOND).toInt()

        return State(
            targetYear = targetYear,
            isChristmasDay = false,
            days = days,
            remainingMillisInDay = remainingMillisInDay,
            hours = hours,
            minutes = minutes,
            seconds = seconds,
            nextMidnightMillis = nextMidnightMillis
        )
    }
}
