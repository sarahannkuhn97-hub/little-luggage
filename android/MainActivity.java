package com.littleluggage.app;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.speech.RecognizerIntent;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Collections;
import org.json.JSONObject;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String CLOUD_HOST = "nwzjnghywwotikmbtcma.supabase.co";
    private static final String HOME = "https://" + HOST + "/index.html";
    private static final int PACKING_SPEECH_REQUEST = 202;
    private static final int NOTE_LIMIT = 12000;
    private WebView view;
    private boolean pageReady;
    private String sharedNotes;
    private static String mimeType(String path) {
        if (path == null) return null;
        switch (path) {
            case "/index.html": return "text/html";
            case "/style.css": return "text/css";
            case "/guides.js":
            case "/cloud.js":
            case "/quick-add.js":
            case "/packing.js":
            case "/tasks.js": return "text/javascript";
            case "/suitcase.webp":
            case "/family-photo.webp": return "image/webp";
            default: return null;
        }
    }

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(Color.rgb(0, 90, 94));
        getWindow().setNavigationBarColor(Color.rgb(0, 90, 94));
        Reminders.createChannel(this);
        view = new WebView(this);
        readSharedNotes(getIntent());
        view.getSettings().setJavaScriptEnabled(true);
        view.getSettings().setDomStorageEnabled(true);
        view.getSettings().setAllowFileAccess(false);
        view.getSettings().setAllowContentAccess(false);
        view.getSettings().setJavaScriptCanOpenWindowsAutomatically(false);
        view.addJavascriptInterface(new DeviceBridge(), "LittleLuggageDevice");
        view.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView webView, String url) {
                if (HOME.equals(url)) {
                    pageReady = true;
                    deliverSharedNotes();
                }
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView webView, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (!request.isForMainFrame() && "https".equals(url.getScheme()) && CLOUD_HOST.equals(url.getHost())
                        && url.getPort() == -1) return null;
                String path = url.getPath();
                String mime = mimeType(path);
                if (isLocal(url) && mime != null) {
                    try {
                        return new WebResourceResponse(mime, path.endsWith(".webp") ? null : "UTF-8",
                            getAssets().open(path.substring(1)));
                    } catch (IOException ignored) {
                        // A missing bundled file is served as a 404.
                    }
                }
                return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                    Collections.emptyMap(), null);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView webView, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (isLocal(url)) return false;
                if (request.isForMainFrame() && request.hasGesture() && "https".equals(url.getScheme())) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, url));
                    } catch (ActivityNotFoundException ignored) {
                        Toast.makeText(MainActivity.this, "No browser is available.", Toast.LENGTH_SHORT).show();
                    }
                }
                return true;
            }
        });
        setContentView(view);
        view.loadUrl(HOME);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        readSharedNotes(intent);
        deliverSharedNotes();
    }

    private void readSharedNotes(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction()) || !"text/plain".equals(intent.getType())) return;
        CharSequence text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        if (text == null || text.length() == 0) return;
        sharedNotes = text.subSequence(0, Math.min(text.length(), NOTE_LIMIT)).toString();
        intent.removeExtra(Intent.EXTRA_TEXT);
    }

    private void deliverSharedNotes() {
        if (!pageReady || sharedNotes == null) return;
        view.evaluateJavascript("receiveSharedPackingText(" + JSONObject.quote(sharedNotes) + ")", null);
        sharedNotes = null;
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent result) {
        super.onActivityResult(requestCode, resultCode, result);
        if (requestCode != PACKING_SPEECH_REQUEST || resultCode != RESULT_OK || result == null) return;
        ArrayList<String> phrases = result.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
        if (phrases == null || phrases.isEmpty() || !pageReady) return;
        String text = phrases.get(0);
        if (text != null) {
            text = text.substring(0, Math.min(text.length(), NOTE_LIMIT));
            view.evaluateJavascript("addSpokenPacking(" + JSONObject.quote(text) + ")", null);
        }
    }

    private static boolean isLocal(Uri url) {
        return "https".equals(url.getScheme()) && HOST.equals(url.getHost()) && url.getPort() == -1;
    }

    private final class DeviceBridge {
        @JavascriptInterface
        public void recognizePacking() {
            runOnUiThread(() -> {
                Intent speech = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                speech.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                speech.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "en-ZA");
                speech.putExtra(RecognizerIntent.EXTRA_PROMPT, "Say what to pack. Say next item between entries.");
                try {
                    startActivityForResult(speech, PACKING_SPEECH_REQUEST);
                } catch (ActivityNotFoundException ignored) {
                    view.evaluateJavascript("addSpokenPacking('')", null);
                }
            });
        }

        @JavascriptInterface
        public void shareInvite(String link) {
            if (link == null || !link.matches("https://sarahannkuhn97-hub\\.github\\.io/little-luggage/app/#join=[0-9a-f]{64}(&invite=[0-9a-f]{64})?")) return;
            runOnUiThread(() -> {
                Intent share = new Intent(Intent.ACTION_SEND);
                share.setType("text/plain");
                share.putExtra(Intent.EXTRA_TEXT, "Join my family on Little Luggage: " + link);
                startActivity(Intent.createChooser(share, "Share your family invite"));
            });
        }

        @JavascriptInterface
        public void downloadApk(String link) {
            if (link == null) return;
            Uri url = Uri.parse(link);
            if (!"https".equals(url.getScheme()) || !CLOUD_HOST.equals(url.getHost()) || url.getPort() != -1
                    || !"/storage/v1/object/sign/little-luggage-builds/Little-Luggage.apk".equals(url.getPath())
                    || url.getQueryParameter("token") == null) return;
            runOnUiThread(() -> {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, url));
                } catch (ActivityNotFoundException ignored) {
                    Toast.makeText(MainActivity.this, "No browser is available to download the app.", Toast.LENGTH_SHORT).show();
                }
            });
        }

        @JavascriptInterface
        public boolean remindersEnabled() {
            return getSystemService(android.app.NotificationManager.class).areNotificationsEnabled();
        }

        @JavascriptInterface
        public void enableReminders() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33 &&
                    checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED &&
                    !getPreferences(MODE_PRIVATE).getBoolean("asked", false)) {
                    getPreferences(MODE_PRIVATE).edit().putBoolean("asked", true).apply();
                    requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 1);
                } else if (!remindersEnabled()) {
                    Intent settings = new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                    settings.putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, getPackageName());
                    startActivity(settings);
                }
            });
        }

        @JavascriptInterface
        public void schedule(String payload) {
            Reminders.save(MainActivity.this, payload);
        }
    }
}
