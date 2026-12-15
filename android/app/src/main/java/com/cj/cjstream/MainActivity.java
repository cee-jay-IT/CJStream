package com.cj.cjstream;

import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.os.Bundle;
import android.view.WindowManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;

import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;

import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.InputStreamReader;
import java.util.HashSet;
import java.util.Set;

public class MainActivity extends BridgeActivity {

    private final Set<String> blockedHosts = new HashSet<>();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // must be registered before the Capacitor bridge is created
        registerPlugin(SystemDownloadPlugin.class);
        registerPlugin(NativePlayerPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // black behind the WebView, so inset areas never show a gray band
        getWindow().setBackgroundDrawable(new ColorDrawable(Color.BLACK));
        // Keep the screen awake - this is a video app, often used on a TV.
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        hideSystemBars();
        loadBlockedHosts();

        // Hardware/TV back button: let the web app close the player or go back
        // in its own navigation stack; only exit when it says it is at the root.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                getBridge().getWebView().evaluateJavascript(
                    "(function(){try{return window.__cjBack?window.__cjBack():'0'}catch(e){return '0'}})()",
                    value -> {
                        String result = value == null ? "0" : value.replace("\"", "");
                        if ("0".equals(result)) finish();
                    });
            }
        });

        // Block ad/redirect hosts and popups inside the WebView.
        WebView web = getBridge().getWebView();
        web.getSettings().setSupportMultipleWindows(false);
        web.getSettings().setJavaScriptCanOpenWindowsAutomatically(false);
        web.setWebViewClient(new BlockingWebViewClient(getBridge()));
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    private void hideSystemBars() {
        WindowInsetsControllerCompat controller =
            WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        controller.hide(WindowInsetsCompat.Type.systemBars());
        controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
    }

    private void loadBlockedHosts() {
        try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(getAssets().open("adblock_hosts.txt")))) {
            String line;
            while ((line = reader.readLine()) != null) {
                line = line.trim().toLowerCase();
                if (!line.isEmpty() && !line.startsWith("#") && !line.startsWith("!")) {
                    blockedHosts.add(line);
                }
            }
        } catch (Exception ignored) {
            // no list bundled: the app simply runs without host blocking
        }
    }

    private boolean isBlocked(String host) {
        if (host == null) return false;
        host = host.toLowerCase();
        while (true) {
            if (blockedHosts.contains(host)) return true;
            int dot = host.indexOf('.');
            if (dot < 0) return false;
            host = host.substring(dot + 1);
        }
    }

    private class BlockingWebViewClient extends BridgeWebViewClient {

        BlockingWebViewClient(Bridge bridge) {
            super(bridge);
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            if (isBlocked(request.getUrl().getHost())) {
                return new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
            }
            return super.shouldInterceptRequest(view, request);
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            String scheme = request.getUrl().getScheme();
            String host = request.getUrl().getHost();
            // block intent://, market:// and other app-launch redirects
            if (scheme != null && !scheme.equals("http") && !scheme.equals("https")) return true;
            // never navigate the app away to another site or open a browser:
            // only the app's own origin is allowed at the top level. Embeds
            // keep working because they live in iframes, which this does not cover.
            if (host == null || (!host.equals("localhost") && !host.equals("127.0.0.1"))) return true;
            if (isBlocked(host)) return true;
            return super.shouldOverrideUrlLoading(view, request);
        }
    }
}
