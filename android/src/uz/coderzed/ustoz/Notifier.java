package uz.coderzed.ustoz;

import android.app.*;
import android.content.*;
import android.os.Build;
import java.text.SimpleDateFormat;
import java.util.*;

/** Kirmagan foydalanuvchiga kuniga bir marta (19:00) eslatma yuboradi. */
public class Notifier {
    static final String CH = "nudge";
    static final String[] D1 = {
        "Bugun hali gaplashmadik 🔥 5 daqiqa yetadi!",
        "Streakingiz xavfda! Bugun bitta dars qiling.",
        "Eshikni taqillatasizmi? Samsam kutyapti 🚪",
        "Kecha ajoyib edi, bugun ham davom etamizmi?"};
    static final String[] D2 = {
        "Sizni sog'indim 🥺 Qaytib kelmaysizmi?",
        "Til yodingizdan chiqib ketmasin! 5 daqiqa gaplashamiz.",
        "2 kundan beri ko'rinmadingiz. Samsam xafa bo'lmoqda..."};
    static final String[] D3 = {
        "Samsam eshik oldida kutib o'tiribdi... Kirasizmi? 🚪",
        "Qalpoqim va mo'ylovim sizsiz zerikdi. Keling!",
        "Bugun qaytsangiz, yangi so'zlarni birga o'rganamiz."};

    static String today() { return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date()); }

    static long daysSince(String last) {
        try {
            Date a = new SimpleDateFormat("yyyy-MM-dd", Locale.US).parse(last);
            Date b = new SimpleDateFormat("yyyy-MM-dd", Locale.US).parse(today());
            return Math.round((b.getTime() - a.getTime()) / 86400000.0);
        } catch (Exception e) { return -1; }
    }

    // android.jar (API 23) bilan yig'ilgani uchun API 26 sinflari reflection orqali chaqiriladi
    static void channel(Context c) {
        if (Build.VERSION.SDK_INT >= 26) {
            try {
                NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
                Class<?> cc = Class.forName("android.app.NotificationChannel");
                Object ch = cc.getConstructor(String.class, CharSequence.class, int.class).newInstance(CH, "Eslatmalar", 3);
                NotificationManager.class.getMethod("createNotificationChannel", cc).invoke(nm, ch);
            } catch (Exception e) { }
        }
    }

    /** Keyingi 19:00 ga (bugun o'tgan bo'lsa ertaga) aniq bo'lmagan signal qo'yadi. */
    static void schedule(Context c) {
        Calendar t = Calendar.getInstance();
        t.set(Calendar.HOUR_OF_DAY, 19); t.set(Calendar.MINUTE, 0); t.set(Calendar.SECOND, 0); t.set(Calendar.MILLISECOND, 0);
        if (t.getTimeInMillis() <= System.currentTimeMillis() + 60000) t.add(Calendar.DAY_OF_YEAR, 1);
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        PendingIntent pi = PendingIntent.getBroadcast(c, 11, new Intent(c, NudgeReceiver.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t.getTimeInMillis(), pi);
    }

    static void post(Context c, long days) {
        channel(c);
        String[] pool = days >= 3 ? D3 : days == 2 ? D2 : D1;
        String msg = pool[new Random().nextInt(pool.length)];
        Intent open = new Intent(c, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, 12, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        int icon = c.getResources().getIdentifier("ic_notify", "drawable", c.getPackageName());
        Notification.Builder b;
        try { b = Build.VERSION.SDK_INT >= 26 ? Notification.Builder.class.getConstructor(Context.class, String.class).newInstance(c, CH) : new Notification.Builder(c); }
        catch (Exception e) { b = new Notification.Builder(c); }
        b.setSmallIcon(icon).setContentTitle("Samsam").setContentText(msg)
         .setStyle(new Notification.BigTextStyle().bigText(msg)).setContentIntent(pi).setAutoCancel(true);
        ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).notify(1, b.build());
    }
}
