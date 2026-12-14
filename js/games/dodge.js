// Dodge: avoid falling blocks. Score = blocks that fell past you.
(() => {
  const W = 400;
  const H = 560;
  const canvas = document.getElementById("dg-canvas");
  const ctx = canvas.getContext("2d");
  const overlay = document.getElementById("dg-overlay");
  const overTitle = document.getElementById("dg-title");
  const overSub = document.getElementById("dg-sub");
  const scoreEl = document.getElementById("dg-score");
  const timeEl = document.getElementById("dg-time");

  const COLORS = ["#ff6b9a", "#ffd23f", "#8b7bff", "#ff8f5c"];
  const player = { x: W / 2, y: H - 46, r: 13 };
  const keys = { left: false, right: false };

  let blocks = [];
  let running = false;
  let canRestartAt = 0;
  let score = 0;
  let elapsed = 0;
  let spawnIn = 0;
  let targetX = null;
  let last = 0;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function start() {
    if (running || performance.now() < canRestartAt) return;
    blocks = [];
    score = 0;
    elapsed = 0;
    spawnIn = 0.4;
    player.x = W / 2;
    running = true;
    overlay.hidden = true;
    GamePage.reset();
    updateHud();
    last = performance.now();
    requestAnimationFrame(loop);
  }

  function gameOver() {
    running = false;
    canRestartAt = performance.now() + 700;
    overTitle.textContent = "Crashed!";
    overSub.textContent = `${score} dodged in ${elapsed.toFixed(1)}s. Click, tap, or press Space to go again.`;
    overlay.hidden = false;
    GamePage.finish(score, `You lasted ${elapsed.toFixed(1)} seconds.`);
  }

  function spawn() {
    const w = 26 + Math.random() * (40 + Math.min(elapsed, 60));
    const h = 16 + Math.random() * 18;
    const base = Math.min(170 + elapsed * 9, 560);
    blocks.push({
      x: Math.random() * (W - w),
      y: -h,
      w,
      h,
      vy: base * (0.85 + Math.random() * 0.4),
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
    });
  }

  function hits(b) {
    // Distance from the player's centre to the closest point of the block.
    const cx = Math.max(b.x, Math.min(player.x, b.x + b.w));
    const cy = Math.max(b.y, Math.min(player.y, b.y + b.h));
    const dx = player.x - cx;
    const dy = player.y - cy;
    const r = player.r * 0.85; // a little forgiving
    return dx * dx + dy * dy < r * r;
  }

  function update(dt) {
    elapsed += dt;

    const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    if (dir) {
      player.x += dir * 380 * dt;
    } else if (targetX != null) {
      const step = 1100 * dt;
      const d = targetX - player.x;
      player.x += Math.abs(d) <= step ? d : Math.sign(d) * step;
    }
    player.x = Math.max(player.r, Math.min(W - player.r, player.x));

    spawnIn -= dt;
    if (spawnIn <= 0) {
      spawn();
      const interval = Math.max(0.2, 0.85 - elapsed * 0.017);
      spawnIn = interval * (0.6 + Math.random() * 0.8);
    }

    for (const b of blocks) b.y += b.vy * dt;
    const before = blocks.length;
    blocks = blocks.filter((b) => b.y < H);
    score += before - blocks.length;

    if (blocks.some(hits)) gameOver();
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);

    // Background grid, scrolling slowly.
    ctx.strokeStyle = "rgba(139, 123, 255, 0.08)";
    ctx.lineWidth = 1;
    const off = (elapsed * 40) % 40;
    ctx.beginPath();
    for (let x = 40; x < W; x += 40) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); }
    for (let y = off - 40; y < H; y += 40) { ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); }
    ctx.stroke();

    for (const b of blocks) {
      ctx.fillStyle = b.color;
      roundRect(b.x, b.y, b.w, b.h, 5);
      ctx.fill();
    }

    ctx.save();
    ctx.shadowColor = "#3ee0c4";
    ctx.shadowBlur = 18;
    ctx.fillStyle = "#3ee0c4";
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function updateHud() {
    scoreEl.textContent = `${score} dodged`;
    timeEl.textContent = `${elapsed.toFixed(1)}s`;
  }

  function loop(now) {
    if (!running) return;
    const dt = Math.min((now - last) / 1000, 0.05); // cap so a background tab doesn't teleport blocks
    last = now;
    update(dt);
    draw();
    updateHud();
    if (running) requestAnimationFrame(loop);
  }

  function toGameX(clientX) {
    const rect = canvas.getBoundingClientRect();
    return ((clientX - rect.left) / rect.width) * W;
  }

  canvas.addEventListener("pointermove", (e) => { targetX = toGameX(e.clientX); });
  canvas.addEventListener("pointerdown", (e) => {
    targetX = toGameX(e.clientX);
    canvas.setPointerCapture?.(e.pointerId);
  });
  canvas.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") targetX = null; });
  overlay.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    targetX = toGameX(e.clientX);
    start();
  });

  const KEYMAP = { ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right" };
  document.addEventListener("keydown", (e) => {
    if (GamePage.isTyping(e)) return;
    if (KEYMAP[e.key]) {
      keys[KEYMAP[e.key]] = true;
      targetX = null;
      e.preventDefault();
    } else if ((e.key === " " || e.key === "Enter") && !e.repeat) {
      e.preventDefault();
      start();
    }
  });
  document.addEventListener("keyup", (e) => { if (KEYMAP[e.key]) keys[KEYMAP[e.key]] = false; });
  window.addEventListener("blur", () => { keys.left = keys.right = false; });
  window.addEventListener("resize", resize);

  resize();
  GamePage.init({ id: "dodge", restart: () => { canRestartAt = 0; start(); } });
})();
