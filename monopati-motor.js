// ============================================================
// Monopatí — motor (sense dibuix, per poder-lo provar).
//
// Un noi en monopatí va carrer avall tot sol, cada cop més de pressa.
// Un toc el fa saltar (mantenir el dit el fa saltar més), i a l'aire pot
// fer un segon salt. Ha de saltar els obstacles de terra i passar per sota
// de les pancartes sense saltar. Els caramels donen punts.
//
// Coordenades: x d'esquerra a dreta en píxels lògics; les alçades (y) es
// compten des de terra cap amunt.
// ============================================================

export const W = 360, H = 300, GROUND = 250;
export const PX = 70, PW = 20, PH = 38;      // el patinador (amb la taula)
export const G = 0.6, G_HOLD = 0.32, JUMP = 9.4, JUMP2 = 8.2, HOLD_MAX = 14;
export const SPEED0 = 4.4, SPEED_MAX = 9.5;
export const PX_PER_M = 30;                  // píxels per metre
export const CANDY_PTS = 10, CANDY_R = 9;

// obstacles de terra (amplada, alçada) i la pancarta penjada
export const TYPES = {
  con: { w: 16, h: 22 },
  cons: { w: 46, h: 22 },
  bota: { w: 24, h: 28 },
  banc: { w: 46, h: 18 },
  caixes: { w: 26, h: 44 },
  pancarta: { w: 64, h: 16, clear: 48 },     // es passa per sota (sense saltar)
};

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
    rand: rng(seed), dist: 0, speed: SPEED0, y: 0, vy: 0, ground: true, jumps: 0, holdT: 0,
    obs: [], candies: [], pops: [], got: 0, alive: true, t: 0, gapAfter: 260, landT: 0,
  };
}

export const metres = (g) => Math.floor(g.dist / PX_PER_M);
export const points = (g) => metres(g) + g.got * CANDY_PTS;
const minGap = (speed) => speed * 36 + 70;

// Prem (salt o doble salt). Retorna si ha saltat.
export function press(g) {
  if (!g.alive) return false;
  if (g.ground) { g.vy = JUMP; g.ground = false; g.jumps = 1; g.holdT = 0; return true; }
  if (g.jumps < 2) { g.vy = JUMP2; g.jumps = 2; g.holdT = HOLD_MAX; return true; }
  return false;
}

function spawn(g) {
  const r = g.rand;
  const s = g.speed;
  const last = g.obs[g.obs.length - 1];
  const before = last && last.type === 'pancarta' ? minGap(s) * 1.4 : 0;
  let type;
  const p = r();
  if (s > 5.2 && p < 0.18 && !(last && last.type === 'pancarta')) type = 'pancarta';
  else {
    const pool = s > 5.6 ? ['con', 'cons', 'bota', 'banc', 'caixes', 'bota', 'con'] : ['con', 'bota', 'banc', 'con', 'bota'];
    type = pool[Math.floor(r() * pool.length)];
  }
  // abans d'una pancarta, també deixa lloc (per si venies d'un salt)
  const x = W + 10 + before + (type === 'pancarta' ? minGap(s) * 0.4 : 0);
  const o = { type, x, ...TYPES[type] };
  g.obs.push(o);
  const mg = minGap(s);
  g.gapAfter = mg + r() * mg * 0.9 + (type === 'pancarta' ? mg * 0.5 : 0);
  // caramels: sobre el salt, o a terra entre obstacles
  if (type !== 'pancarta' && r() < 0.45) g.candies.push({ x: x + o.w / 2, y: o.h + 34 + r() * 16 });
  else if (r() < 0.35) g.candies.push({ x: x + o.w / 2 + (type === 'pancarta' ? 0 : mg * 0.55), y: 14 });
}

function hit(g, o) {
  const x1 = PX + 3, x2 = PX + PW - 3;
  if (x2 <= o.x + 2 || x1 >= o.x + o.w - 2) return false;
  const feet = g.y, head = g.y + PH - 4;
  if (o.type === 'pancarta') return head > o.clear + 2 && feet < o.clear + o.h;
  return feet < o.h - 3;
}

// Un pas de 1/60 s. hold: si el dit continua premut.
export function step(g, hold = false) {
  if (!g.alive) return;
  g.t++;
  g.speed = SPEED0 + (SPEED_MAX - SPEED0) * (1 - Math.exp(-g.dist / 40000));
  const s = g.speed;
  g.dist += s;
  if (g.landT) g.landT--;
  // salt: mantenir el dit mentre puja el fa anar més amunt
  if (!g.ground) {
    const holding = hold && g.vy > 0 && g.holdT < HOLD_MAX;
    if (holding) g.holdT++;
    g.vy -= holding ? G_HOLD : G;
    g.y += g.vy;
    if (g.y <= 0) { g.y = 0; g.vy = 0; g.ground = true; g.jumps = 0; g.landT = 8; }
  }
  for (const o of g.obs) o.x -= s;
  for (const c of g.candies) c.x -= s;
  g.obs = g.obs.filter(o => o.x + o.w > -20);
  const last = g.obs[g.obs.length - 1];
  if (!last || last.x < W + 10 - g.gapAfter) spawn(g);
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
