package app.campfire.poc;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

/**
 * Keeps Campfire relaying while it's open in the background (spec v4 D0/D5). Runs only while
 * the app is open: swiping it away stops everything.
 *
 * Keeps Campfire alive in the background so this phone can carry and pass on messages for
 * friends (spec v4 D5). Android requires a visible, permanent notification for this; it is
 * silent and minimal: no sound, no vibration, no badge, no message content, ever.
 *
 * A partial wake lock keeps the CPU (and so the web view's JavaScript) running with the screen
 * off. The overnight test measures the battery cost of this.
 */
public class KeepFireService extends Service {
    private static final String CHANNEL_ID = "campfire-keep-fire";
    private static final int NOTIFICATION_ID = 1;
    private PowerManager.WakeLock wakeLock;

    public static void start(Context context) {
        Intent intent = new Intent(context, KeepFireService.class);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.startForegroundService(intent);
        } else {
            context.startService(intent);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        createChannel();
        Notification notification = buildNotification();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
        if (wakeLock == null) {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "campfire:keep-fire");
            wakeLock.setReferenceCounted(false);
            wakeLock.acquire();
        }
        return START_NOT_STICKY; // never restart on our own after being stopped
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationChannel channel = new NotificationChannel(
            CHANNEL_ID, "Keeping the fire going", NotificationManager.IMPORTANCE_MIN);
        channel.setDescription("Lets Campfire pass messages on for your friends. Never alerts.");
        channel.setShowBadge(false);
        channel.enableVibration(false);
        channel.setSound(null, null);
        getSystemService(NotificationManager.class).createNotificationChannel(channel);
    }

    private Notification buildNotification() {
        Intent open = new Intent(this, MainActivity.class);
        PendingIntent pending = PendingIntent.getActivity(
            this, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Notification.Builder(this, CHANNEL_ID)
            : new Notification.Builder(this);
        return builder
            .setContentTitle("Keeping the fire going")
            .setContentText("Passing messages on for your friends")
            .setSmallIcon(R.drawable.ic_stat_campfire)
            .setOngoing(true)
            .setShowWhen(false)
            .setContentIntent(pending)
            .build();
    }

    // Swiping Campfire away from recent apps means "I'm done": stop relaying, remove the status
    // line, keep nothing running. (Optional "hold the flame" mode, later, will skip this.)
    @Override
    public void onTaskRemoved(Intent rootIntent) {
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        wakeLock = null;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
