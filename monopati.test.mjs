// Proves de Monopatí: un jugador senzill (salta quan té a prop un obstacle
// que li toca el cos i no salta mai si a sobre hi ha una pancarta o un ocell
// alt) ha de poder anar molt lluny amb qualsevol llavor: així sabem que tot
// es pot saltar a temps.
import assert from 'node:assert/strict';
import { createGame, step, press, metres, points, PX, PW, PH, BIRD_VX, TYPES } from './monopati-motor.js';

function bot(g, climb = false) {
  if (!g.ground) return false;
  const front = PX + PW;
  const feet = g.y, head = g.y + PH - 4;
  const ahead = g.obs.filter(o => o.x + o.w > PX).sort((a, b) => a.x - b.x);
  // el que puja als pisos: salta quan en té un a prop (si no hi ha res a sobre)
  const pl = climb && g.floor === 0 && g.plats.find(q => q.x > front && q.x - front < g.speed * 9);
  if (pl && !ahead.some(o => o.y1 >= head && o.x < pl.x + 40)) return true;
  for (const o of ahead) {
    const vx = g.speed + (o.type === 'ocell' ? BIRD_VX : 0);
    const d = o.x - front;
    if (d > vx * 30) break;
    const threat = o.y1 + 2 < head && o.y2 - 3 > feet;
    const above = o.y1 >= head;                 // a sobre: si salto, hi xoco
    if (above && d < vx * 34) return false;
    if (threat) return d <= vx * 8 + 4;
  }
  return false;
}

// amb el dit premut fins a dalt i amb tocs curts (sense mantenir)
for (const [keep, climb] of [[true, false], [false, false], [true, true]]) {
  let worst = Infinity, birds = 0, plats = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const g = createGame(seed);
    let hold = false;
    const seen = new Set();
    for (let i = 0; i < 60 * 60 * 4 && g.alive; i++) {   // 4 minuts
      if (bot(g, climb)) { press(g); hold = keep; }
      if (g.ground) hold = false;
      step(g, hold);
      for (const o of g.obs) if (o.type === 'ocell' && !seen.has(o)) { seen.add(o); birds++; }
      for (const p of g.plats) if (!seen.has(p)) { seen.add(p); plats++; }
    }
    worst = Math.min(worst, metres(g));
    assert.ok(g.alive, `llavor ${seed} (${keep ? 'mantenint' : 'tocs curts'}${climb ? ', pujant als pisos' : ''}): el jugador senzill xoca a ${metres(g)} m`);
  }
  assert.ok(birds > 100 && plats > 100, `hi ha d'haver ocells i pisos (${birds}, ${plats})`);
  console.log(`Monopatí: 60 partides de 4 minuts sense xocar, ${keep ? 'mantenint' : 'tocs curts'}${climb ? ' i pujant als pisos' : ''} (mínim ${worst} m, ${birds} ocells, ${plats} pisos)`);
}

// pujar a un pis: saltar abans que comenci, aterrar-hi, anar-hi fins al final i caure a terra
{
  const g = createGame(5);
  g.obs = []; g.candies = []; g.next = 1e9;
  g.plats = [{ x: 200, w: 220, top: 60 }];
  let on = false, back = false, jumped = false;
  for (let i = 0; i < 400 && g.alive; i++) {
    if (!jumped && g.plats[0] && g.plats[0].x - (PX + PW) < 40) { press(g); jumped = true; }
    step(g, true);
    if (g.ground && g.floor === 60) on = true;
    if (on && g.ground && g.floor === 0) back = true;
  }
  assert.ok(on, 'ha de poder pujar al pis');
  assert.ok(back, 'en acabar el pis cau a terra');
  assert.ok(g.alive);
}
// per sota del pis es passa sense xocar
{
  const g = createGame(6);
  g.obs = []; g.candies = []; g.next = 1e9;
  g.plats = [{ x: 120, w: 200, top: 50 }];
  for (let i = 0; i < 200; i++) step(g);
  assert.ok(g.alive && g.floor === 0, 'per sota del pis es passa');
}
// sense tocar res, xoca aviat
{
  const g = createGame(7);
  let i = 0;
  while (g.alive && i < 60 * 60) { step(g); i++; }
  assert.ok(!g.alive, 'sense saltar hauria de xocar');
}
assert.ok(TYPES.pancarta.base > PH, 'la pancarta deixa passar el patinador');
{
  const g = createGame(3); g.dist = 300; g.got = 2;
  assert.equal(points(g), 10 + 20);
}
console.log('Monopatí: proves bé');
