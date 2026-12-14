package com.arachnex.app;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        ViewCompat.setOnApplyWindowInsetsListener(getWindow().getDecorView(), (view, insets) -> {
            androidx.core.graphics.Insets systemBars = insets.getInsets(WindowInsetsCompat.Type.systemBars());
            float density = getResources().getDisplayMetrics().density;
            int top = Math.round(systemBars.top / density);
            int bottom = Math.round(systemBars.bottom / density);
            int left = Math.round(systemBars.left / density);
            int right = Math.round(systemBars.right / density);
            getBridge().getWebView().evaluateJavascript(
                "document.documentElement.style.setProperty('--native-safe-top','" + top + "px');" +
                "document.documentElement.style.setProperty('--native-safe-bottom','" + bottom + "px');" +
                "document.documentElement.style.setProperty('--native-safe-left','" + left + "px');" +
                "document.documentElement.style.setProperty('--native-safe-right','" + right + "px');",
                null
            );
            return insets;
        });
    }
}
