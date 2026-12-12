// ============================================================
// Monopatí — motor (sense dibuix, per poder-lo provar).
//
// Un noi en monopatí va carrer avall tot sol, cada cop més de pressa.
// Un toc el fa saltar (mantenir el dit el fa saltar més), i a l'aire pot
// fer un segon salt. Ha de saltar els obstacles de terra i els ocells que
// volen baix, passar per sota de les pancartes i dels ocells alts, i pot
// pujar als entarimats (pisos) per agafar-hi caramels.
//
// Coordenades: x d'esquerra a dreta en píxels lògics; les alçades (y) es
// compten des de terra cap amunt. Cada obstacle és una caixa de y1 a y2.
// ============================================================

export const W = 360, H = 300, GROUND = 250;
export const PX = 70, PW = 20, PH = 38;      // el patinador (amb la taula)
export const G = 0.6, G_HOLD = 0.32, JUMP = 9.4, JUMP2 = 8.2, HOLD_MAX = 14;
export const SPEED0 = 4.4, SPEED_MAX = 9.5;
export const PX_PER_M = 30;                  // píxels per metre
export const CANDY_PTS = 10, CANDY_R = 9;
export const BIRD_VX = 1.1;                  // els ocells volen cap a tu

// obstacles de terra (amplada, alçada); la pancarta penja i es passa per sota
export const TYPES = {
  con: { w: 16, h: 22 },
  cons: { w: 46, h: 22 },
  bota: { w: 24, h: 28 },
  banc: { w: 46, h: 18 },
  caixes: { w: 26, h: 44 },
  pancarta: { w: 64, h: 16, base: 48 },
  ocell: { w: 24, h: 14 },
};
export const BIRD_LOW = 10, BIRD_HIGH = 54;  // alçada de la panxa de l'ocell

// generador pseudoaleatori amb llavor (mulberry32)
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createGame(seed = Date.now()) {
  return {
    rand: rng(seed), dist: 0, speed: SPEED0, y: 0, vy: 0, ground: true, floor: 0, jumps: 0, holdT: 0,
    obs: [], plats: [], candies: [], pops: [], got: 0, alive: true, t: 0, next: W + 240, landT: 0,
  };
}

export const metres = (g) => Math.floor(g.dist / PX_PER_M);
export const points = (g) => metres(g) + g.got * CANDY_PTS;
export const minGap = (speed) => speed * 36 + 70;

// Prem (salt o doble salt). Retorna si ha saltat.
export function press(g) {
  if (!g.alive) return false;
  if (g.ground) { g.vy = JUMP; g.ground = false; g.jumps = 1; g.holdT = 0; return true; }
  if (g.jumps < 2) { g.vy = JUMP2; g.jumps = 2; g.holdT = HOLD_MAX; return true; }
  return false;
}

function addObs(g, type, x, base) {
  const t = TYPES[type];
  const o = { type, x, w: t.w, y1: base, y2: base + t.h };
  g.obs.push(o);
  return o;
}
const candy = (g, x, y) => g.candies.push({ x, y });
// filera de caramels a una alçada
function row(g, x, y, n, step = 20) { for (let i = 0; i < n; i++) candy(g, x + i * step, y); }

// Posa el següent element a partir de g.next (coordenada de pantalla).
function spawn(g) {
  const r = g.rand, s = g.speed, mg = minGap(s);
  let x = g.next;
  const roll = r();
  // entarimat (pis): s'hi puja d'un salt o s'hi passa per sota
  if (g.dist > 4500 && roll < 0.13) {
    const w = Math.round(150 + r() * 130), top = Math.round(46 + r() * 22);
    g.plats.push({ x, w, top });
    row(g, x + 26, top + 16, Math.floor((w - 40) / 24), 24);
    g.next = x + w + mg + 40;
    return;
  }
  // a dalt (pancarta o ocell alt): no s'ha de saltar
  if (s > 5.0 && roll < 0.25) {
    x += mg * 0.4;
    const bird = g.dist > 3000 && r() < 0.5;
    const o = addObs(g, bird ? 'ocell' : 'pancarta', x, bird ? BIRD_HIGH : TYPES.pancarta.base);
    if (bird) x += 80;                         // l'ocell s'acosta més de pressa
    row(g, o.x - 10, 14, 3);
    g.next = x + o.w + mg * 1.5;
    return;
  }
  // ocell baix: s'ha de saltar
  if (g.dist > 2400 && roll < 0.37) {
    x += 60;
    const o = addObs(g, 'ocell', x, BIRD_LOW);
    g.next = x + o.w + 90 + mg + r() * mg * 0.8;
    return;
  }
  // obstacle de terra
  const pool = s > 5.6 ? ['con', 'cons', 'bota', 'banc', 'caixes', 'bota', 'con'] : ['con', 'bota', 'banc', 'con', 'bota'];
  const type = pool[Math.floor(r() * pool.length)];
  const o = addObs(g, type, x, 0);
  const h = o.y2;
  const gap = mg + r() * mg * 0.9;
  // caramels: en arc sobre el salt i, sovint, una filera a terra després
  if (r() < 0.75) { candy(g, x + o.w / 2 - 26, h + 30); candy(g, x + o.w / 2, h + 44); candy(g, x + o.w / 2 + 26, h + 30); }
  if (r() < 0.5) row(g, x + o.w + gap * 0.35, 14, 4, 18);
  g.next = x + o.w + gap;
}

function hit(g, o) {
  const x1 = PX + 3, x2 = PX + PW - 3;
  if (x2 <= o.x + 2 || x1 >= o.x + o.w - 2) return false;
  const feet = g.y, head = g.y + PH - 4;
  return feet < o.y2 - 3 && head > o.y1 + 2;
}

// Un pas de 1/60 s. hold: si el dit continua premut.
export function step(g, hold = false) {
  if (!g.alive) return;
  g.t++;
  g.speed = SPEED0 + (SPEED_MAX - SPEED0) * (1 - Math.exp(-g.dist / 40000));
  const s = g.speed;
  g.dist += s;
  if (g.landT) g.landT--;
  for (const o of g.obs) o.x -= s + (o.type === 'ocell' ? BIRD_VX : 0);
  for (const p of g.plats) p.x -= s;
  for (const c of g.candies) c.x -= s;
  g.next -= s;
  // l'entarimat que tens sota els peus
  const plat = g.plats.find(p => PX + PW - 2 > p.x && PX + 2 < p.x + p.w);
  if (g.ground && g.floor > 0 && !(plat && plat.top === g.floor)) {
    g.ground = false; g.vy = 0; g.jumps = 1;   // s'acaba el pis: cau (i encara pot saltar un cop)
  }
  // salt: mantenir el dit mentre puja el fa anar més amunt
  if (!g.ground) {
    const prev = g.y;
    const holding = hold && g.vy > 0 && g.holdT < HOLD_MAX;
    if (holding) g.holdT++;
    g.vy -= holding ? G_HOLD : G;
    g.y += g.vy;
    const land = plat && g.vy <= 0 && prev >= plat.top && g.y <= plat.top ? plat.top : 0;
    if (g.y <= land) { g.y = land; g.floor = land; g.vy = 0; g.ground = true; g.jumps = 0; g.landT = 8; }
  }
  g.obs = g.obs.filter(o => o.x + o.w > -20);
  g.plats = g.plats.filter(p => p.x + p.w > -20);
  while (g.next < W + 10) spawn(g);
  for (const p of g.pops) { p.x -= s; p.t--; }
  g.pops = g.pops.filter(p => p.t > 0);
  // caramels
  const cx = PX + PW / 2, cy = g.y + PH / 2;
  g.candies = g.candies.filter(c => {
    if (c.x < -20) return false;
    if ((c.x - cx) ** 2 + (c.y - cy) ** 2 < (CANDY_R + 14) ** 2) { g.got++; g.pops.push({ x: c.x, y: c.y, t: 18 }); return false; }
    return true;
  });
  if (g.obs.some(o => hit(g, o))) g.alive = false;
}
