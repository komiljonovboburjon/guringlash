package uz.coderzed.ustoz;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import org.json.JSONObject;

// APK o'rnatish natijasini qabul qiladi (PackageInstaller)
public class InstallReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        int st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, -1);
        if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent confirm = (Intent) i.getParcelableExtra(Intent.EXTRA_INTENT);
            if (confirm != null) {
                confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                try { c.startActivity(confirm); } catch (Exception e) {}
            }
            MainActivity.js("window.__apkState&&__apkState('confirm')");
        } else if (st == PackageInstaller.STATUS_SUCCESS) {
            MainActivity.js("window.__apkState&&__apkState('ok')");
        } else {
            String m = i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
            MainActivity.js("window.__apkState&&__apkState('fail'," + JSONObject.quote(m == null ? "" : m) + ")");
        }
    }
}
