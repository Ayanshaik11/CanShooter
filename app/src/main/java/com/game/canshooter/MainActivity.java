package com.game.canshooter;

import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.LinearLayout;

import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AdSize;
import com.google.android.gms.ads.AdView;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.interstitial.InterstitialAd;
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;

public class MainActivity extends Activity {

    private WebView web;
    private AdView banner;
    private InterstitialAd interstitial;
    private RewardedAd rewarded;
    private LinearLayout layout;

    private static final String BANNER_ID =
        "ca-app-pub-3940256099942544/9214589741";

    private static final String INTERSTITIAL_ID =
        "ca-app-pub-3940256099942544/1033173712";

    private static final String REWARDED_ID =
        "ca-app-pub-3940256099942544/5224354917";

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);

        getWindow().addFlags(
            WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
        );

        layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);

        web = new WebView(this);

        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);

        web.addJavascriptInterface(new AdBridge(), "AndroidAds");

        layout.addView(web, new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, 0, 1
        ));

        banner = new AdView(this);
        banner.setAdSize(AdSize.BANNER);
        banner.setAdUnitId(BANNER_ID);

        layout.addView(banner, new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        ));

        setContentView(layout);

        MobileAds.initialize(this, status -> {
            runOnUiThread(() -> {
                banner.loadAd(new AdRequest.Builder().build());
                loadInterstitial();
                loadRewarded();
            });
        });

        web.loadUrl("file:///android_asset/index.html");
    }

    private class AdBridge {

        @JavascriptInterface
        public void setBannerVisible(boolean visible) {
            runOnUiThread(() ->
                banner.setVisibility(visible ? View.VISIBLE : View.GONE)
            );
        }

        @JavascriptInterface
        public void showInterstitial() {
            runOnUiThread(() -> {
                if (interstitial == null) {
                    continueGame();
                    loadInterstitial();
                    return;
                }

                InterstitialAd ad = interstitial;
                interstitial = null;

                ad.setFullScreenContentCallback(
                    new FullScreenContentCallback() {
                        @Override
                        public void onAdDismissedFullScreenContent() {
                            continueGame();
                            loadInterstitial();
                        }

                        @Override
                        public void onAdFailedToShowFullScreenContent(
                            com.google.android.gms.ads.AdError error) {
                            continueGame();
                            loadInterstitial();
                        }
                    }
                );

                ad.show(MainActivity.this);
            });
        }

        @JavascriptInterface
        public void showRewarded() {
            runOnUiThread(() -> {
                if (rewarded == null) {
                    web.evaluateJavascript(
                        "window.rewardedAdUnavailable && window.rewardedAdUnavailable()",
                        null
                    );
                    loadRewarded();
                    return;
                }

                RewardedAd ad = rewarded;
                rewarded = null;

                ad.setFullScreenContentCallback(
                    new FullScreenContentCallback() {
                        @Override
                        public void onAdDismissedFullScreenContent() {
                            loadRewarded();
                        }

                        @Override
                        public void onAdFailedToShowFullScreenContent(
                            com.google.android.gms.ads.AdError error) {
                            web.evaluateJavascript(
                                "window.rewardedAdUnavailable && window.rewardedAdUnavailable()",
                                null
                            );
                            loadRewarded();
                        }
                    }
                );

                ad.show(MainActivity.this, reward ->
                    web.post(() -> web.evaluateJavascript(
                        "window.rewardExtraBullet && window.rewardExtraBullet()",
                        null
                    ))
                );
            });
        }
    }

    private void continueGame() {
        web.post(() -> web.evaluateJavascript(
            "window.continueAfterInterstitial && window.continueAfterInterstitial()",
            null
        ));
    }

    private void loadInterstitial() {
        InterstitialAd.load(
            this,
            INTERSTITIAL_ID,
            new AdRequest.Builder().build(),
            new InterstitialAdLoadCallback() {
                @Override
                public void onAdLoaded(InterstitialAd ad) {
                    interstitial = ad;
                }

                @Override
                public void onAdFailedToLoad(LoadAdError error) {
                    interstitial = null;
                }
            }
        );
    }

    private void loadRewarded() {
        RewardedAd.load(
            this,
            REWARDED_ID,
            new AdRequest.Builder().build(),
            new RewardedAdLoadCallback() {
                @Override
                public void onAdLoaded(RewardedAd ad) {
                    rewarded = ad;
                }

                @Override
                public void onAdFailedToLoad(LoadAdError error) {
                    rewarded = null;
                }
            }
        );
    }

    @Override
    public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);

        if (focus) {
            getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY |
                View.SYSTEM_UI_FLAG_FULLSCREEN |
                View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            );
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        web.onPause();
        banner.pause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        banner.resume();
    }

    @Override
    protected void onDestroy() {
        banner.destroy();
        web.destroy();
        super.onDestroy();
    }
}
