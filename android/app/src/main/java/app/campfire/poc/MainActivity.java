package app.campfire.poc;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Presentation;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.PixelFormat;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.Image;
import android.media.ImageReader;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import android.view.ViewGroup;
import android.webkit.WebView;
import android.widget.FrameLayout;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    // Background experiment E (spec v4 D5): a web view that isn't on screen pauses its page
    // (measured on a Galaxy S22: timers and network events stop). When Campfire leaves the
    // screen, move the web view onto a small private virtual display that only this app can
    // see, so the page still counts as visible and keeps relaying. Move it back on return.
    private static final int BG_WIDTH = 360;
    private static final int BG_HEIGHT = 640;
    private VirtualDisplay virtualDisplay;
    private ImageReader imageReader;
    private Presentation presentation;
    private ViewGroup originalParent;
    private int originalIndex;
    private ViewGroup.LayoutParams originalParams;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Android 13+: the quiet "keeping the fire going" status line needs this permission to
        // be visible. The service runs either way.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 1);
        }
        askToRunInBackground();
        KeepFireService.start(this);
    }

    @Override
    public void onStart() {
        super.onStart();
        bringWebViewBack();
    }

    @Override
    public void onStop() {
        super.onStop();
        keepWebViewAlive();
    }

    @Override
    public void onDestroy() {
        bringWebViewBack();
        super.onDestroy();
    }

    private WebView webView() {
        return getBridge() != null ? getBridge().getWebView() : null;
    }

    private void keepWebViewAlive() {
        WebView webView = webView();
        if (webView == null || presentation != null || !(webView.getParent() instanceof ViewGroup)) return;
        try {
            imageReader = ImageReader.newInstance(BG_WIDTH, BG_HEIGHT, PixelFormat.RGBA_8888, 2);
            // Nobody looks at these frames: drop each one as soon as it's drawn.
            imageReader.setOnImageAvailableListener(reader -> {
                Image image = reader.acquireLatestImage();
                if (image != null) image.close();
            }, new Handler(Looper.getMainLooper()));
            DisplayManager dm = (DisplayManager) getSystemService(DISPLAY_SERVICE);
            virtualDisplay = dm.createVirtualDisplay(
                "campfire-background", BG_WIDTH, BG_HEIGHT, 160, imageReader.getSurface(),
                DisplayManager.VIRTUAL_DISPLAY_FLAG_OWN_CONTENT_ONLY);

            originalParent = (ViewGroup) webView.getParent();
            originalIndex = originalParent.indexOfChild(webView);
            originalParams = webView.getLayoutParams();
            originalParent.removeView(webView);

            presentation = new Presentation(this, virtualDisplay.getDisplay());
            FrameLayout holder = new FrameLayout(presentation.getContext());
            holder.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            presentation.setContentView(holder);
            presentation.show();
            webView.onResume();
            webView.resumeTimers();
        } catch (Exception e) {
            // If this device refuses, fall back to the normal behaviour.
            bringWebViewBack();
        }
    }

    private void bringWebViewBack() {
        WebView webView = webView();
        if (presentation != null) {
            if (webView != null && webView.getParent() instanceof ViewGroup) {
                ((ViewGroup) webView.getParent()).removeView(webView);
            }
            presentation.dismiss();
            presentation = null;
        }
        if (webView != null && webView.getParent() == null && originalParent != null) {
            originalParent.addView(webView, Math.min(originalIndex, originalParent.getChildCount()), originalParams);
            webView.onResume();
            webView.resumeTimers();
        }
        if (virtualDisplay != null) {
            virtualDisplay.release();
            virtualDisplay = null;
        }
        if (imageReader != null) {
            imageReader.close();
            imageReader = null;
        }
    }

    // Doze ignores wake locks and cuts the network for apps that aren't exempt from battery
    // optimisation. Android shows its own one-time dialog; the person decides.
    @SuppressLint("BatteryLife")
    private void askToRunInBackground() {
        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        if (pm == null || pm.isIgnoringBatteryOptimizations(getPackageName())) return;
        try {
            Intent intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
            intent.setData(Uri.parse("package:" + getPackageName()));
            startActivity(intent);
        } catch (Exception ignored) {
            // Some devices don't offer this screen.
        }
    }
}
