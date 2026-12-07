package app.campfire.poc;

import android.app.Activity;
import android.app.KeyguardManager;
import android.app.NotificationManager;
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
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import androidx.activity.result.ActivityResult;
import java.util.regex.Pattern;

/**
 * The web app's small window into the Android app (spec v4 D5): tap-to-pair over NFC, the
 * installed/newest version, relay credentials, and clearing notifications left by app 0.4.0.
 */
@CapacitorPlugin(name = "Campfire")
public class CampfirePlugin extends Plugin {
    // Only exact Campfire pairing/ceremony links can be offered over NFC.
    private static final Pattern LINK = Pattern.compile(
        "^https://campfire\\.mknoel88\\.workers\\.dev/#(pair|join)=[0-9A-Za-z]{22}\\.[A-Za-z0-9_-]{43}"
            + "(\\.[0-9]{1,12}\\.[A-Za-z0-9_-]{16})?$");

    // V1 decision D2: Campfire never notifies. The channels earlier versions created are removed.
    private static final String[] OLD_CHANNELS = { "campfire-chat", "campfire-messages" };
    // The website is optional for the app (its code is bundled inside, V1 decision D1). These are
    // the only two things the app ever asks it for: relay credentials and "is there a newer app?".
    private static final String SITE = "https://campfire.mknoel88.workers.dev";
    // Updates are downloaded by the phone's browser (the app itself never installs anything).
    private static final String APK_URL = SITE + "/campfire.apk";
    private static final int MAX_RESPONSE = 16 * 1024;
    static final String EXTRA_OPEN = "app.campfire.poc.OPEN";
    private static final Pattern RRULE = Pattern.compile("^FREQ=(WEEKLY|MONTHLY|YEARLY)(;INTERVAL=2)?$");
    // Conversation ids the page may use: direct:<userId> or group:<groupId>.
    static final Pattern CONVERSATION = Pattern.compile("^(direct:[0-9A-Za-z]{22}|group:[A-Za-z0-9_-]{16})$");

    @Override
    public void load() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = getContext().getSystemService(NotificationManager.class);
            for (String id : OLD_CHANNELS) nm.deleteNotificationChannel(id);
        }
    }

    // A small JSON request to Campfire's website, off the main thread. Native so that the bundled
    // app (which serves its own files under the same address) can still reach the real site.
    private void fetchJson(PluginCall call, String path, String method) {
        new Thread(() -> {
            java.net.HttpURLConnection conn = null;
            try {
                conn = (java.net.HttpURLConnection) new java.net.URL(SITE + path).openConnection();
                conn.setRequestMethod(method);
                conn.setConnectTimeout(5000);
                conn.setReadTimeout(5000);
                conn.setUseCaches(false);
                if ("POST".equals(method)) {
                    // The Worker only serves its own pages (it checks Origin, as browsers send it).
                    conn.setRequestProperty("Origin", SITE);
                    conn.setDoOutput(true);
                    conn.setFixedLengthStreamingMode(0);
                }
                if (conn.getResponseCode() != 200) throw new java.io.IOException("HTTP " + conn.getResponseCode());
                java.io.InputStream in = conn.getInputStream();
                byte[] buf = new byte[MAX_RESPONSE + 1];
                int n = 0, r;
                while (n <= MAX_RESPONSE && (r = in.read(buf, n, buf.length - n)) > 0) n += r;
                if (n > MAX_RESPONSE) throw new java.io.IOException("Too large");
                call.resolve(new JSObject(new String(buf, 0, n, java.nio.charset.StandardCharsets.UTF_8)));
            } catch (Exception e) {
                call.reject("Unavailable");
            } finally {
                if (conn != null) conn.disconnect();
            }
        }).start();
    }

    // Short-lived TURN relay credentials (same Worker endpoint the website uses).
    @PluginMethod
    public void turn(PluginCall call) {
        fetchJson(call, "/api/turn", "POST");
    }

    // { code }: the newest Android app's version code, published by the website.
    @PluginMethod
    public void latestApp(PluginCall call) {
        fetchJson(call, "/version.json", "GET");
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

    // "Add to calendar": opens the phone's own calendar app with the plan filled in. Uses the
    // standard insert screen, so Campfire needs no calendar permission and reads nothing.
    @PluginMethod
    public void addToCalendar(PluginCall call) {
        String title = call.getString("title");
        Long begin = call.getLong("begin");
        Long end = call.getLong("end");
        if (title == null || title.isEmpty() || begin == null) {
            call.reject("Bad plan");
            return;
        }
        Intent insert = new Intent(Intent.ACTION_INSERT)
            .setData(android.provider.CalendarContract.Events.CONTENT_URI)
            .putExtra(android.provider.CalendarContract.Events.TITLE, clip(title, 120))
            .putExtra(android.provider.CalendarContract.EXTRA_EVENT_BEGIN_TIME, (long) begin)
            .putExtra(android.provider.CalendarContract.EXTRA_EVENT_END_TIME, end != null ? (long) end : (long) begin)
            .putExtra(android.provider.CalendarContract.EXTRA_EVENT_ALL_DAY, Boolean.TRUE.equals(call.getBoolean("allDay", false)))
            .putExtra(android.provider.CalendarContract.Events.EVENT_LOCATION, clip(call.getString("location"), 200))
            .putExtra(android.provider.CalendarContract.Events.DESCRIPTION, clip(call.getString("description"), 1000))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        // A repeating plan: only these standard rules (iCalendar RRULE) are passed on.
        String rule = call.getString("rrule", "");
        if (RRULE.matcher(rule).matches()) insert.putExtra(android.provider.CalendarContract.Events.RRULE, rule);
        try {
            getContext().startActivity(insert);
            call.resolve();
        } catch (android.content.ActivityNotFoundException e) {
            call.reject("No calendar app");
        }
    }

    private static String clip(String s, int max) {
        if (s == null) return "";
        return s.length() > max ? s.substring(0, max) : s;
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

    // Give Campfire to a friend, phone to phone (D4: never an app store; the website optional):
    // a copy of this installed app goes out through the phone's own share sheet (Quick Share,
    // Bluetooth…), which works with no internet. Android checks the copy's signature, so a friend
    // who installs it gets exactly this app, and later updates must come from the same key.
    @PluginMethod
    public void shareApp(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Unavailable");
            return;
        }
        new Thread(() -> {
            try {
                Context ctx = getContext();
                java.io.File src = new java.io.File(ctx.getApplicationInfo().sourceDir);
                java.io.File dir = new java.io.File(ctx.getCacheDir(), "share");
                if (!dir.isDirectory() && !dir.mkdirs()) throw new java.io.IOException("No space");
                java.io.File out = new java.io.File(dir, "Campfire.apk");
                try (java.io.InputStream in = new java.io.FileInputStream(src);
                     java.io.OutputStream os = new java.io.FileOutputStream(out)) {
                    byte[] buf = new byte[64 * 1024];
                    int r;
                    while ((r = in.read(buf)) > 0) os.write(buf, 0, r);
                }
                android.net.Uri uri = androidx.core.content.FileProvider.getUriForFile(
                    ctx, ctx.getPackageName() + ".fileprovider", out);
                Intent send = new Intent(Intent.ACTION_SEND)
                    .setType("application/vnd.android.package-archive")
                    .putExtra(Intent.EXTRA_STREAM, uri)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                send.setClipData(android.content.ClipData.newRawUri("Campfire", uri));
                Intent chooser = Intent.createChooser(send, "Give Campfire to a friend");
                activity.runOnUiThread(() -> {
                    try {
                        activity.startActivity(chooser);
                        call.resolve();
                    } catch (android.content.ActivityNotFoundException e) {
                        call.reject("Nothing to share with");
                    }
                });
            } catch (Exception e) {
                call.reject("Couldn't copy the app");
            }
        }).start();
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

    // Hold the flame: keep relaying after Campfire is swiped away (off unless the person turns it on).
    @PluginMethod
    public void holdFlame(PluginCall call) {
        JSObject out = new JSObject();
        out.put("on", KeepFireService.holdFlame(getContext()));
        call.resolve(out);
    }

    @PluginMethod
    public void setHoldFlame(PluginCall call) {
        KeepFireService.setHoldFlame(getContext(), Boolean.TRUE.equals(call.getBoolean("on", false)));
        // Started again so Android learns whether to bring it back if it ever has to stop it.
        KeepFireService.start(getContext());
        call.resolve();
    }

    // "Confirm it's you" with the phone's own screen lock (PIN, pattern, fingerprint), before
    // handing over this Campfire or a friend's recovery piece. A phone without a screen lock
    // can't ask: then { ok: true, secure: false }.
    @PluginMethod
    public void confirmOwner(PluginCall call) {
        KeyguardManager km = (KeyguardManager) getContext().getSystemService(Context.KEYGUARD_SERVICE);
        if (km == null || !km.isDeviceSecure()) {
            JSObject out = new JSObject();
            out.put("ok", true);
            out.put("secure", false);
            call.resolve(out);
            return;
        }
        String why = call.getString("reason", "Confirm it's you");
        @SuppressWarnings("deprecation")
        Intent intent = km.createConfirmDeviceCredentialIntent("Confirm it's you", why);
        if (intent == null) {
            call.reject("Unavailable");
            return;
        }
        startActivityForResult(call, intent, "ownerConfirmed");
    }

    @ActivityCallback
    private void ownerConfirmed(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject out = new JSObject();
        out.put("ok", result.getResultCode() == Activity.RESULT_OK);
        out.put("secure", true);
        call.resolve(out);
    }
}
