package app.campfire.poc;

import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.ComponentName;
import android.nfc.NfcAdapter;
import android.nfc.cardemulation.CardEmulation;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.regex.Pattern;

/**
 * The web app's small window into the Android app (spec v4 D5): tap-to-pair over NFC, and
 * message notifications created on the phone itself (no push server, nothing leaves the phone).
 */
@CapacitorPlugin(name = "Campfire")
public class CampfirePlugin extends Plugin {
    // Only exact Campfire pairing/ceremony links can be offered over NFC.
    private static final Pattern LINK = Pattern.compile(
        "^https://campfire\\.mknoel88\\.workers\\.dev/#(pair|join)=[0-9A-Za-z]{22}\\.[A-Za-z0-9_-]{43}"
            + "(\\.[0-9]{1,12}\\.[A-Za-z0-9_-]{16})?$");

    // 0.4.0: a new channel, because Android never lets an app make an existing channel louder.
    // Messages now buzz and pop up like any messenger's; the quiet 0.3.0 channel is removed.
    static final String MESSAGES_CHANNEL = "campfire-chat";
    private static final String OLD_MESSAGES_CHANNEL = "campfire-messages";
    // Updates are downloaded by the phone's browser (the app itself never installs anything).
    private static final String APK_URL = "https://campfire.mknoel88.workers.dev/campfire.apk";
    static final String EXTRA_OPEN = "app.campfire.poc.OPEN";
    // Conversation ids the page may use: direct:<userId> or group:<groupId>.
    static final Pattern CONVERSATION = Pattern.compile("^(direct:[0-9A-Za-z]{22}|group:[A-Za-z0-9_-]{16})$");
    private static final int MAX_TEXT = 200;

    private static String clip(String s, int max) {
        if (s == null) return "";
        s = s.replaceAll("\\s+", " ").trim();
        return s.length() > max ? s.substring(0, max - 1) + "…" : s;
    }

    @PluginMethod
    public void notify(PluginCall call) {
        String conversation = call.getString("conversation");
        if (conversation == null || !CONVERSATION.matcher(conversation).matches()) {
            call.reject("Bad conversation");
            return;
        }
        Context context = getContext();
        NotificationManager nm = context.getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            nm.deleteNotificationChannel(OLD_MESSAGES_CHANNEL);
            NotificationChannel channel = new NotificationChannel(
                MESSAGES_CHANNEL, "Messages", NotificationManager.IMPORTANCE_HIGH);
            channel.setDescription("New messages and posts from your friends.");
            channel.enableVibration(true);
            nm.createNotificationChannel(channel);
        }
        Intent open = new Intent(context, MainActivity.class)
            .putExtra(EXTRA_OPEN, conversation)
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent tap = PendingIntent.getActivity(
            context, conversation.hashCode(), open,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Notification.Builder(context, MESSAGES_CHANNEL)
            : new Notification.Builder(context);
        Notification notification = builder
            .setSmallIcon(R.drawable.ic_stat_campfire)
            .setContentTitle(clip(call.getString("title"), 64))
            .setContentText(clip(call.getString("text"), MAX_TEXT))
            .setStyle(new Notification.BigTextStyle().bigText(clip(call.getString("text"), MAX_TEXT)))
            .setCategory(Notification.CATEGORY_MESSAGE)
            .setVisibility(Notification.VISIBILITY_PRIVATE) // lock screen: "Campfire", no content
            .setAutoCancel(true)
            .setContentIntent(tap)
            .build();
        nm.notify(conversation, 1, notification);
        call.resolve();
    }

    // Which version of the Android app is installed (so the page can offer an update).
    @PluginMethod
    public void appVersion(PluginCall call) {
        JSObject result = new JSObject();
        try {
            android.content.pm.PackageInfo info = getContext().getPackageManager()
                .getPackageInfo(getContext().getPackageName(), 0);
            result.put("code", Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode);
            result.put("name", info.versionName);
        } catch (android.content.pm.PackageManager.NameNotFoundException e) {
            result.put("code", 0);
        }
        call.resolve(result);
    }

    // Open the APK download in the phone's browser; Android then asks before installing.
    @PluginMethod
    public void openUpdate(PluginCall call) {
        Intent view = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(APK_URL))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            getContext().startActivity(view);
            call.resolve();
        } catch (android.content.ActivityNotFoundException e) {
            call.reject("No browser");
        }
    }

    @PluginMethod
    public void clearNotifications(PluginCall call) {
        String conversation = call.getString("conversation");
        NotificationManager nm = getContext().getSystemService(NotificationManager.class);
        if (conversation != null && CONVERSATION.matcher(conversation).matches()) nm.cancel(conversation, 1);
        call.resolve();
    }

    @PluginMethod
    public void nfcStatus(PluginCall call) {
        NfcAdapter nfc = NfcAdapter.getDefaultAdapter(getContext());
        JSObject result = new JSObject();
        result.put("available", nfc != null);
        result.put("enabled", nfc != null && nfc.isEnabled());
        call.resolve(result);
    }

    @PluginMethod
    public void setNfcLink(PluginCall call) {
        String url = call.getString("url");
        if (url == null || !LINK.matcher(url).matches()) {
            call.reject("Not a Campfire link");
            return;
        }
        NfcLinkService.setLink(url);
        Activity activity = getActivity();
        activity.runOnUiThread(() -> {
            NfcAdapter nfc = NfcAdapter.getDefaultAdapter(activity);
            if (nfc == null) return;
            // While offering a code, this phone is the "card": route NDEF reads to Campfire and,
            // on Android 15+, stop this phone from also reading the other phone.
            CardEmulation.getInstance(nfc).setPreferredService(
                activity, new ComponentName(activity, NfcLinkService.class));
            if (Build.VERSION.SDK_INT >= 35) {
                nfc.setDiscoveryTechnology(
                    activity, NfcAdapter.FLAG_READER_DISABLE, NfcAdapter.FLAG_LISTEN_KEEP);
            }
        });
        call.resolve();
    }

    @PluginMethod
    public void clearNfcLink(PluginCall call) {
        NfcLinkService.setLink(null);
        Activity activity = getActivity();
        activity.runOnUiThread(() -> {
            NfcAdapter nfc = NfcAdapter.getDefaultAdapter(activity);
            if (nfc == null) return;
            CardEmulation.getInstance(nfc).unsetPreferredService(activity);
            if (Build.VERSION.SDK_INT >= 35) nfc.resetDiscoveryTechnology(activity);
        });
        call.resolve();
    }
}
