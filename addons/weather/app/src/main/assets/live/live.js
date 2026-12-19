/* The live background: WeatherActivity calls scene({code, phase, windKmh, windFrom}) with each reading. */
(function () {
  'use strict';
  // Canvas pixels per CSS pixel. A 1080p TV UI is 960x540 CSS px, so 0.75 draws 720x405 and scales it up:
  // soft weather looks the same and a slow TV keeps 30-40 fps (TCL BeyondTV2, Android 9).
  const RENDER_DPR = 0.75;
  try { Object.defineProperty(window, 'devicePixelRatio', { get: () => RENDER_DPR }); } catch (e) {}

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const LEVELS = ['low', 'mid', 'high'];
  const MAX = 'mid';                 // never 'high' on a TV
  const cap = (l) => LEVELS[Math.min(LEVELS.indexOf(l), LEVELS.indexOf(MAX))];

  // WMO code -> effect and strength. Codes are already corrected to snow near freezing by Forecast.snowIfCold.
  function kindOf(code) {
    if (code <= 1) return ['clear'];
    if (code === 2) return ['partly'];
    if (code === 3) return ['cloudy'];
    if (code === 45 || code === 48) return ['fog', 'mid'];
    if (code === 51 || code === 53 || code === 61 || code === 80) return ['rain', 'low'];
    if (code === 55 || code === 63 || code === 81) return ['rain', 'mid'];
    if (code === 65 || code === 82) return ['rain', 'high'];
    if (code === 56 || code === 66) return ['sleet', 'low'];
    if (code === 57 || code === 67) return ['sleet', 'mid'];
    if (code === 71 || code === 77 || code === 85) return ['snow', 'low'];
    if (code === 73 || code === 86) return ['snow', 'mid'];
    if (code === 75) return ['snow', 'high'];
    if (code === 95) return ['storm', 'mid'];
    if (code === 96 || code === 99) return ['hail', 'mid'];
    return ['cloudy'];
  }

  let current = null;

  function build(s) {
    const canvas = document.createElement('canvas');
    document.getElementById('stage').appendChild(canvas);
    const lvl = cap(s.lvl || 'mid'), w = s.wind;
    let fx;
    switch (s.kind) {
      case 'rain':  fx = new RainEffect(canvas, { angle: clamp(w * 4, -40, 40), intensity: lvl, thunder: false }); break;
      case 'storm': fx = new RainEffect(canvas, { angle: clamp(w * 4, -40, 40), intensity: lvl, thunder: true }); break;
      case 'snow':  fx = new SnowEffect(canvas, { wind: w, intensity: lvl, settle: true }); break;
      case 'sleet': fx = new SleetEffect(canvas, { wind: w, intensity: lvl, slush: true }); break;
      case 'hail':  fx = new HailEffect(canvas, { wind: w, intensity: lvl, thunder: true }); break;
      case 'fog':   fx = new FogEffect(canvas, { wind: clamp(w || 2, -10, 10), intensity: lvl, sun: s.phase === 'day' }); break;
      case 'wind':  fx = new WindEffect(canvas, { wind: w >= 0 ? Math.max(w, 5) : Math.min(w, -5), intensity: lvl, leaves: true }); break;
      default:
        fx = new SkyEffect(canvas, { wind: w, phase: s.phase, mode: s.kind, intensity: 'low', birds: s.phase === 'day' });
    }
    return { fx, canvas };
  }

  window.scene = function (r) {
    let [kind, lvl] = kindOf(r.code);
    const phase = ['dawn', 'day', 'dusk', 'night'].includes(r.phase) ? r.phase : 'day';
    // Strong wind over a dry sky shows as wind.
    if (r.windKmh >= 35 && (kind === 'clear' || kind === 'partly' || kind === 'cloudy')) { kind = 'wind'; lvl = 'mid'; }
    // The wind blows FROM windFrom; its east-west part, positive to the right (east), on the effects' -10..10.
    const u = -Math.sin((r.windFrom * Math.PI) / 180) * r.windKmh;
    const s = { kind, lvl, phase, wind: clamp(Math.round(u / 4), -10, 10) };
    const key = [s.kind, s.lvl, s.phase, s.wind].join('|');
    if (current && current.key === key) return;
    let next;
    try { next = build(s); } catch (e) { return; }
    next.key = key;
    const old = current;
    current = next;
    requestAnimationFrame(() => requestAnimationFrame(() => next.canvas.classList.add('on')));
    if (old) setTimeout(() => { try { old.fx.destroy(); } catch (e) {} old.canvas.remove(); }, 1800);
  };
})();
