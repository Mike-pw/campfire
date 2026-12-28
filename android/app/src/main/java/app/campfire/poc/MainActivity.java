package app.campfire.poc;

import android.app.Presentation;
import android.content.Intent;
import android.net.Uri;
import android.nfc.NfcAdapter;
import android.graphics.PixelFormat;
import android.hardware.display.DisplayManager;
import android.hardware.display.VirtualDisplay;
import android.media.Image;
import android.media.ImageReader;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.DisplayMetrics;
import android.view.ViewGroup;
import android.webkit.WebView;
import android.widget.FrameLayout;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;
import java.util.regex.Pattern;

public class MainActivity extends BridgeActivity {
    // Background experiment E (spec v4 D5): a web view that isn't on screen pauses its page
    // (measured on a Galaxy S22: timers and network events stop). When Campfire leaves the
    // screen, move the web view onto a small private virtual display that only this app can
    // see, so the page still counts as visible and keeps relaying. Move it back on return.
    // The private display copies the real screen's size and density: a smaller or blurrier one
    // changed the page's scale, and after a long night it came back zoomed in (seen 2026-12-04).
    private VirtualDisplay virtualDisplay;
    private ImageReader imageReader;
    private Presentation presentation;
    private ViewGroup originalParent;
    private int originalIndex;
    private ViewGroup.LayoutParams originalParams;

    // A scanned Campfire QR code is a link (https://…/#pair=… or #join=…). Android opens it
    // here (App Links). Only exact Campfire codes are passed to the page.
    private static final Pattern CODE = Pattern.compile(
        "^(pair|join|vault|recover)=[0-9A-Za-z]{22}\\.[A-Za-z0-9_-]{43}(\\.[0-9]{1,12}\\.[A-Za-z0-9_-]{16})?$");
    private String pendingCode;
    private boolean pageLoaded;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(CampfirePlugin.class);
        // If the service was holding the flame (Campfire swiped away), its copy steps aside
        // before this screen's page starts: one Campfire at a time.
        KeepFireService.dropFlame();
        super.onCreate(savedInstanceState);
        // No notification permission (V1 decision D2: Campfire never notifies). On Android 13+
        // the background service still runs; its status line just isn't shown.
        KeepFireService.start(this);
        getBridge().addWebViewListener(new WebViewListener() {
            @Override
            public void onPageLoaded(WebView webView) {
                pageLoaded = true;
                deliverCode();
            }
        });
        takeCode(getIntent());
        takeOpen(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        takeCode(intent);
        takeOpen(intent);
    }

    // Tapping a message notification opens that conversation.
    private String pendingOpen;

    private void takeOpen(Intent intent) {
        String conversation = intent != null ? intent.getStringExtra(CampfirePlugin.EXTRA_OPEN) : null;
        if (conversation == null || !CampfirePlugin.CONVERSATION.matcher(conversation).matches()) return;
        pendingOpen = conversation;
        deliverCode();
    }

    private void takeCode(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (!Intent.ACTION_VIEW.equals(action) && !NfcAdapter.ACTION_NDEF_DISCOVERED.equals(action)) return;
        Uri uri = intent.getData();
        String fragment = uri != null ? uri.getFragment() : null;
        if (fragment == null || !CODE.matcher(fragment).matches()) return;
        pendingCode = fragment;
        deliverCode();
    }

    // The page's own hashchange handler takes it from there (and strips it from the URL).
    private void deliverCode() {
        WebView webView = webView();
        if (webView == null || !pageLoaded) return;
        if (pendingCode != null) {
            String code = pendingCode;
            pendingCode = null;
            webView.evaluateJavascript("location.hash = '" + code + "'", null);
        }
        if (pendingOpen != null) {
            String conversation = pendingOpen;
            pendingOpen = null;
            webView.evaluateJavascript(
                "window.campfireOpen ? window.campfireOpen('" + conversation + "') : (window.campfirePendingOpen = '"
                    + conversation + "')", null);
        }
    }

    // The page needs to know whether anyone is looking: notifications only when not.
    private void setBackground(boolean background) {
        WebView webView = webView();
        if (webView != null) webView.evaluateJavascript("window.campfireBackground = " + background, null);
    }

    @Override
    public void onStart() {
        super.onStart();
        bringWebViewBack();
        setBackground(false);
    }

    @Override
    public void onStop() {
        super.onStop();
        keepWebViewAlive();
        setBackground(true);
    }

    @Override
    public void onDestroy() {
        bringWebViewBack();
        KeepFireService.screenClosed();
        super.onDestroy();
    }

    private WebView webView() {
        return getBridge() != null ? getBridge().getWebView() : null;
    }

    private void keepWebViewAlive() {
        WebView webView = webView();
        if (webView == null || presentation != null || !(webView.getParent() instanceof ViewGroup)) return;
        try {
            DisplayMetrics real = getResources().getDisplayMetrics();
            int width = webView.getWidth() > 0 ? webView.getWidth() : real.widthPixels;
            int height = webView.getHeight() > 0 ? webView.getHeight() : real.heightPixels;
            imageReader = ImageReader.newInstance(width, height, PixelFormat.RGBA_8888, 2);
            // Nobody looks at these frames: drop each one as soon as it's drawn.
            imageReader.setOnImageAvailableListener(reader -> {
                Image image = reader.acquireLatestImage();
                if (image != null) image.close();
            }, new Handler(Looper.getMainLooper()));
            DisplayManager dm = (DisplayManager) getSystemService(DISPLAY_SERVICE);
            virtualDisplay = dm.createVirtualDisplay(
                "campfire-background", width, height, real.densityDpi, imageReader.getSurface(),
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
            webView.requestLayout();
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

}
