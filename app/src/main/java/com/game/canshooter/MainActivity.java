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

import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AdSize;
import com.google.android.gms.ads.AdView;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.appopen.AppOpenAd;
import com.google.android.gms.ads.interstitial.InterstitialAd;
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;

public class MainActivity extends Activity {

    // Your real AdMob units. NEVER tap your own real ads: it can get the account banned.
    private static final String BANNER_ID       = "ca-app-pub-6567537003608637/7939215984";
    private static final String INTERSTITIAL_ID = "ca-app-pub-6567537003608637/3886923357";
    private static final String REWARDED_ID     = "ca-app-pub-6567537003608637/8097951902";
    private static final String APP_OPEN_ID     = "ca-app-pub-6567537003608637/1420862916";

    private WebView web;
    private AdView banner;
    private InterstitialAd interstitial;
    private RewardedAd rewarded;
    private AppOpenAd appOpen;
    private ConsentInformation consent;
    private long appOpenLoadedAt;
    private boolean adsStarted, showingAd, wasAway, loadingInterstitial, loadingRewarded, loadingAppOpen;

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

        banner = new AdView(this);
        banner.setAdSize(AdSize.BANNER);
        banner.setAdUnitId(BANNER_ID);
        layout.addView(banner, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));

        setContentView(layout);
        web.loadUrl("file:///android_asset/index.html");
        askConsentThenStartAds();
    }

    // Consent form (needed for users in Europe and the UK), then the ads SDK
    private void askConsentThenStartAds() {
        consent = UserMessagingPlatform.getConsentInformation(this);
        consent.requestConsentInfoUpdate(this, new ConsentRequestParameters.Builder().build(),
                () -> UserMessagingPlatform.loadAndShowConsentFormIfRequired(this, error -> startAds()),
                error -> startAds());
        startAds();   // uses the answer from last time, if there is one
    }

    private void startAds() {
        if (adsStarted || !consent.canRequestAds()) return;
        adsStarted = true;
        MobileAds.initialize(this, status -> runOnUiThread(() -> {
            banner.loadAd(new AdRequest.Builder().build());
            loadInterstitial();
            loadRewarded();
            loadAppOpen();
        }));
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

        @JavascriptInterface
        public boolean privacyRequired() {
            return consent != null && consent.getPrivacyOptionsRequirementStatus()
                    == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED;
        }

        @JavascriptInterface
        public void showPrivacy() {
            runOnUiThread(() -> UserMessagingPlatform.showPrivacyOptionsForm(MainActivity.this, error -> { }));
        }

        @JavascriptInterface
        public void setBannerVisible(boolean visible) {
            runOnUiThread(() -> banner.setVisibility(visible ? View.VISIBLE : View.GONE));
        }

        @JavascriptInterface
        public void showInterstitial() {
            runOnUiThread(() -> {
                if (interstitial == null) {
                    js("window.continueAfterInterstitial && window.continueAfterInterstitial()");
                    loadInterstitial();
                    return;
                }
                InterstitialAd ad = interstitial;
                interstitial = null;
                ad.setFullScreenContentCallback(new FullScreenContentCallback() {
                    @Override public void onAdDismissedFullScreenContent() { done(); }
                    @Override public void onAdFailedToShowFullScreenContent(AdError e) { done(); }
                    private void done() {
                        showingAd = false;
                        js("window.continueAfterInterstitial && window.continueAfterInterstitial()");
                        loadInterstitial();
                    }
                });
                showingAd = true;
                ad.show(MainActivity.this);
            });
        }

        @JavascriptInterface
        public void showRewarded(final String tag) {
            // only the tags the game really uses are passed back to JavaScript
            final String safe = "daily".equals(tag) ? "daily" : "bullet";
            runOnUiThread(() -> {
                if (rewarded == null) {
                    js("window.onRewardFail && window.onRewardFail()");
                    loadRewarded();
                    return;
                }
                RewardedAd ad = rewarded;
                rewarded = null;
                final boolean[] earned = {false};
                ad.setFullScreenContentCallback(new FullScreenContentCallback() {
                    @Override public void onAdDismissedFullScreenContent() {
                        showingAd = false;
                        if (earned[0]) js("window.onReward && window.onReward('" + safe + "')");
                        loadRewarded();
                    }
                    @Override public void onAdFailedToShowFullScreenContent(AdError e) {
                        showingAd = false;
                        js("window.onRewardFail && window.onRewardFail()");
                        loadRewarded();
                    }
                });
                showingAd = true;
                ad.show(MainActivity.this, reward -> earned[0] = true);
            });
        }
    }

    private void loadInterstitial() {
        if (loadingInterstitial || interstitial != null) return;
        loadingInterstitial = true;
        InterstitialAd.load(this, INTERSTITIAL_ID, new AdRequest.Builder().build(),
                new InterstitialAdLoadCallback() {
                    @Override public void onAdLoaded(InterstitialAd ad) { interstitial = ad; loadingInterstitial = false; }
                    @Override public void onAdFailedToLoad(LoadAdError e) { loadingInterstitial = false; }
                });
    }

    private void loadRewarded() {
        if (loadingRewarded || rewarded != null) return;
        loadingRewarded = true;
        RewardedAd.load(this, REWARDED_ID, new AdRequest.Builder().build(),
                new RewardedAdLoadCallback() {
                    @Override public void onAdLoaded(RewardedAd ad) { rewarded = ad; loadingRewarded = false; }
                    @Override public void onAdFailedToLoad(LoadAdError e) { loadingRewarded = false; }
                });
    }

    private void loadAppOpen() {
        if (loadingAppOpen) return;
        loadingAppOpen = true;
        appOpen = null;
        AppOpenAd.load(this, APP_OPEN_ID, new AdRequest.Builder().build(),
                new AppOpenAd.AppOpenAdLoadCallback() {
                    @Override public void onAdLoaded(AppOpenAd ad) {
                        appOpen = ad;
                        appOpenLoadedAt = SystemClock.elapsedRealtime();
                        loadingAppOpen = false;
                    }
                    @Override public void onAdFailedToLoad(LoadAdError e) { loadingAppOpen = false; }
                });
    }

    // App open ad: only when the player comes back to the game, never on top of another ad
    private void showAppOpen() {
        boolean fresh = SystemClock.elapsedRealtime() - appOpenLoadedAt < 4 * 60 * 60 * 1000L;
        if (appOpen == null || !fresh) {
            if (adsStarted) loadAppOpen();
            return;
        }
        AppOpenAd ad = appOpen;
        appOpen = null;
        ad.setFullScreenContentCallback(new FullScreenContentCallback() {
            @Override public void onAdDismissedFullScreenContent() { showingAd = false; loadAppOpen(); }
            @Override public void onAdFailedToShowFullScreenContent(AdError e) { showingAd = false; loadAppOpen(); }
        });
        showingAd = true;
        ad.show(this);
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
        banner.pause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        web.evaluateJavascript("window.appResume && window.appResume()", null);
        banner.resume();
    }

    @Override
    protected void onDestroy() {
        banner.destroy();
        web.destroy();
        super.onDestroy();
    }
}
