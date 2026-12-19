package io.github.sumyabazar1.weather;

import android.annotation.SuppressLint;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.FrameLayout;

import java.util.Locale;

/**
 * The optional live background (Weather settings, "Live background"): the weather drawn as it is outside, with the
 * canvas effects from github.com/oneamitj/weather-effects (MIT) in assets/live/. It sits behind the page in a WebView
 * that loads only those local files and never the network; the weather comes from the page's own reading. A dark
 * scrim on the left keeps the text readable over bright skies and fog.
 */
final class LiveBackground {
    private final FrameLayout root;
    private WebView web;
    private View scrim;
    private boolean ready;
    private String pending;

    LiveBackground(FrameLayout root) {
        this.root = root;
    }

    boolean isOn() {
        return web != null;
    }

    @SuppressLint("SetJavaScriptEnabled")
    void start() {
        if (web != null) return;
        web = new WebView(root.getContext());
        web.setBackgroundColor(Color.BLACK);
        web.setFocusable(false);
        web.setFocusableInTouchMode(false);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setAllowContentAccess(false);
        s.setGeolocationEnabled(false);
        s.setBlockNetworkLoads(true);   // local files only: the effects never reach the network
        web.setWebViewClient(new android.webkit.WebViewClient() {
            @Override public void onPageFinished(WebView view, String url) {
                ready = true;
                if (pending != null) view.evaluateJavascript(pending, null);
                pending = null;
            }
        });
        web.loadUrl("file:///android_asset/live/index.html");
        scrim = new View(root.getContext());
        scrim.setBackground(new GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT,
                new int[] {0x8C000000, 0x33000000, 0x00000000}));
        ViewGroup.LayoutParams full = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT);
        root.addView(web, 0, full);
        root.addView(scrim, 1, new FrameLayout.LayoutParams(full));
        root.setBackgroundColor(Color.BLACK);
    }

    /** Draws the scene for this reading; the page keeps it until the next one. */
    void show(Forecast.Report r) {
        if (web == null) return;
        String js = String.format(Locale.ROOT, "window.scene && scene({code:%d,phase:'%s',windKmh:%d,windFrom:%d})",
                r.code, r.phase, r.windKmh, r.windFromDeg);
        if (ready) web.evaluateJavascript(js, null);
        else pending = js;
    }

    void resume() {
        if (web != null) { web.onResume(); web.resumeTimers(); }
    }

    void pause() {
        if (web != null) { web.onPause(); web.pauseTimers(); }
    }

    void stop() {
        if (web == null) return;
        root.removeView(web);
        root.removeView(scrim);
        web.destroy();
        web = null;
        scrim = null;
        ready = false;
        pending = null;
    }
}
