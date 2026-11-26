package com.getcapacitor.community.admob.banner;

import android.app.Activity;
import android.content.Context;
import android.util.DisplayMetrics;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.RelativeLayout;
import androidx.annotation.NonNull;
import androidx.coordinatorlayout.widget.CoordinatorLayout;
import androidx.core.util.Supplier;
import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;
import com.getcapacitor.community.admob.helpers.AdViewIdHelper;
import com.getcapacitor.community.admob.helpers.RequestHelper;
import com.getcapacitor.community.admob.models.AdMobPluginError;
import com.getcapacitor.community.admob.models.AdOptions;
import com.getcapacitor.community.admob.models.Executor;
import com.google.android.gms.ads.AdListener;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AdSize;
import com.google.android.gms.ads.AdView;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.common.util.BiConsumer;

public class BannerExecutor extends Executor {

    private final JSObject emptyObject = new JSObject();
    private volatile RelativeLayout mAdViewLayout;
    private volatile AdView mAdView;
    private volatile ViewGroup mViewGroup;

    public BannerExecutor(
        Supplier<Context> contextSupplier,
        Supplier<Activity> activitySupplier,
        BiConsumer<String, JSObject> notifyListenersFunction,
        String pluginLogTag
    ) {
        super(contextSupplier, activitySupplier, notifyListenersFunction, pluginLogTag, "BannerExecutor");
    }

    private Activity getActiveActivity() {
        try {
            Activity activity = activitySupplier != null ? activitySupplier.get() : null;
            if (activity == null || activity.isFinishing() || activity.isDestroyed()) {
                return null;
            }
            return activity;
        } catch (Throwable t) {
            return null;
        }
    }

    private Context getSafeContext() {
        try {
            return contextSupplier != null ? contextSupplier.get() : null;
        } catch (Throwable t) {
            return null;
        }
    }

    public void initialize() {
        try {
            Activity activity = getActiveActivity();
            if (activity == null) return;
            View content = activity.findViewById(android.R.id.content);
            if (content instanceof ViewGroup) {
                View child = ((ViewGroup) content).getChildAt(0);
                if (child instanceof ViewGroup) {
                    mViewGroup = (ViewGroup) child;
                }
            }
        } catch (Throwable ex) {
            Log.w(logTag, "Banner initialize could not resolve view group yet", ex);
        }
    }

    public void showBanner(final PluginCall call) {
        final Activity activity = getActiveActivity();
        final Context context = getSafeContext();
        if (activity == null || context == null) {
            call.resolve();
            return;
        }

        final AdOptions adOptions = AdOptions.getFactory().createBannerOptions(call);
        if (adOptions == null) {
            call.reject("Invalid banner options");
            return;
        }

        float density = context.getResources().getDisplayMetrics().density;
        int defaultWidthPixels = context.getResources().getDisplayMetrics().widthPixels;

        DisplayMetrics metrics = new DisplayMetrics();
        try {
            activity.getWindowManager().getDefaultDisplay().getRealMetrics(metrics);
        } catch (Throwable t) {
            metrics.widthPixels = defaultWidthPixels;
        }
        int realWidthPixels = metrics.widthPixels;

        boolean fullscreen = false;
        if (
            activity.getWindow() != null &&
            (activity.getWindow().getAttributes().flags & WindowManager.LayoutParams.FLAG_FULLSCREEN) != 0
        ) {
            fullscreen = true;
        }

        if (mAdView != null) {
            updateExistingAdView(adOptions);
            call.resolve();
            return;
        }

        try {
            final AdView newAdView = new AdView(context);

            if (!adOptions.adSize.toString().equals("ADAPTIVE_BANNER")) {
                newAdView.setAdSize(adOptions.adSize.getSize());
            } else {
                // ADAPTIVE BANNER
                newAdView.setAdSize(
                    AdSize.getCurrentOrientationAnchoredAdaptiveBannerAdSize(context, (int) (defaultWidthPixels / density))
                );
            }

            // Setup AdView Layout
            final RelativeLayout newLayout = new RelativeLayout(context);
            newLayout.setHorizontalGravity(Gravity.CENTER_HORIZONTAL);
            newLayout.setVerticalGravity(Gravity.BOTTOM);

            final CoordinatorLayout.LayoutParams mAdViewLayoutParams = new CoordinatorLayout.LayoutParams(
                CoordinatorLayout.LayoutParams.WRAP_CONTENT,
                CoordinatorLayout.LayoutParams.WRAP_CONTENT
            );

            switch (adOptions.position) {
                case "TOP_CENTER":
                    mAdViewLayoutParams.gravity = Gravity.TOP;
                    break;
                case "CENTER":
                    mAdViewLayoutParams.gravity = Gravity.CENTER;
                    break;
                default:
                    mAdViewLayoutParams.gravity = Gravity.BOTTOM;
                    break;
            }

            // Do not replace DecorView's inset listener on Android 15+: that
            // overwrote margins (often to 0 under immersive) and fought edge-to-edge.
            // Banner margins come only from adOptions.margin (dp × density) below.
            newLayout.setLayoutParams(mAdViewLayoutParams);

            int densityMargin = (int) (adOptions.margin * density);
            int adWidth = (int) (adOptions.adSize.getSize().getWidth() * density);

            if (adWidth <= 0 || adOptions.adSize.toString().equals("ADAPTIVE_BANNER")) {
                int margin = 0;
                if (fullscreen) {
                    margin = (realWidthPixels - defaultWidthPixels) / 2;
                }
                mAdViewLayoutParams.setMargins(margin, densityMargin, margin, densityMargin);
            } else {
                int sideMargin = ((int) defaultWidthPixels - adWidth) / 2;
                if (fullscreen) {
                    sideMargin = (realWidthPixels - adWidth) / 2;
                }
                mAdViewLayoutParams.setMargins(sideMargin, densityMargin, sideMargin, densityMargin);
            }

            mAdView = newAdView;
            mAdViewLayout = newLayout;
            createNewAdView(adOptions);

            call.resolve();
        } catch (Throwable ex) {
            call.reject(ex.getLocalizedMessage(), ex instanceof Exception ? (Exception) ex : null);
        }
    }

    public void hideBanner(final PluginCall call) {
        if (mAdView == null) {
            call.resolve();
            return;
        }

        final Activity activity = getActiveActivity();
        if (activity == null) {
            call.resolve();
            return;
        }

        try {
            activity.runOnUiThread(() -> {
                try {
                    // Capture locals — another UI task (removeBanner) may null fields
                    // before this runnable runs (classic hide/remove race -> NPE on pause).
                    final RelativeLayout layout = mAdViewLayout;
                    final AdView adView = mAdView;
                    if (layout != null) {
                        layout.setVisibility(View.GONE);
                    }
                    if (adView != null) {
                        adView.pause();
                    }
                    final BannerAdSizeInfo sizeInfo = new BannerAdSizeInfo(0, 0);
                    notifyListeners(BannerAdPluginEvents.SizeChanged.getWebEventName(), sizeInfo);
                    call.resolve();
                } catch (Throwable ex) {
                    Log.w(logTag, "hideBanner UI warning", ex);
                    call.resolve();
                }
            });
        } catch (Throwable ex) {
            Log.w(logTag, "hideBanner post warning", ex);
            call.resolve();
        }
    }

    public void resumeBanner(final PluginCall call) {
        final Activity activity = getActiveActivity();
        if (activity == null) {
            call.resolve();
            return;
        }

        try {
            activity.runOnUiThread(() -> {
                try {
                    final RelativeLayout layout = mAdViewLayout;
                    final AdView adView = mAdView;
                    if (layout != null && adView != null && !activity.isFinishing() && !activity.isDestroyed()) {
                        layout.setVisibility(View.VISIBLE);
                        adView.resume();

                        final BannerAdSizeInfo sizeInfo = new BannerAdSizeInfo(adView);
                        notifyListeners(BannerAdPluginEvents.SizeChanged.getWebEventName(), sizeInfo);

                        Log.d(logTag, "Banner AD Resumed");
                    }
                } catch (Throwable ex) {
                    Log.w(logTag, "resumeBanner UI warning", ex);
                }
            });

            call.resolve();
        } catch (Throwable ex) {
            Log.w(logTag, "resumeBanner post warning", ex);
            call.resolve();
        }
    }

    public void removeBanner(final PluginCall call) {
        final Activity activity = getActiveActivity();
        if (activity == null) {
            mAdView = null;
            mAdViewLayout = null;
            call.resolve();
            return;
        }

        try {
            activity.runOnUiThread(() -> {
                try {
                    final AdView adView = mAdView;
                    final RelativeLayout layout = mAdViewLayout;
                    final ViewGroup viewGroup = mViewGroup;
                    mAdView = null;
                    mAdViewLayout = null;

                    if (adView != null) {
                        if (viewGroup != null && layout != null) {
                            viewGroup.removeView(layout);
                        }
                        if (layout != null) {
                            layout.removeView(adView);
                        }
                        adView.destroy();
                        Log.d(logTag, "Banner AD Removed");
                        final BannerAdSizeInfo sizeInfo = new BannerAdSizeInfo(0, 0);
                        notifyListeners(BannerAdPluginEvents.SizeChanged.getWebEventName(), sizeInfo);
                    }
                    call.resolve();
                } catch (Throwable ex) {
                    Log.w(logTag, "removeBanner UI warning", ex);
                    call.resolve();
                }
            });
        } catch (Throwable ex) {
            Log.w(logTag, "removeBanner post warning", ex);
            call.resolve();
        }
    }

    private void updateExistingAdView(AdOptions adOptions) {
        if (adOptions == null) return;
        final Activity activity = getActiveActivity();
        final AdView adView = mAdView;
        if (activity == null || adView == null) return;

        try {
            activity.runOnUiThread(() -> {
                try {
                    if (
                        adView != mAdView ||
                        activity.isFinishing() ||
                        activity.isDestroyed() ||
                        adView.getParent() == null
                    ) {
                        return;
                    }
                    final AdRequest adRequest = RequestHelper.createRequest(adOptions);
                    if (adRequest != null) {
                        adView.loadAd(adRequest);
                    }
                } catch (Throwable ex) {
                    Log.w(logTag, "updateExistingAdView UI warning", ex);
                }
            });
        } catch (Throwable ex) {
            Log.w(logTag, "updateExistingAdView post warning", ex);
        }
    }

    /**
     * Follow iOS method Name:
     * https://developers.google.com/admob/ios/banner?hl=ja
     */
    private void createNewAdView(AdOptions adOptions) {
        if (adOptions == null) return;
        final Activity activity = getActiveActivity();
        final AdView adView = mAdView;
        final RelativeLayout layout = mAdViewLayout;
        if (activity == null || adView == null || layout == null) return;

        try {
            activity.runOnUiThread(() -> {
                try {
                    if (
                        adView != mAdView ||
                        layout != mAdViewLayout ||
                        activity.isFinishing() ||
                        activity.isDestroyed()
                    ) {
                        return;
                    }
                    if (mViewGroup == null) {
                        initialize();
                    }
                    final ViewGroup viewGroup = mViewGroup;
                    final Context context = getSafeContext();
                    if (viewGroup == null || context == null) {
                        Log.e(logTag, "Banner parent ViewGroup unavailable; skipping show");
                        return;
                    }
                    final AdRequest adRequest = RequestHelper.createRequest(adOptions);
                    AdViewIdHelper.assignIdToAdView(adView, adOptions, adRequest, logTag, context);
                    if (adView.getParent() == null) {
                        layout.addView(adView);
                    }
                    adView.setAdListener(
                        new AdListener() {
                            @Override
                            public void onAdLoaded() {
                                try {
                                    final AdView current = mAdView;
                                    if (current == null || current != adView) return;
                                    final BannerAdSizeInfo sizeInfo = new BannerAdSizeInfo(current);
                                    notifyListeners(BannerAdPluginEvents.SizeChanged.getWebEventName(), sizeInfo);
                                    notifyListeners(BannerAdPluginEvents.Loaded.getWebEventName(), emptyObject);
                                } catch (Throwable ex) {
                                    Log.w(logTag, "onAdLoaded warning", ex);
                                }
                                super.onAdLoaded();
                            }

                            @Override
                            public void onAdFailedToLoad(@NonNull LoadAdError adError) {
                                try {
                                    final AdView current = mAdView;
                                    final RelativeLayout currentLayout = mAdViewLayout;
                                    final ViewGroup currentGroup = mViewGroup;
                                    if (current != null && current == adView) {
                                        mAdView = null;
                                        mAdViewLayout = null;
                                        if (currentGroup != null && currentLayout != null) {
                                            currentGroup.removeView(currentLayout);
                                        }
                                        if (currentLayout != null) {
                                            currentLayout.removeView(current);
                                        }
                                        current.destroy();
                                    }

                                    final BannerAdSizeInfo sizeInfo = new BannerAdSizeInfo(0, 0);
                                    notifyListeners(BannerAdPluginEvents.SizeChanged.getWebEventName(), sizeInfo);

                                    final AdMobPluginError adMobPluginError = new AdMobPluginError(adError);
                                    notifyListeners(BannerAdPluginEvents.FailedToLoad.getWebEventName(), adMobPluginError);
                                } catch (Throwable ex) {
                                    Log.w(logTag, "onAdFailedToLoad warning", ex);
                                }
                                super.onAdFailedToLoad(adError);
                            }

                            @Override
                            public void onAdOpened() {
                                try {
                                    notifyListeners(BannerAdPluginEvents.Opened.getWebEventName(), emptyObject);
                                } catch (Throwable ignored) {}
                                super.onAdOpened();
                            }

                            @Override
                            public void onAdClosed() {
                                try {
                                    notifyListeners(BannerAdPluginEvents.Closed.getWebEventName(), emptyObject);
                                } catch (Throwable ignored) {}
                                super.onAdClosed();
                            }

                            @Override
                            public void onAdImpression() {
                                try {
                                    notifyListeners(BannerAdPluginEvents.AdImpression.getWebEventName(), emptyObject);
                                } catch (Throwable ignored) {}
                                super.onAdImpression();
                            }
                        }
                    );
                    if (layout.getParent() == null) {
                        viewGroup.addView(layout);
                    }
                    adView.loadAd(adRequest);
                } catch (Throwable ex) {
                    Log.w(logTag, "createNewAdView UI warning", ex);
                }
            });
        } catch (Throwable ex) {
            Log.w(logTag, "createNewAdView post warning", ex);
        }
    }
}
