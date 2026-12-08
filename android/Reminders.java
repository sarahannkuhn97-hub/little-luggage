package com.littleluggage.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

public final class Reminders extends BroadcastReceiver {
    private static final String CHANNEL = "packing";
    private static final String ALARM = "com.littleluggage.app.REMINDER";

    private static final class Reminder {
        final long time;
        final String title;
        final String message;

        Reminder(JSONObject json) throws JSONException {
            time = LocalDate.parse(json.getString("date")).atTime(json.getInt("hour"), 0)
                .atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
            title = json.getString("title");
            message = json.getString("message");
        }
    }

    static void createChannel(Context context) {
        NotificationChannel channel = new NotificationChannel(CHANNEL, "Packing reminders",
            NotificationManager.IMPORTANCE_DEFAULT);
        context.getSystemService(NotificationManager.class).createNotificationChannel(channel);
    }

    static synchronized void save(Context context, String payload) {
        context.getSharedPreferences(CHANNEL, Context.MODE_PRIVATE).edit().putString("schedule", payload).apply();
        scheduleNext(context, false);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        scheduleNext(context, ALARM.equals(intent.getAction()));
    }

    private static synchronized void scheduleNext(Context context, boolean deliver) {
        Intent intent = new Intent(context, Reminders.class).setAction(ALARM);
        PendingIntent alarm = PendingIntent.getBroadcast(context, 0, intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        AlarmManager manager = context.getSystemService(AlarmManager.class);
        manager.cancel(alarm);
        SharedPreferences preferences = context.getSharedPreferences(CHANNEL, Context.MODE_PRIVATE);
        long dispatched = preferences.getLong("dispatched", 0);
        long now = System.currentTimeMillis();
        List<Reminder> reminders = new ArrayList<>();
        try {
            JSONArray saved = new JSONArray(preferences.getString("schedule", "[]"));
            for (int index = 0; index < saved.length(); index++) {
                reminders.add(new Reminder(saved.getJSONObject(index)));
            }
        } catch (JSONException | RuntimeException ignored) {
            return;
        }
        reminders.sort(Comparator.comparingLong(entry -> entry.time));
        int number = 0;
        long latest = dispatched;
        for (Reminder reminder : reminders) {
            if (reminder.time > now) {
                manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, reminder.time, alarm);
                break;
            }
            if (deliver && reminder.time > dispatched && now - reminder.time < 4 * 60 * 60 * 1000) {
                show(context, reminder, number++);
                latest = reminder.time;
            }
        }
        preferences.edit().putLong("dispatched", latest).apply();
    }

    private static void show(Context context, Reminder reminder, int number) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (!manager.areNotificationsEnabled()) return;
        createChannel(context);
        PendingIntent open = PendingIntent.getActivity(context, 0, new Intent(context, MainActivity.class),
            PendingIntent.FLAG_IMMUTABLE);
        Notification notification = new Notification.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.app_icon)
            .setContentTitle(reminder.title)
            .setContentText(reminder.message)
            .setAutoCancel(true)
            .setContentIntent(open)
            .build();
        manager.notify((int) (reminder.time / 60000) + number, notification);
    }
}
