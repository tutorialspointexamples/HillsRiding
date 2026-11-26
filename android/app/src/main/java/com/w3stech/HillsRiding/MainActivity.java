package com.w3stech.HillsRiding;

import android.content.ComponentCallbacks2;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.View;
import android.view.Window;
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
    private static final String TAG = "HillsRiding";
    private static final int CHROME_COLOR = 0xFF1A3A2A;
    private boolean insetsBound = false;
    private boolean chromePainted = false;
    private String lastInsetKey = "";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        try {
            // Enable edge-to-edge after BridgeActivity sets AppTheme.NoActionBar so
            // Theme.SplashScreen does not conflict with AppCompat/EdgeToEdge on OEMs.
            EdgeToEdge.enable(
                this,
                SystemBarStyle.dark(Color.TRANSPARENT),
                SystemBarStyle.dark(Color.TRANSPARENT)
            );
        } catch (Throwable t) {
            Log.w(TAG, "EdgeToEdge.enable skipped", t);
        }

        try {
            setTitle("");
            if (getSupportActionBar() != null) {
                getSupportActionBar().hide();
            }
        } catch (Throwable t) {
            Log.w(TAG, "ActionBar hide skipped", t);
        }

        try {
            Window window = getWindow();
            if (window != null) {
                WindowCompat.setDecorFitsSystemWindows(window, false);
            }
            disableBarContrastScrims();
            paintChrome();
            applyImmersiveSystemBars();
            bindSystemInsets();
            if (window != null && window.getDecorView() != null) {
                window.getDecorView().post(this::paintChrome);
            }
        } catch (Throwable t) {
            Log.w(TAG, "Window setup warning", t);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus && !isFinishing() && !isDestroyed()) {
            try {
                // Keep immersive bars without triggering redundant layout/inset passes
                // during focus transitions (prevents WebView input-dispatch ANRs).
                applyImmersiveSystemBars();
            } catch (Throwable t) {
                Log.w(TAG, "onWindowFocusChanged warning", t);
            }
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
        try {
            // Do not call webView.pauseTimers(): AdMob AdActivity triggers onPause()
            // and pausing WebView timers freezes JS promises/safety watchdogs.
            notifyJs("window.__hillsTrimMemory && window.__hillsTrimMemory('background')");
        } catch (Throwable t) {
            Log.w(TAG, "onPause warning", t);
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        try {
            applyImmersiveSystemBars();
            if (!chromePainted) {
                paintChrome();
            }
            if (!insetsBound) {
                bindSystemInsets();
            }
            notifyJs("window.__hillsTrimMemory && window.__hillsTrimMemory('foreground')");
        } catch (Throwable t) {
            Log.w(TAG, "onResume warning", t);
        }
    }

    /** Android 10+ adds an opaque contrast scrim behind transparent system bars. */
    private void disableBarContrastScrims() {
        Window window = getWindow();
        if (window == null) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            try {
                window.setStatusBarContrastEnforced(false);
                window.setNavigationBarContrastEnforced(false);
            } catch (Throwable t) {
                Log.w(TAG, "disableBarContrastScrims warning", t);
            }
        }
    }

    /**
     * Every native layer must be dark green — WebView defaults to white.
     * Do not call Window.setStatusBarColor / setNavigationBarColor (deprecated on
     * Android 15+). EdgeToEdge.enable(..., SystemBarStyle.dark(TRANSPARENT), ...)
     * already owns system-bar appearance for edge-to-edge.
     */
    private void paintChrome() {
        if (isFinishing() || isDestroyed()) return;
        Window window = getWindow();
        if (window == null) return;
        try {
            // Set solid window background once so splash drawable cannot linger.
            if (!chromePainted) {
                window.setBackgroundDrawable(new ColorDrawable(CHROME_COLOR));
            }

            View decor = window.getDecorView();
            if (decor != null) {
                decor.setBackgroundColor(CHROME_COLOR);
                decor.setFitsSystemWindows(false);
                ViewCompat.setPaddingRelative(decor, 0, 0, 0, 0);
            }

            View content = findViewById(android.R.id.content);
            if (content != null) {
                content.setBackgroundColor(CHROME_COLOR);
                content.setFitsSystemWindows(false);
                ViewCompat.setPaddingRelative(content, 0, 0, 0, 0);
            }

            // Paint only the WebView and its direct parent — never recurse into
            // WebView internals or AdMob AdView children.
            WebView webView = getBridge() != null ? getBridge().getWebView() : null;
            if (webView != null) {
                webView.setBackgroundColor(CHROME_COLOR);
                webView.setFitsSystemWindows(false);
                ViewCompat.setPaddingRelative(webView, 0, 0, 0, 0);
                if (webView.getParent() instanceof View) {
                    View parent = (View) webView.getParent();
                    parent.setBackgroundColor(CHROME_COLOR);
                    parent.setFitsSystemWindows(false);
                    parent.setPadding(0, 0, 0, 0);
                }
                chromePainted = true;
            }
        } catch (Throwable t) {
            Log.w(TAG, "paintChrome warning", t);
        }
    }

    private void bindSystemInsets() {
        if (isFinishing()) return;
        try {
            View host = resolveInsetHost();
            if (host == null) {
                Window window = getWindow();
                if (window != null && window.getDecorView() != null) {
                    window.getDecorView().post(this::bindSystemInsets);
                }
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
        } catch (Throwable t) {
            Log.w(TAG, "bindSystemInsets warning", t);
        }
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
        if (content != null) return content;
        Window window = getWindow();
        return window != null ? window.getDecorView() : null;
    }

    private void publishInsets(WindowInsetsCompat windowInsets) {
        try {
            Insets bars = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars()
                    | WindowInsetsCompat.Type.displayCutout()
            );
            Insets gestures = windowInsets.getInsets(WindowInsetsCompat.Type.systemGestures());
            int left = Math.max(bars.left, gestures.left);
            int top = bars.top;
            int right = Math.max(bars.right, gestures.right);
            int bottom = Math.max(bars.bottom, gestures.bottom);
            // Convert Android px -> CSS px so JS layout / AdMob margin math stay consistent.
            float density = getResources().getDisplayMetrics().density;
            if (density < 0.5f) density = 1f;
            int leftCss = Math.round(left / density);
            int topCss = Math.round(top / density);
            int rightCss = Math.round(right / density);
            int bottomCss = Math.round(bottom / density);
            String key = leftCss + "," + topCss + "," + rightCss + "," + bottomCss;
            if (key.equals(lastInsetKey)) {
                return;
            }
            lastInsetKey = key;
            notifyJs(
                "window.__hillsApplyInsets && window.__hillsApplyInsets("
                    + leftCss + "," + topCss + "," + rightCss + "," + bottomCss + ")"
            );
        } catch (Throwable t) {
            Log.w(TAG, "publishInsets warning", t);
        }
    }

    private void applyImmersiveSystemBars() {
        Window window = getWindow();
        if (window == null || window.getDecorView() == null) return;
        try {
            WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(window, window.getDecorView());
            if (controller == null) return;
            controller.setSystemBarsBehavior(
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            );
            controller.hide(WindowInsetsCompat.Type.systemBars());
        } catch (Throwable t) {
            Log.w(TAG, "applyImmersiveSystemBars warning", t);
        }
    }

    private void releaseMemory(int level) {
        try {
            WebView webView = getBridge() != null ? getBridge().getWebView() : null;
            if (level >= ComponentCallbacks2.TRIM_MEMORY_UI_HIDDEN) {
                notifyJs("window.__hillsTrimMemory && window.__hillsTrimMemory('hidden')");
                if (webView != null) {
                    webView.clearCache(false);
                    webView.clearFormData();
                }
            }
        } catch (Throwable t) {
            Log.w(TAG, "releaseMemory warning", t);
        }
    }

    private void notifyJs(String js) {
        if (getBridge() == null) return;
        final WebView webView = getBridge().getWebView();
        if (webView == null) return;
        webView.post(() -> {
            try {
                if (!isFinishing() && !isDestroyed()) {
                    webView.evaluateJavascript(js, null);
                }
            } catch (Throwable t) {
                Log.w(TAG, "notifyJs warning", t);
            }
        });
    }
}
