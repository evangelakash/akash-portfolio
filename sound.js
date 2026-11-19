/* Sound. Interface cues come from cuelume (MIT, synthesised in the browser, so there are no files to
   download); music is one track per mood, the soul one for reading and the late-night jazz one for the
   house. Both are on unless the visitor turns music off. Browsers only allow sound after the first click,
   tap or key press on a page, so that is when the music fades in. */
import { play, bind, unlock, setVolume } from './vendor/cuelume/index.js';

const HOUSE = document.body.classList.contains('h3-page');
const MOOD = HOUSE ? 'house' : 'text';
// a case study opened inside the house's popup: the house is already playing its own music
const EMBEDDED = window.parent !== window;
const TRACK = { text: 'audio/soul-rnb.m4a', house: 'audio/midnight-club.m4a' }[MOOD];
const LEVEL = { text: 0.3, house: 0.42 }[MOOD];
const PREF = 'akp-music', POS = `akp-music-at-${MOOD}`;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

const local = {
  get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode: the choice lasts this page */ } },
};
const session = {
  get: (k) => { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
  set: (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) { /* fine, the track starts over */ } },
};

/* ---- interface cues -------------------------------------------------------------------------------
   Every link and button gets a cue the moment it is pressed, so nothing needs marking in the HTML.
   This listener is registered before cuelume's own, which is what lets it mark the element in time. */
setVolume(0.5);
const CUES = ['tap', 'select', 'toggle', 'open', 'close', 'navigate'];
const CASE = /(^|\/)(case-study|apb|product-studio|design-system)\.html/;
function mark(el) {
  if (!el || el.closest('.music-toggle') || el.matches('summary')) return;
  if (CUES.some((c) => el.hasAttribute(`data-cuelume-${c}`))) return;
  if (el.closest('.view-toggle')) el.setAttribute('data-cuelume-toggle', '');
  else if (CASE.test(el.getAttribute('href') || '') && !el.closest('.nav')) el.setAttribute('data-cuelume-navigate', '');
  else {
    el.setAttribute('data-cuelume-tap', '');
    if (el.closest('.nav__links, .nav__sheet, .cs-rail, footer')) el.setAttribute('data-cuelume-emphasis', 'subtle');
  }
}
for (const type of ['pointerdown', 'keydown', 'click']) {
  document.addEventListener(type, (e) => {
    const t = e.target;
    if (t && t.closest) mark(t.closest('a[href], button, [role="button"]'));
  }, true);
}
bind();
// the phone menu opens and closes like a drawer
for (const d of document.querySelectorAll('details')) {
  d.addEventListener('toggle', () => play(d.open ? 'open' : 'close', { emphasis: 'subtle' }));
}

/* ---- the beanbag story: each beat of the hover sequence gets its sound ----------------------------
   The beats and their timings live in motion.js and style.css; this only listens for the phase. */
const stack = document.querySelector('.stack[data-phase]');
if (stack) {
  let timers = [];
  const later = (ms, fn) => timers.push(setTimeout(fn, ms));
  const hush = () => { timers.forEach(clearTimeout); timers = []; };
  const keys = (ms) => {                     // he types: light, uneven keystrokes for the length of the beat
    const end = performance.now() + ms;
    const stroke = () => {
      if (performance.now() > end) return;
      play('type', { emphasis: 'subtle', volume: 0.7 });
      later(85 + Math.random() * 130, stroke);
    };
    stroke();
  };
  const BEATS = {
    typing: () => keys(780),
    thinking: () => play('loading', { emphasis: 'subtle' }),
    confused: () => play('warning', { emphasis: 'subtle' }),
    ideas: () => [0, 220, 440, 660].forEach((t) => later(t, () => play('select', { emphasis: 'subtle', direction: 'forward' }))),
    idea: () => play('ready'),
    build: () => keys(1450),
    run: () => [0, 660, 1320, 1990].forEach((t) => later(t, () => play('select', { emphasis: 'subtle', direction: 'forward' }))),
    success: () => play('success'),
  };
  new MutationObserver(() => {
    hush();
    const beat = BEATS[stack.getAttribute('data-phase')];
    if (beat) beat();
  }).observe(stack, { attributes: true, attributeFilter: ['data-phase'] });
}

/* ---- music ------------------------------------------------------------------------------------------
   It tries to start the moment the page loads. Browsers only allow that for a visitor they already trust
   with sound on this site (Chrome: someone who has clicked here before, so the next page and the next
   visit start straight away). Everyone else hears it from their first click, tap or key press. */
const NAME = { text: 'Soul RnB', house: 'Midnight Club' }[MOOD];
let wanted = local.get(PREF) !== 'off';
let audio = null, ctx = null, gain = null, analyser = null, playing = false, elFade = 0;

function makeAudio() {
  if (audio) return;
  audio = new Audio(TRACK);
  audio.loop = true;
  audio.preload = 'auto';
  const at = parseFloat(session.get(POS));
  if (at > 0) audio.addEventListener('loadedmetadata', () => {
    try { audio.currentTime = at % audio.duration; } catch (e) { /* starts from the top */ }
  }, { once: true });
}

// Through Web Audio the track fades smoothly, the house gets its record crackle, and the switch can draw
// the music's real wave. A routed track is silent while its context is suspended, so it is only routed
// into a context that is actually running.
function route(c) {
  ctx = c;
  gain = ctx.createGain();
  gain.gain.value = 0;
  analyser = ctx.createAnalyser();
  analyser.fftSize = 256;
  analyser.smoothingTimeConstant = 0.8;
  audio.volume = 1;
  ctx.createMediaElementSource(audio).connect(gain);
  gain.connect(analyser).connect(ctx.destination);
  if (HOUSE) vinyl(ctx, gain);
}
const AC = window.AudioContext || window.webkitAudioContext;

// faint surface noise with the odd pop: made here, so the house's extra layer costs no download
function vinyl(c, out) {
  const len = c.sampleRate * 4, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    d[i] = (Math.random() * 2 - 1) * 0.06;
    if (Math.random() < 0.00035) d[i] += (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.5);
  }
  const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
  const tone = c.createBiquadFilter(); tone.type = 'bandpass'; tone.frequency.value = 2400; tone.Q.value = 0.5;
  const level = c.createGain(); level.gain.value = 0.16;
  src.connect(tone).connect(level).connect(out);
  src.start();
}

function fade(to, seconds) {
  if (gain) {
    const g = gain.gain, now = ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(to, now + seconds);
    return;
  }
  // no running context: step the element's own volume instead
  clearInterval(elFade);
  const from = audio.volume, steps = Math.max(1, Math.round(seconds * 30));
  let k = 0;
  elFade = setInterval(() => {
    k++;
    audio.volume = Math.min(1, Math.max(0, from + (to - from) * (k / steps)));
    if (k >= steps) clearInterval(elFade);
  }, 1000 / 30);
}

function began() {
  playing = true;
  fade(LEVEL, 2.4);
  paint();
}

// on arrival: allowed only if the browser already trusts this visitor with sound here
async function arrive() {
  if (EMBEDDED || !wanted) return paint();
  makeAudio();
  audio.volume = 0;                          // silent until it is routed and fading in
  try { await audio.play(); } catch (e) { audio.volume = 1; return paint(); }
  if (AC) {
    const c = new AC();
    if (c.state !== 'running') await Promise.race([c.resume().catch(() => {}), new Promise((r) => setTimeout(r, 300))]);
    if (c.state === 'running') route(c); else c.close();
  }
  began();
}

// from a press: the context has to be made inside the gesture itself, so this part stays synchronous
function startNow() {
  if (EMBEDDED || !wanted || playing) return;
  makeAudio();
  if (!ctx && AC) route(new AC());
  if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
  audio.play().then(began, paint);
}

function stop(seconds = 0.6) {
  if (!playing) return;
  playing = false;
  fade(0, seconds);
  setTimeout(() => { if (!playing && audio) audio.pause(); }, seconds * 1000 + 60);
  paint();
}

const remember = () => { if (audio && audio.currentTime) session.set(POS, String(audio.currentTime)); };
addEventListener('pagehide', remember);
setInterval(remember, 4000);

// the first press anywhere is the browser's permission; the switch handles its own
const firstPress = (e) => {
  if (e.target && e.target.closest && e.target.closest('.music-toggle')) return;
  unlock();
  startNow();
};
for (const type of ['pointerdown', 'keydown', 'touchend']) addEventListener(type, firstPress, { capture: true, passive: true });

// a hidden tab goes quiet and picks up again when it comes back
let resumeOnReturn = false;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { resumeOnReturn = playing; stop(0.2); }
  else if (resumeOnReturn && audio) audio.play().then(began, paint);
});

/* ---- the switch: a record that turns while the music plays, and the music's own wave beside it ------
   Hover and the wave's line rearranges itself into words ("MUSIC ON"), letter strokes drawn by that same
   line; let go and it flows back into the wave. */
let toggle = null, canvas = null, pen = null;
const WORDS = { playing: 'MUSIC ON', waiting: 'PLAY MUSIC', off: 'MUSIC OFF' };
function state() { return !wanted ? 'off' : playing ? 'playing' : 'waiting'; }
let shown = null;
function paint() {
  if (!toggle) return;
  const s = state();
  if (hovering && shown && shown !== s) morph = Math.min(morph, 0.4);   // clicked while hovering: re-form the new words
  shown = s;
  toggle.dataset.state = s;
  toggle.setAttribute('aria-pressed', String(playing));
  toggle.setAttribute('aria-label', { playing: 'Music on', waiting: 'Play music', off: 'Music off' }[s]);
  toggle.title = s === 'playing' ? `Now playing: ${NAME}. Click to turn the music off.`
    : s === 'off' ? 'Music is off. Click to play it.' : `Click to play ${NAME}.`;
  wake();
}

// A single-stroke capital for each letter the switch can spell, on a 6 x 10 grid: lists of strokes,
// each a run of points. One line can draw them all; between strokes it lifts and is not drawn.
const ARC = (cx, cy, rx, ry, a0, a1, n = 10) => Array.from({ length: n + 1 }, (_, k) => {
  const a = a0 + (a1 - a0) * (k / n);
  return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
});
const PI = Math.PI;
const GLYPH = {
  M: { w: 6, s: [[[0, 10], [0, 0], [3, 6], [6, 0], [6, 10]]] },
  U: { w: 6, s: [[[0, 0], [0, 7], ...ARC(3, 7, 3, 3, PI, 0, 8).slice(1), [6, 0]]] },
  S: { w: 6, s: [[...ARC(3, 2.6, 2.7, 2.6, -0.15 * PI, -PI, 8), ...ARC(3, 2.6, 2.7, 2.4, PI, 0.5 * PI, 5).slice(1),
    ...ARC(3, 7.4, 2.9, 2.6, -0.5 * PI, 0.5 * PI, 8).slice(1), ...ARC(3, 7.4, 2.9, 2.6, 0.5 * PI, 0.85 * PI, 4).slice(1)]] },
  I: { w: 3, s: [[[0, 0], [3, 0]], [[1.5, 0], [1.5, 10]], [[0, 10], [3, 10]]] },
  C: { w: 6, s: [ARC(3.2, 5, 3, 5, -0.3 * PI, -1.7 * PI, 14)] },
  O: { w: 6, s: [ARC(3, 5, 3, 5, -0.5 * PI, 1.5 * PI, 18)] },
  N: { w: 6, s: [[[0, 10], [0, 0], [6, 10], [6, 0]]] },
  F: { w: 5.5, s: [[[5.5, 0], [0, 0], [0, 10]], [[0, 5], [4.2, 5]]] },
  P: { w: 6, s: [[[0, 10], [0, 0], [3.5, 0], ...ARC(3.5, 2.6, 2.5, 2.6, -0.5 * PI, 0.5 * PI, 8).slice(1), [0, 5.2]]] },
  L: { w: 5.5, s: [[[0, 0], [0, 10], [5.5, 10]]] },
  A: { w: 6, s: [[[0, 10], [3, 0], [6, 10]], [[1.2, 6.4], [4.8, 6.4]]] },
  Y: { w: 6, s: [[[0, 0], [3, 5], [6, 0]], [[3, 5], [3, 10]]] },
};
const N = 180, KERN = 2.4, SPACE = 4;
// lay a word out and resample its strokes into N points; `lift[i]` marks the jump from point i to i+1
function spell(word) {
  const strokes = []; let x = 0;
  for (const ch of word) {
    if (ch === ' ') { x += SPACE; continue; }
    const g = GLYPH[ch];
    for (const st of g.s) strokes.push(st.map(([px, py]) => [px + x, py]));
    x += g.w + KERN;
  }
  const width = x - KERN;
  const lens = strokes.map((st) => st.slice(1).reduce((L, p, k) => L + Math.hypot(p[0] - st[k][0], p[1] - st[k][1]), 0));
  const total = lens.reduce((a, b) => a + b, 0);
  const pts = [], lift = [];
  strokes.forEach((st, si) => {
    const n = si === strokes.length - 1 ? N - pts.length : Math.max(2, Math.round((lens[si] / total) * N));
    for (let k = 0; k < n; k++) {
      const d = (k / (n - 1)) * lens[si];
      let acc = 0, seg = 0;
      while (seg < st.length - 2 && acc + Math.hypot(st[seg + 1][0] - st[seg][0], st[seg + 1][1] - st[seg][1]) < d) {
        acc += Math.hypot(st[seg + 1][0] - st[seg][0], st[seg + 1][1] - st[seg][1]); seg++;
      }
      const a = st[seg], b = st[seg + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = Math.min(1, (d - acc) / L);
      pts.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]);
      lift.push(k === n - 1);                // the last point of a stroke jumps to the next stroke
    }
  });
  return { pts: pts.slice(0, N), lift: lift.slice(0, N), width };
}
const SPELLED = {};
for (const k in WORDS) SPELLED[k] = spell(WORDS[k]);

// the wave: one line whose height follows the music, tapering to nothing at both ends
const WAVE_W = 40, H = 18, PAD = 3, CAP = 9;      // px; CAP is the letters' height
let amp = 0, phase = 0, raf = 0, morph = 0, hovering = false, last = 0;
const bins = new Uint8Array(128);
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
function draw(now) {
  raf = 0;
  if (!pen) return;
  const dt = last ? Math.min(64, now - last) : 16; last = now;
  let level = 0;
  if (playing && analyser) {
    analyser.getByteFrequencyData(bins);
    let sum = 0;
    for (let i = 2; i < 48; i++) sum += bins[i];
    level = sum / (46 * 255);
  }
  const target = playing ? (analyser ? Math.min(1, 0.18 + level * 1.15) : 0.55) : 0;
  amp += (target - amp) * (reduced ? 1 : 0.14);
  phase += reduced ? 0 : 0.1 + level * 0.25;
  morph = reduced ? (hovering ? 1 : 0) : Math.min(1, Math.max(0, morph + (hovering ? 1 : -1) * dt / 460));
  const e = ease(morph);
  const word = SPELLED[state()], k = CAP / 10;
  const textW = word.width * k + PAD * 2;
  const boxW = WAVE_W + (Math.max(WAVE_W, textW) - WAVE_W) * e;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(boxW * dpr)) {
    canvas.width = Math.round(boxW * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = `${boxW}px`;
  }
  pen.setTransform(dpr, 0, 0, dpr, 0, 0);
  pen.clearRect(0, 0, boxW, H);
  pen.strokeStyle = getComputedStyle(toggle).color;
  pen.lineWidth = 1.6;
  pen.lineCap = 'round';
  pen.lineJoin = 'round';
  const top = (H - CAP) / 2;
  const P = new Array(N);
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1), wx = PAD + t * (WAVE_W - PAD * 2);
    const wy = H / 2 + Math.sin(t * PI * 3 + phase) * Math.sin(t * PI) * amp * (H / 2 - 1.6);
    const [lx, ly] = word.pts[i];
    P[i] = [wx + (PAD + lx * k - wx) * e, wy + (top + ly * k - wy) * e];
  }
  // drawn strokes at full ink; the lifts between letters fade out as the words form
  for (const lifted of [false, true]) {
    pen.globalAlpha = lifted ? 1 - e : 1;
    if (!pen.globalAlpha) continue;
    pen.beginPath();
    for (let i = 0; i < N - 1; i++) {
      if (word.lift[i] !== lifted) continue;
      pen.moveTo(P[i][0], P[i][1]);
      pen.lineTo(P[i + 1][0], P[i + 1][1]);
    }
    pen.stroke();
  }
  pen.globalAlpha = 1;
  const moving = playing || amp > 0.01 || (hovering ? morph < 1 : morph > 0);
  if (!reduced && moving) raf = requestAnimationFrame(draw); else last = 0;
}
function wake() { if (pen && !raf) raf = requestAnimationFrame(draw); }

const links = document.querySelector('.nav__links');
if (links && !EMBEDDED) {
  toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'music-toggle';
  toggle.innerHTML =
    '<span class="music-toggle__disc" aria-hidden="true"><svg viewBox="0 0 24 24">'
    + '<g class="music-toggle__spin"><circle class="vinyl" cx="12" cy="12" r="11.5"/>'
    + '<circle class="groove" cx="12" cy="12" r="9"/><circle class="groove" cx="12" cy="12" r="7"/>'
    + '<circle class="label" cx="12" cy="12" r="4.4"/><path class="mark" d="M12 8.6v2"/>'
    + '<circle class="hole" cx="12" cy="12" r=".9"/></g>'
    + '<path class="shine" d="M4.6 8.2a8.6 8.6 0 0 1 3.6-4"/></svg></span>'
    + '<canvas class="music-toggle__wave" aria-hidden="true"></canvas>';
  links.prepend(toggle);
  canvas = toggle.querySelector('canvas');
  pen = canvas.getContext('2d');
  const hover = (on) => () => { hovering = on; wake(); };
  if (matchMedia('(hover: hover)').matches) {
    toggle.addEventListener('pointerenter', hover(true));
    toggle.addEventListener('pointerleave', hover(false));
  }
  toggle.addEventListener('focus', () => { if (toggle.matches(':focus-visible')) { hovering = true; wake(); } });
  toggle.addEventListener('blur', hover(false));
  toggle.addEventListener('click', () => {
    if (wanted && !playing) { startNow(); return; }   // waiting on the browser: this click is the permission
    wanted = !wanted;
    local.set(PREF, wanted ? 'on' : 'off');
    play('toggle', { direction: wanted ? 'forward' : 'back' });
    if (wanted) startNow(); else stop();
    paint();
  });
}

arrive();
