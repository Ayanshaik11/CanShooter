package com.game.canshooter;

import android.app.Activity;
import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import java.util.LinkedHashMap;
import java.util.Map;
import android.os.SystemClock;
import android.util.Log;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.startapp.sdk.ads.banner.Banner;
import com.startapp.sdk.ads.banner.BannerListener;
import com.startapp.sdk.adsbase.Ad;
import com.startapp.sdk.adsbase.StartAppAd;
import com.startapp.sdk.adsbase.StartAppSDK;
import com.startapp.sdk.adsbase.VideoListener;
import com.startapp.sdk.adsbase.adlisteners.AdDisplayListener;
import com.startapp.sdk.adsbase.adlisteners.AdEventListener;

public class MainActivity extends Activity {

    // Start.io App ID (portal.start.io). Set TEST_ADS to true only while testing.
    private static final String START_IO_APP_ID = "211611742";
    private static final boolean TEST_ADS = false;
    // Small status line at the bottom of the screen. Set to false once ads work.
    private static final boolean SHOW_DEBUG = true;
    private static final long APP_OPEN_COOLDOWN_MS = 3 * 60 * 1000L;

    private static final String TAG = "CanShooterAds";

    private WebView web;
    private TextView dbg;
    private final Map<String, String> dbgMap = new LinkedHashMap<>();
    private Banner banner;
    private StartAppAd interstitial, rewarded, appOpen;
    private boolean interstitialReady, rewardedReady, appOpenReady;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private int failInterstitial, failRewarded, failAppOpen;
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

        StartAppSDK.initParams(this, START_IO_APP_ID).setReturnAdsEnabled(false).init();
        StartAppSDK.setTestAdsEnabled(TEST_ADS);
        Log.d(TAG, "Start.io init: appId=" + START_IO_APP_ID + " testAds=" + TEST_ADS);

        banner = new Banner(this);
        banner.setBannerListener(new BannerListener() {
            @Override public void onReceiveAd(View v) { Log.d(TAG, "BANNER received"); st("BANNER", "ok"); }
            @Override public void onFailedToReceiveAd(View v) { Log.e(TAG, "BANNER failed to load"); st("BANNER", "FAILED"); }
            @Override public void onImpression(View v) { Log.d(TAG, "BANNER impression"); st("BANNER", "shown"); }
            @Override public void onClick(View v) { Log.d(TAG, "BANNER clicked"); }
        });
        layout.addView(banner, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));

        if (SHOW_DEBUG) {
            dbg = new TextView(this);
            dbg.setTextSize(10);
            dbg.setTextColor(0xFFFFFFFF);
            dbg.setBackgroundColor(0xAA000000);
            dbg.setSingleLine(false);
            dbg.setMaxLines(3);
            layout.addView(dbg, new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
            st("INIT", "testAds=" + TEST_ADS + " id=" + START_IO_APP_ID);
        }

        setContentView(layout);
        web.loadUrl("file:///android_asset/index.html");
        loadInterstitial();
        loadRewarded();
        loadAppOpen();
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
        public void setBannerVisible(boolean visible) {
            runOnUiThread(() -> banner.setVisibility(visible ? View.VISIBLE : View.GONE));
        }

        @JavascriptInterface
        public void showInterstitial() {
            runOnUiThread(() -> {
                if (!interstitialReady) {
                    Log.d(TAG, "INTERSTITIAL show skipped: not ready");
                    js("window.continueAfterInterstitial && window.continueAfterInterstitial()");
                    loadInterstitial();
                    return;
                }
                StartAppAd ad = interstitial;
                interstitialReady = false;
                showingAd = true;
                boolean started = ad.showAd(new AdDisplayListener() {
                    private boolean finished;
                    @Override public void adHidden(Ad a) { Log.d(TAG, "INTERSTITIAL hidden"); done(); }
                    @Override public void adNotDisplayed(Ad a) { Log.e(TAG, "INTERSTITIAL not displayed: " + err(a)); done(); }
                    @Override public void adDisplayed(Ad a) { Log.d(TAG, "INTERSTITIAL displayed"); }
                    @Override public void adClicked(Ad a) { Log.d(TAG, "INTERSTITIAL clicked"); }
                    private void done() {
                        if (finished) return;
                        finished = true;
                        showingAd = false;
                        lastFullScreenAt = SystemClock.elapsedRealtime();
                        js("window.continueAfterInterstitial && window.continueAfterInterstitial()");
                        loadInterstitial();
                    }
                });
                if (!started) {
                    showingAd = false;
                    js("window.continueAfterInterstitial && window.continueAfterInterstitial()");
                    loadInterstitial();
                }
            });
        }

        @JavascriptInterface
        public void showRewarded(final String tag) {
            // only the tags the game really uses are passed back to JavaScript
            final String safe = "daily".equals(tag) ? "daily" : "bullet";
            runOnUiThread(() -> {
                if (!rewardedReady) {
                    Log.d(TAG, "REWARDED show skipped: not ready");
                    js("window.onRewardFail && window.onRewardFail()");
                    loadRewarded();
                    return;
                }
                StartAppAd ad = rewarded;
                rewardedReady = false;
                final boolean[] earned = {false};
                ad.setVideoListener(new VideoListener() {
                    @Override public void onVideoCompleted() { earned[0] = true; Log.d(TAG, "REWARDED video completed"); }
                });
                showingAd = true;
                boolean started = ad.showAd(new AdDisplayListener() {
                    private boolean finished;
                    @Override public void adHidden(Ad a) {
                        if (finished) return;
                        finished = true;
                        Log.d(TAG, "REWARDED hidden, earned=" + earned[0]);
                        showingAd = false;
                        lastFullScreenAt = SystemClock.elapsedRealtime();
                        if (earned[0]) js("window.onReward && window.onReward('" + safe + "')");
                        else js("window.onRewardFail && window.onRewardFail()");
                        loadRewarded();
                    }
                    @Override public void adNotDisplayed(Ad a) {
                        if (finished) return;
                        finished = true;
                        Log.e(TAG, "REWARDED not displayed: " + err(a));
                        showingAd = false;
                        js("window.onRewardFail && window.onRewardFail()");
                        loadRewarded();
                    }
                    @Override public void adDisplayed(Ad a) { }
                    @Override public void adClicked(Ad a) { }
                });
                if (!started) {
                    showingAd = false;
                    js("window.onRewardFail && window.onRewardFail()");
                    loadRewarded();
                }
            });
        }
    }

    private void st(final String key, final String val) {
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

    private void loadInterstitial() {
        interstitialReady = false;
        Log.d(TAG, "INTERSTITIAL load requested"); st("INT", "loading");
        interstitial = new StartAppAd(this);
        interstitial.loadAd(StartAppAd.AdMode.AUTOMATIC, new AdEventListener() {
            @Override public void onReceiveAd(Ad ad) { interstitialReady = true; failInterstitial = 0; Log.d(TAG, "INTERSTITIAL received"); st("INT", "ok"); }
            @Override public void onFailedToReceiveAd(Ad ad) {
                interstitialReady = false;
                failInterstitial++;
                Log.e(TAG, "INTERSTITIAL failed (#" + failInterstitial + "): " + err(ad));
                st("INT", "fail#" + failInterstitial + " " + err(ad));
                handler.postDelayed(() -> loadInterstitial(), retryDelay(failInterstitial));
            }
        });
    }

    private void loadRewarded() {
        rewardedReady = false;
        Log.d(TAG, "REWARDED load requested"); st("REW", "loading");
        rewarded = new StartAppAd(this);
        rewarded.loadAd(StartAppAd.AdMode.REWARDED_VIDEO, new AdEventListener() {
            @Override public void onReceiveAd(Ad ad) { rewardedReady = true; failRewarded = 0; Log.d(TAG, "REWARDED received"); st("REW", "ok"); }
            @Override public void onFailedToReceiveAd(Ad ad) {
                rewardedReady = false;
                failRewarded++;
                Log.e(TAG, "REWARDED failed (#" + failRewarded + "): " + err(ad));
                st("REW", "fail#" + failRewarded + " " + err(ad));
                handler.postDelayed(() -> loadRewarded(), retryDelay(failRewarded));
            }
        });
    }

    private void loadAppOpen() {
        appOpenReady = false;
        Log.d(TAG, "APPOPEN load requested");
        appOpen = new StartAppAd(this);
        appOpen.loadAd(StartAppAd.AdMode.AUTOMATIC, new AdEventListener() {
            @Override public void onReceiveAd(Ad ad) { appOpenReady = true; failAppOpen = 0; Log.d(TAG, "APPOPEN received"); st("OPEN", "ok"); }
            @Override public void onFailedToReceiveAd(Ad ad) {
                appOpenReady = false;
                failAppOpen++;
                Log.e(TAG, "APPOPEN failed (#" + failAppOpen + "): " + err(ad));
                st("OPEN", "fail#" + failAppOpen + " " + err(ad));
                handler.postDelayed(() -> loadAppOpen(), retryDelay(failAppOpen));
            }
        });
    }

    // Shown only when the player comes back to the game, never on top of another ad,
    // and not more than once every few minutes
    private void showAppOpen() {
        boolean cooled = lastFullScreenAt == 0
                || SystemClock.elapsedRealtime() - lastFullScreenAt > APP_OPEN_COOLDOWN_MS;
        if (!appOpenReady || !cooled || showingAd) {
            if (!appOpenReady) loadAppOpen();
            return;
        }
        StartAppAd ad = appOpen;
        appOpenReady = false;
        showingAd = true;
        boolean started = ad.showAd(new AdDisplayListener() {
            @Override public void adHidden(Ad a) { Log.d(TAG, "APPOPEN hidden"); finish_(); }
            @Override public void adNotDisplayed(Ad a) { Log.e(TAG, "APPOPEN not displayed: " + err(a)); finish_(); }
            @Override public void adDisplayed(Ad a) { Log.d(TAG, "APPOPEN displayed"); }
            @Override public void adClicked(Ad a) { Log.d(TAG, "APPOPEN clicked"); }
            private void finish_() {
                showingAd = false;
                lastFullScreenAt = SystemClock.elapsedRealtime();
                loadAppOpen();
            }
        });
        if (!started) { showingAd = false; loadAppOpen(); }
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (wasAway) {
            wasAway = false;
            showAppOpen();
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
        web.destroy();
        super.onDestroy();
    }
}
