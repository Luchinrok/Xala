// Proves de Monopatí: un jugador senzill (salta quan té un obstacle a
// prop i no salta mai sota una pancarta) ha de poder anar molt lluny amb
// qualsevol llavor: així sabem que tot es pot saltar a temps.
import assert from 'node:assert/strict';
import { createGame, step, press, metres, points, PX, PW, TYPES } from './monopati-motor.js';

function bot(g) {
  const front = PX + PW;
  const ahead = g.obs.filter(o => o.x + o.w > PX);
  const next = ahead[0];
  if (!next || !g.ground) return false;
  if (next.type === 'pancarta') return false;
  const d = next.x - front;
  return d <= g.speed * 5 + 4 && d > -next.w;
}

// amb el dit premut fins a dalt i amb tocs curts (sense mantenir)
for (const keep of [true, false]) {
  let worst = Infinity;
  for (let seed = 1; seed <= 60; seed++) {
    const g = createGame(seed);
    let hold = false;
    for (let i = 0; i < 60 * 60 * 4 && g.alive; i++) {   // 4 minuts
      if (bot(g)) { press(g); hold = keep; }
      if (g.ground) hold = false;
      step(g, hold);
    }
    worst = Math.min(worst, metres(g));
    assert.ok(g.alive, `llavor ${seed} (${keep ? 'mantenint' : 'tocs curts'}): el jugador senzill xoca a ${metres(g)} m`);
  }
  console.log(`Monopatí: 60 partides de 4 minuts sense xocar, ${keep ? 'mantenint' : 'tocs curts'} (mínim ${worst} m)`);
}

// sense tocar res, xoca aviat
{
  const g = createGame(7);
  let i = 0;
  while (g.alive && i < 60 * 60) { step(g); i++; }
  assert.ok(!g.alive, 'sense saltar hauria de xocar');
}
// la pancarta es passa per sota sense saltar
assert.ok(TYPES.pancarta.clear > 38, 'la pancarta deixa passar el patinador');
// els punts: metres + caramels
{
  const g = createGame(3); g.dist = 300; g.got = 2;
  assert.equal(points(g), 10 + 20);
}
console.log('Monopatí: proves bé');
