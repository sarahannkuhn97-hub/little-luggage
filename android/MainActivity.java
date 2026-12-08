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
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.IOException;
import java.util.Collections;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String CLOUD_HOST = "nwzjnghywwotikmbtcma.supabase.co";
    private static final String HOME = "https://" + HOST + "/index.html";
    private static String mimeType(String path) {
        if (path == null) return null;
        switch (path) {
            case "/index.html": return "text/html";
            case "/style.css": return "text/css";
            case "/guides.js":
            case "/cloud.js":
            case "/packing.js": return "text/javascript";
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
        WebView view = new WebView(this);
        view.getSettings().setJavaScriptEnabled(true);
        view.getSettings().setDomStorageEnabled(true);
        view.getSettings().setAllowFileAccess(false);
        view.getSettings().setAllowContentAccess(false);
        view.getSettings().setJavaScriptCanOpenWindowsAutomatically(false);
        view.addJavascriptInterface(new DeviceBridge(), "LittleLuggageDevice");
        view.setWebViewClient(new WebViewClient() {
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

    private static boolean isLocal(Uri url) {
        return "https".equals(url.getScheme()) && HOST.equals(url.getHost()) && url.getPort() == -1;
    }

    private final class DeviceBridge {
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
