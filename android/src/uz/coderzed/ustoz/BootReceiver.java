package uz.coderzed.ustoz;

import android.content.*;

public class BootReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) { Notifier.schedule(c); }
}
