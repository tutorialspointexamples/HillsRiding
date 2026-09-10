package com.w3stech.HillsRiding;

import android.content.ComponentCallbacks2;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

/**
 * Edge-to-edge game shell: no action bar, no light status-bar scrim, WebView fills
 * the display and insets are forwarded to JS for control placement.
 */
public class MainActivity extends BridgeActivity {
    private static final int CHROME_COLOR = 0xFF1A3A2A;
    private boolean insetsBound = false;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Default EdgeToEdge.enable(activity) uses SystemBarStyle.auto() which adds a
        // white status-bar scrim on light system theme — that is the white top bar.
        EdgeToEdge.enable(
            this,
            SystemBarStyle.dark(Color.TRANSPARENT),
            SystemBarStyle.dark(Color.TRANSPARENT)
        );
        super.onCreate(savedInstanceState);

        setTitle("");
        if (getSupportActionBar() != null) {
            getSupportActionBar().hide();
        }

        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        disableBarContrastScrims();
        paintChrome();
        applyImmersiveSystemBars();
        bindSystemInsets();
        getWindow().getDecorView().post(this::paintChrome);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            applyImmersiveSystemBars();
            paintChrome();
            ViewCompat.requestApplyInsets(getWindow().getDecorView());
        }
    }

    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        releaseMemory(level);
    }

    @Override
    public void onLowMemory() {
        super.onLowMemory();
        releaseMemory(ComponentCallbacks2.TRIM_MEMORY_COMPLETE);
    }

    @Override
    public void onPause() {
        super.onPause();
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) {
            webView.onPause();
            webView.pauseTimers();
        }
        notifyJs("window.__hillsTrimMemory && window.__hillsTrimMemory('background')");
    }

    @Override
    public void onResume() {
        super.onResume();
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) {
            webView.onResume();
            webView.resumeTimers();
        }
        disableBarContrastScrims();
        applyImmersiveSystemBars();
        paintChrome();
        bindSystemInsets();
        notifyJs("window.__hillsTrimMemory && window.__hillsTrimMemory('foreground')");
        ViewCompat.requestApplyInsets(getWindow().getDecorView());
    }

    /** Android 10+ adds an opaque contrast scrim behind transparent system bars. */
    private void disableBarContrastScrims() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            getWindow().setStatusBarContrastEnforced(false);
            getWindow().setNavigationBarContrastEnforced(false);
        }
    }

    /** Every native layer must be dark green — WebView defaults to white. */
    private void paintChrome() {
        View decor = getWindow().getDecorView();
        decor.setBackgroundColor(CHROME_COLOR);
        decor.setFitsSystemWindows(false);
        ViewCompat.setPaddingRelative(decor, 0, 0, 0, 0);

        View content = findViewById(android.R.id.content);
        if (content instanceof ViewGroup) {
            paintTree((ViewGroup) content);
        } else if (content != null) {
            content.setBackgroundColor(CHROME_COLOR);
            content.setFitsSystemWindows(false);
            ViewCompat.setPaddingRelative(content, 0, 0, 0, 0);
        }

        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) {
            webView.setBackgroundColor(CHROME_COLOR);
            webView.setFitsSystemWindows(false);
            ViewCompat.setPaddingRelative(webView, 0, 0, 0, 0);
        }
    }

    private void paintTree(ViewGroup group) {
        group.setBackgroundColor(CHROME_COLOR);
        group.setFitsSystemWindows(false);
        ViewCompat.setPaddingRelative(group, 0, 0, 0, 0);
        for (int i = 0; i < group.getChildCount(); i++) {
            View child = group.getChildAt(i);
            child.setBackgroundColor(CHROME_COLOR);
            child.setFitsSystemWindows(false);
            ViewCompat.setPaddingRelative(child, 0, 0, 0, 0);
            if (child instanceof ViewGroup) {
                paintTree((ViewGroup) child);
            }
        }
    }

    private void bindSystemInsets() {
        View host = resolveInsetHost();
        if (host == null) {
            getWindow().getDecorView().post(this::bindSystemInsets);
            return;
        }
        if (insetsBound && host.getTag(R.id.hr_insets_bound) != null) {
            ViewCompat.requestApplyInsets(host);
            return;
        }
        ViewCompat.setOnApplyWindowInsetsListener(host, (v, windowInsets) -> {
            publishInsets(windowInsets);
            // Never pad the host: padding here is what leaves a status-bar-sized
            // strip of parent background above the WebView.
            v.setPadding(0, 0, 0, 0);
            // Reporting zero system-bar insets keeps CSS env(safe-area-inset-*) at 0
            // so the page also renders full-bleed. Returning CONSUMED instead breaks
            // WebView safe-area recalculation (crbug 461332423).
            return new WindowInsetsCompat.Builder(windowInsets)
                .setInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout(),
                    Insets.NONE
                )
                .build();
        });
        host.setTag(R.id.hr_insets_bound, Boolean.TRUE);
        insetsBound = true;
        ViewCompat.requestApplyInsets(host);
    }

    /**
     * The WebView's parent, because Capacitor's built-in SystemBars plugin installs
     * its inset listener there. Binding to the same view replaces it.
     */
    private View resolveInsetHost() {
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) {
            if (webView.getParent() instanceof View) {
                return (View) webView.getParent();
            }
            return webView;
        }
        View content = findViewById(android.R.id.content);
        return content != null ? content : getWindow().getDecorView();
    }

    private void publishInsets(WindowInsetsCompat windowInsets) {
        Insets bars = windowInsets.getInsets(
            WindowInsetsCompat.Type.systemBars()
                | WindowInsetsCompat.Type.displayCutout()
        );
        Insets gestures = windowInsets.getInsets(WindowInsetsCompat.Type.systemGestures());
        int left = Math.max(bars.left, gestures.left);
        int top = bars.top;
        int right = Math.max(bars.right, gestures.right);
        int bottom = Math.max(bars.bottom, gestures.bottom);
        notifyJs(
            "window.__hillsApplyInsets && window.__hillsApplyInsets("
                + left + "," + top + "," + right + "," + bottom + ")"
        );
    }

    private void applyImmersiveSystemBars() {
        WindowInsetsControllerCompat controller =
            WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller == null) return;
        controller.setSystemBarsBehavior(
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        );
        controller.hide(WindowInsetsCompat.Type.systemBars());
    }

    private void releaseMemory(int level) {
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (level >= ComponentCallbacks2.TRIM_MEMORY_UI_HIDDEN) {
            notifyJs("window.__hillsTrimMemory && window.__hillsTrimMemory('hidden')");
            if (webView != null) {
                webView.clearCache(false);
                webView.clearFormData();
            }
        }
        if (level >= ComponentCallbacks2.TRIM_MEMORY_RUNNING_CRITICAL
            || level >= ComponentCallbacks2.TRIM_MEMORY_COMPLETE) {
            notifyJs("window.__hillsTrimMemory && window.__hillsTrimMemory('critical')");
        }
    }

    private void notifyJs(String js) {
        if (getBridge() == null || getBridge().getWebView() == null) {
            return;
        }
        getBridge().getWebView().post(() ->
            getBridge().getWebView().evaluateJavascript(js, null)
        );
    }
}
