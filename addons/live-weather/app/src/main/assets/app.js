/* Live Weather: Open-Meteo's current weather for one place, drawn with the weather-effects canvases. */
(function () {
  'use strict';

  // ---- Settings ---------------------------------------------------------------------------
  // The place and units come from the app (Places.query): ?mode=card|screensaver&unit=c|f&name=&lat=&lon=
  const Q = new URLSearchParams(location.search);
  const PLACE = Q.has('lat') ? { name: Q.get('name') || '', lat: Number(Q.get('lat')), lon: Number(Q.get('lon')) } : null;
  const UNIT = Q.get('unit') === 'f' ? 'f' : 'c';
  const REFRESH_MS = 30 * 60e3;   // every 30 minutes
  const RETRY_MS = 5 * 60e3;      // after a failure
  const RENDER_DPR = 0.75;        // canvas pixels per CSS pixel; this TV is 960x540 CSS, so 720x405, scaled up
  const MAX_INTENSITY = 'mid';    // never 'high' on a TV

  // The effects size their canvases from devicePixelRatio; pin it so the TV draws fewer pixels.
  try { Object.defineProperty(window, 'devicePixelRatio', { get: () => RENDER_DPR }); } catch (e) {}

  const $ = (id) => document.getElementById(id);
  const screensaver = Q.get('mode') === 'screensaver';

  // ---- WMO weather codes ------------------------------------------------------------------
  // kind: which effect, lvl: intensity, label: words, icon: for the day cards
  const WMO = {
    0: { kind: 'clear', label: 'Clear', icon: '☀️' },
    1: { kind: 'clear', label: 'Mainly clear', icon: '🌤️' },
    2: { kind: 'partly', label: 'Partly cloudy', icon: '⛅' },
    3: { kind: 'cloudy', label: 'Overcast', icon: '☁️' },
    45: { kind: 'fog', lvl: 'mid', label: 'Fog', icon: '🌫️' },
    48: { kind: 'fog', lvl: 'mid', label: 'Freezing fog', icon: '🌫️' },
    51: { kind: 'rain', lvl: 'low', label: 'Light drizzle', icon: '🌦️' },
    53: { kind: 'rain', lvl: 'low', label: 'Drizzle', icon: '🌦️' },
    55: { kind: 'rain', lvl: 'mid', label: 'Heavy drizzle', icon: '🌧️' },
    56: { kind: 'sleet', lvl: 'low', label: 'Freezing drizzle', icon: '🌨️' },
    57: { kind: 'sleet', lvl: 'mid', label: 'Freezing drizzle', icon: '🌨️' },
    61: { kind: 'rain', lvl: 'low', label: 'Light rain', icon: '🌦️' },
    63: { kind: 'rain', lvl: 'mid', label: 'Rain', icon: '🌧️' },
    65: { kind: 'rain', lvl: 'high', label: 'Heavy rain', icon: '🌧️' },
    66: { kind: 'sleet', lvl: 'low', label: 'Freezing rain', icon: '🌨️' },
    67: { kind: 'sleet', lvl: 'mid', label: 'Freezing rain', icon: '🌨️' },
    71: { kind: 'snow', lvl: 'low', label: 'Light snow', icon: '🌨️' },
    73: { kind: 'snow', lvl: 'mid', label: 'Snow', icon: '❄️' },
    75: { kind: 'snow', lvl: 'high', label: 'Heavy snow', icon: '❄️' },
    77: { kind: 'snow', lvl: 'low', label: 'Snow grains', icon: '🌨️' },
    80: { kind: 'rain', lvl: 'low', label: 'Light showers', icon: '🌦️' },
    81: { kind: 'rain', lvl: 'mid', label: 'Showers', icon: '🌧️' },
    82: { kind: 'rain', lvl: 'high', label: 'Heavy showers', icon: '🌧️' },
    85: { kind: 'snow', lvl: 'low', label: 'Snow showers', icon: '🌨️' },
    86: { kind: 'snow', lvl: 'mid', label: 'Heavy snow showers', icon: '❄️' },
    95: { kind: 'storm', lvl: 'mid', label: 'Thunderstorm', icon: '⛈️' },
    96: { kind: 'hail', lvl: 'mid', label: 'Thunderstorm with hail', icon: '⛈️' },
    99: { kind: 'hail', lvl: 'high', label: 'Thunderstorm with hail', icon: '⛈️' },
  };
  const wmo = (c) => WMO[c] || { kind: 'cloudy', label: 'Cloudy', icon: '☁️' };
  const LEVELS = ['low', 'mid', 'high'];
  const cap = (lvl) => LEVELS[Math.min(LEVELS.indexOf(lvl || 'mid'), LEVELS.indexOf(MAX_INTENSITY))];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---- Effects ----------------------------------------------------------------------------
  let current = null;   // { fx, canvas, key }

  function makeEffect(scene) {
    const canvas = document.createElement('canvas');
    $('stage').appendChild(canvas);
    const lvl = cap(scene.lvl);
    const w = scene.wind;                    // -10..10, positive blows right
    let fx;
    switch (scene.kind) {
      case 'rain':  fx = new RainEffect(canvas, { angle: clamp(w * 4, -40, 40), intensity: lvl, thunder: false }); break;
      case 'storm': fx = new RainEffect(canvas, { angle: clamp(w * 4, -40, 40), intensity: lvl, thunder: true }); break;
      case 'snow':  fx = new SnowEffect(canvas, { wind: w, intensity: lvl, settle: true }); break;
      case 'sleet': fx = new SleetEffect(canvas, { wind: w, intensity: lvl, slush: true }); break;
      case 'hail':  fx = new HailEffect(canvas, { wind: w, intensity: lvl, thunder: true }); break;
      case 'fog':   fx = new FogEffect(canvas, { wind: clamp(w || 2, -10, 10), intensity: lvl, sun: scene.phase === 'day' }); break;
      case 'wind':  fx = new WindEffect(canvas, { wind: w >= 0 ? Math.max(w, 5) : Math.min(w, -5), intensity: lvl, leaves: true }); break;
      default: {
        const mode = scene.kind === 'partly' ? 'partly' : scene.kind === 'cloudy' ? 'cloudy' : 'clear';
        fx = new SkyEffect(canvas, { wind: w, phase: scene.phase, mode, intensity: 'low', birds: scene.phase === 'day' });
      }
    }
    return { fx, canvas };
  }

  function show(scene) {
    const key = [scene.kind, scene.lvl, scene.phase, Math.round(scene.wind)].join('|');
    if (current && current.key === key) return;
    let next;
    try { next = makeEffect(scene); } catch (e) { setStatus('Effect failed: ' + e.message); return; }
    next.key = key;
    const old = current;
    current = next;
    requestAnimationFrame(() => requestAnimationFrame(() => next.canvas.classList.add('on')));
    if (old) {
      setTimeout(() => { try { old.fx.destroy(); } catch (e) {} old.canvas.remove(); }, 1800);
    }
  }

  // ---- Time of day ------------------------------------------------------------------------
  // Open-Meteo's sunrise/sunset are local times at the place ("2026-12-19T06:48"); compare in the same clock.
  function placeNow(offsetSec) {
    return new Date(Date.now() + offsetSec * 1000).toISOString().slice(0, 16);
  }
  function minutes(iso) { const [h, m] = iso.slice(11, 16).split(':').map(Number); return h * 60 + m; }
  function phaseFor(data) {
    const now = minutes(placeNow(data.utc_offset_seconds));
    const rise = minutes(data.daily.sunrise[0]);
    const set = minutes(data.daily.sunset[0]);
    if (Math.abs(now - rise) <= 45) return 'dawn';
    if (Math.abs(now - set) <= 45) return 'dusk';
    return now > rise && now < set ? 'day' : 'night';
  }

  // ---- Weather ----------------------------------------------------------------------------
  const URL_ = PLACE && 'https://api.open-meteo.com/v1/forecast'
    + `?latitude=${PLACE.lat}&longitude=${PLACE.lon}`
    + '&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m,is_day'
    + '&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset'
    + '&timezone=auto&forecast_days=4'
    + (UNIT === 'f' ? '&temperature_unit=fahrenheit&wind_speed_unit=mph' : '');

  let data = null, fetchedAt = 0, timer = 0, previewIdx = -1;
  const CACHE_KEY = PLACE ? [PLACE.lat, PLACE.lon, UNIT].join(',') : '';

  function sceneFromData(d) {
    const c = d.current;
    const w = wmo(c.weather_code);
    const kmh = UNIT === 'f' ? c.wind_speed_10m * 1.609 : c.wind_speed_10m;
    // Wind direction is where it comes FROM; east-west part, positive = blowing to the right (east).
    const u = -Math.sin((c.wind_direction_10m * Math.PI) / 180) * kmh;
    let kind = w.kind, lvl = w.lvl;
    if (kmh >= 35 && (kind === 'clear' || kind === 'partly' || kind === 'cloudy')) {
      kind = 'wind'; lvl = kmh >= 55 ? 'high' : 'mid';
    }
    return { kind, lvl, phase: phaseFor(d), wind: clamp(u / 4, -10, 10) };
  }

  function render() {
    if (!data) return;
    const c = data.current, w = wmo(c.weather_code);
    const deg = (v) => Math.round(v) + '°';
    $('temp').textContent = deg(c.temperature_2m);
    $('cond').textContent = w.label;
    const wind = Math.round(c.wind_speed_10m) + (UNIT === 'f' ? ' mph' : ' km/h');
    const d0 = data.daily;
    $('details').textContent =
      `Feels like ${deg(c.apparent_temperature)}  ·  H ${deg(d0.temperature_2m_max[0])}  L ${deg(d0.temperature_2m_min[0])}`
      + `  ·  Humidity ${c.relative_humidity_2m}%  ·  Wind ${wind}`;
    const fmt = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
    $('days').innerHTML = '';
    for (let i = 1; i < d0.time.length; i++) {
      const el = document.createElement('div');
      el.className = 'day';
      const name = fmt.format(new Date(d0.time[i] + 'T12:00:00'));
      el.innerHTML = `<div class="n">${name}</div><div class="i">${wmo(d0.weather_code[i]).icon}</div>`
        + `<div class="t">${deg(d0.temperature_2m_max[i])} <span>${deg(d0.temperature_2m_min[i])}</span></div>`;
      $('days').appendChild(el);
    }
    if (previewIdx < 0) show(sceneFromData(data));
    tickClock();
    updateStatus();
  }

  function updateStatus() {
    if (!fetchedAt) return;
    const age = Math.round((Date.now() - fetchedAt) / 60e3);
    setStatus(age >= 90 ? `Last updated ${age} min ago` : '');
  }
  function setStatus(t) { $('status').textContent = t; }

  async function refresh() {
    clearTimeout(timer);
    try {
      const r = await fetch(URL_, { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      data = await r.json();
      fetchedAt = Date.now();
      try { localStorage.setItem('last', JSON.stringify({ key: CACHE_KEY, data, fetchedAt })); } catch (e) {}
      render();
      timer = setTimeout(refresh, REFRESH_MS);
    } catch (e) {
      if (!data) { $('cond').textContent = 'No weather yet'; setStatus('Waiting for the network'); show(fallbackScene()); }
      else updateStatus();
      timer = setTimeout(refresh, RETRY_MS);
    }
  }

  function fallbackScene() {
    const h = new Date().getHours();
    const phase = h < 6 || h >= 19 ? 'night' : h < 8 ? 'dawn' : h >= 17 ? 'dusk' : 'day';
    return { kind: 'partly', phase, wind: 1 };
  }

  // ---- Clock ------------------------------------------------------------------------------
  function tickClock() {
    // The place's own time (its sky is drawn for it), the TV's until the first reading.
    const now = new Date();
    const tz = data && data.timezone ? { timeZone: data.timezone } : {};
    try {
      $('time').textContent = now.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', ...tz });
      $('date').textContent = now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', ...tz });
    } catch (e) {  // a time zone this WebView doesn't know
      $('time').textContent = now.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    }
  }

  // ---- Remote: Left/Right preview every effect, OK back to live ---------------------------
  const PREVIEWS = [
    { kind: 'clear', phase: 'day', wind: 1, name: 'Clear day' },
    { kind: 'partly', phase: 'dawn', wind: 2, name: 'Partly cloudy dawn' },
    { kind: 'cloudy', phase: 'dusk', wind: 2, name: 'Overcast dusk' },
    { kind: 'clear', phase: 'night', wind: 0, name: 'Clear night' },
    { kind: 'fog', lvl: 'mid', phase: 'day', wind: 2, name: 'Fog' },
    { kind: 'rain', lvl: 'mid', phase: 'day', wind: 3, name: 'Rain' },
    { kind: 'storm', lvl: 'mid', phase: 'day', wind: 4, name: 'Thunderstorm' },
    { kind: 'snow', lvl: 'mid', phase: 'day', wind: 2, name: 'Snow' },
    { kind: 'sleet', lvl: 'mid', phase: 'day', wind: 3, name: 'Sleet' },
    { kind: 'hail', lvl: 'mid', phase: 'day', wind: 2, name: 'Hail' },
    { kind: 'wind', lvl: 'mid', phase: 'day', wind: 7, name: 'Wind' },
  ];
  let previewTimer = 0;
  function preview(step) {
    previewIdx = (previewIdx + step + PREVIEWS.length) % PREVIEWS.length;
    if (previewIdx < 0) previewIdx += PREVIEWS.length;
    const p = PREVIEWS[previewIdx];
    show(p);
    const el = $('preview');
    el.textContent = `Preview: ${p.name}  ·  OK for the live weather`;
    el.classList.add('on');
    clearTimeout(previewTimer);
    previewTimer = setTimeout(live, 60e3);  // back to the real weather after a minute
  }
  function live() {
    previewIdx = -1;
    $('preview').classList.remove('on');
    if (data) show(sceneFromData(data)); else show(fallbackScene());
  }
  if (!screensaver) {
    document.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { preview(1); e.preventDefault(); }
      else if (e.key === 'ArrowLeft') { if (previewIdx < 0) previewIdx = 0; preview(-1); e.preventDefault(); }
    });
  }
  // OK on the remote (LiveActivity): true when it ended a preview, false to let the app open its options.
  window.onOk = () => { if (previewIdx < 0) return false; live(); return true; };

  // ---- Start ------------------------------------------------------------------------------
  tickClock();
  setInterval(tickClock, 15e3);
  if (!PLACE) {
    $('place').textContent = '';
    $('temp').textContent = '';
    $('cond').textContent = screensaver ? 'Open Live Weather to pick a city' : 'Press OK to pick a city';
    show(fallbackScene());
    return;
  }
  $('place').textContent = PLACE.name;
  try {
    const last = JSON.parse(localStorage.getItem('last') || 'null');
    if (last && last.key === CACHE_KEY && Date.now() - last.fetchedAt < 6 * 3600e3) {
      data = last.data; fetchedAt = last.fetchedAt; render();
    }
  } catch (e) {}
  if (!data) show(fallbackScene());
  refresh();
  // The time of day moves on even when the weather doesn't: re-check the sky every 5 minutes.
  setInterval(() => { if (data && previewIdx < 0) show(sceneFromData(data)); updateStatus(); }, 5 * 60e3);
})();
