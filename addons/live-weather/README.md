# Live Weather

The weather outside, drawn live on the TV: the current conditions for a city you pick, as a full-screen animated
scene with the temperature, the day's high and low, humidity, wind, the city's own time and the next three days on
top. For the [Clean Your TV](../../README.md) launcher it declares a [module card](../../docs/modules.md) ("Live
Weather", "The sky outside"), and it can also be the TV's screensaver. On any other Android TV home it is an
ordinary app.

![Live Weather on a TV](screenshot.jpg)

- **The scenes** are the canvas effects from [weather-effects](https://github.com/oneamitj/weather-effects)
  (MIT, same author), bundled in the APK and drawn procedurally, with no images:
  - clear, partly cloudy and overcast use the sky effect, for dawn, day, dusk or night at the city from its
    sunrise and sunset, with the moon and stars at night and birds by day
  - fog, drizzle and rain, thunderstorms with lightning, snow, sleet and freezing rain, and hail
  - a dry sky with wind of 35 km/h or more shows as wind
  - rain slants and snow drifts with the real wind direction
- **The city** is chosen once: type its name with the remote's keyboard (or voice) and pick it from the
  matches. Press **OK** on the scene for the options: **Change city** and **Temperature units** (°C or °F,
  with the wind in km/h or mph).
- **Preview every scene:** Left/Right on the remote. OK goes back to the live weather, and so does a minute
  without a key press.
- **Data** comes from [Open-Meteo](https://open-meteo.com/), which needs no account or key. The page reads it
  only while it is on screen: every 30 minutes, or 5 minutes after a failure. The last reading is kept for a
  quick start.

## Screensaver

TV Settings → Device Preferences → Screen saver → **Live Weather** (the city is the one chosen in the app). Over
ADB:

```bash
TV_HOST=<tv ip> tools/venv/bin/python -I tools/tv.py 'settings put secure screensaver_components io.github.oneamitj.weatherlive/.WeatherDream'
TV_HOST=<tv ip> tools/venv/bin/python -I tools/tv.py 'settings put secure screensaver_enabled 1'
```

## Light on the TV

Canvas 2D in the system WebView, no libraries. The canvases are drawn at 0.75× the page (720×405 on a 1080p TV
interface, scaled up), and effect strength is capped at `mid`. The text is not on the canvas, so it stays sharp.
The page is paused whenever the app or the screensaver is not on screen.

Measured on a TCL BeyondTV2 (MediaTek, 2 GB):
- the night sky at about 40 fps, snow at about 33 fps
- about 50 MB of memory (PSS) while on screen

Settings for a slower TV are at the top of `app/src/main/assets/app.js`: `RENDER_DPR` (0.75) and
`MAX_INTENSITY` (`mid`).

## Permissions

| Permission | Why |
|---|---|
| `INTERNET` | Open-Meteo: the place search, then the weather for that place. |

That is all. What is sent: the city name you type in the search, then that place's latitude and longitude. No
location permission, no account, no telemetry, no ads, no background service. The screensaver is a
`DreamService` that only the system can bind (`BIND_DREAM_SERVICE`), and it runs only when you pick it as the
screensaver. The chosen city stays in the app's own storage (backups are off).

## Build and install

JDK 17 and Android SDK platform 34 with build-tools 34.0.0, as for the launcher:

```bash
cd addons/live-weather && ./gradlew assembleRelease
TV_HOST=<tv ip> ../../tools/venv/bin/python -I ../../tools/tv.py --push app/build/outputs/apk/release/app-release.apk /data/local/tmp/addon.apk
TV_HOST=<tv ip> ../../tools/venv/bin/python -I ../../tools/tv.py 'pm install -r /data/local/tmp/addon.apk; rm -f /data/local/tmp/addon.apk'
```

Press Home: the launcher asks once whether to show the card. The release build is signed with the debug key so it
installs over ADB like the launcher.

## Tested on

TCL BeyondTV2, Android TV 9 (PPR1.180610.011), MediaTek, 2 GB:
- the city search with the remote, and °C/°F
- every scene from the Left/Right preview
- the card prompt and the card in the dock
- the screensaver, started and woken with the remote

## Credits

The weather effects in `app/src/main/assets/effects/` are © Amit Joshi, MIT; the licence is beside them.

## Maintainer

[@oneamitj](https://github.com/oneamitj)
