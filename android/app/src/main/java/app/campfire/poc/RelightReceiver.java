package app.campfire.poc;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * The phone restarted, or Campfire was updated: if "Keep the fire going" is on, start carrying
 * again in the background. Does nothing when it's off.
 */
public class RelightReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent != null ? intent.getAction() : null;
        if (Intent.ACTION_BOOT_COMPLETED.equals(action) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            try {
                KeepFireService.relight(context);
            } catch (RuntimeException e) {
                // Android may refuse a background start; Campfire relights next time it's opened.
            }
        }
    }
}
