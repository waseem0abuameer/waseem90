const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TAU = Math.PI * 2;
const $ = (s) => document.querySelector(s);
const BLACK = '#141417';
const INKS = [[255, 45, 142], [214, 0, 156], [106, 28, 255], [43, 75, 255], [25, 200, 255]];

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t) => t * t * (3 - 2 * t);

// Pointer and scroll, eased every frame so nothing snaps.
const goal = { x: 0, y: 0, scroll: scrollY };
const now = { x: 0, y: 0, scroll: scrollY };
if (!still) {
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    goal.x = (e.clientX / innerWidth) * 2 - 1;
    goal.y = (e.clientY / innerHeight) * 2 - 1;
  }, { passive: true });
  document.addEventListener('pointerleave', () => { goal.x = goal.y = 0; });
}

/** Size a canvas to its box and return a context in CSS pixels. */
function fit(canvas, maxDpr = 2) {
  const dpr = Math.min(devicePixelRatio || 1, maxDpr);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const g = canvas.getContext('2d');
  g.scale(dpr, dpr);
  return { g, w, h };
}

const cubic = (a, b, c, d) => (t) => {
  const u = 1 - t;
  return [0, 1].map((i) => u ** 3 * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t ** 3 * d[i]);
};

function ink(p, light) {
  const x = Math.min(0.9999, Math.max(0, p)) * (INKS.length - 1);
  const i = Math.floor(x), f = x - i;
  const c = INKS[i].map((v, n) => {
    const base = v + (INKS[i + 1][n] - v) * f;
    return Math.round(light < 1 ? base * light : base + (255 - base) * (light - 1));
  });
  return `rgb(${c})`;
}

/** A strip of silk: a small mesh that follows a path, twists, and catches light. */
function silk(g, path, width, turns, time, shift = 0) {
  const N = 110, M = 22;
  const rows = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const [x, y] = path(t), [x2, y2] = path(t + 0.004);
    const len = Math.hypot(x2 - x, y2 - y) || 1;
    const nx = -(y2 - y) / len, ny = (x2 - x) / len;
    const a = 0.5 + t * turns + 0.35 * Math.sin(time * 0.5 + t * 4);
    const s = width(t);
    const row = [];
    for (let j = 0; j <= M; j++) {
      const u = (j / M) * 2 - 1;
      const d = s * (u * Math.cos(a) + 0.42 * (1 - u * u) * Math.sin(a));
      row.push([x + nx * d, y + ny * d]);
    }
    rows.push({ row, a, t });
  }
  g.lineWidth = 0.8;
  for (let i = 0; i < N; i++) {
    const { row, a, t } = rows[i], next = rows[i + 1].row;
    // Paint the far edge first, so folds overlap the right way round.
    const back = Math.sin(a) > 0;
    for (let n = 0; n < M; n++) {
      const j = back ? n : M - 1 - n;
      const u = (j / M) * 2 - 1;
      const shine = Math.cos(a + u * 1.3);
      g.fillStyle = g.strokeStyle = ink(shift + t * 0.62 + u * 0.2 + 0.18, 0.5 + 0.55 * Math.abs(shine) + 0.32 * Math.max(0, shine) ** 8);
      g.beginPath();
      g.moveTo(...row[j]); g.lineTo(...row[j + 1]); g.lineTo(...next[j + 1]); g.lineTo(...next[j]);
      g.closePath();
      g.fill();
      g.stroke();
    }
  }
}

/* ---------- Hero and contact ---------- */
const hero = { canvas: $('.ground'), seen: true };
const wave = { canvas: $('.wave'), seen: false };

function setupHero() {
  Object.assign(hero, fit(hero.canvas, 1.5));
  const { w, h } = hero;
  const small = hero.small = w < 736;
  hero.floor = small ? $('.portrait').getBoundingClientRect().bottom - hero.canvas.getBoundingClientRect().top : h;
  const f = hero.floor;
  hero.edge = small
    ? cubic([w * 0.7, -30], [w * 1.12, f * 0.32], [w * 0.62, f * 0.6], [w * 1.0, f + 30])
    : cubic([w * 0.37, -40], [w * 0.56, h * 0.32], [w * 0.31, h * 0.62], [w * 0.47, h + 40]);

  if (small) return;
  const { g } = fit($('.tail'), 1);
  const tail = cubic([w * 1.05, h * 0.3], [w * 0.99, h * 0.62], [w * 0.95, h * 0.86], [w * 0.78, h + 80]);
  silk(g, tail, () => w * 0.055, 1.2, 0);
}

/** The path, pulled sideways where the pointer is and carried along by scroll. */
const bend = (path, dx, dy, pull) => (t) => {
  const [x, y] = path(t);
  const near = Math.exp(-(((t - (now.y + 1) / 2) / 0.28) ** 2));
  return [x + dx + now.x * pull * near, y + dy];
};

const scene = $('.scene'), shot = $('.portrait img'), night = $('.portrait .black'), seam = $('.seam'), copy = $('.note-text'), second = $('.second');

function drawHero(time) {
  const { g, w, h, floor, small } = hero;
  const run = scene.offsetHeight - h;
  const p = small || still ? 0 : clamp((now.scroll - scene.offsetTop) / (run * 0.85));
  const sweep = ease(clamp(p * 1.35));
  const edge = bend(hero.edge, sweep * w * 0.78, 0, small ? 0 : w * 0.05);
  const spin = time + now.scroll * 0.004;
  g.clearRect(0, 0, w, h);
  g.save();
  g.beginPath();
  g.rect(0, 0, w, floor);
  g.clip();
  g.fillStyle = BLACK;
  g.beginPath();
  g.moveTo(0, 0);
  for (let i = 0; i <= 80; i++) g.lineTo(...edge(i / 80));
  g.lineTo(0, floor);
  g.fill();
  silk(g, edge, (t) => (small ? w * 0.13 : w * 0.062) * (0.75 + 0.25 * Math.cos(t * TAU)), 3.6, spin);
  g.restore();
  if (still) return;
  const lift = small ? now.scroll * 0.06 : 0;
  const pose = `perspective(1100px) translate3d(${now.x * -14}px, ${Math.max(0, now.y * 6) + lift}px, 0) rotateY(${now.x * 5}deg) scale(${1 + sweep * 0.07})`;
  shot.style.transform = night.style.transform = pose;
  // The suit is wiped away to the black turtleneck along a slanted, glowing seam.
  const wipe = small ? 0 : ease(clamp((p - 0.3) / 0.42));
  const top = 112 - wipe * 124, foot = top - 12;
  shot.style.clipPath = wipe ? `polygon(-5% -5%, ${top}% -5%, ${foot}% 100%, -5% 100%)` : 'none';
  night.style.clipPath = `polygon(${top}% -5%, 130% -5%, 130% 100%, ${foot}% 100%)`;
  const box = shot.parentElement;
  seam.style.left = `${(top + foot) / 2}%`;
  seam.style.transform = `translate3d(${now.x * -14}px, 0, 0) rotate(${Math.atan2(box.offsetWidth * 0.12, box.offsetHeight)}rad)`;
  seam.style.opacity = Math.min(1, Math.sin(Math.PI * wipe) * 2.2);
  if (small) { copy.style.cssText = second.style.cssText = ''; return; }
  const gone = ease(clamp(p * 3.2));
  copy.style.transform = `translate3d(${now.x * 8 + gone * 90}px, ${now.y * 5}px, 0)`;
  copy.style.opacity = 1 - gone;
  copy.style.visibility = gone === 1 ? 'hidden' : '';
  const come = ease(clamp((p - 0.5) * 2.6));
  second.style.opacity = come;
  second.style.transform = `translate3d(${(1 - come) * 80 + now.x * 8}px, -50%, 0)`;
}

function setupWave() {
  Object.assign(wave, fit(wave.canvas, 1.5));
  const { w, h } = wave;
  wave.path = cubic([-60, h * 0.85], [w * 0.35, -h * 0.25], [w * 0.6, h * 1.35], [w + 60, h * 0.2]);
}
function drawWave(time) {
  const { g, w, h, path } = wave;
  g.clearRect(0, 0, w, h);
  silk(g, (t) => { const [x, y] = path(t); return [x, y + now.y * h * 0.16 * Math.exp(-(((t - (now.x + 1) / 2) / 0.22) ** 2))]; }, () => h * 0.24, 4.4, time + now.scroll * 0.004);
}

/* ---------- Payment flows ---------- */
const flows = [...document.querySelectorAll('[data-flow]')].map((canvas) => ({ canvas, seen: false }));
function setupFlow(f) {
  const { g, w, h } = fit(f.canvas);
  const grad = g.createLinearGradient(0, 0, w, 0);
  INKS.forEach((c, i) => grad.addColorStop(i / (INKS.length - 1), `rgb(${c})`));
  Object.assign(f, { g, w, h, grad });
}

/** How far the strands are pushed at x: pointer, plus the swell under each payment. */
function drawFlow(f, time) {
  const { g, w, h, grad } = f;
  const mid = h / 2;
  const drift = time * 0.5 + now.scroll * 0.006;
  f.push += ((f.mouse ? 1 : 0) - f.push) * 0.12;
  f.sent = f.sent.filter((s) => time - s < 2.4);
  const heads = f.sent.map((s) => (time - s) / 2.4);
  const swell = (t) => heads.reduce((sum, p) => sum + Math.exp(-(((t - ease(p)) / 0.06) ** 2)), 0);
  const shove = (t, y) => {
    if (f.push < 0.01) return 0;
    const dx = t * w - f.mx, dy = y - f.my;
    return f.push * 26 * Math.sign(dy || 1) * Math.exp(-(dx * dx) / 5000 - (dy * dy) / 1800);
  };
  g.clearRect(0, 0, w, h);
  g.strokeStyle = grad;
  g.lineWidth = 1.1;
  g.globalAlpha = 0.85;
  const strand = (N, amp, y1, turns) => {
    for (let k = 0; k < N; k++) {
      const phase = (k / N) * TAU + drift;
      g.beginPath();
      for (let i = 0; i <= 120; i++) {
        const t = i / 120;
        const y = mid + (y1 - mid) * ease(t) + amp(t) * (1 + 0.35 * swell(t)) * Math.sin(t * TAU * turns + phase);
        g.lineTo(8 + t * (w - 16), y + shove(t, y));
      }
      g.stroke();
    }
  };
  strand(24, (t) => h * 0.34 * Math.sin(Math.PI * t), mid, 1.5);

  g.globalAlpha = 1;
  g.fillStyle = '#fff';
  const put = (t, y, r) => { g.beginPath(); g.arc(8 + t * (w - 16), y, r, 0, TAU); g.fill(); };
  const travel = (p, r) => {
    const t = ease(p);
    put(t, mid - h * 0.18 * Math.sin(Math.PI * t), r);
  };
  const idle = (time % 4) / 4;
  travel(idle, 4);
  put(1 - ease(idle), mid + h * 0.18 * Math.sin(Math.PI * ease(idle)), 4);
  heads.forEach((p) => travel(p, 8));
}

flows.forEach((f) => {
  Object.assign(f, { push: 0, sent: [], mx: 0, my: 0, mouse: false });
  f.canvas.addEventListener('pointermove', (e) => { f.mx = e.offsetX; f.my = e.offsetY; f.mouse = true; });
  f.canvas.addEventListener('pointerleave', () => { f.mouse = false; });
  const send = () => {
    f.sent.push(performance.now() / 1000);
    if (still) f.draw(performance.now() / 1000 + 1.2);
  };
  f.canvas.addEventListener('click', send);
  f.canvas.closest('.rail').querySelector('.send').addEventListener('click', send);
});

/* ---------- Company marks ----------
   One cloud of particles that flies from one company's logo to the next. A company
   without a logo gets a drifting ribbon. The real logo is drawn once a flight lands. */
const DOTS = 3400, FLIGHT = 1.15;
const marks = { canvas: $('.marks'), seen: false, at: -1, start: -9, sets: [] };
const dots = Array.from({ length: DOTS }, () => ({ x: 0, y: 0, fx: 0, fy: 0, was: '#6a1cff', wait: Math.random() * 0.35, a: Math.random() * TAU, r: 0.3 + Math.random() }));
function setupMarks() {
  if (!marks.canvas.offsetWidth) { marks.w = 0; return; }
  Object.assign(marks, fit(marks.canvas));
  const { w, h } = marks;
  marks.sets = jobs.map((li) => {
    const img = li.querySelector('.logo');
    if (!img) return null;
    if (!img.complete || !img.naturalWidth) { img.addEventListener('load', setupMarks, { once: true }); return null; }
    const k = Math.min((w * 0.98) / img.naturalWidth, (h * 0.62) / img.naturalHeight, img.src.endsWith('.svg') ? 9 : 1.7);
    const bw = Math.round(img.naturalWidth * k), bh = Math.round(img.naturalHeight * k), top = Math.round(h - bh - h * 0.1);
    const c = document.createElement('canvas');
    c.width = bw; c.height = bh;
    const q = c.getContext('2d', { willReadFrequently: true });
    q.drawImage(img, 0, 0, bw, bh);
    const px = q.getImageData(0, 0, bw, bh).data, hits = [];
    for (let i = 0; i < bw * bh; i++) if (px[i * 4 + 3] > 130) hits.push(i);
    const spots = dots.map(() => {
      const i = hits[Math.floor(Math.random() * hits.length)];
      return [i % bw, top + Math.floor(i / bw), `rgb(${px[i * 4]},${px[i * 4 + 1]},${px[i * 4 + 2]})`];
    });
    return { img, bw, bh, top, spots, size: Math.max(1.4, Math.min(2.6, Math.sqrt(hits.length / DOTS) * 1.15)) };
  });
}
const RIBBON = ['#ff2d8e', '#d6009c', '#9a10d0', '#6a1cff', '#2b4bff', '#19a8f0'];
function drawMarks(time) {
  const { g, w, h, sets } = marks;
  if (!w) return;
  if (marks.want !== marks.at) {
    for (const d of dots) { d.fx = d.x; d.fy = d.y; d.was = d.c || d.was; }
    marks.at = marks.want; marks.start = time;
  }
  const set = sets[marks.at], t = (time - marks.start) / FLIGHT;
  g.clearRect(0, 0, w, h);
  const solid = set ? clamp((t - 1) * 4) : 0;
  if (solid < 1) {
    const s = set ? set.size : 2;
    g.globalAlpha = 1 - solid;
    dots.forEach((d, i) => {
      let x, y, c;
      if (set) [x, y, c] = set.spots[i];
      else {
        const u = i / DOTS, v = Math.sin(d.a);
        x = u * w; y = h * 0.6 + Math.sin(u * 7 + time * 0.9) * h * 0.13 + v * h * 0.13 * Math.cos(u * 5 - time * 0.6);
        c = RIBBON[Math.floor(u * RIBBON.length)];
      }
      const k = ease(clamp((t - d.wait) / 0.65)), arc = Math.sin(Math.PI * k) * h * 0.3 * d.r;
      d.x = d.fx + (x - d.fx) * k + Math.cos(d.a + k * 2) * arc;
      d.y = d.fy + (y - d.fy) * k + Math.sin(d.a + k * 2) * arc;
      d.c = k > 0.5 ? c : d.was;
      g.fillStyle = d.c;
      g.fillRect(d.x, d.y, s, s);
    });
  }
  if (solid) { g.globalAlpha = solid; g.drawImage(set.img, 0, set.top, set.bw, set.bh); }
  g.globalAlpha = 1;
}

/* ---------- Scroll-linked type and timeline ---------- */
const heads = [...document.querySelectorAll('h2')];
const career = $('.career'), jobs = [...$('.jobs').children];
// Same condition as the pinned layout in style.css.
const pinned = matchMedia('(min-width:60.01rem) and (min-height:32rem) and (prefers-reduced-motion:no-preference)');
jobs.forEach((li, i) => li.addEventListener('click', () => {
  if (pinned.matches) scrollTo({ top: career.offsetTop + (career.offsetHeight - innerHeight) * (i + 0.5) / jobs.length });
}));
function onScroll() {
  const vh = innerHeight;
  for (const el of heads) {
    const r = el.getBoundingClientRect();
    if (r.bottom < 0 || r.top > vh) continue;
    el.style.setProperty('--stretch', `${62 + 56 * ease(clamp((vh - r.top) / (vh * 0.55)))}%`);
  }
  const box = career.getBoundingClientRect();
  if (box.bottom < 0 || box.top > vh) return;
  const at = Math.floor(clamp(-box.top / (box.height - vh), 0, 0.999) * jobs.length);
  marks.want = at;
  jobs.forEach((li, i) => li.classList.toggle('on', pinned.matches ? i === at : li.getBoundingClientRect().top < vh * 0.72));
}
if (still) jobs.forEach((li) => li.classList.add('on'));

/* ---------- Run ---------- */
hero.draw = drawHero;
wave.draw = drawWave;
flows.forEach((f) => { f.draw = (time) => drawFlow(f, time); });
marks.draw = drawMarks;
marks.want = 0;
const scenes = [hero, wave, marks, ...flows];

function setup() {
  setupHero();
  setupWave();
  setupMarks();
  flows.forEach(setupFlow);
  scenes.forEach((s) => s.draw(1.4));
}
setup();

if (!still) {
  const watch = new IntersectionObserver((list) => {
    for (const e of list) scenes.find((s) => s.canvas === e.target).seen = e.isIntersecting;
  });
  scenes.forEach((s) => watch.observe(s.canvas));
  let last = 0;
  const loop = (ms) => {
    if (ms - last > 15) {
      const k = 1 - Math.exp(-(ms - last) / 110);
      last = ms;
      goal.scroll = scrollY;
      for (const key in now) now[key] += (goal[key] - now[key]) * k;
      onScroll();
      for (const s of scenes) if (s.seen) s.draw(ms / 1000);
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

let lastWidth = innerWidth, timer;
addEventListener('resize', () => {
  if (innerWidth === lastWidth) return; // mobile address bar
  lastWidth = innerWidth;
  clearTimeout(timer);
  timer = setTimeout(setup, 120);
});
