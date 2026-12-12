// Proves de Carrerons: un jugador senzill (mira la fila que ve, va al
// carril més proper que no tingui parada, salta les tanques i s'ajup sota
// les pancartes) ha d'aguantar molta estona amb qualsevol llavor: així
// sabem que sempre hi ha camí i temps per fer-lo.
import assert from 'node:assert/strict';
import { createGame, step, left, right, jump, slide, metres, points, LANE_X, TYPES } from './carrerons-motor.js';

function bot(g) {
  const ahead = g.obs.filter(o => o.z + o.len / 2 > -0.25).sort((a, b) => a.z - b.z);
  if (!ahead.length) return;
  const z0 = ahead[0].z;
  if (z0 - ahead[0].len / 2 > g.speed * 26) return;
  const row = ahead.filter(o => Math.abs(o.z - z0) < 0.5);
  const kind = (l) => (row.find(o => o.lane === l) || {}).type || null;
  // carril: el meu si no hi ha parada; si no, el més proper que no en tingui
  let target = g.lane;
  if (kind(g.lane) === 'parada') {
    const opts = [0, 1, 2].filter(l => kind(l) !== 'parada').sort((a, b) => Math.abs(a - g.lane) - Math.abs(b - g.lane) || (kind(a) ? 1 : 0) - (kind(b) ? 1 : 0));
    target = opts[0];
  }
  if (target < g.lane) left(g); else if (target > g.lane) right(g);
  // dins del carril: salta o ajup-te
  const mine = row.find(o => o.lane === g.lane && Math.abs(g.x - LANE_X[o.lane]) < 0.5);
  if (!mine) return;
  const d = mine.z - mine.len / 2 - 0.2;
  if (mine.type === 'tanca' && d <= g.speed * 9) jump(g);
  if (mine.type === 'pancarta' && d <= g.speed * 5) slide(g);
}

let worst = Infinity, kinds = { tanca: 0, pancarta: 0, parada: 0 };
for (let seed = 1; seed <= 60; seed++) {
  const g = createGame(seed);
  const seen = new Set();
  for (let i = 0; i < 60 * 60 * 3 && g.alive; i++) {   // 3 minuts
    bot(g);
    step(g);
    for (const o of g.obs) if (!seen.has(o)) { seen.add(o); kinds[o.type]++; }
  }
  worst = Math.min(worst, metres(g));
  assert.ok(g.alive, `llavor ${seed}: el jugador senzill xoca a ${metres(g)} m`);
}
assert.ok(Object.values(kinds).every(n => n > 500), 'hi ha de tot: ' + JSON.stringify(kinds));
console.log(`Carrerons: 60 partides de 3 minuts sense xocar (mínim ${worst} m) ${JSON.stringify(kinds)}`);

// cap fila té els tres carrils amb parada
{
  const g2 = createGame(12);
  let bad = 0;
  for (let i = 0; i < 20000; i++) {
    step(g2); g2.alive = true;
    const byZ = {};
    for (const o of g2.obs) if (o.type === 'parada') (byZ[o.z.toFixed(3)] ||= new Set()).add(o.lane);
    if (Object.values(byZ).some(s => s.size === 3)) bad++;
  }
  assert.equal(bad, 0, 'tres parades en una fila');
}
// sense fer res, xoca
{
  const g = createGame(3);
  let i = 0;
  while (g.alive && i < 60 * 60 * 2) { step(g); i++; }
  assert.ok(!g.alive, 'quiet hauria de xocar');
}
// ajupit es passa per sota la pancarta i dret no
assert.ok(TYPES.pancarta.y1 > 0.45 && TYPES.pancarta.y1 < 0.9);
{
  const g = createGame(1); g.dist = 100; g.got = 3;
  assert.equal(points(g), 130);
}
console.log('Carrerons: proves bé');
