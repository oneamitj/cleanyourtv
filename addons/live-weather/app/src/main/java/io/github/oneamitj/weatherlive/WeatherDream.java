package io.github.oneamitj.weatherlive;

import android.service.dreams.DreamService;
import android.webkit.WebView;

/** Optional screensaver: the same live weather page. Android starts and dismisses it. */
public final class WeatherDream extends DreamService {
    private WebView web;

    @Override public void onAttachedToWindow() {
        super.onAttachedToWindow();
        setInteractive(false);
        setFullscreen(true);
        setScreenBright(true);
        web = Scene.create(this, true);
        setContentView(web);
    }

    @Override public void onDreamingStarted() {
        super.onDreamingStarted();
        if (web != null) { web.onResume(); web.resumeTimers(); }
    }

    @Override public void onDreamingStopped() {
        if (web != null) { web.onPause(); web.pauseTimers(); }
        super.onDreamingStopped();
    }

    @Override public void onDetachedFromWindow() {
        if (web != null) { web.destroy(); web = null; }
        super.onDetachedFromWindow();
    }
}
