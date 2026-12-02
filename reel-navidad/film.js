// Reel Navidad Look Studio (@lookstudio.ve). 1080x1920, 30 fps, 20 s.
// Pure function of time: window.seek(t) paints frame t (lib/motion.js). No state between frames,
// seeded noise only. Times here are in SECONDS on the 120 bpm grid (1 beat = 0.5 s); HITS are in beats.
// docs/shotlist.md is the plan this file follows.
import * as M from './lib/motion.js';

const { W, H, clamp, lerp, font, layout, glyph, rrect, mulberry32 } = M;

// ---------------------------------------------------------------- brand
const C = { bg: '#0C0B10', ink: '#FFFFFF', sub: '#A9A8B3', card: '#1D1C24', accent: '#FF5B2E' };
const FAM = 'Poppins';
const SAFE = { x: 72, y: 250, r: 930, b: 1490 };   // all text lives here (Instagram UI covers the rest)

// ---------------------------------------------------------------- timing (s)
const T = { s2: 3, s3: 5, s4: 7, s5: 10, s6: 13, s7: 15, s8: 17, end: 20 };
const LEAD = 0.08;   // moves start before the beat: peak speed (and the whoosh peak) lands on the beat frame

const SP = {
  letter: { stiffness: 260, damping: 17 },   // letters rising from their line (~13% overshoot)
  pop: { stiffness: 320, damping: 15 },      // the question: scale pop
  scroll: { stiffness: 190, damping: 25 },   // feed snap, a hair of overshoot
  roll: { stiffness: 230, damping: 20 },     // odometer
  card: { stiffness: 170, damping: 22 },     // flyer card: ~1% overshoot, never climbs onto the text
  move: { stiffness: 140, damping: 18 },     // orange dot travelling to the button
  grow: { stiffness: 200, damping: 19 },     // dot -> pill
  end: { stiffness: 300, damping: 22 },      // end card letters: settle fast so the card holds still
};
const sp = (t, cfg) => M.spring(t, cfg);
// same spring, locked to exactly 1 after `snap` s (tail < 0.3 px): the end card is pixel-still, not just still-looking
const spS = (t, cfg, snap) => (t >= snap ? 1 : M.spring(t, cfg));
const scrollK = (t, t0) => sp(t - (t0 - LEAD), SP.scroll);
function keysSec(t, keys, cfg) {   // chained spring steps (superposed, interruptible)
  let v = keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const k = sp(t - keys[i][0], cfg);
    if (k === 0) break;
    v += (keys[i][1] - keys[i - 1][1]) * k;
  }
  return v;
}

// Every accent: [beat, label, sfx, opts]. sfx.mjs voices them on these exact beats.
const HITS = [
  [6, 'corte: luces fuera, pregunta', 'pop', { pitch: 640, to: 300, len: 0.16, gain: 0.55 }],
  [10, 'scroll a 4 piezas', 'whoosh', { gain: 0.85, len: 0.42, from: 280, to: 2200, pan: -0.15 }],
  [14, 'scroll + contador 4->1', 'whoosh', { gain: 0.85, len: 0.42, from: 340, to: 2600, pan: 0.15 }],
  [20, 'scroll + contador 2', 'whoosh', { gain: 0.85, len: 0.42, from: 300, to: 2300, pan: -0.15 }],
  [26, 'scroll + contador 3 + flyer', 'whoosh', { gain: 0.85, len: 0.42, from: 340, to: 2600, pan: 0.15 }],
  [30, 'scroll + contador 4', 'whoosh', { gain: 0.85, len: 0.42, from: 300, to: 2300, pan: -0.15 }],
  [34, 'cierre: punto -> boton', 'pop', { pitch: 540, to: 270, len: 0.18, gain: 0.55 }],
];

// ---------------------------------------------------------------- copy (exact script, only line breaks added)
const COPY = {
  s1: ['Su tienda ya', 'está decorada', 'para Navidad.'],
  s2: ['¿Y su', 'Instagram?'],
  items: [
    ['piezas para', 'actualizar', 'antes del 24'],          // with the counter's "4" (S3)
    ['Logo con', 'detalle', 'navideño'],                    // 1.
    ['Catálogo de', 'temporada'],                           // 2.
    ['Flyers de productos', 'para regalo'],                 // 3.
    ['Estados con su', 'horario de', 'diciembre'],          // 4.
  ],
  s8: ['Escríbanos y le', 'enviamos su', 'cotización de', 'Navidad.'],
  button: 'WhatsApp +58 412-529 1647',
  handle: '@lookstudio.ve',
};

// ---------------------------------------------------------------- type helpers
// A block: lines laid out per glyph (kerning-aware), spaces dropped from the stagger order.
const BLOCKS = new Map();
function block(ctx, key, lines, size, weight, lineH) {
  if (BLOCKS.has(key)) return BLOCKS.get(key);
  const f = font(size, weight, FAM);
  const glyphs = [];
  const widths = [];
  lines.forEach((str, li) => {
    const L = layout(ctx, str, f);
    widths.push(L.width);
    L.glyphs.forEach((g) => { if (g.ch !== ' ') glyphs.push({ ch: g.ch, cx: g.cx, line: li, idx: glyphs.length }); });
  });
  const B = { f, size, lineH, lines, glyphs, widths };
  BLOCKS.set(key, B);
  return B;
}

// Letters rise out of their own line (clipped to the line box: a reveal, never a fade), staggered,
// each on a spring with overshoot and a small tilt that straightens as it lands.
function drawRise(ctx, B, x, base0, t, t0, o = {}) {
  const { stagger = 0.024, D = B.size * 1.25, color = C.ink, cfg = SP.letter, tilt = 0.12, snap = Infinity, lineGap = 0 } = o;
  for (let li = 0; li < B.lines.length; li++) {
    const base = base0 + li * B.lineH;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, base - B.size * 1.06, W, B.size * 1.06 + B.size * 0.34);
    ctx.clip();
    for (const g of B.glyphs) {
      if (g.line !== li) continue;
      const k = spS(t - (t0 + g.idx * stagger + li * lineGap), cfg, snap);
      if (k <= 0) continue;
      glyph(ctx, g.ch, x + g.cx, base + (1 - k) * D, B.f, color, 1, 1, (1 - k) * tilt);
    }
    ctx.restore();
  }
}

// Letters pop: scale from 0 on a bouncy spring about the glyph's middle, untwisting as they land.
function drawPop(ctx, B, x, base0, t, t0, o = {}) {
  const { stagger = 0.04, color = C.ink, cfg = SP.pop } = o;
  ctx.font = B.f; ctx.fillStyle = color; ctx.textAlign = 'center';
  for (const g of B.glyphs) {
    const k = sp(t - (t0 + g.idx * stagger), cfg);
    if (k <= 0.002) continue;
    const base = base0 + g.line * B.lineH;
    const cy = base - B.size * 0.36;
    ctx.save();
    ctx.translate(x + g.cx, cy + (1 - k) * B.size * 0.35);
    ctx.rotate((1 - k) * -0.4);
    ctx.scale(k, k);
    ctx.fillText(g.ch, 0, base - cy);
    ctx.restore();
  }
}

// ---------------------------------------------------------------- scene 1: Christmas lights (bokeh)
// Out-of-focus string lights: bulbs strung on three drooping wires at three depths, white and grey,
// swaying and drifting slowly. Sprites are pre-rendered discs (bright rim like real lens bokeh).
let SPR = null;
function makeSprite(hex, soft) {
  const R = 128;
  const c = document.createElement('canvas');
  c.width = c.height = R * 2;
  const g = c.getContext('2d');
  const [r, gg, b] = M.hexRgb(hex);
  const col = (a) => `rgba(${r},${gg},${b},${a})`;
  const grad = g.createRadialGradient(R, R, 0, R, R, R);
  if (soft) {
    grad.addColorStop(0, col(0.95)); grad.addColorStop(0.4, col(0.8));
    grad.addColorStop(0.75, col(0.35)); grad.addColorStop(1, col(0));
  } else {
    grad.addColorStop(0, col(0.72)); grad.addColorStop(0.7, col(0.8)); grad.addColorStop(0.85, col(0.97));
    grad.addColorStop(0.92, col(0.5)); grad.addColorStop(1, col(0));
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, R * 2, R * 2);
  return c;
}
const STRANDS = [
  { depth: 0.5, n: 21, r: [17, 24], x0: -60, y0: 120, x1: 1140, y1: 240, sag: 120, soft: false, sway: 6 },
  { depth: 0.62, n: 16, r: [24, 32], x0: 1160, y0: 330, x1: -90, y1: 455, sag: 135, soft: false, sway: 8 },
  { depth: 0.85, n: 11, r: [50, 66], x0: -130, y0: 470, x1: 1210, y1: 300, sag: 255, soft: false, sway: 12 },
  { depth: 1.15, n: 6, r: [135, 195], x0: -210, y0: 1560, x1: 1290, y1: 1700, sag: 160, soft: true, sway: 18 },
];
const BULBS = (() => {
  const R = mulberry32(2412);
  const out = [];
  STRANDS.forEach((s, si) => {
    for (let i = 0; i < s.n; i++) {
      // brightness tiers: a few bright white bulbs, most mid, some dim grey (depth reads from size + level)
      const q = R();
      const tier = q < 0.25 ? [0.62, 0.82, false] : q < 0.7 ? [0.3, 0.48, R() < 0.35] : [0.14, 0.24, true];
      out.push({
        s: si, u: (i + 0.5 + (R() - 0.5) * 0.5) / s.n,
        gray: tier[2], r: lerp(s.r[0], s.r[1], R()), a: lerp(tier[0], tier[1], R()) * (s.soft ? 0.38 : 1),
        p1: R() * 6.28, p2: R() * 6.28, p3: R() * 6.28,
      });
    }
  });
  // two big, very soft discs framing the top corners (closest to the lens)
  out.push({ s: -1, x: 1010, y: 90, gray: false, r: 185, a: 0.1, p1: 1, p2: 2, p3: 3 });
  out.push({ s: -1, x: 40, y: 20, gray: true, r: 150, a: 0.12, p1: 4, p2: 5, p3: 0.5 });
  out.push({ s: -1, x: -40, y: 1320, gray: true, r: 120, a: 0.08, p1: 2, p2: 1, p3: 4 });
  return out;
})();
function drawLights(ctx, t) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const camX = -15 * t, camY = 7 * t;   // slow drift of the whole scene
  for (const b of BULBS) {
    let x, y, depth, soft;
    if (b.s < 0) {
      depth = 1.2; soft = true;
      x = b.x + depth * camX + 10 * Math.sin(6.283 * t / 6 + b.p1);
      y = b.y + depth * camY;
    } else {
      const s = STRANDS[b.s];
      depth = s.depth; soft = s.soft;
      const sag = s.sag * (1 + 0.05 * Math.sin(6.283 * t / 4.4 + depth * 3));
      x = lerp(s.x0, s.x1, b.u) + depth * camX + s.sway * Math.sin(6.283 * t / 5.2 + b.s * 1.3);
      y = lerp(s.y0, s.y1, b.u) + sag * 4 * b.u * (1 - b.u) + depth * camY + 3 * Math.sin(6.283 * t / 3.1 + b.p1);
    }
    const r = b.r * (1 + 0.04 * Math.sin(6.283 * t / 3.7 + b.p2));
    const a = b.a * (0.9 + 0.1 * Math.sin(6.283 * t / 2.6 + b.p3));
    const spr = SPR[(b.gray ? 'g' : 'w') + (soft ? 's' : 'c')];
    ctx.globalAlpha = a;
    ctx.drawImage(spr, x - r, y - r, r * 2, r * 2);
  }
  ctx.restore();
}

// ---------------------------------------------------------------- layout constants
const S1 = { size: 112, lineH: 122, base: 880 };
const S2 = { size: 142, lineH: 150, base: 820 };
const CNT = { size: 400, base: 588, pitch: 390 };            // counter: digits' cap top at ~300
const ITEM = { size: 108, lineH: 116, base: 735, small: 86, smallLineH: 96, smallBase: 713 };   // text under the counter
// item clip top; scroll distances: the next item waits right below (feed), the old one is flicked out
const FEED = { top: 600, P1: 1240, Pin: 520, Pout: 950 };
const CARD = { x: 72, y: 870, h: 620, pad: 14, r: 34, D: 640 };   // flyer card (scene 6)
const END = { size: 100, lineH: 110, base: 500, btnY: 920, btnH: 124, btnText: 54, handleBase: 1138,
  logoW: 320 };

// item i is on screen from START[i] to START[i+1]
const START = [T.s3, T.s4, T.s5, T.s6, T.s7, T.s8];

// counter wheel 1-2-3-4, always rolling up one step (like the feed): 4 (S3) -> 1, 2, 3, 4; then the last
// step has no face (d = 9): the digit leaves and its full stop becomes the button
const FACE = (d) => ((((d - 1) % 4) + 4) % 4) + 1;
const LAST = 8;   // wheel index of the final "4"
const counterV = (t) => keysSec(t, [[0, 4], [T.s4 - LEAD, 5], [T.s5 - LEAD, 6], [T.s6 - LEAD, 7], [T.s7 - LEAD, 8],
  [T.s8 - LEAD, 9]], SP.roll);

// feed offset of the counter + items block during the S2 -> S3 scroll (everything enters from below)
const feedIn = (t) => FEED.P1 * (1 - scrollK(t, T.s3));

function clipRect(ctx, x, y, w, h) { ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); }

let DIGW = null;   // digit advances at the counter size
function digitW(ctx, d) {
  if (!DIGW) {
    const f = font(CNT.size, 700, FAM);
    DIGW = {};
    for (const ch of '0123456789.') DIGW[ch] = layout(ctx, ch, f).width;
  }
  return DIGW[String(d)];
}

// ---------------------------------------------------------------- scenes

function scene1(ctx, t) {
  drawLights(ctx, t);
  const B = block(ctx, 's1', COPY.s1, S1.size, 700, S1.lineH);
  ctx.save();
  clipRect(ctx, SAFE.x, SAFE.y, SAFE.r - SAFE.x, SAFE.b - SAFE.y);
  drawRise(ctx, B, SAFE.x, S1.base, t, -0.3, { stagger: 0.026, lineGap: 0.06 });
  ctx.restore();
}

function scene2(ctx, t) {
  const B = block(ctx, 's2', COPY.s2, S2.size, 700, S2.lineH);
  const off = -FEED.P1 * scrollK(t, T.s3);
  if (S2.base + off + S2.lineH + 60 < SAFE.y) return;
  ctx.save();
  clipRect(ctx, 0, SAFE.y, W, SAFE.b - SAFE.y);
  drawPop(ctx, B, SAFE.x, S2.base + off, t, T.s2 - 0.12, { stagger: 0.038 });
  ctx.restore();
}

// the orange counter: an odometer window that stays put while the feed scrolls beneath it
function counter(ctx, t) {
  if (t < T.s3 - 0.2) return;
  const v = counterV(t);
  const yo = t < T.s4 ? feedIn(t) : 0;
  // the digit also rises in its window as it arrives with the feed (scene 3)
  const rise = t < T.s4 ? (1 - sp(t - (T.s3 - LEAD + 0.02), SP.letter)) * CNT.size * 0.5 : 0;
  const base = CNT.base + yo;
  const f = font(CNT.size, 700, FAM);
  ctx.save();
  const wTop = Math.max(SAFE.y, base - CNT.size * 0.86);
  clipRect(ctx, 0, wTop, W, base + 8 - wTop);
  for (let d = Math.floor(v) - 1; d <= Math.ceil(v) + 1; d++) {
    if (d < 4 || d > LAST) continue;
    const face = FACE(d);
    const dy = (d - v) * CNT.pitch;
    if (Math.abs(dy) >= CNT.pitch) continue;
    glyph(ctx, String(face), SAFE.x + digitW(ctx, face) / 2, base + dy + rise, f, C.accent);
  }
  ctx.restore();
  // the full stop: rises in with "1." and later leaves to become the button (scene 8)
  if (t >= T.s4 - LEAD && t < T.s8 - LEAD) {
    const lo = Math.floor(v);
    const adv = lerp(digitW(ctx, FACE(lo)), digitW(ctx, FACE(Math.min(LAST, lo + 1))), v - lo);
    const k = sp(t - (T.s4 + 0.12), SP.letter);
    ctx.save();
    clipRect(ctx, 0, base - CNT.size * 0.86, W, CNT.size * 0.86 + 8);
    glyph(ctx, '.', SAFE.x + adv + digitW(ctx, '.') / 2, base + (1 - k) * CNT.size * 0.45, f, C.accent);
    ctx.restore();
  }
}

// item i's text block (+ the flyer card for item 3), scrolling like a feed under the counter
function item(ctx, t, i, IMG) {
  const t0 = START[i], t1 = START[i + 1];
  if (t < t0 - 0.1 || t > t1 + 0.9) return;
  const small = i === 3;
  const B = block(ctx, `item${i}`, COPY.items[i], small ? ITEM.small : ITEM.size, 600, small ? ITEM.smallLineH : ITEM.lineH);
  const offIn = i === 0 ? feedIn(t) : FEED.Pin * (1 - scrollK(t, t0));
  const offOut = -FEED.Pout * scrollK(t, t1);
  const off = offIn + offOut;
  ctx.save();
  clipRect(ctx, 0, FEED.top, W, SAFE.b - FEED.top);   // the feed slides under the counter, never over it
  if (i === 3 && IMG.flyer) flyerCard(ctx, t, off, IMG.flyer);
  drawRise(ctx, B, SAFE.x, (small ? ITEM.smallBase : ITEM.base) + off, t, t0 - 0.1, { stagger: 0.014, D: B.size * 1.4 });
  ctx.restore();
}

function flyerCard(ctx, t, off, img) {
  const k = sp(t - T.s6, SP.card);
  const y = CARD.y + off + (1 - k) * CARD.D;
  const ih = CARD.h - CARD.pad * 2, iw = ih * (img.width / img.height);
  const w = iw + CARD.pad * 2;
  if (y > SAFE.b) return;
  rrect(ctx, CARD.x, y, w, CARD.h, CARD.r);
  ctx.fillStyle = C.card;
  ctx.fill();
  ctx.save();
  rrect(ctx, CARD.x + CARD.pad, y + CARD.pad, iw, ih, CARD.r - CARD.pad + 6);
  ctx.clip();
  ctx.drawImage(img, CARD.x + CARD.pad, y + CARD.pad, iw, ih);
  ctx.restore();
}

let DOT = null;
function dotGeom(ctx) {
  if (!DOT) {
    ctx.save();
    ctx.font = font(CNT.size, 700, FAM); ctx.textAlign = 'left';
    const m = ctx.measureText('.');
    ctx.restore();
    const inkL = -m.actualBoundingBoxLeft, inkR = m.actualBoundingBoxRight;
    DOT = { dx: (inkL + inkR) / 2 - m.width / 2, cy: -(m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2,
      r: (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) / 2 };
  }
  return DOT;
}

// scene 8: the orange full stop of "4." travels down and stretches into the WhatsApp button
function endCard(ctx, t, IMG) {
  if (t < T.s8 - LEAD) return;
  const f = font(CNT.size, 700, FAM);
  const fb = font(END.btnText, 600, FAM);
  const btnL = layout(ctx, COPY.button, fb);
  const padX = 42;   // 54 px label + padding = 855 px: ends at x 927, inside 930
  const btnW = btnL.width + padX * 2, btnH = END.btnH;
  const btnCY = END.btnY + btnH / 2;

  // where the full stop sits at the end of scene 7 (after "4"): its real ink, so the swap is invisible
  const D = dotGeom(ctx);
  const dotR = D.r;
  const sx = SAFE.x + digitW(ctx, 4) + digitW(ctx, '.') / 2 + D.dx, sy = CNT.base + D.cy;
  const tx = SAFE.x + btnH / 2, ty = btnCY;
  // the digit rolls out on the beat; the dot waits a beat-fraction for the text to clear, then drops
  const m = spS(t - (T.s8 + 0.06), SP.move, 0.8);
  const mx = spS(t - (T.s8 + 0.04), { stiffness: 190, damping: 21 }, 0.8);   // x leads, y follows: a slight arc
  const cx = lerp(sx, tx, mx), cy = lerp(sy, ty, m);
  const g = spS(t - (T.s8 + 0.24), SP.grow, 0.6);        // diameter -> button height
  const e = spS(t - (T.s8 + 0.34), { stiffness: 190, damping: 20 }, 0.8);  // stretch to full width
  const h = lerp(dotR * 2, btnH, g);
  const w = lerp(h, btnW, e);
  const x0 = cx - h / 2;
  rrect(ctx, x0, cy - h / 2, w, h, h / 2);
  ctx.fillStyle = C.accent;
  ctx.fill();

  // button label rises inside the pill
  if (t > T.s8 + 0.4) {
    ctx.save();
    rrect(ctx, x0, cy - h / 2, w, h, h / 2);
    ctx.clip();
    const B = block(ctx, 'btn', [COPY.button], END.btnText, 600, 60);
    drawRise(ctx, B, x0 + padX, btnCY + END.btnText * 0.36, t, T.s8 + 0.44, { stagger: 0.01, D: 70, color: C.bg, cfg: SP.end, tilt: 0.08, snap: 0.55 });
    ctx.restore();
  }

  // headline
  const HB = block(ctx, 's8', COPY.s8, END.size, 600, END.lineH);
  drawRise(ctx, HB, SAFE.x, END.base, t, T.s8 - 0.08, { stagger: 0.014, cfg: SP.end, snap: 0.55 });
  // handle
  const hb = block(ctx, 'handle', [COPY.handle], 56, 500, 66);
  drawRise(ctx, hb, SAFE.x, END.handleBase, t, T.s8 + 0.55, { stagger: 0.012, color: C.sub, cfg: SP.end, D: 70, snap: 0.55 });
  // logo: real file, untouched (no stretch, no effect), rises from behind its own baseline
  if (IMG.logo) {
    const lw = END.logoW, lh = lw * (IMG.logo.height / IMG.logo.width);
    const ly = SAFE.b - lh;
    const k = spS(t - (T.s8 + 0.65), SP.end, 0.55);
    ctx.save();
    clipRect(ctx, 0, ly - 30, W, lh + 30);
    ctx.drawImage(IMG.logo, SAFE.x, ly + (1 - k) * (lh + 10), lw, lh);
    ctx.restore();
  }
}

// ---------------------------------------------------------------- film

M.film({
  fonts: [font(100, 400, FAM), font(100, 500, FAM), font(100, 600, FAM), font(100, 700, FAM)],
  images: { logo: 'assets/logo-lookstudio.png', flyer: 'assets/flyer-ejemplo.png' },
  hits: HITS,
  samples: 12,
  init() {
    SPR = { wc: makeSprite(C.ink, false), ws: makeSprite(C.ink, true), gc: makeSprite(C.sub, false), gs: makeSprite(C.sub, true) };
  },
  draw(ctx, u, t, IMG) {
    M.fill(ctx, C.bg);
    if (t < T.s2) { scene1(ctx, t); return; }
    ctx.save();
    clipRect(ctx, SAFE.x, SAFE.y, SAFE.r - SAFE.x, SAFE.b - SAFE.y);   // text safe area, exact
    if (t < T.s3 + 0.9) scene2(ctx, t);
    for (let i = 0; i < 5; i++) item(ctx, t, i, IMG);
    if (t < T.s8 + 0.6) counter(ctx, t);
    endCard(ctx, t, IMG);
    ctx.restore();
  },
});
