// ============================================================
// Carrerons — joc d'un sol jugador (del tipus «corredor de tres carrils»).
//
// Corres carrer amunt pel barri vell en festes. Llisca el dit cap als
// costats per canviar de carril, amunt per saltar les tanques i avall per
// passar ajupit sota les pancartes. Les parades de fira, esquiva-les.
// El motor és a carrerons-motor.js; aquí només hi ha el dibuix i els gestos.
// ============================================================

import { getRecord, setRecord } from './records.js';
import { submitScore, openRanking, rankingButton } from './ranking.js';
import { LANE_X, VIEW, STAND_H, SLIDE_H, createGame, step, left, right, jump, slide, metres, points } from './carrerons-motor.js';

const W = 360, H = 480;
const HOR = 150, D = 3.6, CAMY = 2.2, F = (H - 60 - HOR) * D / CAMY;
const EDGE = 1.3, WALL_H = 4;             // amplada del carrer (a cada costat) i alçada de les façanes
const STEP = 1000 / 60;
const YELLOW = '#FFC828';

export default {
  id: 'carrerons',
  title: 'Carrerons',
  tagline: 'Corre pel barri vell en festes',
  accent: '#E4572E',
  color: 'var(--paper-2)',
  ready: true,

  instructions: [
    'Corres carrer amunt tot sol, cada cop més de pressa, per tres carrils.',
    'Llisca el dit a l\'esquerra o a la dreta per canviar de carril. Amunt (o un toc), saltes. Avall, t\'ajups.',
    'Les tanques, salta-les. Per sota de les pancartes baixes, passa-hi ajupit. Les parades de fira no es poden saltar: canvia de carril.',
    'Cada metre és un punt i cada caramel en val 10.',
    'Amb teclat: les fletxes (amunt salta, avall t\'ajups) i Espai per saltar.',
  ],

  mount(root, { goHome }) {
    let canvas = null, ctx = null, scale = 1, colors = null;
    let raf = 0, last = 0, acc = 0;
    let g = null, state = 'ready', deadT = 0, camX = 0;
    let touch = null;

    const best = () => getRecord('carrerons') || 0;
    const showRank = () => openRanking({ joc: 'carrerons', title: 'Carrerons' });
    function stop() {
      cancelAnimationFrame(raf); raf = 0;
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('resize', fit);
    }
    const unhook = () => { root.onpointerdown = root.onpointermove = root.onpointerup = root.onpointercancel = null; };
    function leave() { stop(); unhook(); goHome(); }

    // ---------- 1) inici ----------
    function screenConfig() {
      stop(); unhook();
      root.innerHTML = `
        <button class="back" id="back">‹ Enrere</button>
        <p class="kicker">Carrerons</p>
        <h2 style="font-size:30px;margin:6px 0 22px">Corre pel barri vell en festes</h2>
        <p class="muted">Llisca el dit: als costats canvies de carril, amunt saltes i avall t'ajups.</p>
        <p class="muted center" style="margin-top:16px">Rècord: ${best()}</p>
        ${rankingButton('rank', 'style="margin-top:14px"')}
        <div class="spacer"></div>
        <button class="btn btn--accent" id="start" style="margin-top:28px">Comença</button>
      `;
      root.querySelector('#back').onclick = leave;
      root.querySelector('#rank').onclick = showRank;
      root.querySelector('#start').onclick = begin;
    }

    // ---------- 2) partida ----------
    function begin() {
      stop();
      g = createGame((Math.random() * 2 ** 32) >>> 0);
      state = 'ready'; deadT = 0; camX = 0;
      root.innerHTML = `
        <div class="chess-top">
          <button class="back" id="back" data-guard>‹ Enrere</button>
          <div class="chess-score" id="score">0</div>
        </div>
        <p class="traca-status" id="status" aria-live="polite">Toca per començar</p>
        <div class="drac-board" id="board" style="--ar:${W / H}"><canvas id="cv" role="img" aria-label="El carrer i els obstacles"></canvas></div>
        <p class="muted center" style="margin-top:12px">Llisca a qualsevol lloc de la pantalla.</p>
        <div id="endbox"></div>
      `;
      root.querySelector('#back').onclick = screenConfig;
      canvas = root.querySelector('#cv');
      ctx = canvas.getContext('2d');
      const css = getComputedStyle(document.documentElement);
      const v = (n, d) => (css.getPropertyValue(n) || d).trim();
      colors = { paper: v('--paper', '#FBF3E4'), paper2: v('--paper-2', '#F4E8D2'), ink: v('--ink', '#20180F'), coral: v('--coral', '#E4572E') };
      // gestos a tota la pantalla (no als botons ni al final)
      root.onpointerdown = (e) => {
        if (!canvas || !canvas.isConnected) { unhook(); return; }
        if (e.target.closest('button, a, #endbox')) return;
        e.preventDefault();
        if (state === 'ready') { state = 'play'; setStatus(''); last = performance.now(); acc = 0; return; }
        touch = { x: e.clientX, y: e.clientY, done: false };
      };
      root.onpointermove = (e) => {
        if (!touch || touch.done || state !== 'play') return;
        const dx = e.clientX - touch.x, dy = e.clientY - touch.y;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return;
        touch.done = true;
        if (Math.abs(dx) > Math.abs(dy)) (dx < 0 ? left : right)(g);
        else if (dy < 0) jump(g); else slide(g);
      };
      root.onpointerup = () => { if (touch && !touch.done && state === 'play') jump(g); touch = null; };
      root.onpointercancel = () => { touch = null; };
      document.addEventListener('keydown', onKey);
      document.addEventListener('visibilitychange', onHide);
      window.addEventListener('resize', fit);
      fit();
      last = performance.now(); acc = 0;
      raf = requestAnimationFrame(loop);
    }

    function fit() {
      if (!canvas || !canvas.isConnected) return;
      const w = canvas.parentElement.clientWidth;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(w * H / W * dpr);
      canvas.style.width = w + 'px';
      canvas.style.height = (w * H / W) + 'px';
      scale = canvas.width / W;
      draw();
    }

    function onKey(e) {
      if (!root.isConnected) { stop(); return; }
      const k = e.key;
      if (![' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) return;
      if (e.target instanceof HTMLButtonElement && k === ' ') return;
      e.preventDefault();
      if (e.repeat || state === 'dead') return;
      if (state === 'ready') { state = 'play'; setStatus(''); last = performance.now(); acc = 0; return; }
      if (k === 'ArrowLeft') left(g);
      else if (k === 'ArrowRight') right(g);
      else if (k === 'ArrowDown') slide(g);
      else jump(g);
    }
    // si s'amaga l'app, s'atura (no xoca d'amagat)
    function onHide() { if (document.hidden && state === 'play') { state = 'ready'; setStatus('Toca per continuar'); } }

    function loop(now) {
      if (!canvas || !canvas.isConnected) { stop(); return; }
      acc += Math.min(100, Math.max(0, now - last)); last = now;
      while (acc >= STEP) { update(); acc -= STEP; }
      draw();
      raf = requestAnimationFrame(loop);
    }

    let shown = -1;
    function update() {
      if (state === 'play') {
        step(g);
        const p = points(g);
        if (p !== shown) { shown = p; const el = root.querySelector('#score'); if (el) el.textContent = p; }
        if (!g.alive) { state = 'dead'; deadT = 0; if (navigator.vibrate) navigator.vibrate(60); }
      } else if (state === 'dead') {
        deadT++;
        if (deadT === 45) gameOver();
      }
      camX += (g.x * 0.5 - camX) * 0.2;
    }

    function setStatus(t) { const el = root.querySelector('#status'); if (el) el.textContent = t; }

    // ---------- perspectiva ----------
    // del món (x, y, z) a la pantalla: [x, y, mida d'1 metre en píxels]
    function P(x, y, z) {
      const k = F / (z + D);
      return [W / 2 + (x - camX) * k, HOR + (CAMY - y) * k, k];
    }
    function quad(a, b, c, d) {
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.closePath();
    }
    // caixa: x central, mitja amplada, alçades y0-y1, fondària z0-z1 (z0 la de davant)
    function box(x, hw, y0, y1, z0, z1, front, top, side) {
      const { ink } = colors;
      ctx.lineWidth = 1.5; ctx.strokeStyle = ink; ctx.lineJoin = 'round';
      // costat que es veu (segons on és la càmera)
      const sx = x - camX > 0.05 ? x - hw : x - camX < -0.05 ? x + hw : null;
      if (sx !== null && z1 > z0) {
        quad(P(sx, y0, z0), P(sx, y1, z0), P(sx, y1, z1), P(sx, y0, z1));
        ctx.fillStyle = side; ctx.fill(); ctx.stroke();
      }
      if (y1 < CAMY && z1 > z0) {
        quad(P(x - hw, y1, z0), P(x + hw, y1, z0), P(x + hw, y1, z1), P(x - hw, y1, z1));
        ctx.fillStyle = top; ctx.fill(); ctx.stroke();
      }
      const a = P(x - hw, y1, z0), b = P(x + hw, y0, z0);
      ctx.fillStyle = front; ctx.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); ctx.strokeRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
      return [a[0], a[1], b[0] - a[0], b[1] - a[1]];
    }

    // ---------- dibuix ----------
    function draw() {
      if (!ctx || !g) return;
      const { paper, paper2, ink, coral } = colors;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = paper; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      const near = -1.5, far = VIEW;
      const off = g.dist % 4;
      // terra: llambordes en franges que passen
      for (let z = far - off; z > near - 4; z -= 2) {
        const z0 = Math.max(near, z - 2), z1 = z;
        if (z1 <= near) continue;
        quad(P(-EDGE, 0, z0), P(EDGE, 0, z0), P(EDGE, 0, z1), P(-EDGE, 0, z1));
        ctx.fillStyle = Math.round((z + g.dist) / 2) % 2 ? paper2 : '#EADBC0'; ctx.fill();
      }
      // ratlles entre carrils
      ctx.fillStyle = ink; ctx.globalAlpha = 0.25;
      for (const lx of [-0.4, 0.4]) {
        for (let z = far - off; z > near; z -= 4) {
          const z0 = Math.max(near, z - 1.6);
          quad(P(lx - 0.02, 0, z0), P(lx + 0.02, 0, z0), P(lx + 0.02, 0, z), P(lx - 0.02, 0, z)); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      walls();
      // el fons del carrer: una façana amb campanar
      const fl = P(-EDGE, 0, far), fr = P(EDGE, WALL_H, far);
      ctx.fillStyle = paper2; ctx.strokeStyle = ink; ctx.lineWidth = 1;
      ctx.fillRect(fl[0], fr[1], fr[0] - fl[0], fl[1] - fr[1]); ctx.strokeRect(fl[0], fr[1], fr[0] - fl[0], fl[1] - fr[1]);
      const tw = P(-0.25, WALL_H + 2.6, far), tb = P(0.25, WALL_H, far);
      ctx.fillRect(tw[0], tw[1], tb[0] - tw[0], tb[1] - tw[1]); ctx.strokeRect(tw[0], tw[1], tb[0] - tw[0], tb[1] - tw[1]);
      // coses del carrer, de lluny a prop, amb el jugador al seu lloc
      const items = [];
      for (const o of g.obs) if (o.z - o.len / 2 > near - 1) items.push({ z: o.z + o.len / 2, draw: () => obstacle(o) });
      for (const c of g.candies) if (c.z > near) items.push({ z: c.z, draw: () => candyAt(LANE_X[c.lane], c.y + 0.12, c.z, 1, 1) });
      for (const p of g.pops) items.push({ z: p.z, draw: () => candyAt(p.x, p.y + 0.12 + (16 - p.t) * 0.04, p.z, 1 + (16 - p.t) / 16, p.t / 16) });
      items.push({ z: 0.001, draw: player });
      items.sort((a, b) => b.z - a.z).forEach(it => it.draw());
      bunting();
    }

    // façanes a banda i banda, amb finestres i balcons que passen
    function walls() {
      const { paper, paper2, ink } = colors;
      const near = -1.5, far = VIEW;
      for (const side of [-1, 1]) {
        const x = side * EDGE;
        quad(P(x, 0, near), P(x, WALL_H, near), P(x, WALL_H, far), P(x, 0, far));
        ctx.fillStyle = paper2; ctx.fill();
        ctx.strokeStyle = ink; ctx.lineWidth = 1.5;
        ctx.beginPath(); const a = P(x, 0, near), b = P(x, 0, far); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
        const c = P(x, WALL_H, near), d = P(x, WALL_H, far); ctx.moveTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.stroke();
        const off = g.dist % 6;
        for (let z = far - off; z > near; z -= 6) {
          // porta a baix i finestra amb balcó a dalt
          const z0 = Math.max(near, z - 1.2);
          quad(P(x, 0, z0), P(x, 1.6, z0), P(x, 1.6, z), P(x, 0, z));
          ctx.fillStyle = '#E2C9A6'; ctx.fill(); ctx.lineWidth = 1; ctx.stroke();
          quad(P(x, 2.3, z0), P(x, 3.3, z0), P(x, 3.3, z), P(x, 2.3, z));
          ctx.fillStyle = ink; ctx.globalAlpha = 0.2; ctx.fill(); ctx.globalAlpha = 1;
          const xb = x - side * 0.18;
          quad(P(x, 2.3, z0), P(xb, 2.3, z0), P(xb, 2.3, z), P(x, 2.3, z));
          ctx.fillStyle = ink; ctx.fill();
        }
      }
    }

    // banderoles travessant el carrer
    function bunting() {
      const { ink, coral } = colors;
      const off = g.dist % 10;
      for (let z = VIEW - off; z > -1; z -= 10) {
        const a = P(-EDGE, 3.4, z), b = P(EDGE, 3.4, z), k = a[2];
        ctx.strokeStyle = ink; ctx.lineWidth = Math.max(0.6, k * 0.012);
        const sag = k * 0.25;
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo((a[0] + b[0]) / 2, a[1] + sag * 2, b[0], b[1]); ctx.stroke();
        const n = 9;
        for (let i = 1; i < n; i++) {
          const t = i / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + sag * 4 * t * (1 - t) * 1;
          const s = k * 0.1;
          ctx.fillStyle = i % 2 ? coral : YELLOW;
          ctx.beginPath(); ctx.moveTo(x - s, y); ctx.lineTo(x + s, y); ctx.lineTo(x, y + s * 1.8); ctx.closePath(); ctx.fill();
        }
      }
    }

    function obstacle(o) {
      const { paper, paper2, ink, coral } = colors;
      const x = LANE_X[o.lane], z0 = o.z - o.len / 2, z1 = o.z + o.len / 2;
      if (z0 + D < 0.4) return;
      if (o.type === 'tanca') {
        // tanca de festa: potes i un tauló corall amb franges blanques
        box(x - 0.3, 0.03, 0, 0.4, z0, z1, ink, ink, ink);
        box(x + 0.3, 0.03, 0, 0.4, z0, z1, ink, ink, ink);
        const [rx, ry, rw, rh] = box(x, 0.36, 0.2, 0.4, z0, z1, coral, coral, coral);
        ctx.save(); ctx.beginPath(); ctx.rect(rx, ry, rw, rh); ctx.clip();
        ctx.fillStyle = paper;
        for (let i = 0; i < 5; i++) { const sx = rx + (i + 0.2) * rw / 4.4; ctx.beginPath(); ctx.moveTo(sx, ry + rh); ctx.lineTo(sx + rw * 0.08, ry + rh); ctx.lineTo(sx + rw * 0.16, ry); ctx.lineTo(sx + rw * 0.08, ry); ctx.closePath(); ctx.fill(); }
        ctx.restore();
      } else if (o.type === 'pancarta') {
        // pancarta baixa entre dos pals: per sota, ajupit
        box(x - 0.38, 0.025, 0, 1.15, z0, z1, ink, ink, ink);
        box(x + 0.38, 0.025, 0, 1.15, z0, z1, ink, ink, ink);
        const [rx, ry, rw, rh] = box(x, 0.37, 0.58, 1.0, z0, z1, coral, coral, coral);
        ctx.fillStyle = paper; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = `700 ${Math.max(4, rh * 0.42)}px "Hanken Grotesk", sans-serif`;
        ctx.fillText('FESTA', rx + rw / 2, ry + rh / 2 + 1);
      } else if (o.type === 'parada') {
        // parada de fira: taulell i tendal de ratlles
        box(x - 0.34, 0.025, 1.0, 1.4, z0, z0 + 0.05, ink, ink, ink);
        box(x + 0.34, 0.025, 1.0, 1.4, z0, z0 + 0.05, ink, ink, ink);
        box(x, 0.36, 0, 1.0, z0, z1, paper2, paper, paper2);
        const [rx, ry, rw, rh] = box(x, 0.42, 1.4, 1.62, z0 - 0.08, z1, coral, coral, coral);
        ctx.fillStyle = paper;
        for (let i = 1; i < 6; i += 2) ctx.fillRect(rx + i * rw / 6, ry, rw / 6, rh);
        ctx.strokeStyle = ink; ctx.lineWidth = 1.5; ctx.strokeRect(rx, ry, rw, rh);
        // fruita al taulell
        const t = P(x, 1.0, z0);
        for (const [dx, col] of [[-0.18, coral], [0, YELLOW], [0.18, coral]]) {
          const q = P(x + dx, 1.07, z0 + 0.15);
          ctx.fillStyle = col; ctx.beginPath(); ctx.arc(q[0], q[1], q[2] * 0.07, 0, 7); ctx.fill(); ctx.lineWidth = 1; ctx.stroke();
        }
        void t;
      }
    }

    // caramel embolicat, a la seva mida segons la distància
    function candyAt(x, y, z, grow, alpha) {
      if (z + D < 0.5) return;
      const { ink, coral } = colors;
      const [sx, sy, k] = P(x, y, z);
      const s = k / 123 * grow;
      ctx.save(); ctx.globalAlpha = alpha; ctx.translate(sx, sy); ctx.scale(s, s);
      ctx.lineWidth = 1.5; ctx.strokeStyle = ink; ctx.fillStyle = coral;
      ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(-11, -5); ctx.lineTo(-11, 5); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(5, 0); ctx.lineTo(11, -5); ctx.lineTo(11, 5); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = YELLOW; ctx.beginPath(); ctx.arc(0, 0, 7, 0, 7); ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    // el noi de la gorra corall, d'esquena
    function player() {
      const { paper, ink, coral } = colors;
      const sliding = g.slideT > 0;
      const dead = state === 'dead';
      // ombra a terra
      const sh = P(g.x, 0, 0);
      ctx.fillStyle = ink; ctx.globalAlpha = Math.max(0.08, 0.22 - g.y * 0.1);
      ctx.beginPath(); ctx.ellipse(sh[0], sh[1], sh[2] * 0.26, sh[2] * 0.06, 0, 0, 7); ctx.fill();
      ctx.globalAlpha = 1;
      const [px, py, k] = P(g.x, g.y, 0);
      const u = k / 100;               // 1 unitat de dibuix ≈ 1 cm
      ctx.save(); ctx.translate(px, py);
      if (dead) { ctx.rotate(Math.min(deadT, 12) * 0.03); ctx.translate(0, Math.min(deadT, 12) * 0.6 * u); }
      ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = ink;
      const run = state === 'play' && g.y <= 0 && !sliding ? Math.sin(g.t / 3.2) : 0;
      if (sliding) {
        // ajupit: cames doblegades i el cos baix
        ctx.lineWidth = 6 * u;
        ctx.beginPath(); ctx.moveTo(-10 * u, 0); ctx.lineTo(-14 * u, -12 * u); ctx.moveTo(10 * u, 0); ctx.lineTo(14 * u, -12 * u); ctx.stroke();
        ctx.fillStyle = YELLOW; ctx.lineWidth = 2;
        rrect(-16 * u, -32 * u, 32 * u, 20 * u, 6 * u); ctx.fill(); ctx.stroke();
        head(0, -40 * u, u);
      } else {
        const hip = -46 * u;
        // cames que corren
        ctx.lineWidth = 6.5 * u;
        ctx.beginPath();
        ctx.moveTo(-7 * u, hip); ctx.lineTo(-8 * u, hip / 2 + run * 6 * u); ctx.lineTo(-8 * u, -run * 10 * u - (run > 0 ? 6 * u : 0));
        ctx.moveTo(7 * u, hip); ctx.lineTo(8 * u, hip / 2 - run * 6 * u); ctx.lineTo(8 * u, run * 10 * u - (run < 0 ? 6 * u : 0));
        ctx.stroke();
        // braços que es mouen al revés
        ctx.lineWidth = 5.5 * u;
        ctx.beginPath(); ctx.moveTo(-14 * u, hip - 26 * u); ctx.lineTo(-22 * u, hip - 8 * u - run * 8 * u); ctx.moveTo(14 * u, hip - 26 * u); ctx.lineTo(22 * u, hip - 8 * u + run * 8 * u); ctx.stroke();
        // samarreta
        ctx.fillStyle = YELLOW; ctx.lineWidth = 2;
        rrect(-15 * u, hip - 32 * u, 30 * u, 36 * u, 7 * u); ctx.fill(); ctx.stroke();
        head(0, hip - 44 * u, u);
      }
      ctx.restore();

      function head(hx, hy, u) {
        ctx.fillStyle = paper; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(hx, hy, 12 * u, 0, 7); ctx.fill(); ctx.stroke();
        // gorra corall vista de darrere, amb la visera girada
        ctx.fillStyle = coral;
        ctx.beginPath(); ctx.arc(hx, hy - 1 * u, 12.5 * u, Math.PI * 1.02, Math.PI * 1.98); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(hx, hy - 4 * u, 2 * u, 0, 7); ctx.fill();
      }
    }

    function rrect(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    }

    // ---------- 3) final ----------
    function gameOver() {
      if (!root.isConnected || !g) return;
      stop(); unhook();
      draw();
      const pts = points(g), m = metres(g), record = pts > best();
      if (record) setRecord('carrerons', pts);
      submitScore('carrerons', '', pts);
      setStatus('Patacada!');
      const box = root.querySelector('#endbox');
      box.innerHTML = `
        <div class="panel center stack" style="margin-top:14px;--stack-gap:8px">
          <h2 style="font-size:28px;color:var(--accent)">${record && pts ? 'Nou rècord!' : 'Fi de la cursa'}</h2>
          <p class="muted">${pts} punts · ${m} m · ${g.got} ${g.got === 1 ? 'caramel' : 'caramels'}${record || !best() ? '' : ` · Rècord: ${best()}`}</p>
        </div>
        <div class="stack" style="margin-top:14px;--stack-gap:12px">
          <button class="btn btn--accent" id="again">Una altra</button>
          ${rankingButton('rank2')}
          <button class="btn btn--outline" id="home">Sortir</button>
        </div>`;
      box.querySelector('#again').onclick = begin;
      box.querySelector('#rank2').onclick = showRank;
      box.querySelector('#home').onclick = leave;
    }

    screenConfig();
  },
};
