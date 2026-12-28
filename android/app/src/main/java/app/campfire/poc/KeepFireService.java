package app.campfire.poc;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Presentation;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.graphics.PixelFormat;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.Image;
import android.media.ImageReader;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/**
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

    // ---- Hold the flame (V1): keep relaying after Campfire is swiped away -----------------
    // Swiping Campfire away closes its screen, and the page in it. With "Hold the flame" on,
    // this service then runs its own copy of Campfire: the same bundled code, the same address
    // (so the same identity and storage), on a small private display nobody sees (a web view
    // that isn't on any display pauses its page). Opening Campfire again closes this copy first.
    private static final String PREFS = "campfire";
    private static final String HOLD_KEY = "holdFlame";
    private static final String HOST = "campfire.mknoel88.workers.dev";
    private static final String FLAME_URL = "https://" + HOST + "/?flame=1";
    private static KeepFireService instance;
    private WebView flame;
    private VirtualDisplay flameDisplay;
    private ImageReader flameReader;
    private Presentation flamePresentation;

    static boolean holdFlame(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(HOLD_KEY, false);
    }

    static void setHoldFlame(Context context, boolean on) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        prefs.edit().putBoolean(HOLD_KEY, on).apply();
    }

    // Main thread only. The screen is back: its page takes over from the service's copy.
    static void dropFlame() {
        screenOpen = true;
        if (instance != null) instance.stopFlame();
    }

    // Whether Campfire's own screen exists (then its page relays, not the service's copy).
    static boolean screenOpen;

    static void screenClosed() {
        screenOpen = false;
    }

    // After a restart (phone rebooted, Android stopped us, Campfire updated): with "Keep the
    // fire going" on, light the flame again without anyone opening Campfire.
    static final String ACTION_RELIGHT = "app.campfire.poc.RELIGHT";

    static void relight(Context context) {
        if (!holdFlame(context)) return;
        Intent intent = new Intent(context, KeepFireService.class).setAction(ACTION_RELIGHT);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.startForegroundService(intent);
        } else {
            context.startService(intent);
        }
    }

    public static void start(Context context) {
        Intent intent = new Intent(context, KeepFireService.class);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.startForegroundService(intent);
        } else {
            context.startService(intent);
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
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
        boolean hold = holdFlame(this);
        // intent == null: Android restarted us after stopping the process (START_STICKY).
        boolean restarted = intent == null || ACTION_RELIGHT.equals(intent.getAction());
        if (restarted && !screenOpen) {
            if (!hold || !startFlame()) {
                stopForeground(STOP_FOREGROUND_REMOVE);
                stopSelf();
                return START_NOT_STICKY;
            }
        }
        // With "Keep the fire going" on, Android brings us back if it has to stop us.
        return hold ? START_STICKY : START_NOT_STICKY;
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationChannel channel = new NotificationChannel(
            CHANNEL_ID, "Keeping the fire going", NotificationManager.IMPORTANCE_MIN);
        channel.setDescription("Lets Campfire pass sealed messages along for the network. Never alerts.");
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
            .setContentText("Passing sealed messages along for the network")
            .setSmallIcon(R.drawable.ic_stat_campfire)
            .setOngoing(true)
            .setShowWhen(false)
            .setContentIntent(pending)
            .build();
    }

    // Swiping Campfire away from recent apps means "I'm done": stop relaying, remove the status
    // line, keep nothing running. Unless "Hold the flame" is on: then keep relaying.
    @Override
    public void onTaskRemoved(Intent rootIntent) {
        if (holdFlame(this) && startFlame()) {
            super.onTaskRemoved(rootIntent);
            return;
        }
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
        super.onTaskRemoved(rootIntent);
    }

    private boolean startFlame() {
        if (flame != null) return true;
        try {
            flameReader = ImageReader.newInstance(360, 640, PixelFormat.RGBA_8888, 2);
            // Nobody looks at these frames: drop each one as soon as it's drawn.
            flameReader.setOnImageAvailableListener(reader -> {
                Image image = reader.acquireLatestImage();
                if (image != null) image.close();
            }, new Handler(Looper.getMainLooper()));
            DisplayManager dm = (DisplayManager) getSystemService(DISPLAY_SERVICE);
            flameDisplay = dm.createVirtualDisplay("campfire-flame", 360, 640, 160,
                flameReader.getSurface(), DisplayManager.VIRTUAL_DISPLAY_FLAG_OWN_CONTENT_ONLY);
            flamePresentation = new Presentation(this, flameDisplay.getDisplay());
            flame = new WebView(flamePresentation.getContext());
            WebSettings settings = flame.getSettings();
            settings.setJavaScriptEnabled(true);
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            settings.setAllowFileAccess(false);
            settings.setAllowContentAccess(false);
            // Tells the page it's the background copy (it then never asks for the screen).
            flame.addJavascriptInterface(new FlameBridge(), "CampfireFlame");
            flame.setWebViewClient(new FlameClient());
            FrameLayout holder = new FrameLayout(flamePresentation.getContext());
            holder.addView(flame, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            flamePresentation.setContentView(holder);
            flamePresentation.show();
            flame.loadUrl(FLAME_URL);
            return true;
        } catch (Exception e) {
            stopFlame();
            return false;
        }
    }

    private void stopFlame() {
        if (flame != null) {
            if (flame.getParent() instanceof ViewGroup) ((ViewGroup) flame.getParent()).removeView(flame);
            flame.stopLoading();
            flame.destroy();
            flame = null;
        }
        if (flamePresentation != null) {
            try {
                flamePresentation.dismiss();
            } catch (Exception ignored) {
                // already gone
            }
            flamePresentation = null;
        }
        if (flameDisplay != null) {
            flameDisplay.release();
            flameDisplay = null;
        }
        if (flameReader != null) {
            flameReader.close();
            flameReader = null;
        }
    }

    static final class FlameBridge {
        @JavascriptInterface
        public String version() {
            return "1";
        }
    }

    // Serves Campfire's bundled files under Campfire's own address, exactly as the app does.
    // Only the relay credentials (/api/turn) go to the website. Nothing else is ever fetched.
    private final class FlameClient extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if (!"https".equals(url.getScheme()) || !HOST.equals(url.getHost())) return null;
            String path = url.getPath();
            if (path == null || path.isEmpty() || "/".equals(path)) path = "/index.html";
            if (path.startsWith("/api/")) return null;
            if (!"GET".equals(request.getMethod()) || path.contains("..")) return notFound();
            try {
                InputStream in = getAssets().open("public" + path);
                String mime = mimeOf(path);
                Map<String, String> headers = new HashMap<>();
                headers.put("Cache-Control", "no-store");
                return new WebResourceResponse(mime, mime.startsWith("text/") || mime.endsWith("json")
                    || mime.endsWith("xml") || mime.endsWith("javascript") ? "utf-8" : null,
                    200, "OK", headers, in);
            } catch (IOException e) {
                return notFound();
            }
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return !HOST.equals(request.getUrl().getHost()); // never leave Campfire
        }
    }

    private static WebResourceResponse notFound() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
            new HashMap<>(), new ByteArrayInputStream(new byte[0]));
    }

    private static String mimeOf(String path) {
        String p = path.toLowerCase(java.util.Locale.ROOT);
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js") || p.endsWith(".mjs")) return "text/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".webmanifest")) return "application/manifest+json";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".ico")) return "image/x-icon";
        if (p.endsWith(".woff2")) return "font/woff2";
        if (p.endsWith(".wasm")) return "application/wasm";
        return "application/octet-stream";
    }

    @Override
    public void onDestroy() {
        stopFlame();
        instance = null;
        if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        wakeLock = null;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
