package com.game.canshooter;

import android.app.Activity;
import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Bundle;
import android.util.Log;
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

    private static final String TAG = "CanShooterAds";

    // Start.io App ID (portal.start.io). Set TEST_ADS to true only while testing.
    private static final String START_IO_APP_ID = "211611742";
    private static final boolean TEST_ADS = false;
    private static final long APP_OPEN_COOLDOWN_MS = 3 * 60 * 1000L;

    private WebView web;
    private Banner banner;
    private StartAppAd interstitial, rewarded, appOpen;
    private boolean interstitialReady, rewardedReady, appOpenReady;
    private boolean sdkReady;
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

        setContentView(layout);
        web.loadUrl("file:///android_asset/index.html");

        // Do not request ads until the Start.io SDK initialization callback fires.
        StartAppSDK.setTestAdsEnabled(TEST_ADS);
        Log.i(TAG, "Initializing Start.io SDK. testAds=" + TEST_ADS
                + ", appIdConfigured=" + !START_IO_APP_ID.isEmpty());

        StartAppSDK.initParams(this, START_IO_APP_ID)
                .setReturnAdsEnabled(false)
                .setCallback(new Runnable() {
                    @Override
                    public void run() {
                        runOnUiThread(() -> {
                            sdkReady = true;
                            Log.i(TAG, "Start.io SDK initialization callback received; requesting ads.");

                            banner = new Banner(MainActivity.this);
                            layout.addView(banner, new LinearLayout.LayoutParams(
                                    LinearLayout.LayoutParams.MATCH_PARENT,
                                    LinearLayout.LayoutParams.WRAP_CONTENT));

                            loadInterstitial();
                            loadRewarded();
                            loadAppOpen();
                        });
                    }
                })
                .init();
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
            runOnUiThread(() -> {
                if (banner != null) banner.setVisibility(visible ? View.VISIBLE : View.GONE);
                else Log.d(TAG, "Banner visibility requested before banner initialization.");
            });
        }

        @JavascriptInterface
        public void showInterstitial() {
            runOnUiThread(() -> {
                if (!sdkReady || !interstitialReady) {
                    Log.w(TAG, "Interstitial requested but not ready. sdkReady=" + sdkReady);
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
                if (!sdkReady || !rewardedReady) {
                    Log.w(TAG, "Rewarded ad requested but not ready. sdkReady=" + sdkReady);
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
        if (!sdkReady) {
            Log.w(TAG, "Skipping interstitial load: SDK is not initialized.");
            return;
        }
        Log.d(TAG, "Loading interstitial ad.");
        interstitial = new StartAppAd(this);
        interstitial.loadAd(StartAppAd.AdMode.AUTOMATIC, new AdEventListener() {
            @Override public void onReceiveAd(Ad ad) {
                interstitialReady = true;
                Log.i(TAG, "Interstitial ad loaded successfully.");
            }
            @Override public void onFailedToReceiveAd(Ad ad) {
                interstitialReady = false;
                Log.e(TAG, "Interstitial ad failed to load. Check SDK/network/account diagnostics.");
            }
        });
    }

    private void loadRewarded() {
        rewardedReady = false;
        if (!sdkReady) {
            Log.w(TAG, "Skipping rewarded load: SDK is not initialized.");
            return;
        }
        Log.d(TAG, "Loading rewarded video ad.");
        rewarded = new StartAppAd(this);
        rewarded.loadAd(StartAppAd.AdMode.REWARDED_VIDEO, new AdEventListener() {
            @Override public void onReceiveAd(Ad ad) {
                rewardedReady = true;
                Log.i(TAG, "Rewarded video ad loaded successfully.");
            }
            @Override public void onFailedToReceiveAd(Ad ad) {
                rewardedReady = false;
                Log.e(TAG, "Rewarded video ad failed to load. Check SDK/network/account diagnostics.");
            }
        });
    }

    private void loadAppOpen() {
        appOpenReady = false;
        if (!sdkReady) {
            Log.w(TAG, "Skipping return ad load: SDK is not initialized.");
            return;
        }
        Log.d(TAG, "Loading return/interstitial ad.");
        appOpen = new StartAppAd(this);
        appOpen.loadAd(StartAppAd.AdMode.AUTOMATIC, new AdEventListener() {
            @Override public void onReceiveAd(Ad ad) {
                appOpenReady = true;
                Log.i(TAG, "Return/interstitial ad loaded successfully.");
            }
            @Override public void onFailedToReceiveAd(Ad ad) {
                appOpenReady = false;
                Log.e(TAG, "Return/interstitial ad failed to load.");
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