// ============================================================
// Monopatí — joc d'un sol jugador (del tipus «corre i salta»).
//
// Un noi en monopatí baixa pels carrers de la festa major tot sol, cada cop
// més de pressa. Toca per saltar (mantenir el dit fa el salt més alt) i
// torna a tocar a l'aire per fer un doble salt. Salta els cons, les botes,
// els bancs i les caixes; per sota les pancartes, no saltis. El motor és a
// monopati-motor.js.
// ============================================================

import { getRecord, setRecord } from './records.js';
import { submitScore, openRanking, rankingButton } from './ranking.js';
import { W, H, GROUND, PX, PW, PH, CANDY_R, createGame, step, press, metres, points } from './monopati-motor.js';

const STEP = 1000 / 60;
const YELLOW = '#FFC828';

export default {
  id: 'monopati',
  title: 'Monopatí',
  tagline: 'Salta pels carrers de la festa',
  accent: '#E4572E',
  color: 'var(--paper-2)',
  ready: true,

  instructions: [
    'El monopatí va carrer avall tot sol, cada cop més de pressa.',
    'Toca la pantalla per saltar. Si mantens el dit, salta més alt. A l\'aire pots tornar a tocar per fer un doble salt.',
    'Salta els cons, les botes, els bancs, les caixes i els ocells que volen baix. Les pancartes i els ocells alts, passa-hi per sota: si saltes, t\'hi encastes.',
    'Als entarimats hi pots pujar d\'un salt (a dalt hi ha caramels) o passar-hi per sota. Quan s\'acaben, caus.',
    'Cada metre és un punt i cada caramel en val 10.',
    'Amb teclat: Espai o la fletxa amunt.',
  ],

  mount(root, { goHome }) {
    let canvas = null, ctx = null, scale = 1, colors = null;
    let raf = 0, last = 0, acc = 0;
    let g = null, state = 'ready', hold = false, deadT = 0, scenery = 0;

    const best = () => getRecord('monopati') || 0;
    const showRank = () => openRanking({ joc: 'monopati', title: 'Monopatí' });
    function stop() {
      cancelAnimationFrame(raf); raf = 0;
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('keyup', onKeyUp);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('resize', fit);
    }
    function leave() { stop(); unhook(); goHome(); }
    const unhook = () => { root.onpointerdown = root.onpointerup = root.onpointercancel = null; };

    // ---------- 1) inici ----------
    function screenConfig() {
      stop(); unhook();
      root.innerHTML = `
        <button class="back" id="back">‹ Enrere</button>
        <p class="kicker">Monopatí</p>
        <h2 style="font-size:30px;margin:6px 0 22px">Salta pels carrers de la festa</h2>
        <p class="muted">Toca per saltar i mantén el dit per anar més amunt. Les pancartes, per sota.</p>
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
      state = 'ready'; hold = false; deadT = 0;
      root.innerHTML = `
        <div class="chess-top">
          <button class="back" id="back" data-guard>‹ Enrere</button>
          <div class="chess-score" id="score">0</div>
        </div>
        <p class="traca-status" id="status" aria-live="polite">Toca per començar</p>
        <div class="drac-board mono-board" id="board" style="--ar:${W / H}"><canvas id="cv" role="img" aria-label="El patinador i el carrer"></canvas></div>
        <p class="muted center" style="margin-top:14px">Toca on vulguis per saltar. Mantén el dit per anar més amunt.</p>
        <div id="endbox"></div>
      `;
      root.querySelector('#back').onclick = screenConfig;
      canvas = root.querySelector('#cv');
      ctx = canvas.getContext('2d');
      const css = getComputedStyle(document.documentElement);
      const v = (n, d) => (css.getPropertyValue(n) || d).trim();
      colors = { paper: v('--paper', '#FBF3E4'), paper2: v('--paper-2', '#F4E8D2'), ink: v('--ink', '#20180F'), coral: v('--coral', '#E4572E') };
      // es pot tocar a qualsevol lloc de la pantalla (no als botons ni al final)
      root.onpointerdown = (e) => {
        if (!canvas || !canvas.isConnected) { unhook(); return; }
        if (e.target.closest('button, a, #endbox')) return;
        e.preventDefault(); down();
      };
      const up = () => { hold = false; };
      root.onpointerup = up;
      root.onpointercancel = up;
      document.addEventListener('keydown', onKey);
      document.addEventListener('keyup', onKeyUp);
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

    function down() {
      if (!g || state === 'dead') return;
      if (state === 'ready') { state = 'play'; setStatus(''); last = performance.now(); acc = 0; return; }
      if (press(g)) hold = true;
    }
    function onKey(e) {
      if (!root.isConnected) { stop(); return; }
      if (e.key === ' ' || e.key === 'ArrowUp') {
        if (e.target instanceof HTMLButtonElement && e.key === ' ') return;
        e.preventDefault();
        if (!e.repeat) down();
      }
    }
    function onKeyUp(e) { if (e.key === ' ' || e.key === 'ArrowUp') hold = false; }
    // si s'amaga l'app, s'atura (no xoca d'amagat)
    function onHide() { if (document.hidden && state === 'play') { state = 'ready'; hold = false; setStatus('Toca per continuar'); } }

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
        step(g, hold);
        scenery += g.speed;
        const p = points(g);
        if (p !== shown) { shown = p; const el = root.querySelector('#score'); if (el) el.textContent = p; }
        if (!g.alive) { state = 'dead'; deadT = 0; hold = false; if (navigator.vibrate) navigator.vibrate(60); }
      } else if (state === 'dead') {
        deadT++;
        if (deadT === 50) gameOver();
      }
    }

    function setStatus(t) { const el = root.querySelector('#status'); if (el) el.textContent = t; }

    // ---------- dibuix ----------
    // y del motor (des de terra cap amunt) a y de pantalla
    const sy = (y) => GROUND - y;

    function draw() {
      if (!ctx || !g) return;
      const { paper, paper2, ink, coral } = colors;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = paper; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      houses();
      bunting();
      for (const p of g.plats) stage(p);
      for (const o of g.obs) obstacle(o);
      for (const c of g.candies) candy(c.x, sy(c.y), 1);
      for (const p of g.pops) { ctx.globalAlpha = p.t / 18; candy(p.x, sy(p.y) - (18 - p.t) * 1.5, 1 + (18 - p.t) / 18); }
      ctx.globalAlpha = 1;
      // terra: vorera amb ratlles que corren
      ctx.fillStyle = ink; ctx.fillRect(0, GROUND, W, H - GROUND);
      ctx.fillStyle = coral;
      const off = scenery % 28;
      for (let x = -off; x < W; x += 28) ctx.fillRect(x, GROUND + 14, 14, 4);
      ctx.fillStyle = paper2; ctx.fillRect(0, GROUND, W, 3);
      skater();
    }

    // façanes al fons, que passen més a poc a poc
    function houses() {
      const { paper2, ink } = colors;
      const off = (scenery * 0.3) % 360;
      ctx.lineWidth = 1.5; ctx.strokeStyle = ink;
      const blocks = [[0, 70, 92], [70, 64, 120], [134, 58, 84], [192, 80, 108], [272, 88, 96]];
      for (const rep of [0, 360]) {
        for (const [bx, bw, bh] of blocks) {
          const x = bx + rep - off;
          if (x > W || x + bw < 0) continue;
          const y = GROUND - bh;
          ctx.fillStyle = paper2; ctx.fillRect(x, y, bw, bh); ctx.strokeRect(x, y, bw, bh);
          // finestres amb balcó
          ctx.fillStyle = ink;
          for (let wy = y + 14; wy < GROUND - 30; wy += 28) {
            for (let wx = x + 10; wx < x + bw - 14; wx += 20) {
              ctx.globalAlpha = 0.18; ctx.fillRect(wx, wy, 9, 13); ctx.globalAlpha = 1;
              ctx.fillRect(wx - 2, wy + 13, 13, 2);
            }
          }
        }
      }
    }

    // banderoles de festa major a dalt
    function bunting() {
      const { ink, coral } = colors;
      const off = (scenery * 0.5) % 30;
      ctx.strokeStyle = ink; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(0, 14); ctx.quadraticCurveTo(W / 2, 30, W, 14); ctx.stroke();
      for (let x = -off; x < W + 30; x += 30) {
        const y = 14 + 16 * (1 - ((x - W / 2) / (W / 2)) ** 2) * 0.55;
        ctx.fillStyle = Math.round((x + off + scenery * 0.5) / 30) % 2 ? coral : YELLOW;
        ctx.beginPath(); ctx.moveTo(x - 8, y); ctx.lineTo(x + 8, y); ctx.lineTo(x, y + 14); ctx.closePath(); ctx.fill();
      }
    }

    function obstacle(o) {
      const { paper, paper2, ink, coral } = colors;
      ctx.lineWidth = 2; ctx.strokeStyle = ink; ctx.lineJoin = 'round';
      const x = o.x, base = sy(o.y1);
      if (o.type === 'ocell') return bird(o);
      o.h = o.y2 - o.y1;
      if (o.type === 'con' || o.type === 'cons') {
        const n = o.type === 'cons' ? 2 : 1;
        for (let i = 0; i < n; i++) {
          const cx = x + 8 + i * 30;
          ctx.fillStyle = coral;
          ctx.beginPath(); ctx.moveTo(cx - 7, base - 3); ctx.lineTo(cx - 2, base - o.h); ctx.lineTo(cx + 2, base - o.h); ctx.lineTo(cx + 7, base - 3); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = paper; ctx.fillRect(cx - 4.5, base - 14, 9, 4);
          ctx.fillStyle = ink; ctx.fillRect(cx - 9, base - 3, 18, 3);
        }
      } else if (o.type === 'bota') {
        ctx.fillStyle = paper2;
        ctx.beginPath(); ctx.ellipse(x + o.w / 2, base - o.h / 2, o.w / 2, o.h / 2, 0, 0, 7); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = coral; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(x + 3, base - 8); ctx.lineTo(x + o.w - 3, base - 8); ctx.moveTo(x + 3, base - o.h + 8); ctx.lineTo(x + o.w - 3, base - o.h + 8); ctx.stroke();
      } else if (o.type === 'banc') {
        ctx.fillStyle = coral;
        ctx.fillRect(x, base - o.h, o.w, 6); ctx.strokeRect(x, base - o.h, o.w, 6);
        ctx.fillStyle = ink; ctx.fillRect(x + 4, base - o.h + 6, 4, o.h - 6); ctx.fillRect(x + o.w - 8, base - o.h + 6, 4, o.h - 6);
      } else if (o.type === 'caixes') {
        ctx.fillStyle = paper2;
        for (const [yy, hh] of [[base - 22, 22], [base - 44, 22]]) {
          ctx.fillRect(x, yy, o.w, hh); ctx.strokeRect(x, yy, o.w, hh);
          ctx.beginPath(); ctx.moveTo(x + 3, yy + 3); ctx.lineTo(x + o.w - 3, yy + hh - 3); ctx.moveTo(x + o.w - 3, yy + 3); ctx.lineTo(x + 3, yy + hh - 3); ctx.stroke();
        }
      } else if (o.type === 'pancarta') {
        const top = sy(o.y2), bot = sy(o.y1);
        ctx.strokeStyle = ink; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(x + 4, 18); ctx.lineTo(x + 4, top); ctx.moveTo(x + o.w - 4, 18); ctx.lineTo(x + o.w - 4, top); ctx.stroke();
        ctx.fillStyle = coral; ctx.lineWidth = 2;
        ctx.fillRect(x, top, o.w, bot - top); ctx.strokeRect(x, top, o.w, bot - top);
        ctx.fillStyle = paper; ctx.font = '700 10px "Hanken Grotesk", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('FESTA', x + o.w / 2, (top + bot) / 2 + 1);
      }
    }

    // entarimat de festa: tauló corall, potes al fons (s'hi passa per sota)
    function stage(p) {
      const { paper2, ink, coral } = colors;
      const top = sy(p.top);
      ctx.globalAlpha = 0.35; ctx.fillStyle = ink;
      for (let lx = p.x + 10; lx < p.x + p.w - 6; lx += 46) ctx.fillRect(lx, top + 8, 3, GROUND - top - 8);
      ctx.globalAlpha = 1;
      ctx.lineWidth = 2; ctx.strokeStyle = ink;
      ctx.fillStyle = paper2; ctx.fillRect(p.x, top + 4, p.w, 6); ctx.strokeRect(p.x, top + 4, p.w, 6);
      ctx.fillStyle = coral; ctx.fillRect(p.x, top, p.w, 5); ctx.strokeRect(p.x, top, p.w, 5);
      // garlanda per sota del tauló
      ctx.fillStyle = '#FFC828';
      for (let gx = p.x + 6; gx < p.x + p.w - 6; gx += 16) { ctx.beginPath(); ctx.moveTo(gx, top + 10); ctx.lineTo(gx + 8, top + 10); ctx.lineTo(gx + 4, top + 16); ctx.closePath(); ctx.fill(); }
    }

    // ocell que vola cap a tu, batent les ales
    function bird(o) {
      const { paper, ink } = colors;
      const cx = o.x + o.w / 2, cy = sy((o.y1 + o.y2) / 2);
      const up = Math.floor((g.t + o.x) / 7) % 2 === 0;
      ctx.lineWidth = 2; ctx.strokeStyle = ink; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.fillStyle = ink;
      ctx.beginPath(); ctx.ellipse(cx, cy, 10, 6, 0, 0, 7); ctx.fill();
      // cua cap a la dreta (vola cap a l'esquerra)
      ctx.beginPath(); ctx.moveTo(cx + 8, cy); ctx.lineTo(cx + 15, cy - 4); ctx.lineTo(cx + 15, cy + 3); ctx.closePath(); ctx.fill();
      // ala
      ctx.beginPath(); ctx.moveTo(cx - 2, cy - 2); ctx.lineTo(cx + 5, up ? cy - 13 : cy + 9); ctx.lineTo(cx + 7, cy - 1); ctx.stroke();
      // bec i ull
      ctx.fillStyle = '#FFC828';
      ctx.beginPath(); ctx.moveTo(cx - 9, cy - 2); ctx.lineTo(cx - 15, cy); ctx.lineTo(cx - 9, cy + 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = paper; ctx.beginPath(); ctx.arc(cx - 5, cy - 2, 1.6, 0, 7); ctx.fill();
    }

    // caramel embolicat
    function candy(x, y, k) {
      const { ink, coral } = colors;
      ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
      ctx.lineWidth = 1.5; ctx.strokeStyle = ink; ctx.fillStyle = coral;
      ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(-11, -5); ctx.lineTo(-11, 5); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(5, 0); ctx.lineTo(11, -5); ctx.lineTo(11, 5); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = YELLOW;
      ctx.beginPath(); ctx.arc(0, 0, CANDY_R - 2, 0, 7); ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    // rectangle arrodonit (roundRect no hi és als iPhone antics)
    function rrect(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    }

    function skater() {
      const { paper, ink, coral } = colors;
      const dead = state === 'dead';
      const feet = sy(g.y);
      const cx = PX + PW / 2;
      const roll = state === 'play' ? g.t : 0;
      // la taula (en caure, segueix rodant endavant)
      const bx = dead ? cx + deadT * 3 : cx;
      ctx.lineWidth = 2; ctx.strokeStyle = ink;
      ctx.fillStyle = coral;
      rrect(bx - 15, feet - 7, 30, 4, 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = ink;
      for (const wx of [bx - 9, bx + 9]) { ctx.beginPath(); ctx.arc(wx, feet - 1.5, 2.6, 0, 7); ctx.fill(); }
      // el noi
      ctx.save();
      if (dead) {
        const t = Math.min(deadT, 30);
        ctx.translate(cx - t * 0.6, feet - 7 - Math.sin(Math.min(deadT, 24) / 24 * Math.PI) * 14);
        ctx.rotate(-Math.min(1.5, t * 0.06));
      } else {
        ctx.translate(cx, feet - 7);
      }
      const crouch = g.landT ? 4 : (!g.ground && g.vy > 0 ? 3 : 0);
      const lean = !g.ground ? -0.08 : Math.sin(roll / 9) * 0.03;
      ctx.rotate(lean);
      ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.strokeStyle = ink;
      // cames
      const hip = -14 + crouch;
      ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(-4, hip / 2 - 1); ctx.lineTo(-1, hip); ctx.moveTo(6, 0); ctx.lineTo(5, hip / 2 + 1); ctx.lineTo(2, hip); ctx.stroke();
      // cos (samarreta groga)
      ctx.fillStyle = YELLOW; ctx.lineWidth = 2;
      rrect(-6, hip - 14, 12, 15, 4); ctx.fill(); ctx.stroke();
      // braços oberts per fer equilibri
      const arm = !g.ground ? -6 : Math.sin(roll / 7) * 2;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-5, hip - 11); ctx.lineTo(-13, hip - 7 + arm); ctx.moveTo(5, hip - 11); ctx.lineTo(13, hip - 9 - arm); ctx.stroke();
      // cap amb gorra corall (visera endavant)
      ctx.lineWidth = 2; ctx.fillStyle = paper;
      ctx.beginPath(); ctx.arc(1, hip - 20, 6, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = coral;
      ctx.beginPath(); ctx.arc(1, hip - 21, 6, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillRect(5, hip - 22, 6, 2.5);
      ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(4, hip - 19, 1.1, 0, 7); ctx.fill();
      ctx.restore();
    }

    // ---------- 3) final ----------
    function gameOver() {
      if (!root.isConnected || !g) return;
      stop(); unhook();
      draw();
      const pts = points(g), m = metres(g), record = pts > best();
      if (record) setRecord('monopati', pts);
      submitScore('monopati', '', pts);
      setStatus('Patacada!');
      const box = root.querySelector('#endbox');
      box.innerHTML = `
        <div class="panel center stack" style="margin-top:14px;--stack-gap:8px">
          <h2 style="font-size:28px;color:var(--accent)">${record && pts ? 'Nou rècord!' : 'Fi del passeig'}</h2>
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
