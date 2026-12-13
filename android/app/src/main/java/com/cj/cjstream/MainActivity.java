package com.cj.cjstream;

import android.os.Bundle;
import android.view.WindowManager;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Keep the screen awake - this is a video app, often used on a TV.
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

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
    }
}
