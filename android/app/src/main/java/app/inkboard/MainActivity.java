package app.inkboard;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.File;
import java.io.FileOutputStream;

/** Inkboard for Android: the web app in a full-screen WebView, plus a small native bridge (vibration, pen double tap). */
public class MainActivity extends Activity {
    static final String URL = "https://ritvikbansal30.github.io/inkboard/";
    static final String DOUBLE_CLICK = "com.oplus.ipemanager.action.PENCIL_DOUBLE_CLICK";
    WebView web;
    ValueCallback<Uri[]> fileCb;
    BroadcastReceiver penReceiver;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        web = new WebView(this);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportMultipleWindows(false);
        // Google blocks sign-in inside apps that announce themselves as a WebView
        s.setUserAgentString(s.getUserAgentString().replace("; wv", ""));
        web.addJavascriptInterface(new Bridge(), "InkboardNative");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                String host = r.getUrl().getHost();
                if (host != null && (host.endsWith("github.io") || host.endsWith("firebaseapp.com") || host.endsWith("google.com") || host.endsWith("googleapis.com"))) return false;
                startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl()));
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                try { startActivityForResult(p.createIntent(), 7); } catch (Exception e) { fileCb = null; return false; }
                return true;
            }
        });
        // exports (PDF, images, backups) arrive as blob: URLs; the page hands them over as base64 via the bridge
        web.setDownloadListener((url, ua, cd, mime, len) -> {
            if (url.startsWith("http")) {
                DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url));
                r.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                r.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, Uri.parse(url).getLastPathSegment());
                ((DownloadManager) getSystemService(DOWNLOAD_SERVICE)).enqueue(r);
            }
        });
        if (b != null) web.restoreState(b); else web.loadUrl(URL);

        // the pen's double tap (only delivered once OnePlus/Oppo approve this app)
        penReceiver = new BroadcastReceiver() {
            @Override public void onReceive(Context c, Intent i) { web.evaluateJavascript("window.__penDoubleTap && window.__penDoubleTap()", null); }
        };
        IntentFilter f = new IntentFilter(DOUBLE_CLICK);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(penReceiver, f, RECEIVER_EXPORTED); else registerReceiver(penReceiver, f);
    }

    @Override protected void onActivityResult(int req, int res, Intent data) {
        if (req == 7 && fileCb != null) { fileCb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data)); fileCb = null; }
    }
    @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); web.saveState(b); }
    @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else super.onBackPressed(); }
    @Override protected void onDestroy() { try { unregisterReceiver(penReceiver); } catch (Exception ignored) {} super.onDestroy(); }

    class Bridge {
        @JavascriptInterface public boolean vibrate(int ms) {
            Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE);
            if (v == null || !v.hasVibrator()) return false;
            v.vibrate(VibrationEffect.createOneShot(Math.max(1, ms), VibrationEffect.DEFAULT_AMPLITUDE));
            return true;
        }
        @JavascriptInterface public boolean hasVibrator() { Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE); return v != null && v.hasVibrator(); }
        /** Pen motor: works only after Oppo approval (to be wired to their SDK with the auth code). */
        @JavascriptInterface public boolean penVibrate(int type) { return false; }
        @JavascriptInterface public String version() { return "android-1"; }
        @JavascriptInterface public boolean saveFile(String name, String mime, String base64) {
            try {
                byte[] data = Base64.decode(base64, Base64.DEFAULT);
                android.content.ContentValues cv = new android.content.ContentValues();
                cv.put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME, name);
                cv.put(android.provider.MediaStore.MediaColumns.MIME_TYPE, mime);
                cv.put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                Uri u = getContentResolver().insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                try (java.io.OutputStream o = getContentResolver().openOutputStream(u)) { o.write(data); }
                runOnUiThread(() -> android.widget.Toast.makeText(MainActivity.this, "Saved to Downloads: " + name, android.widget.Toast.LENGTH_SHORT).show());
                return true;
            } catch (Exception e) { e.printStackTrace(); return false; }
        }
    }
}
