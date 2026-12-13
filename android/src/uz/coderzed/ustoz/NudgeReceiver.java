package uz.coderzed.ustoz;

import android.content.*;

public class NudgeReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        Notifier.schedule(c);
        SharedPreferences p = c.getSharedPreferences("ustoz", Context.MODE_PRIVATE);
        if (!p.getBoolean("notify_on", true)) return;
        long d = Notifier.daysSince(p.getString("last_open", ""));
        // Bir kun kirmagan bo'lsa; 7 kundan keyin to'xtaydi (spam bo'lmasligi uchun)
        if (d >= 1 && d <= 7) Notifier.post(c, d);
    }
}
