package uz.coderzed.ustoz;

import android.Manifest;
import android.app.Activity;
import android.app.PendingIntent;
import android.content.pm.PackageInstaller;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.util.Base64;
import android.webkit.*;
import org.json.JSONObject;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Iterator;

public class MainActivity extends Activity {
    private static final String HOME = "https://ustoz.local/";
    static MainActivity cur;
    private ValueCallback<Uri[]> fileCb;
    private static final String APK_BASE = "https://raw.githubusercontent.com/komiljonovboburjon/guringlash/";
    private WebView web;
    private SharedPreferences prefs;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        cur = this;
        prefs = getSharedPreferences("ustoz", MODE_PRIVATE);
        // Serverdan yuklangan sahifa: oldingi ishga tushirish tasdiqlanmagan yoki APK yangiroq bo'lsa, o'chiriladi
        if (prefs.getBoolean("ota_pending", false) || prefs.getInt("ota_ver", 0) <= build()) {
            new File(getFilesDir(), "ota.html").delete();
            prefs.edit().putBoolean("ota_pending", false).putInt("ota_ver", 0).apply();
        }
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        Notifier.channel(this);
        Notifier.schedule(this);
        web.addJavascriptInterface(new Bridge(), "Android");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                String u = r.getUrl().toString();
                if (u.startsWith(HOME + "avatars/")) {
                    try { return new WebResourceResponse("image/png", null, getAssets().open("avatars/" + u.substring((HOME + "avatars/").length()).split("\\?")[0])); }
                    catch (IOException e) { return null; }
                }
                if (!u.equals(HOME)) return null;
                try {
                    File ota = new File(getFilesDir(), "ota.html");
                    if (ota.exists()) {
                        prefs.edit().putBoolean("ota_pending", true).apply();
                        return new WebResourceResponse("text/html", "utf-8", new FileInputStream(ota));
                    }
                } catch (Exception e) { new File(getFilesDir(), "ota.html").delete(); }
                try { return new WebResourceResponse("text/html", "utf-8", getAssets().open("index.html")); }
                catch (IOException e) { return null; }
            }
            // Tashqi sahifalarga o'tish taqiqlangan
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                // Ilovaning o'z sahifasini qayta yuklashga ruxsat (location.reload)
                if (u != null && HOME.equals(u.toString())) return false;
                // Faqat Telegram havolalari tashqarida ochiladi (t.me, tg://)
                if (u != null && ("tg".equals(u.getScheme()) || "t.me".equals(u.getHost()))) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) {}
                }
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            // Chek rasmini tanlash (tizim fayl tanlagichi, ruxsat shart emas)
            @Override public boolean onShowFileChooser(WebView w, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("image/*");
                try { startActivityForResult(Intent.createChooser(i, "Chek rasmi"), 7731); return true; }
                catch (Exception e) { fileCb = null; cb.onReceiveValue(null); return false; }
            }
            @Override public void onPermissionRequest(final PermissionRequest r) {
                runOnUiThread(new Runnable() { public void run() {
                    if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED)
                        r.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
                    else { r.deny(); askMic(); }
                }});
            }
        });
        setContentView(web);
        web.loadUrl(HOME);
        askMic();
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) askNotif();
    }

    @Override protected void onActivityResult(int req, int res, Intent data) {
        if (req == 7731) {
            if (fileCb != null) {
                Uri[] r = null;
                if (res == RESULT_OK && data != null && data.getData() != null) r = new Uri[]{data.getData()};
                fileCb.onReceiveValue(r);
                fileCb = null;
            }
            return;
        }
        super.onActivityResult(req, res, data);
    }

    private int build() {
        try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode; }
        catch (Exception e) { return 0; }
    }

    private void askNotif() {
        if (android.os.Build.VERSION.SDK_INT >= 33 && !prefs.getBoolean("asked_notif", false)) {
            prefs.edit().putBoolean("asked_notif", true).apply();
            requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 7);
        }
    }

    @Override public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        super.onRequestPermissionsResult(code, perms, res);
        if (code == 1) askNotif();
    }

    private void askMic() {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, 1);
    }

    @Override protected void onResume() {
        super.onResume();
        prefs.edit().putString("last_open", Notifier.today()).apply();
    }

    @Override public void onBackPressed() {
        web.evaluateJavascript("(window.appBack?appBack():false)", new ValueCallback<String>() {
            public void onReceiveValue(String v) { if (!"true".equals(v)) finish(); }
        });
    }

    @Override protected void onDestroy() { if (cur == this) cur = null; web.destroy(); super.onDestroy(); }

    // Sahifaga JavaScript yuboradi (boshqa oqimlardan ham chaqiriladi)
    static void js(final String code) {
        final MainActivity a = cur;
        if (a == null || a.web == null) return;
        a.runOnUiThread(new Runnable() { public void run() { if (a.web != null) a.web.evaluateJavascript(code, null); } });
    }

    // Yangi APK'ni ilovaning o'zi yuklab, tizim o'rnatuvchisiga topshiradi
    private void doInstall(String url) {
        try {
            boolean can = true;
            try { can = (Boolean) PackageManager.class.getMethod("canRequestPackageInstalls").invoke(getPackageManager()); } catch (Exception e) {}
            if (!can) {
                Intent st = new Intent("android.settings.MANAGE_UNKNOWN_APP_SOURCES", Uri.parse("package:" + getPackageName()));
                st.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(st);
                js("window.__apkState&&__apkState('perm')");
                return;
            }
            HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(20000); c.setReadTimeout(60000); c.setInstanceFollowRedirects(true);
            if (c.getResponseCode() != 200) throw new IOException("HTTP " + c.getResponseCode());
            long total = c.getContentLength();
            PackageInstaller pi = getPackageManager().getPackageInstaller();
            int id = pi.createSession(new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL));
            PackageInstaller.Session ses = pi.openSession(id);
            try {
                OutputStream out = ses.openWrite("guringlash.apk", 0, total > 0 ? total : -1);
                InputStream in = c.getInputStream();
                byte[] buf = new byte[16384]; int n; long done = 0; int last = -1;
                while ((n = in.read(buf)) > 0) {
                    out.write(buf, 0, n); done += n;
                    if (total > 0) { int pc = (int) (done * 100 / total); if (pc != last) { last = pc; js("window.__apkState&&__apkState('prog'," + pc + ")"); } }
                }
                ses.fsync(out); out.close(); in.close();
                PendingIntent pend = PendingIntent.getBroadcast(this, id, new Intent(this, InstallReceiver.class), 33554432 | PendingIntent.FLAG_UPDATE_CURRENT);
                ses.commit(pend.getIntentSender());
            } catch (Exception e) { ses.abandon(); throw e; }
            finally { ses.close(); }
        } catch (Exception e) {
            js("window.__apkState&&__apkState('fail'," + JSONObject.quote(String.valueOf(e.getMessage())) + ")");
        }
    }

    private static byte[] readAll(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[8192]; int n;
        if (in != null) { while ((n = in.read(buf)) > 0) out.write(buf, 0, n); in.close(); }
        return out.toByteArray();
    }

    class Bridge {
        @JavascriptInterface public int nativeBuild() { return build(); }
        // Serverdan kelgan yangi sahifani saqlaydi (keyingi ochilishda ishlatiladi)
        @JavascriptInterface public boolean saveOta(String ver, String html) {
            try {
                if (html == null || html.length() < 100000 || html.length() > 6000000) return false;
                int v = Integer.parseInt(ver);
                if (v <= build()) return false;
                File tmp = new File(getFilesDir(), "ota.tmp"), dst = new File(getFilesDir(), "ota.html");
                FileOutputStream o = new FileOutputStream(tmp); o.write(html.getBytes("UTF-8")); o.close();
                if (dst.exists()) dst.delete();
                if (!tmp.renameTo(dst)) return false;
                prefs.edit().putInt("ota_ver", v).putBoolean("ota_pending", false).apply();
                return true;
            } catch (Exception e) { return false; }
        }
        // Saqlangan yangi sahifani ochadi
        @JavascriptInterface public void reloadApp() {
            runOnUiThread(new Runnable() { public void run() { if (web != null) web.loadUrl(HOME); } });
        }
        // Yangi sahifa muvaffaqiyatli ochildi
        @JavascriptInterface public void otaOk() { prefs.edit().putBoolean("ota_pending", false).apply(); }
        // Yangi APK havolasini brauzerda ochadi (faqat shu loyihaning GitHub fayli)
        @JavascriptInterface public void openApk(String url) {
            if (url == null || !url.startsWith("https://raw.githubusercontent.com/komiljonovboburjon/guringlash/")) return;
            try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception e) {}
        }
        // Yangi APK'ni ilova ichida yuklab o'rnatish (faqat shu loyihaning GitHub fayli)
        @JavascriptInterface public void installApk(final String url) {
            if (url == null || !url.startsWith(APK_BASE)) return;
            new Thread(new Runnable() { public void run() { doInstall(url); } }).start();
        }
        @JavascriptInterface public boolean hasKey() { return prefs.getString("key", "").length() > 0; }
        @JavascriptInterface public void setNotify(boolean on) { prefs.edit().putBoolean("notify_on", on).apply(); }
        @JavascriptInterface public boolean getNotify() { return prefs.getBoolean("notify_on", true); }
        @JavascriptInterface public void setKey(String k) { prefs.edit().putString("key", k.trim()).apply(); }

        // Speko so'rovi native tarafda yuboriladi (CORS yo'q, kalit sahifaga qaytmaydi)
        @JavascriptInterface public void post(final int id, final String path, final String headers, final String body64) {
            new Thread(new Runnable() { public void run() {
                int status = 0; String type = ""; byte[] data;
                try {
                    if (!path.startsWith("/v1/")) throw new IOException("Noto'g'ri manzil");
                    HttpURLConnection c = (HttpURLConnection) new URL("https://api.speko.dev" + path).openConnection();
                    c.setInstanceFollowRedirects(false);
                    c.setRequestMethod("POST"); c.setDoOutput(true);
                    c.setConnectTimeout(20000); c.setReadTimeout(60000);
                    c.setRequestProperty("Authorization", "Bearer " + prefs.getString("key", ""));
                    JSONObject h = new JSONObject(headers);
                    for (Iterator<String> it = h.keys(); it.hasNext();) { String k = it.next(); c.setRequestProperty(k, h.getString(k)); }
                    OutputStream o = c.getOutputStream(); o.write(Base64.decode(body64, Base64.DEFAULT)); o.close();
                    status = c.getResponseCode();
                    if (c.getContentType() != null) type = c.getContentType();
                    data = readAll(status < 400 ? c.getInputStream() : c.getErrorStream());
                } catch (Exception e) { status = 0; data = String.valueOf(e.getMessage()).getBytes(); }
                final String js = "nativeDone(" + id + "," + status + "," + JSONObject.quote(type) + ",'" + Base64.encodeToString(data, Base64.NO_WRAP) + "')";
                runOnUiThread(new Runnable() { public void run() { if (web != null) web.evaluateJavascript(js, null); } });
            }}).start();
        }
    }
}
