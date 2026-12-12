// ============================================================
// Carrerons — motor (sense dibuix, per poder-lo provar).
//
// Corres carrer amunt pel barri vell en festes, en tres carrils. Lliscant
// el dit canvies de carril, saltes o t'ajups. Les tanques se salten, per
// sota les pancartes baixes s'hi passa ajupit i les parades de fira
// t'obliguen a canviar de carril. Els caramels donen punts.
//
// Món: x lateral (carrils a LANE_X), y alçada, z distància davant teu (el
// jugador és a z = 0). Unitats: 1 = 1 metre.
// ============================================================

export const LANE_X = [-0.8, 0, 0.8];
export const VIEW = 60;                    // fins on es veu (i on neixen les coses)
export const S0 = 0.2, SMAX = 0.42;        // metres per pas (1/60 s)
export const JUMP = 0.15, GRAV = 0.009;    // salt: uns 1,25 m d'alt
export const SLIDE = 36;                   // passos ajupit
export const LANE_STEP = 0.8 / 7;          // canvi de carril en 7 passos
export const STAND_H = 0.9, SLIDE_H = 0.45;
export const CANDY_PTS = 10;
export const TYPES = {
  tanca: { len: 0.24, y1: 0, y2: 0.4 },        // es salta
  pancarta: { len: 0.2, y1: 0.58, y2: 3 },     // s'hi passa ajupit
  parada: { len: 2, y1: 0, y2: 1.5 },          // cal canviar de carril
};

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
    rand: rng(seed), dist: 0, speed: S0, lane: 1, x: 0, y: 0, vy: 0, slideT: 0,
    obs: [], candies: [], pops: [], got: 0, alive: true, t: 0, nextZ: 26, rows: 0,
  };
}

export const metres = (g) => Math.floor(g.dist);
export const points = (g) => metres(g) + g.got * CANDY_PTS;
export const spacing = (s) => Math.max(9, s * 40);
const onGround = (g) => g.y <= 0 && g.vy <= 0;

// ---------- accions ----------
export function left(g) { if (g.alive && g.lane > 0) g.lane--; }
export function right(g) { if (g.alive && g.lane < 2) g.lane++; }
export function jump(g) {
  if (!g.alive || !onGround(g)) return false;
  g.vy = JUMP; g.slideT = 0; return true;
}
export function slide(g) {
  if (!g.alive) return;
  if (!onGround(g)) g.vy = Math.min(g.vy, -0.12);   // a l'aire: baixa de cop
  g.slideT = SLIDE;
}

// ---------- files d'obstacles ----------
function makeRow(g, z) {
  const r = g.rand;
  const early = g.rows < 4;
  const kinds = [null, null, null];
  const lanes = [0, 1, 2].sort(() => r() - 0.5);
  const pick = (allowStall = true) => {
    const p = r();
    return allowStall && p < 0.4 ? 'parada' : p < 0.7 ? 'tanca' : 'pancarta';
  };
  const p = r();
  if (early || p < 0.35) kinds[lanes[0]] = pick();
  else if (p < 0.75) { kinds[lanes[0]] = pick(); kinds[lanes[1]] = pick(); }
  else {
    // els tres carrils ocupats: com a molt dues parades
    kinds[lanes[0]] = pick(); kinds[lanes[1]] = pick(); kinds[lanes[2]] = pick(false);
  }
  if (kinds.every(k => k === 'parada')) kinds[lanes[2]] = 'tanca';
  kinds.forEach((type, lane) => { if (type) g.obs.push({ type, lane, z, ...TYPES[type] }); });
  // caramels: en arc sobre una tanca, o en filera per un carril lliure
  const free = [0, 1, 2].filter(l => !kinds[l]);
  const fence = [0, 1, 2].filter(l => kinds[l] === 'tanca');
  if (fence.length && r() < 0.5) {
    const l = fence[Math.floor(r() * fence.length)];
    for (const [dz, y] of [[-1.4, 0.75], [0, 1.0], [1.4, 0.75]]) g.candies.push({ lane: l, z: z + dz, y });
  } else if (free.length && r() < 0.85) {
    const l = free[Math.floor(r() * free.length)];
    for (let i = 0; i < 5; i++) g.candies.push({ lane: l, z: z - 1 + i * 1.4, y: 0.25 });
  }
  g.rows++;
}

function hit(g, o) {
  if (Math.abs(o.z) > o.len / 2 + 0.2) return false;
  if (Math.abs(g.x - LANE_X[o.lane]) >= 0.5) return false;
  const top = g.y + (g.slideT > 0 ? SLIDE_H : STAND_H);
  return g.y < o.y2 - 0.04 && top > o.y1 + 0.03;
}

// ---------- un pas de 1/60 s ----------
export function step(g) {
  if (!g.alive) return;
  g.t++;
  g.speed = S0 + (SMAX - S0) * (1 - Math.exp(-g.dist / 2500));
  const s = g.speed;
  g.dist += s;
  // carril: s'hi va acostant
  const tx = LANE_X[g.lane];
  g.x = Math.abs(tx - g.x) <= LANE_STEP ? tx : g.x + Math.sign(tx - g.x) * LANE_STEP;
  // salt
  if (g.y > 0 || g.vy > 0) {
    g.vy -= GRAV; g.y += g.vy;
    if (g.y <= 0) { g.y = 0; g.vy = 0; }
  }
  if (g.slideT > 0 && onGround(g)) g.slideT--;
  for (const o of g.obs) o.z -= s;
  for (const c of g.candies) c.z -= s;
  for (const p of g.pops) { p.z -= s; p.t--; }
  g.nextZ -= s;
  g.obs = g.obs.filter(o => o.z + o.len / 2 > -3);
  g.pops = g.pops.filter(p => p.t > 0);
  while (g.nextZ < VIEW) { makeRow(g, g.nextZ); g.nextZ += spacing(s) * (1 + g.rand() * 0.5); }
  // caramels
  const mid = g.y + (g.slideT > 0 ? SLIDE_H : STAND_H) / 2;
  g.candies = g.candies.filter(c => {
    if (c.z < -3) return false;
    if (Math.abs(c.z) < 0.5 && Math.abs(LANE_X[c.lane] - g.x) < 0.45 && Math.abs(c.y - mid) < 0.75) {
      g.got++; g.pops.push({ lane: c.lane, x: LANE_X[c.lane], z: c.z, y: c.y, t: 16 }); return false;
    }
    return true;
  });
  if (g.obs.some(o => hit(g, o))) g.alive = false;
}
