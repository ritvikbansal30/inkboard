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
import android.view.Display;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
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
        // ---- speed: keep the screen awake, run at the screen's fastest refresh rate (144 Hz on the OnePlus Pad 2), hide the bars
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        fastestRefreshRate();
        web = new InkWebView(this);
        setContentView(web);
        immersive();
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);   // no stretch / glow when a finger reaches the page edge
        web.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        if (Build.VERSION.SDK_INT >= 26) web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
        WebSettings s = web.getSettings();
        s.setTextZoom(100);   // ignore the system font-size setting: the app sizes its own text
        s.setSupportZoom(false); s.setBuiltInZoomControls(false); s.setDisplayZoomControls(false);   // the app does its own pinch-zoom
        s.setLoadWithOverviewMode(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        if (Build.VERSION.SDK_INT >= 33) s.setAlgorithmicDarkeningAllowed(false);   // never let Android recolour the pages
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

    /** Pen and touch go straight to the page as the screen reports them (up to 240+ times a second), instead of being
     *  bunched once per frame. Fewer missing points on fast strokes and less lag between the pen tip and the ink. */
    static class InkWebView extends WebView {
        InkWebView(Context c) { super(c); }
        @Override public boolean dispatchTouchEvent(MotionEvent e) {
            if (e.getActionMasked() == MotionEvent.ACTION_DOWN) requestUnbufferedDispatch(e);
            return super.dispatchTouchEvent(e);
        }
        @Override public boolean dispatchGenericMotionEvent(MotionEvent e) {   // pen hover (palm rejection, cursor dot)
            if (e.getActionMasked() == MotionEvent.ACTION_HOVER_ENTER) requestUnbufferedDispatch(e);
            return super.dispatchGenericMotionEvent(e);
        }
    }
    void fastestRefreshRate() {
        try {
            Display d = getWindowManager().getDefaultDisplay(); Display.Mode cur = d.getMode(), best = cur;
            for (Display.Mode m : d.getSupportedModes())
                if (m.getPhysicalWidth() == cur.getPhysicalWidth() && m.getPhysicalHeight() == cur.getPhysicalHeight() && m.getRefreshRate() > best.getRefreshRate()) best = m;
            WindowManager.LayoutParams lp = getWindow().getAttributes(); lp.preferredDisplayModeId = best.getModeId(); getWindow().setAttributes(lp);
        } catch (Exception ignored) {}
    }
    /** full screen: status bar and navigation bar hidden; swipe from an edge to show them for a moment */
    void immersive() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) { c.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars()); c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE); }
        } else getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }
    @Override public void onWindowFocusChanged(boolean has) { super.onWindowFocusChanged(has); if (has) immersive(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); web.resumeTimers(); }
    @Override protected void onPause() { web.onPause(); super.onPause(); }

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
        @JavascriptInterface public String version() { return "android-2"; }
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
