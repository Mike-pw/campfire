package app.campfire.poc;

import android.app.Activity;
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

/** The web app's small window into the Android app (spec v4 D5): tap-to-pair over NFC. */
@CapacitorPlugin(name = "Campfire")
public class CampfirePlugin extends Plugin {
    // Only exact Campfire pairing/ceremony links can be offered over NFC.
    private static final Pattern LINK = Pattern.compile(
        "^https://campfire\\.mknoel88\\.workers\\.dev/#(pair|join)=[0-9A-Za-z]{22}\\.[A-Za-z0-9_-]{43}"
            + "(\\.[0-9]{1,12}\\.[A-Za-z0-9_-]{16})?$");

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
