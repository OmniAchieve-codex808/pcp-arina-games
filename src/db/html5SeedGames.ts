import type { GameCategory } from '../shared/gameTypes.ts';

export interface Html5SeedGame {
  slug: string;
  title: string;
  description: string;
  category: GameCategory;
  controlsGuide: string;
  thumbnailUrl: string;
  featured: boolean;
  playsCount: number;
  likesCount: number;
  ratingAvg: number;
  htmlContent: string;
}

export const HTML5_STARTER_TEMPLATE = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>My HTML5 Game</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%; height: 100%; overflow: hidden;
      background: #0b0d14; color: #f1f5f9;
      font-family: system-ui, -apple-system, sans-serif;
      display: flex; align-items: center; justify-content: center;
      user-select: none; touch-action: none;
    }
    canvas { width: 100%; height: 100%; display: block; }
    .hud {
      position: fixed; top: 14px; left: 16px; right: 16px;
      display: flex; justify-content: space-between;
      font-size: 14px; font-weight: 600; pointer-events: none;
    }
    .overlay {
      position: fixed; inset: 0;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      background: rgba(11, 13, 20, 0.84); gap: 12px; text-align: center; padding: 20px;
    }
    button {
      background: #7c3aed; color: #fff; border: 0; border-radius: 8px;
      padding: 10px 22px; font-size: 14px; font-weight: 600; cursor: pointer;
    }
    button:hover { background: #6d28d9; }
  </style>
</head>
<body>
  <canvas id="c"></canvas>
  <div class="hud">
    <span id="score">Score: 0</span>
    <span id="time">Time: 20s</span>
  </div>
  <div class="overlay" id="overlay">
    <h1>Orb Tapper</h1>
    <p>Click or tap glowing orbs before time runs out.</p>
    <button id="startBtn">Start Game</button>
  </div>
  <script>
    const canvas = document.getElementById('c');
    const ctx = canvas.getContext('2d');
    const scoreEl = document.getElementById('score');
    const timeEl = document.getElementById('time');
    const overlay = document.getElementById('overlay');
    const startBtn = document.getElementById('startBtn');

    let w = 0, h = 0, score = 0, timeLeft = 20, running = false, last = 0;
    const orb = { x: 200, y: 200, r: 28 };

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    window.addEventListener('resize', resize);
    resize();

    function spawnOrb() {
      orb.x = 60 + Math.random() * Math.max(40, w - 120);
      orb.y = 70 + Math.random() * Math.max(40, h - 140);
    }

    function sendScore(val) {
      window.parent.postMessage({ type: 'ARCADEFORGE_SCORE', score: Math.round(val) }, '*');
    }

    function start() {
      score = 0; timeLeft = 20; running = true;
      overlay.style.display = 'none';
      scoreEl.textContent = 'Score: 0';
      spawnOrb();
      last = performance.now();
      requestAnimationFrame(loop);
    }

    canvas.addEventListener('pointerdown', (e) => {
      if (!running) return;
      const dx = e.clientX - orb.x, dy = e.clientY - orb.y;
      if (dx * dx + dy * dy <= (orb.r + 14) * (orb.r + 14)) {
        score += 50;
        scoreEl.textContent = 'Score: ' + score;
        spawnOrb();
      }
    });

    startBtn.addEventListener('click', start);

    function loop(now) {
      if (!running) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      timeLeft = Math.max(0, timeLeft - dt);
      timeEl.textContent = 'Time: ' + Math.ceil(timeLeft) + 's';

      ctx.fillStyle = '#0b0d14';
      ctx.fillRect(0, 0, w, h);

      ctx.beginPath();
      ctx.arc(orb.x, orb.y, orb.r, 0, Math.PI * 2);
      ctx.fillStyle = '#10b981';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#a7f3d0';
      ctx.stroke();

      if (timeLeft <= 0) {
        running = false;
        sendScore(score);
        overlay.innerHTML = '<h1>Time Up</h1><p>Final Score: ' + score + '</p><button id="retryBtn">Play Again</button>';
        overlay.style.display = 'flex';
        document.getElementById('retryBtn').addEventListener('click', start);
        return;
      }
      requestAnimationFrame(loop);
    }
  </script>
</body>
</html>`;

const PRISM_BREAKOUT_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Prism Breakout</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%; height: 100%; overflow: hidden;
      background: #090c16; color: #f1f5f9;
      font-family: system-ui, -apple-system, sans-serif;
      touch-action: none; user-select: none;
    }
    canvas { width: 100%; height: 100%; display: block; }
    .hud {
      position: fixed; top: 12px; left: 16px; right: 16px;
      display: flex; align-items: center; justify-content: space-between;
      font-size: 13px; font-weight: 600; color: #cbd5e1; pointer-events: none;
    }
    .hud-group { display: flex; gap: 16px; align-items: center; }
    .val { font-family: ui-monospace, monospace; color: #34d399; }
    .lives { font-family: ui-monospace, monospace; color: #fbbf24; }
    .hud-btns { pointer-events: auto; display: flex; gap: 8px; }
    .icon-btn {
      background: rgba(15, 23, 42, 0.85); color: #e2e8f0;
      border: 1px solid #334155; border-radius: 7px;
      padding: 5px 10px; font-size: 12px; font-weight: 600; cursor: pointer;
    }
    .icon-btn:hover { background: #1e293b; }
    .overlay {
      position: fixed; inset: 0;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      background: rgba(9, 12, 22, 0.84); padding: 24px; text-align: center;
    }
    .overlay h1 { font-size: clamp(26px, 4vw, 40px); font-weight: 700; letter-spacing: -0.02em; }
    .overlay p { margin-top: 8px; font-size: 14px; color: #94a3b8; max-width: 380px; line-height: 1.5; }
    .score-big { margin-top: 10px; font-family: ui-monospace, monospace; font-size: 20px; color: #34d399; font-weight: 700; }
    .play-btn {
      margin-top: 20px; background: #7c3aed; color: #fff; border: 0; border-radius: 9px;
      padding: 11px 28px; font-size: 14px; font-weight: 600; cursor: pointer;
    }
    .play-btn:hover { background: #6d28d9; }
  </style>
</head>
<body>
  <canvas id="game"></canvas>
  <div class="hud">
    <div class="hud-group">
      <span>Score <strong class="val" id="scoreEl">0</strong></span>
      <span>Level <strong class="val" id="levelEl">1</strong></span>
      <span>Lives <strong class="lives" id="livesEl">3</strong></span>
    </div>
    <div class="hud-btns">
      <button class="icon-btn" id="muteBtn">Sound On</button>
      <button class="icon-btn" id="pauseBtn">Pause</button>
    </div>
  </div>
  <div class="overlay" id="overlay">
    <h1>Prism Breakout</h1>
    <p>Move your mouse, drag on touch screens, or press A / D (Arrow keys) to deflect plasma spheres and shatter armored crystal walls.</p>
    <button class="play-btn" id="startBtn">Start Game</button>
  </div>

  <script>
    const canvas = document.getElementById('game');
    const ctx = canvas.getContext('2d');
    const scoreEl = document.getElementById('scoreEl');
    const levelEl = document.getElementById('levelEl');
    const livesEl = document.getElementById('livesEl');
    const overlay = document.getElementById('overlay');
    const startBtn = document.getElementById('startBtn');
    const muteBtn = document.getElementById('muteBtn');
    const pauseBtn = document.getElementById('pauseBtn');

    let W = 960, H = 540, dpr = 1;
    let audioCtx = null, muted = false;
    let state = 'menu'; // menu | playing | paused | over
    let score = 0, lives = 3, level = 1, combo = 0;
    let lastTs = 0, shake = 0;

    const paddle = { x: 400, y: 492, w: 128, h: 14, baseW: 128, widenTimer: 0 };
    let balls = [];
    let bricks = [];
    let particles = [];
    let powerups = [];
    const keys = { left: false, right: false };

    function sfx(freq, endFreq, dur, type = 'triangle', vol = 0.08) {
      if (muted) return;
      try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const now = audioCtx.currentTime;
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(freq, now);
        o.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
        g.gain.setValueAtTime(vol, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + dur);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(now); o.stop(now + dur + 0.01);
      } catch {}
    }

    function sendScore(val) {
      try {
        window.parent.postMessage({ type: 'ARCADEFORGE_SCORE', score: Math.max(0, Math.round(val)) }, '*');
      } catch {}
    }

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      W = Math.max(320, rect.width || window.innerWidth);
      H = Math.max(240, rect.height || window.innerHeight);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      paddle.y = H - 38;
      paddle.baseW = Math.max(84, Math.min(148, W * 0.145));
      paddle.w = paddle.widenTimer > 0 ? paddle.baseW * 1.48 : paddle.baseW;
      paddle.x = Math.max(12, Math.min(W - paddle.w - 12, paddle.x));
    }
    window.addEventListener('resize', resize);
    resize();

    const COLORS = ['#a78bfa', '#38bdf8', '#34d399', '#fbbf24', '#fb7185'];

    function buildLevel(lvl) {
      bricks = [];
      powerups = [];
      const cols = W < 540 ? 7 : 10;
      const rows = Math.min(6, 3 + lvl);
      const padX = Math.max(20, W * 0.06);
      const gap = 8;
      const bw = (W - padX * 2 - gap * (cols - 1)) / cols;
      const bh = Math.max(18, Math.min(26, H * 0.044));
      const startY = 64;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (lvl % 2 === 0 && (c === 0 || c === cols - 1) && r === 0) continue;
          const hp = (lvl >= 2 && r === 0) || (lvl >= 3 && r === 1 && c % 2 === 0) ? 2 : 1;
          bricks.push({
            x: padX + c * (bw + gap),
            y: startY + r * (bh + gap),
            w: bw,
            h: bh,
            hp,
            maxHp: hp,
            color: COLORS[r % COLORS.length],
          });
        }
      }
    }

    function spawnBall(x, y, vx, vy) {
      const speed = Math.min(540, 340 + level * 26);
      const mag = Math.hypot(vx, vy) || 1;
      balls.push({
        x: x ?? paddle.x + paddle.w / 2,
        y: y ?? paddle.y - 12,
        r: Math.max(6.5, Math.min(9, W * 0.009)),
        vx: (vx / mag) * speed,
        vy: (vy / mag) * speed,
        trail: [],
      });
    }

    function burst(x, y, color, count = 10) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 60 + Math.random() * 190;
        particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.35 + Math.random() * 0.25, maxLife: 0.6, color, r: 2 + Math.random() * 3 });
      }
    }

    function startGame() {
      score = 0; lives = 3; level = 1; combo = 0;
      paddle.widenTimer = 0; paddle.w = paddle.baseW;
      paddle.x = W / 2 - paddle.w / 2;
      balls = []; particles = []; powerups = [];
      buildLevel(level);
      spawnBall(undefined, undefined, 0.45, -1);
      updateHud();
      state = 'playing';
      pauseBtn.textContent = 'Pause';
      overlay.style.display = 'none';
      lastTs = performance.now();
      requestAnimationFrame(loop);
    }

    function updateHud() {
      scoreEl.textContent = String(score);
      levelEl.textContent = String(level);
      livesEl.textContent = String(lives);
    }

    function endGame(won) {
      state = 'over';
      sendScore(score);
      overlay.innerHTML =
        '<h1>' + (won ? 'Sector Cleared!' : 'Game Over') + '</h1>' +
        '<div class="score-big">Final Score: ' + score + '</div>' +
        '<p>' + (won ? 'You shattered every prism wall.' : 'Keep the paddle beneath the sphere and chain hits for combo points.') + '</p>' +
        '<button class="play-btn" id="retryBtn">Play Again</button>';
      overlay.style.display = 'flex';
      document.getElementById('retryBtn').addEventListener('click', startGame);
    }

    window.addEventListener('keydown', (e) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = true;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true;
      if (e.code === 'KeyP' && (state === 'playing' || state === 'paused')) togglePause();
    });
    window.addEventListener('keyup', (e) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
    });

    function movePaddleTo(clientX) {
      const rect = canvas.getBoundingClientRect();
      const x = clientX - rect.left;
      paddle.x = Math.max(10, Math.min(W - paddle.w - 10, x - paddle.w / 2));
    }
    canvas.addEventListener('pointermove', (e) => { if (state === 'playing') movePaddleTo(e.clientX); });
    canvas.addEventListener('pointerdown', (e) => { if (state === 'playing') movePaddleTo(e.clientX); });

    function togglePause() {
      if (state === 'playing') {
        state = 'paused';
        pauseBtn.textContent = 'Resume';
        overlay.innerHTML = '<h1>Paused</h1><button class="play-btn" id="resumeBtn">Resume Game</button>';
        overlay.style.display = 'flex';
        document.getElementById('resumeBtn').addEventListener('click', togglePause);
      } else if (state === 'paused') {
        state = 'playing';
        pauseBtn.textContent = 'Pause';
        overlay.style.display = 'none';
        lastTs = performance.now();
        requestAnimationFrame(loop);
      }
    }

    startBtn.addEventListener('click', startGame);
    pauseBtn.addEventListener('click', () => { if (state === 'playing' || state === 'paused') togglePause(); });
    muteBtn.addEventListener('click', () => { muted = !muted; muteBtn.textContent = muted ? 'Sound Off' : 'Sound On'; });

    function loop(now) {
      if (state !== 'playing') return;
      const dt = Math.min(0.032, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const pSpeed = Math.max(440, W * 0.65);
      if (keys.left) paddle.x = Math.max(10, paddle.x - pSpeed * dt);
      if (keys.right) paddle.x = Math.min(W - paddle.w - 10, paddle.x + pSpeed * dt);

      if (paddle.widenTimer > 0) {
        paddle.widenTimer -= dt;
        const targetW = paddle.widenTimer > 0 ? paddle.baseW * 1.48 : paddle.baseW;
        paddle.w += (targetW - paddle.w) * 0.2;
      }

      if (shake > 0) shake = Math.max(0, shake - dt * 28);

      // Update balls
      for (let i = balls.length - 1; i >= 0; i--) {
        const b = balls[i];
        b.trail.push({ x: b.x, y: b.y });
        if (b.trail.length > 7) b.trail.shift();

        b.x += b.vx * dt;
        b.y += b.vy * dt;

        if (b.x - b.r < 0) { b.x = b.r; b.vx = Math.abs(b.vx); sfx(320, 260, 0.05); }
        if (b.x + b.r > W) { b.x = W - b.r; b.vx = -Math.abs(b.vx); sfx(320, 260, 0.05); }
        if (b.y - b.r < 0) { b.y = b.r; b.vy = Math.abs(b.vy); sfx(360, 290, 0.05); }

        // Paddle collision
        if (
          b.vy > 0 &&
          b.y + b.r >= paddle.y &&
          b.y - b.r <= paddle.y + paddle.h &&
          b.x >= paddle.x - b.r &&
          b.x <= paddle.x + paddle.w + b.r
        ) {
          const hit = ((b.x - (paddle.x + paddle.w / 2)) / (paddle.w / 2));
          const speed = Math.hypot(b.vx, b.vy);
          const angle = hit * 1.08;
          b.vx = Math.sin(angle) * speed;
          b.vy = -Math.abs(Math.cos(angle) * speed);
          b.y = paddle.y - b.r - 1;
          combo = 0;
          sfx(240, 440, 0.08, 'sine', 0.09);
        }

        // Brick collisions
        for (let j = bricks.length - 1; j >= 0; j--) {
          const br = bricks[j];
          if (
            b.x + b.r > br.x &&
            b.x - b.r < br.x + br.w &&
            b.y + b.r > br.y &&
            b.y - b.r < br.y + br.h
          ) {
            const overlapX = Math.min(b.x + b.r - br.x, br.x + br.w - (b.x - b.r));
            const overlapY = Math.min(b.y + b.r - br.y, br.y + br.h - (b.y - b.r));
            if (overlapX < overlapY) b.vx = -b.vx;
            else b.vy = -b.vy;

            br.hp -= 1;
            combo += 1;
            shake = 3.5;
            if (br.hp <= 0) {
              const pts = 25 * Math.min(combo, 6);
              score += pts;
              burst(br.x + br.w / 2, br.y + br.h / 2, br.color, 12);
              sfx(460 + Math.min(combo, 8) * 55, 720, 0.09, 'triangle', 0.08);
              if (Math.random() < 0.19) {
                powerups.push({
                  x: br.x + br.w / 2,
                  y: br.y + br.h / 2,
                  vy: 155,
                  kind: Math.random() < 0.5 ? 'multi' : 'wide',
                });
              }
              bricks.splice(j, 1);
            } else {
              score += 10;
              burst(b.x, b.y, '#e2e8f0', 6);
              sfx(280, 180, 0.06, 'square', 0.06);
            }
            updateHud();
            break;
          }
        }

        if (b.y - b.r > H + 16) {
          balls.splice(i, 1);
        }
      }

      if (balls.length === 0) {
        lives -= 1;
        combo = 0;
        sfx(180, 60, 0.25, 'sawtooth', 0.11);
        updateHud();
        if (lives <= 0) {
          endGame(false);
          return;
        }
        spawnBall(undefined, undefined, 0.4, -1);
      }

      // Powerups
      for (let i = powerups.length - 1; i >= 0; i--) {
        const pu = powerups[i];
        pu.y += pu.vy * dt;
        if (
          pu.y + 10 >= paddle.y &&
          pu.y - 10 <= paddle.y + paddle.h &&
          pu.x >= paddle.x &&
          pu.x <= paddle.x + paddle.w
        ) {
          if (pu.kind === 'wide') {
            paddle.widenTimer = 9;
          } else if (balls.length < 5) {
            const src = balls[0];
            if (src) {
              spawnBall(src.x, src.y, -src.vx + 90, -Math.abs(src.vy));
              spawnBall(src.x, src.y, src.vx - 90, -Math.abs(src.vy));
            }
          }
          score += 50;
          updateHud();
          sfx(520, 980, 0.15, 'sine', 0.09);
          powerups.splice(i, 1);
        } else if (pu.y > H + 20) {
          powerups.splice(i, 1);
        }
      }

      // Next level
      if (bricks.length === 0) {
        score += 200;
        level += 1;
        sfx(523, 1046, 0.28, 'triangle', 0.1);
        if (level > 4) {
          endGame(true);
          return;
        }
        updateHud();
        buildLevel(level);
        balls = [];
        spawnBall(undefined, undefined, 0.42, -1);
      }

      // Particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        if (p.life <= 0) particles.splice(i, 1);
      }

      // Render
      ctx.save();
      if (shake > 0) {
        ctx.translate((Math.random() - 0.5) * shake * 2, (Math.random() - 0.5) * shake * 2);
      }

      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#070a14');
      bg.addColorStop(1, '#11182c');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Subtle grid
      ctx.strokeStyle = 'rgba(148,163,184,0.045)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx < W; gx += 48) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
      for (let gy = 0; gy < H; gy += 48) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }

      // Bricks
      for (const br of bricks) {
        ctx.fillStyle = br.color;
        ctx.beginPath();
        ctx.roundRect(br.x, br.y, br.w, br.h, 5);
        ctx.fill();
        if (br.hp > 1) {
          ctx.strokeStyle = '#f8fafc';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(br.x + 3, br.y + 3, br.w - 6, 4);
      }

      // Powerups
      for (const pu of powerups) {
        ctx.fillStyle = pu.kind === 'wide' ? '#38bdf8' : '#fbbf24';
        ctx.beginPath();
        ctx.roundRect(pu.x - 16, pu.y - 9, 32, 18, 9);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(pu.kind === 'wide' ? 'WIDE' : 'x3', pu.x, pu.y + 0.5);
      }

      // Paddle
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.roundRect(paddle.x, paddle.y, paddle.w, paddle.h, 7);
      ctx.fill();
      ctx.fillStyle = '#8b5cf6';
      ctx.fillRect(paddle.x + 12, paddle.y + 3, paddle.w - 24, 4);

      // Balls
      for (const b of balls) {
        b.trail.forEach((pt, idx) => {
          ctx.globalAlpha = (idx / b.trail.length) * 0.25;
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, b.r * 0.85, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Particles
      for (const p of particles) {
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      requestAnimationFrame(loop);
    }

    // Initial background draw
    ctx.fillStyle = '#090c16';
    ctx.fillRect(0, 0, W, H);
  </script>
</body>
</html>`;

const ORBIT_SNAKE_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Orbit Snake</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%; height: 100%; overflow: hidden;
      background: #070b14; color: #f1f5f9;
      font-family: system-ui, -apple-system, sans-serif;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      user-select: none; touch-action: none;
    }
    canvas { width: 100%; height: 100%; display: block; }
    .hud {
      position: fixed; top: 12px; left: 16px; right: 16px;
      display: flex; justify-content: space-between; align-items: center;
      font-size: 13px; font-weight: 600; color: #cbd5e1; pointer-events: none;
    }
    .val { font-family: ui-monospace, monospace; color: #38bdf8; }
    .gold { font-family: ui-monospace, monospace; color: #fbbf24; }
    .hud-group { display: flex; gap: 16px; }
    .hud-btns { pointer-events: auto; display: flex; gap: 8px; }
    .btn-sm {
      background: rgba(15, 23, 42, 0.85); color: #e2e8f0;
      border: 1px solid #334155; border-radius: 7px;
      padding: 5px 10px; font-size: 12px; font-weight: 600; cursor: pointer;
    }
    .dpad {
      position: fixed; bottom: 14px; left: 50%; transform: translateX(-50%);
      display: none; gap: 6px;
    }
    @media (pointer: coarse), (max-width: 760px) {
      .dpad { display: flex; }
    }
    .dpad button {
      width: 48px; height: 42px; border-radius: 8px;
      background: rgba(15, 23, 42, 0.82); color: #e2e8f0;
      border: 1px solid #334155; font-size: 15px; font-weight: 700;
    }
    .overlay {
      position: fixed; inset: 0;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      background: rgba(7, 11, 20, 0.85); padding: 24px; text-align: center;
    }
    .overlay h1 { font-size: clamp(26px, 4vw, 40px); font-weight: 700; }
    .overlay p { margin-top: 8px; font-size: 14px; color: #94a3b8; max-width: 360px; line-height: 1.5; }
    .score-big { margin-top: 10px; font-family: ui-monospace, monospace; font-size: 20px; color: #34d399; font-weight: 700; }
    .play-btn {
      margin-top: 20px; background: #10b981; color: #062118; border: 0; border-radius: 9px;
      padding: 11px 28px; font-size: 14px; font-weight: 700; cursor: pointer;
    }
    .play-btn:hover { background: #34d399; }
  </style>
</head>
<body>
  <canvas id="c"></canvas>
  <div class="hud">
    <div class="hud-group">
      <span>Score <strong class="val" id="scoreEl">0</strong></span>
      <span>Best <strong class="gold" id="bestEl">0</strong></span>
      <span>Length <strong class="val" id="lenEl">4</strong></span>
    </div>
    <div class="hud-btns">
      <button class="btn-sm" id="wrapBtn">Wrap: On</button>
      <button class="btn-sm" id="muteBtn">Sound On</button>
    </div>
  </div>
  <div class="dpad">
    <button data-dir="left">&#8592;</button>
    <button data-dir="up">&#8593;</button>
    <button data-dir="down">&#8595;</button>
    <button data-dir="right">&#8594;</button>
  </div>
  <div class="overlay" id="overlay">
    <h1>Orbit Snake</h1>
    <p>Steer with WASD, Arrow keys, or swipe. Collect emerald cores and catch golden bonus stars before they fade.</p>
    <button class="play-btn" id="startBtn">Start Game</button>
  </div>

  <script>
    const canvas = document.getElementById('c');
    const ctx = canvas.getContext('2d');
    const scoreEl = document.getElementById('scoreEl');
    const bestEl = document.getElementById('bestEl');
    const lenEl = document.getElementById('lenEl');
    const wrapBtn = document.getElementById('wrapBtn');
    const muteBtn = document.getElementById('muteBtn');
    const overlay = document.getElementById('overlay');
    const startBtn = document.getElementById('startBtn');

    const COLS = 28, ROWS = 16;
    let W = 960, H = 540, cell = 28, ox = 0, oy = 0;
    let snake = [], dir = { x: 1, y: 0 }, nextDir = { x: 1, y: 0 };
    let food = null, bonus = null, bonusTimer = 0;
    let score = 0, best = 0, wrapMode = true, muted = false;
    let running = false, acc = 0, last = 0, audioCtx = null;

    function sfx(freq, endFreq, dur) {
      if (muted) return;
      try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const now = audioCtx.currentTime;
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(freq, now);
        o.frequency.exponentialRampToValueAtTime(endFreq, now + dur);
        g.gain.setValueAtTime(0.08, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + dur);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(now); o.stop(now + dur + 0.01);
      } catch {}
    }

    function sendScore(val) {
      try {
        window.parent.postMessage({ type: 'ARCADEFORGE_SCORE', score: Math.max(0, Math.round(val)) }, '*');
      } catch {}
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth; H = window.innerHeight;
      canvas.width = W * dpr; canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const maxW = W - 28;
      const maxH = H - 76;
      cell = Math.max(12, Math.floor(Math.min(maxW / COLS, maxH / ROWS)));
      ox = Math.floor((W - COLS * cell) / 2);
      oy = Math.floor((H - ROWS * cell) / 2) + 14;
    }
    window.addEventListener('resize', resize);
    resize();

    function randomFreeCell() {
      for (let t = 0; t < 200; t++) {
        const cx = Math.floor(Math.random() * COLS);
        const cy = Math.floor(Math.random() * ROWS);
        if (!snake.some(s => s.x === cx && s.y === cy)) return { x: cx, y: cy };
      }
      return { x: 2, y: 2 };
    }

    function start() {
      const mx = Math.floor(COLS / 2), my = Math.floor(ROWS / 2);
      snake = [{ x: mx, y: my }, { x: mx - 1, y: my }, { x: mx - 2, y: my }, { x: mx - 3, y: my }];
      dir = { x: 1, y: 0 }; nextDir = { x: 1, y: 0 };
      score = 0; bonus = null; bonusTimer = 0; acc = 0;
      food = randomFreeCell();
      running = true;
      overlay.style.display = 'none';
      scoreEl.textContent = '0';
      lenEl.textContent = '4';
      last = performance.now();
      requestAnimationFrame(loop);
    }

    function setDirection(dx, dy) {
      if (dir.x === -dx && dir.y === -dy) return;
      nextDir = { x: dx, y: dy };
    }

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'KeyW'].includes(e.code)) { e.preventDefault(); setDirection(0, -1); }
      if (['ArrowDown', 'KeyS'].includes(e.code)) { e.preventDefault(); setDirection(0, 1); }
      if (['ArrowLeft', 'KeyA'].includes(e.code)) { e.preventDefault(); setDirection(-1, 0); }
      if (['ArrowRight', 'KeyD'].includes(e.code)) { e.preventDefault(); setDirection(1, 0); }
    });

    document.querySelectorAll('.dpad button').forEach(btn => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        const d = btn.getAttribute('data-dir');
        if (d === 'up') setDirection(0, -1);
        if (d === 'down') setDirection(0, 1);
        if (d === 'left') setDirection(-1, 0);
        if (d === 'right') setDirection(1, 0);
      });
    });

    let sx = 0, sy = 0;
    canvas.addEventListener('touchstart', (e) => {
      sx = e.touches[0].clientX; sy = e.touches[0].clientY;
    }, { passive: true });
    canvas.addEventListener('touchend', (e) => {
      const dx = e.changedTouches[0].clientX - sx;
      const dy = e.changedTouches[0].clientY - sy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      if (Math.abs(dx) > Math.abs(dy)) setDirection(dx > 0 ? 1 : -1, 0);
      else setDirection(0, dy > 0 ? 1 : -1);
    }, { passive: true });

    wrapBtn.addEventListener('click', () => {
      wrapMode = !wrapMode;
      wrapBtn.textContent = 'Wrap: ' + (wrapMode ? 'On' : 'Off');
    });
    muteBtn.addEventListener('click', () => {
      muted = !muted;
      muteBtn.textContent = muted ? 'Sound Off' : 'Sound On';
    });
    startBtn.addEventListener('click', start);

    function gameOver() {
      running = false;
      if (score > best) best = score;
      bestEl.textContent = String(best);
      sendScore(score);
      sfx(180, 55, 0.28);
      overlay.innerHTML =
        '<h1>Run Complete</h1>' +
        '<div class="score-big">Final Score: ' + score + '</div>' +
        '<p>Length reached: ' + snake.length + ' segments.</p>' +
        '<button class="play-btn" id="retryBtn">Play Again</button>';
      overlay.style.display = 'flex';
      document.getElementById('retryBtn').addEventListener('click', start);
    }

    function step() {
      dir = { ...nextDir };
      let nx = snake[0].x + dir.x;
      let ny = snake[0].y + dir.y;

      if (wrapMode) {
        nx = (nx + COLS) % COLS;
        ny = (ny + ROWS) % ROWS;
      } else if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) {
        gameOver();
        return;
      }

      if (snake.some(s => s.x === nx && s.y === ny)) {
        gameOver();
        return;
      }

      snake.unshift({ x: nx, y: ny });

      if (food && nx === food.x && ny === food.y) {
        score += 25;
        sfx(520, 880, 0.11);
        food = randomFreeCell();
        if (!bonus && Math.random() < 0.3) {
          bonus = randomFreeCell();
          bonusTimer = 7.5;
        }
      } else if (bonus && nx === bonus.x && ny === bonus.y) {
        score += 100;
        sfx(720, 1240, 0.16);
        bonus = null;
      } else {
        snake.pop();
      }

      scoreEl.textContent = String(score);
      lenEl.textContent = String(snake.length);
    }

    function draw() {
      ctx.fillStyle = '#070b14';
      ctx.fillRect(0, 0, W, H);

      // Arena surface
      ctx.fillStyle = '#0d1424';
      ctx.strokeStyle = wrapMode ? 'rgba(56,189,248,0.35)' : 'rgba(244,63,94,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(ox - 2, oy - 2, COLS * cell + 4, ROWS * cell + 4, 8);
      ctx.fill();
      ctx.stroke();

      // Grid lines
      ctx.strokeStyle = 'rgba(148,163,184,0.06)';
      ctx.lineWidth = 1;
      for (let x = 1; x < COLS; x++) {
        ctx.beginPath(); ctx.moveTo(ox + x * cell, oy); ctx.lineTo(ox + x * cell, oy + ROWS * cell); ctx.stroke();
      }
      for (let y = 1; y < ROWS; y++) {
        ctx.beginPath(); ctx.moveTo(ox, oy + y * cell); ctx.lineTo(ox + COLS * cell, oy + y * cell); ctx.stroke();
      }

      // Food
      if (food) {
        const fx = ox + food.x * cell + cell / 2;
        const fy = oy + food.y * cell + cell / 2;
        ctx.fillStyle = '#10b981';
        ctx.beginPath();
        ctx.arc(fx, fy, cell * 0.36, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#a7f3d0';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Bonus star
      if (bonus) {
        const bx = ox + bonus.x * cell + cell / 2;
        const by = oy + bonus.y * cell + cell / 2;
        const pulse = 0.85 + Math.sin(performance.now() * 0.01) * 0.15;
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(bx, by, cell * 0.4 * pulse, 0, Math.PI * 2);
        ctx.fill();
      }

      // Snake
      snake.forEach((seg, idx) => {
        const px = ox + seg.x * cell + 2;
        const py = oy + seg.y * cell + 2;
        const sz = cell - 4;
        ctx.fillStyle = idx === 0 ? '#a78bfa' : idx % 2 === 0 ? '#38bdf8' : '#6366f1';
        ctx.beginPath();
        ctx.roundRect(px, py, sz, sz, idx === 0 ? 7 : 5);
        ctx.fill();
      });
    }

    function loop(now) {
      if (!running) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (bonus) {
        bonusTimer -= dt;
        if (bonusTimer <= 0) bonus = null;
      }
      const interval = Math.max(0.068, 0.145 - Math.floor(score / 100) * 0.01);
      acc += dt;
      while (acc >= interval && running) {
        acc -= interval;
        step();
      }
      draw();
      if (running) requestAnimationFrame(loop);
    }

    draw();
  </script>
</body>
</html>`;

const OBSIDIAN_RUNNER_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Obsidian Runner</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%; height: 100%; overflow: hidden;
      background: #0a0c18; color: #f1f5f9;
      font-family: system-ui, -apple-system, sans-serif;
      user-select: none; touch-action: none;
    }
    canvas { width: 100%; height: 100%; display: block; }
    .hud {
      position: fixed; top: 12px; left: 16px; right: 16px;
      display: flex; justify-content: space-between; align-items: center;
      font-size: 13px; font-weight: 600; color: #cbd5e1; pointer-events: none;
    }
    .hud-group { display: flex; gap: 16px; }
    .val { font-family: ui-monospace, monospace; color: #34d399; }
    .amber { font-family: ui-monospace, monospace; color: #fbbf24; }
    .btn-sm {
      pointer-events: auto;
      background: rgba(15, 23, 42, 0.85); color: #e2e8f0;
      border: 1px solid #334155; border-radius: 7px;
      padding: 5px 10px; font-size: 12px; font-weight: 600; cursor: pointer;
    }
    .overlay {
      position: fixed; inset: 0;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      background: rgba(10, 12, 24, 0.82); padding: 24px; text-align: center;
    }
    .overlay h1 { font-size: clamp(26px, 4vw, 40px); font-weight: 700; }
    .overlay p { margin-top: 8px; font-size: 14px; color: #94a3b8; max-width: 380px; line-height: 1.5; }
    .score-big { margin-top: 10px; font-family: ui-monospace, monospace; font-size: 20px; color: #34d399; font-weight: 700; }
    .play-btn {
      margin-top: 20px; background: #8b5cf6; color: #fff; border: 0; border-radius: 9px;
      padding: 11px 28px; font-size: 14px; font-weight: 600; cursor: pointer;
    }
    .play-btn:hover { background: #7c3aed; }
  </style>
</head>
<body>
  <canvas id="c"></canvas>
  <div class="hud">
    <div class="hud-group">
      <span>Score <strong class="val" id="scoreEl">0</strong></span>
      <span>Shards <strong class="amber" id="shardEl">0</strong></span>
      <span>Speed <strong class="val" id="spdEl">1.0x</strong></span>
    </div>
    <button class="btn-sm" id="muteBtn">Sound On</button>
  </div>
  <div class="overlay" id="overlay">
    <h1>Obsidian Runner</h1>
    <p>Press Space, W, Up Arrow, or tap anywhere to jump (double jump enabled). Vault over crimson spikes and gather emerald shards.</p>
    <button class="play-btn" id="startBtn">Start Run</button>
  </div>

  <script>
    const canvas = document.getElementById('c');
    const ctx = canvas.getContext('2d');
    const scoreEl = document.getElementById('scoreEl');
    const shardEl = document.getElementById('shardEl');
    const spdEl = document.getElementById('spdEl');
    const muteBtn = document.getElementById('muteBtn');
    const overlay = document.getElementById('overlay');
    const startBtn = document.getElementById('startBtn');

    let W = 960, H = 540, groundY = 440;
    let running = false, muted = false, audioCtx = null, last = 0;
    let score = 0, shards = 0, dist = 0, speed = 340, spawnTimer = 1.0, gemTimer = 0.6;
    let shake = 0, elapsed = 0;

    const player = { x: 130, y: 380, w: 34, h: 46, vy: 0, jumps: 0 };
    let obstacles = [];
    let gems = [];
    let particles = [];

    function sfx(freq, endFreq, dur, type = 'triangle') {
      if (muted) return;
      try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const now = audioCtx.currentTime;
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(freq, now);
        o.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
        g.gain.setValueAtTime(0.09, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + dur);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(now); o.stop(now + dur + 0.01);
      } catch {}
    }

    function sendScore(val) {
      try {
        window.parent.postMessage({ type: 'ARCADEFORGE_SCORE', score: Math.max(0, Math.round(val)) }, '*');
      } catch {}
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth; H = window.innerHeight;
      canvas.width = W * dpr; canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      groundY = Math.round(H * 0.8);
      player.x = Math.max(64, Math.min(180, W * 0.16));
      if (!running) player.y = groundY - player.h;
    }
    window.addEventListener('resize', resize);
    resize();

    function burst(x, y, color, n = 10) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 60 + Math.random() * 190;
        particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, life: 0.4 + Math.random() * 0.25, color });
      }
    }

    function jump() {
      if (!running) return;
      if (player.jumps < 2) {
        player.vy = player.jumps === 0 ? -570 : -510;
        player.jumps += 1;
        burst(player.x + player.w / 2, player.y + player.h, player.jumps === 1 ? '#a78bfa' : '#34d399', 7);
        sfx(player.jumps === 1 ? 260 : 380, 560, 0.11, 'triangle');
      }
    }

    window.addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'KeyW'].includes(e.code)) {
        e.preventDefault();
        jump();
      }
    });
    canvas.addEventListener('pointerdown', jump);
    muteBtn.addEventListener('click', () => { muted = !muted; muteBtn.textContent = muted ? 'Sound Off' : 'Sound On'; });
    startBtn.addEventListener('click', start);

    function start() {
      running = true; score = 0; shards = 0; dist = 0; speed = 340;
      spawnTimer = 1.05; gemTimer = 0.7; shake = 0; elapsed = 0;
      obstacles = []; gems = []; particles = [];
      player.y = groundY - player.h; player.vy = 0; player.jumps = 0;
      overlay.style.display = 'none';
      last = performance.now();
      requestAnimationFrame(loop);
    }

    function gameOver() {
      running = false;
      shake = 10;
      sendScore(score);
      sfx(170, 50, 0.3, 'sawtooth');
      burst(player.x + player.w / 2, player.y + player.h / 2, '#fb7185', 18);
      overlay.innerHTML =
        '<h1>Run Ended</h1>' +
        '<div class="score-big">Final Score: ' + Math.round(score) + '</div>' +
        '<p>Collected ' + shards + ' emerald shards at ' + (speed / 340).toFixed(1) + 'x speed.</p>' +
        '<button class="play-btn" id="retryBtn">Run Again</button>';
      overlay.style.display = 'flex';
      document.getElementById('retryBtn').addEventListener('click', start);
    }

    function loop(now) {
      if (!running) return;
      const dt = Math.min(0.032, Math.max(0.001, (now - last) / 1000));
      last = now;
      elapsed += dt;
      speed = Math.min(640, speed + dt * 9);
      dist += speed * dt;
      score = Math.floor(dist / 22) + shards * 40;

      player.vy += 1550 * dt;
      player.y += player.vy * dt;
      if (player.y + player.h >= groundY) {
        player.y = groundY - player.h;
        player.vy = 0;
        player.jumps = 0;
      }

      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        const isDrone = Math.random() < 0.32 && score > 60;
        if (isDrone) {
          obstacles.push({ kind: 'drone', x: W + 30, y: groundY - 76 - Math.random() * 58, w: 34, h: 30 });
        } else {
          const h = 34 + Math.random() * 26;
          obstacles.push({ kind: 'spike', x: W + 30, y: groundY - h, w: 28 + Math.random() * 14, h });
        }
        const minGap = Math.max(0.72, 1.45 - (speed - 340) / 500);
        spawnTimer = minGap + Math.random() * 0.55;
      }

      gemTimer -= dt;
      if (gemTimer <= 0) {
        gems.push({ x: W + 30, y: groundY - 64 - Math.random() * 110, r: 12 });
        gemTimer = 0.85 + Math.random() * 0.7;
      }

      for (let i = obstacles.length - 1; i >= 0; i--) {
        const o = obstacles[i];
        o.x -= speed * dt;
        const pad = 5;
        if (
          player.x + pad < o.x + o.w - pad &&
          player.x + player.w - pad > o.x + pad &&
          player.y + pad < o.y + o.h - pad &&
          player.y + player.h - pad > o.y + pad
        ) {
          gameOver();
          draw();
          return;
        }
        if (o.x + o.w < -40) obstacles.splice(i, 1);
      }

      for (let i = gems.length - 1; i >= 0; i--) {
        const g = gems[i];
        g.x -= speed * dt;
        const dx = player.x + player.w / 2 - g.x;
        const dy = player.y + player.h / 2 - g.y;
        if (dx * dx + dy * dy < 32 * 32) {
          shards += 1;
          burst(g.x, g.y, '#34d399', 10);
          sfx(640, 1020, 0.12, 'sine');
          gems.splice(i, 1);
        } else if (g.x < -30) {
          gems.splice(i, 1);
        }
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
        if (p.life <= 0) particles.splice(i, 1);
      }

      scoreEl.textContent = String(score);
      shardEl.textContent = String(shards);
      spdEl.textContent = (speed / 340).toFixed(1) + 'x';
      draw();
      requestAnimationFrame(loop);
    }

    function draw() {
      ctx.save();
      if (shake > 0) {
        ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
        shake *= 0.88;
      }

      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#090b17');
      bg.addColorStop(0.7, '#18142e');
      bg.addColorStop(1, '#0d111e');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Parallax distant spires
      ctx.fillStyle = 'rgba(30, 41, 59, 0.55)';
      const offset = (dist * 0.15) % 240;
      for (let x = -offset; x < W + 240; x += 240) {
        ctx.beginPath();
        ctx.moveTo(x, groundY);
        ctx.lineTo(x + 70, groundY - 120);
        ctx.lineTo(x + 150, groundY - 75);
        ctx.lineTo(x + 210, groundY - 150);
        ctx.lineTo(x + 240, groundY);
        ctx.fill();
      }

      // Ground
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, groundY, W, H - groundY);
      ctx.fillStyle = '#8b5cf6';
      ctx.fillRect(0, groundY, W, 3);

      // Player
      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.roundRect(player.x, player.y + 12, player.w, player.h - 12, 7);
      ctx.fill();
      ctx.fillStyle = '#312e81';
      ctx.beginPath();
      ctx.roundRect(player.x + 2, player.y, player.w - 4, 22, 8);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(player.x + player.w - 13, player.y + 8, 8, 4);

      // Obstacles
      for (const o of obstacles) {
        if (o.kind === 'spike') {
          ctx.fillStyle = '#f43f5e';
          ctx.beginPath();
          ctx.moveTo(o.x, o.y + o.h);
          ctx.lineTo(o.x + o.w / 2, o.y);
          ctx.lineTo(o.x + o.w, o.y + o.h);
          ctx.closePath();
          ctx.fill();
        } else {
          const hover = Math.sin(elapsed * 8 + o.x * 0.05) * 4;
          ctx.fillStyle = '#1e293b';
          ctx.strokeStyle = '#f43f5e';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(o.x + o.w / 2, o.y + o.h / 2 + hover, o.w / 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#fb7185';
          ctx.beginPath();
          ctx.arc(o.x + o.w / 2 - 4, o.y + o.h / 2 + hover, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Shards
      for (const g of gems) {
        const bob = Math.sin(elapsed * 5 + g.x * 0.04) * 4;
        ctx.fillStyle = '#10b981';
        ctx.beginPath();
        ctx.moveTo(g.x, g.y - g.r + bob);
        ctx.lineTo(g.x + g.r * 0.8, g.y + bob);
        ctx.lineTo(g.x, g.y + g.r + bob);
        ctx.lineTo(g.x - g.r * 0.8, g.y + bob);
        ctx.closePath();
        ctx.fill();
      }

      // Particles
      for (const p of particles) {
        ctx.globalAlpha = Math.max(0, p.life / 0.6);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    draw();
  </script>
</body>
</html>`;

export const HTML5_SEED_GAMES: Html5SeedGame[] = [
  {
    slug: 'prism-breakout',
    title: 'Prism Breakout',
    description:
      'Shatter armored crystal brick walls in this crisp HTML5 arcade breaker. Chain combo hits, catch Wide Paddle and Multi-Ball power-ups, and clear all four sectors.',
    category: 'Arcade',
    controlsGuide: 'Mouse / Touch Drag or A / D (Arrow Keys) · P to Pause',
    thumbnailUrl: '/src/assets/images/game_thumb_prism_shift_1797518108628.jpg',
    featured: true,
    playsCount: 1680,
    likesCount: 312,
    ratingAvg: 49,
    htmlContent: PRISM_BREAKOUT_HTML,
  },
  {
    slug: 'orbit-snake',
    title: 'Orbit Snake',
    description:
      'A sleek modern HTML5 take on classic snake. Gather emerald energy cores, grab timed golden bonus stars, and toggle between edge-wrap and classic wall rules.',
    category: 'Puzzle',
    controlsGuide: 'WASD / Arrow Keys, Swipe, or On-Screen Pad',
    thumbnailUrl: '/src/assets/images/game_thumb_star_courier_1797518109926.jpg',
    featured: false,
    playsCount: 1245,
    likesCount: 229,
    ratingAvg: 48,
    htmlContent: ORBIT_SNAKE_HTML,
  },
  {
    slug: 'obsidian-runner',
    title: 'Obsidian Runner',
    description:
      'Sprint endlessly through twilight ruins with double-jump agility. Vault over crimson spike traps, dodge hovering drones, and collect emerald shards as the speed climbs.',
    category: 'Action',
    controlsGuide: 'Space / W / Up Arrow or Tap Anywhere to Jump (Double Jump)',
    thumbnailUrl: '/src/assets/images/hero_arcade_featured_1797518109977.jpg',
    featured: false,
    playsCount: 1410,
    likesCount: 267,
    ratingAvg: 49,
    htmlContent: OBSIDIAN_RUNNER_HTML,
  },
];
