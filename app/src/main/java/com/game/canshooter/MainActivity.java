package com.game.canshooter;

import android.app.Activity;
import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.LinkedHashMap;
import java.util.Map;

import com.unity3d.ads.IUnityAdsInitializationListener;
import com.unity3d.ads.IUnityAdsLoadListener;
import com.unity3d.ads.IUnityAdsShowListener;
import com.unity3d.ads.UnityAds;
import com.unity3d.ads.UnityAdsShowOptions;
import com.unity3d.services.banners.BannerErrorInfo;
import com.unity3d.services.banners.BannerView;
import com.unity3d.services.banners.UnityBannerSize;

public class MainActivity extends Activity {

    private static final String TAG = "CanShooterAds";

    // Unity Ads (Unity Dashboard > Monetization)
    private static final String UNITY_GAME_ID = "800527110";
    private static final String UNITY_INTERSTITIAL = "BP_Interstitial_Android";
    private static final String UNITY_REWARDED = "BP_Rewarded_Android";
    private static final String UNITY_BANNER = "BP_Banner_Android";
    private static final boolean UNITY_TEST = false;

    // Status line at the bottom of the screen. Set to true only when testing.
    private static final boolean SHOW_DEBUG = false;

    private static final long RETURN_AD_COOLDOWN_MS = 3 * 60 * 1000L;

    private WebView web;
    private FrameLayout bannerBox;
    private TextView dbg;
    private final Map<String, String> dbgMap = new LinkedHashMap<>();
    private final Handler handler = new Handler(Looper.getMainLooper());

    private volatile boolean unityInit;
    private volatile boolean intReady, rewReady;
    private int failInt, failRew, failBanner;
    private BannerView banner;
    private long lastFullScreenAt;
    private boolean showingAd, wasAway;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setBackgroundColor(0xFF070A1C);

        web = new WebView(this);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        web.addJavascriptInterface(new Bridge(), "AndroidAds");
        layout.addView(web, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1));

        bannerBox = new FrameLayout(this);
        layout.addView(bannerBox, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));

        if (SHOW_DEBUG) {
            dbg = new TextView(this);
            dbg.setTextSize(10);
            dbg.setTextColor(0xFFFFFFFF);
            dbg.setBackgroundColor(0xAA000000);
            dbg.setMaxLines(4);
            layout.addView(dbg, new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        }

        setContentView(layout);
        web.loadUrl("file:///android_asset/index.html");

        UnityAds.initialize(getApplicationContext(), UNITY_GAME_ID, UNITY_TEST,
                new IUnityAdsInitializationListener() {
                    @Override public void onInitializationComplete() {
                        runOnUiThread(() -> {
                            unityInit = true;
                            st("UNITY", "init ok");
                            addBanner();
                            loadInterstitial();
                            loadRewarded();
                        });
                    }
                    @Override public void onInitializationFailed(
                            UnityAds.UnityAdsInitializationError error, String message) {
                        st("UNITY", "init FAILED " + error + " " + message);
                        // try again in a minute
                        handler.postDelayed(() -> retryInit(), 60000L);
                    }
                });
    }

    private void retryInit() {
        if (unityInit) return;
        UnityAds.initialize(getApplicationContext(), UNITY_GAME_ID, UNITY_TEST,
                new IUnityAdsInitializationListener() {
                    @Override public void onInitializationComplete() {
                        runOnUiThread(() -> {
                            unityInit = true;
                            st("UNITY", "init ok (retry)");
                            addBanner();
                            loadInterstitial();
                            loadRewarded();
                        });
                    }
                    @Override public void onInitializationFailed(
                            UnityAds.UnityAdsInitializationError error, String message) {
                        st("UNITY", "init FAILED " + error + " " + message);
                        handler.postDelayed(() -> retryInit(), 120000L);
                    }
                });
    }

    // ---------- helpers ----------

    private void st(final String key, final String val) {
        Log.d(TAG, key + ": " + val);
        if (!SHOW_DEBUG) return;
        runOnUiThread(() -> {
            dbgMap.put(key, val);
            StringBuilder b = new StringBuilder();
            for (Map.Entry<String, String> e : dbgMap.entrySet()) {
                if (b.length() > 0) b.append("  |  ");
                b.append(e.getKey()).append(": ").append(e.getValue());
            }
            if (dbg != null) dbg.setText(b.toString());
        });
    }

    // Ads can fail to load now and then; try again with a growing delay
    private long retryDelay(int fails) {
        return Math.min(30000L * Math.max(1, fails), 5 * 60 * 1000L);
    }

    private boolean online() {
        ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        Network n = cm.getActiveNetwork();
        if (n == null) return false;
        NetworkCapabilities c = cm.getNetworkCapabilities(n);
        return c != null && c.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
    }

    private void js(String code) {
        web.post(() -> web.evaluateJavascript(code, null));
    }

    // ---------- banner ----------

    private void addBanner() {
        if (banner != null) return;
        banner = new BannerView(this, UNITY_BANNER, new UnityBannerSize(320, 50));
        banner.setListener(new BannerView.IListener() {
            public void onBannerLoaded(BannerView b) { failBanner = 0; st("BANNER", "ok"); }
            public void onBannerShown(BannerView b) { st("BANNER", "shown"); }
            public void onBannerClick(BannerView b) { }
            public void onBannerFailedToLoad(BannerView b, BannerErrorInfo e) {
                failBanner++;
                st("BANNER", "fail#" + failBanner + " " + (e == null ? "" : e.errorMessage));
                handler.postDelayed(() -> { if (banner != null) banner.load(); }, retryDelay(failBanner));
            }
            public void onBannerLeftApplication(BannerView b) { }
        });
        bannerBox.addView(banner, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER_HORIZONTAL));
        banner.load();
    }

    // ---------- loading ----------

    private void loadInterstitial() {
        if (!unityInit) return;
        intReady = false;
        UnityAds.load(UNITY_INTERSTITIAL, new IUnityAdsLoadListener() {
            @Override public void onUnityAdsAdLoaded(String id) { intReady = true; failInt = 0; st("INT", "ok"); }
            @Override public void onUnityAdsFailedToLoad(String id, UnityAds.UnityAdsLoadError e, String m) {
                intReady = false; failInt++;
                st("INT", "fail#" + failInt + " " + e + " " + m);
                handler.postDelayed(() -> loadInterstitial(), retryDelay(failInt));
            }
        });
    }

    private void loadRewarded() {
        if (!unityInit) return;
        rewReady = false;
        UnityAds.load(UNITY_REWARDED, new IUnityAdsLoadListener() {
            @Override public void onUnityAdsAdLoaded(String id) { rewReady = true; failRew = 0; st("REW", "ok"); }
            @Override public void onUnityAdsFailedToLoad(String id, UnityAds.UnityAdsLoadError e, String m) {
                rewReady = false; failRew++;
                st("REW", "fail#" + failRew + " " + e + " " + m);
                handler.postDelayed(() -> loadRewarded(), retryDelay(failRew));
            }
        });
    }

    // ---------- showing ----------

    private void interstitialDone(Runnable done) {
        showingAd = false;
        lastFullScreenAt = SystemClock.elapsedRealtime();
        loadInterstitial();
        if (done != null) done.run();
    }

    // Returns false when no ad is ready
    private boolean showInterstitialAd(final Runnable done) {
        if (!intReady) {
            if (unityInit) loadInterstitial();
            return false;
        }
        intReady = false;
        showingAd = true;
        final boolean[] fin = {false};
        UnityAds.show(this, UNITY_INTERSTITIAL, new UnityAdsShowOptions(), new IUnityAdsShowListener() {
            @Override public void onUnityAdsShowFailure(String id, UnityAds.UnityAdsShowError e, String m) {
                st("INT", "show fail " + e + " " + m);
                if (!fin[0]) { fin[0] = true; runOnUiThread(() -> interstitialDone(done)); }
            }
            @Override public void onUnityAdsShowStart(String id) { st("INT", "shown"); }
            @Override public void onUnityAdsShowClick(String id) { }
            @Override public void onUnityAdsShowComplete(String id, UnityAds.UnityAdsShowCompletionState s) {
                if (!fin[0]) { fin[0] = true; runOnUiThread(() -> interstitialDone(done)); }
            }
        });
        return true;
    }

    private boolean showRewardedAd(final String safe) {
        if (!rewReady) {
            if (unityInit) loadRewarded();
            return false;
        }
        rewReady = false;
        showingAd = true;
        final boolean[] fin = {false};
        UnityAds.show(this, UNITY_REWARDED, new UnityAdsShowOptions(), new IUnityAdsShowListener() {
            @Override public void onUnityAdsShowFailure(String id, UnityAds.UnityAdsShowError e, String m) {
                st("REW", "show fail " + e + " " + m);
                if (fin[0]) return;
                fin[0] = true;
                runOnUiThread(() -> {
                    showingAd = false;
                    js("window.onRewardFail && window.onRewardFail()");
                    loadRewarded();
                });
            }
            @Override public void onUnityAdsShowStart(String id) { st("REW", "shown"); }
            @Override public void onUnityAdsShowClick(String id) { }
            @Override public void onUnityAdsShowComplete(String id, UnityAds.UnityAdsShowCompletionState s) {
                if (fin[0]) return;
                fin[0] = true;
                final boolean earned = s == UnityAds.UnityAdsShowCompletionState.COMPLETED;
                runOnUiThread(() -> {
                    showingAd = false;
                    lastFullScreenAt = SystemClock.elapsedRealtime();
                    if (earned) js("window.onReward && window.onReward('" + safe + "')");
                    else js("window.onRewardFail && window.onRewardFail()");
                    loadRewarded();
                });
            }
        });
        return true;
    }

    // Return ad: only when the player comes back, never on top of another ad,
    // and not more than once every few minutes
    private void showReturnAd() {
        boolean cooled = lastFullScreenAt == 0
                || SystemClock.elapsedRealtime() - lastFullScreenAt > RETURN_AD_COOLDOWN_MS;
        if (showingAd || !cooled) return;
        showInterstitialAd(null);
    }

    // ---------- JavaScript bridge ----------

    private class Bridge {
        @JavascriptInterface
        public boolean isOnline() {
            return online();
        }

        @JavascriptInterface
        public boolean privacyRequired() {
            return false;
        }

        @JavascriptInterface
        public void showPrivacy() { }

        @JavascriptInterface
        public void setBannerVisible(final boolean visible) {
            runOnUiThread(() -> bannerBox.setVisibility(visible ? View.VISIBLE : View.GONE));
        }

        @JavascriptInterface
        public void showInterstitial() {
            runOnUiThread(() -> {
                boolean started = showInterstitialAd(
                        () -> js("window.continueAfterInterstitial && window.continueAfterInterstitial()"));
                if (!started) {
                    js("window.continueAfterInterstitial && window.continueAfterInterstitial()");
                }
            });
        }

        @JavascriptInterface
        public void showRewarded(final String tag) {
            // only the tags the game really uses are passed back to JavaScript
            final String safe = "daily".equals(tag) ? "daily" : "bullet";
            runOnUiThread(() -> {
                if (!showRewardedAd(safe)) {
                    js("window.onRewardFail && window.onRewardFail()");
                }
            });
        }
    }

    // ---------- activity lifecycle ----------

    @Override
    protected void onStart() {
        super.onStart();
        if (wasAway) {
            wasAway = false;
            showReturnAd();
        }
    }

    @Override
    protected void onStop() {
        super.onStop();
        if (!showingAd) wasAway = true;
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("window.onBack ? window.onBack() : false", handled -> {
            if (!"true".equals(handled)) finish();
        });
    }

    @Override
    public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) {
            getWindow().getDecorView().setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                            | View.SYSTEM_UI_FLAG_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION);
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        web.evaluateJavascript("window.appPause && window.appPause()", null);
        web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        web.evaluateJavascript("window.appResume && window.appResume()", null);
    }

    @Override
    protected void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        if (banner != null) banner.destroy();
        web.destroy();
        super.onDestroy();
    }
}
