package com.game.canshooter;

import android.app.Activity;
import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.LinearLayout;

import com.startapp.sdk.ads.banner.Banner;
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
    private static final long APP_OPEN_COOLDOWN_MS = 3 * 60 * 1000L;

    private WebView web;
    private Banner banner;
    private StartAppAd interstitial, rewarded, appOpen;
    private boolean interstitialReady, rewardedReady, appOpenReady;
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

        banner = new Banner(this);
        layout.addView(banner, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));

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
                    js("window.continueAfterInterstitial && window.continueAfterInterstitial()");
                    loadInterstitial();
                    return;
                }
                StartAppAd ad = interstitial;
                interstitialReady = false;
                showingAd = true;
                boolean started = ad.showAd(new AdDisplayListener() {
                    private boolean finished;
                    @Override public void adHidden(Ad a) { done(); }
                    @Override public void adNotDisplayed(Ad a) { done(); }
                    @Override public void adDisplayed(Ad a) { }
                    @Override public void adClicked(Ad a) { }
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
                    js("window.onRewardFail && window.onRewardFail()");
                    loadRewarded();
                    return;
                }
                StartAppAd ad = rewarded;
                rewardedReady = false;
                final boolean[] earned = {false};
                ad.setVideoListener(new VideoListener() {
                    @Override public void onVideoCompleted() { earned[0] = true; }
                });
                showingAd = true;
                boolean started = ad.showAd(new AdDisplayListener() {
                    private boolean finished;
                    @Override public void adHidden(Ad a) {
                        if (finished) return;
                        finished = true;
                        showingAd = false;
                        lastFullScreenAt = SystemClock.elapsedRealtime();
                        if (earned[0]) js("window.onReward && window.onReward('" + safe + "')");
                        else js("window.onRewardFail && window.onRewardFail()");
                        loadRewarded();
                    }
                    @Override public void adNotDisplayed(Ad a) {
                        if (finished) return;
                        finished = true;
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

    private void loadInterstitial() {
        interstitialReady = false;
        interstitial = new StartAppAd(this);
        interstitial.loadAd(StartAppAd.AdMode.AUTOMATIC, new AdEventListener() {
            @Override public void onReceiveAd(Ad ad) { interstitialReady = true; }
            @Override public void onFailedToReceiveAd(Ad ad) { interstitialReady = false; }
        });
    }

    private void loadRewarded() {
        rewardedReady = false;
        rewarded = new StartAppAd(this);
        rewarded.loadAd(StartAppAd.AdMode.REWARDED_VIDEO, new AdEventListener() {
            @Override public void onReceiveAd(Ad ad) { rewardedReady = true; }
            @Override public void onFailedToReceiveAd(Ad ad) { rewardedReady = false; }
        });
    }

    private void loadAppOpen() {
        appOpenReady = false;
        appOpen = new StartAppAd(this);
        appOpen.loadAd(StartAppAd.AdMode.AUTOMATIC, new AdEventListener() {
            @Override public void onReceiveAd(Ad ad) { appOpenReady = true; }
            @Override public void onFailedToReceiveAd(Ad ad) { appOpenReady = false; }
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
            @Override public void adHidden(Ad a) { finish_(); }
            @Override public void adNotDisplayed(Ad a) { finish_(); }
            @Override public void adDisplayed(Ad a) { }
            @Override public void adClicked(Ad a) { }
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
        web.destroy();
        super.onDestroy();
    }
}
