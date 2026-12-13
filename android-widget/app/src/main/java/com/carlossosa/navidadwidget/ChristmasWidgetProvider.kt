package com.carlossosa.navidadwidget

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.SystemClock
import android.view.View
import android.widget.RemoteViews

class ChristmasWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        val state = ChristmasCountdown.calculate()
        for (appWidgetId in appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId, state)
        }
        scheduleNextRefresh(context, state)
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        when (intent.action) {
            ACTION_REFRESH_WIDGET,
            Intent.ACTION_TIME_CHANGED,
            Intent.ACTION_TIMEZONE_CHANGED,
            Intent.ACTION_DATE_CHANGED -> {
                refreshAllWidgets(context)
            }
        }
    }

    override fun onEnabled(context: Context) {
        super.onEnabled(context)
        scheduleNextRefresh(context, ChristmasCountdown.calculate())
    }

    override fun onDisabled(context: Context) {
        super.onDisabled(context)
        cancelScheduledRefresh(context)
    }

    companion object {
        const val ACTION_REFRESH_WIDGET = "com.carlossosa.navidadwidget.ACTION_REFRESH_WIDGET"
        private const val REQUEST_CODE_OPEN_APP = 1001
        private const val REQUEST_CODE_FIREWORKS = 1002
        private const val REQUEST_CODE_ALARM_REFRESH = 1003
        private const val REFRESH_INTERVAL_MILLIS = 30L * 60L * 1000L

        fun refreshAllWidgets(context: Context) {
            val appWidgetManager = AppWidgetManager.getInstance(context)
            val componentName = ComponentName(context, ChristmasWidgetProvider::class.java)
            val widgetIds = appWidgetManager.getAppWidgetIds(componentName)
            if (widgetIds.isEmpty()) {
                cancelScheduledRefresh(context)
                return
            }
            val state = ChristmasCountdown.calculate()
            for (widgetId in widgetIds) {
                updateAppWidget(context, appWidgetManager, widgetId, state)
            }
            scheduleNextRefresh(context, state)
        }

        private fun updateAppWidget(
            context: Context,
            appWidgetManager: AppWidgetManager,
            appWidgetId: Int,
            state: ChristmasCountdown.State
        ) {
            val views = RemoteViews(context.packageName, R.layout.widget_christmas_4x1)

            if (!state.isChristmasDay) {
                val dayLabel = if (state.days == 1L) "DÍA" else "DÍAS"
                views.setTextViewText(
                    R.id.widget_prefix,
                    "Navidad ${state.targetYear} • ${state.days} $dayLabel • "
                )
                views.setViewVisibility(R.id.widget_chronometer, View.VISIBLE)
                views.setChronometerCountDown(R.id.widget_chronometer, true)
                views.setChronometer(
                    R.id.widget_chronometer,
                    SystemClock.elapsedRealtime() + state.remainingMillisInDay,
                    "%s",
                    true
                )
                views.setTextViewText(R.id.widget_subtitle, "¡Ya casi es Navidad!")
            } else {
                views.setChronometer(
                    R.id.widget_chronometer,
                    SystemClock.elapsedRealtime(),
                    "%s",
                    false
                )
                views.setViewVisibility(R.id.widget_chronometer, View.GONE)
                views.setTextViewText(
                    R.id.widget_prefix,
                    "Navidad ${state.targetYear} • ¡Hoy es Navidad!"
                )
                views.setTextViewText(R.id.widget_subtitle, "¡Feliz Navidad a todos!")
            }

            val openAppIntent = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_CLEAR_TOP or
                    Intent.FLAG_ACTIVITY_SINGLE_TOP
            }
            val openAppPendingIntent = PendingIntent.getActivity(
                context,
                REQUEST_CODE_OPEN_APP,
                openAppIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.widget_root, openAppPendingIntent)

            val fireworksIntent = Intent(context, MainActivity::class.java).apply {
                putExtra(MainActivity.EXTRA_LAUNCH_FIREWORKS, true)
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_CLEAR_TOP or
                    Intent.FLAG_ACTIVITY_SINGLE_TOP
            }
            val fireworksPendingIntent = PendingIntent.getActivity(
                context,
                REQUEST_CODE_FIREWORKS,
                fireworksIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.widget_btn_fireworks, fireworksPendingIntent)

            appWidgetManager.updateAppWidget(appWidgetId, views)
        }

        private fun scheduleNextRefresh(context: Context, state: ChristmasCountdown.State) {
            val appWidgetManager = AppWidgetManager.getInstance(context)
            val componentName = ComponentName(context, ChristmasWidgetProvider::class.java)
            if (appWidgetManager.getAppWidgetIds(componentName).isEmpty()) {
                return
            }

            val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager
                ?: return
            val triggerAt = minOf(
                state.nextMidnightMillis,
                System.currentTimeMillis() + REFRESH_INTERVAL_MILLIS
            )
            alarmManager.set(
                AlarmManager.RTC,
                triggerAt,
                createRefreshPendingIntent(context)
            )
        }

        private fun cancelScheduledRefresh(context: Context) {
            val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager
                ?: return
            alarmManager.cancel(createRefreshPendingIntent(context))
        }

        private fun createRefreshPendingIntent(context: Context): PendingIntent {
            val intent = Intent(context, ChristmasWidgetProvider::class.java).apply {
                action = ACTION_REFRESH_WIDGET
            }
            return PendingIntent.getBroadcast(
                context,
                REQUEST_CODE_ALARM_REFRESH,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        }
    }
}
