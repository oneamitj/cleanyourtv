package io.github.oneamitj.weatherlive;

import android.annotation.SuppressLint;
import android.content.Context;
import android.graphics.Color;
import android.webkit.WebSettings;
import android.webkit.WebView;

/** The weather page (assets/index.html) in a WebView, shared by the card and the screensaver. */
final class Scene {
    private Scene() {}

    @SuppressLint("SetJavaScriptEnabled")
    static WebView create(Context context, boolean screensaver) {
        WebView web = new WebView(context);
        web.setBackgroundColor(Color.BLACK);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true); // keeps the last reading for a quick start
        s.setAllowContentAccess(false);
        s.setGeolocationEnabled(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        load(web, context, screensaver);
        return web;
    }

    /** (Re)loads the page with the saved place and units. */
    static void load(WebView web, Context context, boolean screensaver) {
        web.loadUrl("file:///android_asset/index.html?" + Places.query(context, screensaver));
    }
}
