package io.github.oneamitj.weatherlive;

import android.app.Activity;
import android.app.AlertDialog;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.view.KeyEvent;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.webkit.WebView;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.Toast;

import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * The card: the live weather full screen. Left/Right preview the other effects; OK goes back to live from a
 * preview, and otherwise opens the options (city, units). The first start asks for a city.
 */
public final class LiveActivity extends Activity {
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private final Handler main = new Handler(Looper.getMainLooper());
    private WebView web;
    private boolean resumed;
    private int searchId;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = Scene.create(this, false);
        setContentView(web);
        web.requestFocus();
        if (!Places.chosen(this)) main.postDelayed(this::pickCity, 600);
    }

    @Override protected void onResume() {
        super.onResume();
        resumed = true;
        if (web != null) { web.onResume(); web.resumeTimers(); }
    }

    @Override protected void onPause() {
        resumed = false;
        searchId++;
        if (web != null) { web.onPause(); web.pauseTimers(); }
        super.onPause();
    }

    @Override protected void onDestroy() {
        io.shutdownNow();
        if (web != null) { web.destroy(); web = null; }
        super.onDestroy();
    }

    @Override public boolean dispatchKeyEvent(KeyEvent e) {
        int k = e.getKeyCode();
        boolean ok = k == KeyEvent.KEYCODE_DPAD_CENTER || k == KeyEvent.KEYCODE_ENTER
                || k == KeyEvent.KEYCODE_NUMPAD_ENTER || k == KeyEvent.KEYCODE_MENU;
        if (!ok) return super.dispatchKeyEvent(e);
        if (e.getAction() == KeyEvent.ACTION_UP && web != null) {
            // From a preview, OK goes back to the live weather; otherwise it opens the options.
            web.evaluateJavascript("window.onOk ? onOk() : false", r -> {
                if (!"true".equals(r)) options();
            });
        }
        return true;
    }

    private void reload() {
        if (web != null) Scene.load(web, this, false);
    }

    private void options() {
        if (!resumed) return;
        boolean f = Places.fahrenheit(this);
        String[] rows = {
                getString(R.string.change_city),
                getString(R.string.units_row, getString(f ? R.string.unit_f : R.string.unit_c)),
        };
        new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
                .setTitle(R.string.app_name)
                .setItems(rows, (d, which) -> {
                    if (which == 0) pickCity();
                    else { Places.setFahrenheit(this, !f); reload(); }
                })
                .setNegativeButton(R.string.done, null)
                .show();
    }

    /** Type a city, pick it from the matches, keep it. Back leaves the current place as it was. */
    private void pickCity() {
        if (!resumed) return;
        searchId++;
        EditText name = new EditText(this);
        name.setSingleLine(true);
        name.setHint(R.string.pick_hint);
        name.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_WORDS);
        name.setImeOptions(EditorInfo.IME_ACTION_SEARCH);
        int pad = Math.round(24 * getResources().getDisplayMetrics().density);
        LinearLayout box = new LinearLayout(this);
        box.setPadding(pad, pad / 2, pad, 0);
        box.addView(name, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT));
        AlertDialog dialog = new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
                .setTitle(R.string.pick_title)
                .setView(box)
                .setPositiveButton(R.string.search, (d, w) -> search(name.getText().toString()))
                .create();
        name.setOnEditorActionListener((v, action, event) -> {
            if (action != EditorInfo.IME_ACTION_SEARCH) return false;
            dialog.dismiss();
            search(name.getText().toString());
            return true;
        });
        dialog.show();
        name.requestFocus();
    }

    private void search(String typed) {
        if (!resumed) return;
        if (typed.trim().isEmpty()) { pickCity(); return; }
        int search = ++searchId;
        io.execute(() -> {
            List<Places.Place> found;
            try { found = Places.search(typed); } catch (Exception e) { found = null; }
            List<Places.Place> places = found;
            main.post(() -> {
                if (isDestroyed() || !resumed || search != searchId) return;
                if (places == null) {
                    Toast.makeText(this, R.string.offline, Toast.LENGTH_LONG).show();
                } else if (places.isEmpty()) {
                    Toast.makeText(this, getString(R.string.none_found, typed.trim()), Toast.LENGTH_LONG).show();
                    pickCity();
                } else {
                    choose(places);
                }
            });
        });
    }

    private void choose(List<Places.Place> places) {
        CharSequence[] rows = new CharSequence[places.size()];
        for (int i = 0; i < rows.length; i++) {
            Places.Place p = places.get(i);
            rows[i] = p.detail.isEmpty() ? p.name : p.name + " · " + p.detail;
        }
        new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
                .setTitle(R.string.pick_which)
                .setItems(rows, (d, which) -> { Places.save(this, places.get(which)); reload(); })
                .show();
    }
}
