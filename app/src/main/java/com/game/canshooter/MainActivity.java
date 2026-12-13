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

import com.startapp.sdk.ads.banner.Banner;
import com.startapp.sdk.ads.banner.BannerListener;
import com.startapp.sdk.adsbase.Ad;
import com.startapp.sdk.adsbase.StartAppAd;
import com.startapp.sdk.adsbase.StartAppSDK;
import com.startapp.sdk.adsbase.VideoListener;
import com.startapp.sdk.adsbase.adlisteners.AdDisplayListener;
import com.startapp.sdk.adsbase.adlisteners.AdEventListener;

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

    // ---------- Unity Ads (main network) ----------
    // Paste the Game ID (Android) from the Unity dashboard. While it still says PASTE...
    // Unity is skipped and Start.io is used alone.
    private static final String UNITY_GAME_ID = "800527110";
    private static final String UNITY_INTERSTITIAL = "BP_Interstitial_Android";
    private static final String UNITY_REWARDED = "BP_Rewarded_Android";
    private static final String UNITY_BANNER = "BP_Banner_Android";
    private static final boolean UNITY_TEST = false;

    // ---------- Start.io (backup network) ----------
    private static final String START_IO_APP_ID = "211611742";
    private static final boolean START_TEST = false;

    // Small status line at the bottom of the screen. Set to false when ads work.
    private static final boolean SHOW_DEBUG = true;

    private static final long RETURN_AD_COOLDOWN_MS = 3 * 60 * 1000L;

    private WebView web;
    private FrameLayout bannerBox;
    private TextView dbg;
    private final Map<String, String> dbgMap = new LinkedHashMap<>();
    private final Handler handler = new Handler(Looper.getMainLooper());

    private boolean unityOn;
    private volatile boolean unityInit;
    private volatile boolean uIntReady, uRewReady, sIntReady, sRewReady;
    private StartAppAd sInt, sRew;
    private int fuInt, fuRew, fsInt, fsRew;
    private BannerView unityBanner;
    private Banner startBanner;
    private boolean startBannerAdded;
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

        unityOn = UNITY_GAME_ID.matches("\\d+");
        st("MODE", unityOn ? "Unity + Start.io backup" : "Start.io only (no Unity ID yet)");

        // Start.io (backup)
        StartAppSDK.setTestAdsEnabled(START_TEST);
        StartAppSDK.initParams(this, START_IO_APP_ID).setReturnAdsEnabled(false).init();
        loadStartInt();
        loadStartRew();

        // Unity (main)
        if (unityOn) {
            UnityAds.initialize(getApplicationContext(), UNITY_GAME_ID, UNITY_TEST,
                    new IUnityAdsInitializationListener() {
                        @Override public void onInitializationComplete() {
                            Log.i(TAG, "Unity initialized");
                            runOnUiThread(() -> {
                                unityInit = true;
                                st("UNITY", "init ok");
                                addUnityBanner();
                                loadUnityInt();
                                loadUnityRew();
                            });
                        }
                        @Override public void onInitializationFailed(
                                UnityAds.UnityAdsInitializationError error, String message) {
                            Log.e(TAG, "Unity init failed: " + error + " " + message);
                            st("UNITY", "init FAILED " + error + " " + message);
                            runOnUiThread(() -> addStartBanner());
                        }
                    });
        } else {
            addStartBanner();
        }
    }

    // ---------- small helpers ----------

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

    private static String err(Ad ad) {
        return ad == null ? "null ad" : String.valueOf(ad.getErrorMessage());
    }

    // Live ads often fail the first few times on a new app; keep trying with a growing delay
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

    // ---------- banners ----------

    private void addUnityBanner() {
        if (unityBanner != null) return;
        unityBanner = new BannerView(this, UNITY_BANNER, new UnityBannerSize(320, 50));
        unityBanner.setListener(new BannerView.IListener() {
            public void onBannerLoaded(BannerView b) { st("BANNER", "unity ok"); }
            public void onBannerShown(BannerView b) { st("BANNER", "unity shown"); }
            public void onBannerClick(BannerView b) { }
            public void onBannerFailedToLoad(BannerView b, BannerErrorInfo e) {
                st("BANNER", "unity FAILED " + (e == null ? "" : e.errorMessage) + " -> start.io");
                runOnUiThread(() -> addStartBanner());
            }
            public void onBannerLeftApplication(BannerView b) { }
        });
        bannerBox.addView(unityBanner, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER_HORIZONTAL));
        unityBanner.load();
    }

    private void addStartBanner() {
        if (startBannerAdded) return;
        startBannerAdded = true;
        startBanner = new Banner(this);
        startBanner.setBannerListener(new BannerListener() {
            @Override public void onReceiveAd(View v) { st("BANNER", "start.io ok"); }
            @Override public void onFailedToReceiveAd(View v) { st("BANNER", "start.io FAILED"); }
            @Override public void onImpression(View v) { st("BANNER", "start.io shown"); }
            @Override public void onClick(View v) { }
        });
        bannerBox.addView(startBanner, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER_HORIZONTAL));
    }

    // ---------- loading ----------

    private void loadUnityInt() {
        if (!unityInit) return;
        uIntReady = false;
        UnityAds.load(UNITY_INTERSTITIAL, new IUnityAdsLoadListener() {
            @Override public void onUnityAdsAdLoaded(String id) { uIntReady = true; fuInt = 0; st("U-INT", "ok"); }
            @Override public void onUnityAdsFailedToLoad(String id, UnityAds.UnityAdsLoadError e, String m) {
                uIntReady = false; fuInt++;
                st("U-INT", "fail#" + fuInt + " " + e + " " + m);
                handler.postDelayed(() -> loadUnityInt(), retryDelay(fuInt));
            }
        });
    }

    private void loadUnityRew() {
        if (!unityInit) return;
        uRewReady = false;
        UnityAds.load(UNITY_REWARDED, new IUnityAdsLoadListener() {
            @Override public void onUnityAdsAdLoaded(String id) { uRewReady = true; fuRew = 0; st("U-REW", "ok"); }
            @Override public void onUnityAdsFailedToLoad(String id, UnityAds.UnityAdsLoadError e, String m) {
                uRewReady = false; fuRew++;
                st("U-REW", "fail#" + fuRew + " " + e + " " + m);
                handler.postDelayed(() -> loadUnityRew(), retryDelay(fuRew));
            }
        });
    }

    private void loadStartInt() {
        sIntReady = false;
        sInt = new StartAppAd(this);
        sInt.loadAd(StartAppAd.AdMode.AUTOMATIC, new AdEventListener() {
            @Override public void onReceiveAd(Ad ad) { sIntReady = true; fsInt = 0; st("S-INT", "ok"); }
            @Override public void onFailedToReceiveAd(Ad ad) {
                sIntReady = false; fsInt++;
                st("S-INT", "fail#" + fsInt + " " + err(ad));
                handler.postDelayed(() -> loadStartInt(), retryDelay(fsInt));
            }
        });
    }

    private void loadStartRew() {
        sRewReady = false;
        sRew = new StartAppAd(this);
        sRew.loadAd(StartAppAd.AdMode.REWARDED_VIDEO, new AdEventListener() {
            @Override public void onReceiveAd(Ad ad) { sRewReady = true; fsRew = 0; st("S-REW", "ok"); }
            @Override public void onFailedToReceiveAd(Ad ad) {
                sRewReady = false; fsRew++;
                st("S-REW", "fail#" + fsRew + " " + err(ad));
                handler.postDelayed(() -> loadStartRew(), retryDelay(fsRew));
            }
        });
    }

    // ---------- showing ----------

    private void fullScreenDone(boolean unity, Runnable done) {
        showingAd = false;
        lastFullScreenAt = SystemClock.elapsedRealtime();
        if (unity) loadUnityInt(); else loadStartInt();
        if (done != null) done.run();
    }

    // Unity first, Start.io second. Returns false when no ad is ready.
    private boolean showInterstitialAny(final Runnable done) {
        if (uIntReady) {
            uIntReady = false;
            showingAd = true;
            final boolean[] fin = {false};
            UnityAds.show(this, UNITY_INTERSTITIAL, new UnityAdsShowOptions(), new IUnityAdsShowListener() {
                @Override public void onUnityAdsShowFailure(String id, UnityAds.UnityAdsShowError e, String m) {
                    st("U-INT", "show fail " + e + " " + m);
                    if (!fin[0]) { fin[0] = true; runOnUiThread(() -> fullScreenDone(true, done)); }
                }
                @Override public void onUnityAdsShowStart(String id) { st("U-INT", "shown"); }
                @Override public void onUnityAdsShowClick(String id) { }
                @Override public void onUnityAdsShowComplete(String id, UnityAds.UnityAdsShowCompletionState s) {
                    if (!fin[0]) { fin[0] = true; runOnUiThread(() -> fullScreenDone(true, done)); }
                }
            });
            return true;
        }
        if (sIntReady) {
            sIntReady = false;
            showingAd = true;
            final boolean[] fin = {false};
            boolean started = sInt.showAd(new AdDisplayListener() {
                @Override public void adHidden(Ad a) { end(); }
                @Override public void adNotDisplayed(Ad a) { st("S-INT", "not displayed " + err(a)); end(); }
                @Override public void adDisplayed(Ad a) { st("S-INT", "shown"); }
                @Override public void adClicked(Ad a) { }
                private void end() {
                    if (fin[0]) return;
                    fin[0] = true;
                    fullScreenDone(false, done);
                }
            });
            if (!started) { fin[0] = true; showingAd = false; loadStartInt(); return false; }
            return true;
        }
        if (unityInit && fuInt > 0) loadUnityInt();
        return false;
    }

    private boolean showRewardedAny(final String safe) {
        if (uRewReady) {
            uRewReady = false;
            showingAd = true;
            final boolean[] fin = {false};
            UnityAds.show(this, UNITY_REWARDED, new UnityAdsShowOptions(), new IUnityAdsShowListener() {
                @Override public void onUnityAdsShowFailure(String id, UnityAds.UnityAdsShowError e, String m) {
                    st("U-REW", "show fail " + e + " " + m);
                    if (fin[0]) return;
                    fin[0] = true;
                    runOnUiThread(() -> {
                        showingAd = false;
                        js("window.onRewardFail && window.onRewardFail()");
                        loadUnityRew();
                    });
                }
                @Override public void onUnityAdsShowStart(String id) { st("U-REW", "shown"); }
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
                        loadUnityRew();
                    });
                }
            });
            return true;
        }
        if (sRewReady) {
            sRewReady = false;
            showingAd = true;
            final boolean[] earned = {false};
            final boolean[] fin = {false};
            sRew.setVideoListener(new VideoListener() {
                @Override public void onVideoCompleted() { earned[0] = true; }
            });
            boolean started = sRew.showAd(new AdDisplayListener() {
                @Override public void adHidden(Ad a) {
                    if (fin[0]) return;
                    fin[0] = true;
                    showingAd = false;
                    lastFullScreenAt = SystemClock.elapsedRealtime();
                    if (earned[0]) js("window.onReward && window.onReward('" + safe + "')");
                    else js("window.onRewardFail && window.onRewardFail()");
                    loadStartRew();
                }
                @Override public void adNotDisplayed(Ad a) {
                    if (fin[0]) return;
                    fin[0] = true;
                    st("S-REW", "not displayed " + err(a));
                    showingAd = false;
                    js("window.onRewardFail && window.onRewardFail()");
                    loadStartRew();
                }
                @Override public void adDisplayed(Ad a) { st("S-REW", "shown"); }
                @Override public void adClicked(Ad a) { }
            });
            if (!started) { fin[0] = true; showingAd = false; loadStartRew(); return false; }
            return true;
        }
        if (unityInit && fuRew > 0) loadUnityRew();
        return false;
    }

    // Return ad: only when the player comes back, never on top of another ad,
    // and not more than once every few minutes
    private void showReturnAd() {
        boolean cooled = lastFullScreenAt == 0
                || SystemClock.elapsedRealtime() - lastFullScreenAt > RETURN_AD_COOLDOWN_MS;
        if (showingAd || !cooled) return;
        showInterstitialAny(null);
    }

    // ---------- JavaScript bridge ----------

    private class Bridge {
        @JavascriptInterface
        public boolean isOnline() {
            return online();
        }

        // Start.io shows its own consent dialog where the law needs one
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
                boolean started = showInterstitialAny(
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
                if (!showRewardedAny(safe)) {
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
        if (unityBanner != null) unityBanner.destroy();
        web.destroy();
        super.onDestroy();
    }
}
