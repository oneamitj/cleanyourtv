package io.github.oneamitj.weatherlive;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * The chosen place and units, kept in the app's own preferences, and Open-Meteo's place search. The search sends
 * only the name typed; the page then sends only that place's latitude and longitude.
 */
final class Places {
    private static final String PREFS = "place";
    private static final int TIMEOUT_MS = 8_000;

    private Places() {}

    static final class Place {
        final String name, detail;
        final double lat, lon;

        Place(String name, String detail, double lat, double lon) {
            this.name = name;
            this.detail = detail;
            this.lat = lat;
            this.lon = lon;
        }
    }

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static boolean chosen(Context c) {
        return prefs(c).contains("name");
    }

    static void save(Context c, Place p) {
        prefs(c).edit().putString("name", p.name)
                .putLong("lat", Double.doubleToRawLongBits(p.lat))
                .putLong("lon", Double.doubleToRawLongBits(p.lon)).apply();
    }

    static boolean fahrenheit(Context c) {
        return prefs(c).getBoolean("fahrenheit", false);
    }

    static void setFahrenheit(Context c, boolean f) {
        prefs(c).edit().putBoolean("fahrenheit", f).apply();
    }

    /** The page's query string: place and units, or no place yet. */
    static String query(Context c, boolean screensaver) {
        SharedPreferences p = prefs(c);
        Uri.Builder b = new Uri.Builder().appendQueryParameter("mode", screensaver ? "screensaver" : "card")
                .appendQueryParameter("unit", fahrenheit(c) ? "f" : "c");
        if (p.contains("name")) {
            b.appendQueryParameter("name", p.getString("name", ""))
                    .appendQueryParameter("lat", String.format(Locale.ROOT, "%.4f",
                            Double.longBitsToDouble(p.getLong("lat", 0))))
                    .appendQueryParameter("lon", String.format(Locale.ROOT, "%.4f",
                            Double.longBitsToDouble(p.getLong("lon", 0))));
        }
        return b.build().getEncodedQuery();
    }

    /** Up to five places matching the name, best first; empty when nothing matches. Blocks: call off the UI thread. */
    static List<Place> search(String name) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(
                "https://geocoding-api.open-meteo.com/v1/search?count=5&format=json&name="
                        + URLEncoder.encode(name.trim(), "UTF-8")
                        + "&language=" + Locale.getDefault().getLanguage()).openConnection();
        conn.setConnectTimeout(TIMEOUT_MS);
        conn.setReadTimeout(TIMEOUT_MS);
        JSONObject reply;
        try (InputStream in = conn.getInputStream()) {
            reply = new JSONObject(read(in));
        } finally {
            conn.disconnect();
        }
        List<Place> out = new ArrayList<>();
        JSONArray results = reply.optJSONArray("results");
        if (results == null) return out;
        for (int i = 0; i < results.length(); i++) {
            JSONObject r = results.getJSONObject(i);
            StringBuilder detail = new StringBuilder(r.optString("admin1"));
            String country = r.optString("country");
            if (!country.isEmpty()) detail.append(detail.length() > 0 ? ", " : "").append(country);
            out.add(new Place(r.getString("name"), detail.toString(), r.getDouble("latitude"), r.getDouble("longitude")));
        }
        return out;
    }

    private static String read(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[4096];
        for (int n; (n = in.read(buf)) != -1; ) out.write(buf, 0, n);
        return new String(out.toByteArray(), StandardCharsets.UTF_8);
    }
}
