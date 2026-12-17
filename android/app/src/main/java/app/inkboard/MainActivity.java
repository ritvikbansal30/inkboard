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
import android.speech.RecognizerIntent;
import org.json.JSONObject;
import java.util.ArrayList;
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
import android.view.Gravity;
import android.view.ViewGroup;
import android.webkit.WebResourceError;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.graphics.Color;
import android.graphics.Typeface;
import android.content.res.ColorStateList;
import java.io.File;
import java.io.FileOutputStream;

/** Inkboard for Android: the web app in a full-screen WebView, plus a small native bridge (vibration, pen double tap). */
public class MainActivity extends Activity {
    static final String URL = "https://ritvikbansal30.github.io/inkboard/";
    static final String DOUBLE_CLICK = "com.oplus.ipemanager.action.PENCIL_DOUBLE_CLICK";
    WebView web;
    String pendingLogin;
    LinearLayout cover; TextView coverSub; ProgressBar coverSpin; Button coverRetry; boolean pageOk;
    ValueCallback<Uri[]> fileCb;
    BroadcastReceiver penReceiver;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        // ---- speed: keep the screen awake, run at the screen's fastest refresh rate (144 Hz on the OnePlus Pad 2), hide the bars
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        fastestRefreshRate();
        web = new InkWebView(this);
        FrameLayout root = new FrameLayout(this);
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        buildCover(root);
        setContentView(root);
        immersive();
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        // (1.8) back to how the app was set up before Dec 12 (the version that wrote cleanly): the page is drawn on its own GPU layer
        web.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        // Android 13+ "write in text boxes with the stylus": it outlines boxes in blue whenever the pen comes near them, and can steal a stroke. Off.
        // (1.6) stylus handwriting left at Android's default again: switching it off in 1.4/1.5 changed how the pen reached the page on the OnePlus Pad (letters lost their tips)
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
            @Override public void onPageStarted(WebView v, String url, android.graphics.Bitmap f) { pageOk = true; }
            @Override public void onPageFinished(WebView v, String url) { if (pageOk) v.postDelayed(MainActivity.this::hideCover, 180); }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) { pageOk = false; showOffline(); }
            }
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
        takeLoginFrom(getIntent());
        if (b != null) web.restoreState(b); else web.loadUrl(URL);

        // the pen's double tap (only delivered once OnePlus/Oppo approve this app)
        penReceiver = new BroadcastReceiver() {
            @Override public void onReceive(Context c, Intent i) { web.evaluateJavascript("window.__penDoubleTap && window.__penDoubleTap()", null); }
        };
        IntentFilter f = new IntentFilter(DOUBLE_CLICK);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(penReceiver, f, RECEIVER_EXPORTED); else registerReceiver(penReceiver, f);
    }

    int dp(float v) { return Math.round(v * getResources().getDisplayMetrics().density); }
    /** the launch screen carries on (same colours, same logo) until your notes are on screen; if there's no internet the
     *  very first time, it says so and offers to try again */
    void buildCover(FrameLayout root) {
        cover = new LinearLayout(this); cover.setOrientation(LinearLayout.VERTICAL); cover.setGravity(Gravity.CENTER);
        cover.setBackgroundColor(getColor(R.color.ink_desk)); cover.setClickable(true);
        ImageView logo = new ImageView(this); logo.setImageResource(R.drawable.splash_logo);
        cover.addView(logo, new LinearLayout.LayoutParams(dp(240), dp(240)));
        TextView name = new TextView(this); name.setText("Inkboard"); name.setTextSize(26); name.setTextColor(getColor(R.color.ink_text));
        name.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL)); name.setLetterSpacing(0.01f); name.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT); lp.topMargin = -dp(26);
        cover.addView(name, lp);
        coverSub = new TextView(this); coverSub.setText("Opening your notes…"); coverSub.setTextSize(14); coverSub.setTextColor(getColor(R.color.ink_sub)); coverSub.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams sp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT); sp.topMargin = dp(6);
        cover.addView(coverSub, sp); coverSub.setAlpha(0f); coverSub.animate().alpha(1f).setStartDelay(900).setDuration(300);
        coverSpin = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal); coverSpin.setIndeterminate(true);
        coverSpin.setIndeterminateTintList(ColorStateList.valueOf(getColor(R.color.ink_accent)));
        LinearLayout.LayoutParams pp = new LinearLayout.LayoutParams(dp(120), dp(6)); pp.topMargin = dp(18);
        cover.addView(coverSpin, pp); coverSpin.setAlpha(0f); coverSpin.animate().alpha(1f).setStartDelay(1400).setDuration(300);
        coverRetry = new Button(this); coverRetry.setText("Try again"); coverRetry.setAllCaps(false); coverRetry.setTextColor(Color.WHITE);
        coverRetry.setBackgroundTintList(ColorStateList.valueOf(getColor(R.color.ink_accent))); coverRetry.setVisibility(View.GONE);
        coverRetry.setOnClickListener(v -> { coverSub.setText("Opening your notes…"); coverRetry.setVisibility(View.GONE); coverSpin.setVisibility(View.VISIBLE); web.reload(); });
        LinearLayout.LayoutParams bp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT); bp.topMargin = dp(18);
        cover.addView(coverRetry, bp);
        root.addView(cover, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        root.postDelayed(() -> { if (pageOk) hideCover(); }, 12000);   // never get stuck behind the cover
    }
    void hideCover() {
        if (cover == null || cover.getVisibility() != View.VISIBLE) return;
        cover.animate().alpha(0f).scaleX(1.03f).scaleY(1.03f).setDuration(220).withEndAction(() -> cover.setVisibility(View.GONE));
    }
    void showOffline() {
        if (cover == null) return;
        cover.animate().cancel(); cover.setAlpha(1f); cover.setScaleX(1f); cover.setScaleY(1f); cover.setVisibility(View.VISIBLE);
        coverSub.setText("Can't reach Inkboard. Connect to the internet once, then it also opens offline."); coverSub.setAlpha(1f);
        coverSpin.setVisibility(View.GONE); coverRetry.setVisibility(View.VISIBLE);
    }

    /** plain WebView (kept as its own class for future pen tweaks). Unbuffered input was tried and removed: on the
     *  OnePlus Pad it flooded the page with points and made strokes stall. */
    static class InkWebView extends WebView {
        InkWebView(Context c) { super(c); }
        @Override public boolean dispatchTouchEvent(MotionEvent e) {
            // (1.7) the pen's points go to the page as the screen reports them, like in Chrome. Without this the app's
            // browser bunched them once per frame and the corners and tips of small letters were lost.
            // Pen only, and only while touching (hover and fingers stay normal), so the page is not flooded.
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
        if (req == 9) {   // speech to text: hand the words to the page
            String txt = "";
            if (res == RESULT_OK && data != null) { ArrayList<String> r = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS); if (r != null && !r.isEmpty()) txt = r.get(0); }
            final String js = "window.__speech&&window.__speech(" + JSONObject.quote(txt) + ")";
            web.post(() -> web.evaluateJavascript(js, null));
            return;
        }
        if (req == 7 && fileCb != null) { fileCb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data)); fileCb = null; }
    }
    /** inkboard://auth?t=… : the browser finished Google sign-in and hands the token back */
    boolean takeLoginFrom(Intent i) {
        Uri u = i == null ? null : i.getData();
        if (u == null || !"inkboard".equals(u.getScheme())) return false;
        pendingLogin = u.getQueryParameter("t"); return pendingLogin != null;
    }
    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        if (takeLoginFrom(i) && web != null) { String t = pendingLogin; pendingLogin = null; web.evaluateJavascript("window.__appLogin && window.__appLogin(" + org.json.JSONObject.quote(t) + ")", null); }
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
        @JavascriptInterface public String version() { return "android-3"; }
        // Speech to text with Android's own voice typing screen (no microphone permission needed by the app)
        @JavascriptInterface public boolean listen(String lang) {
            Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang == null || lang.isEmpty() ? "en-IN" : lang);
            i.putExtra(RecognizerIntent.EXTRA_PROMPT, "Speak, and it becomes text");
            try { runOnUiThread(() -> { try { startActivityForResult(i, 9); } catch (Exception e) { web.evaluateJavascript("window.__speech&&window.__speech(null)", null); } }); return true; } catch (Exception e) { return false; }
        }
        @JavascriptInterface public void openExternal(String url) {
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url)); i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            runOnUiThread(() -> startActivity(i));
        }
        @JavascriptInterface public String takeLogin() { String t = pendingLogin; pendingLogin = null; return t == null ? "" : t; }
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
