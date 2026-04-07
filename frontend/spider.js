/**
 * spider.js — Animated spider-web background
 *
 * 55 nodes drift slowly across the canvas.
 * Lines are drawn between nodes within MAX_DIST px (web silk).
 * The mouse cursor acts as a "spider" — nearby nodes connect to it with
 * red silk threads, and the cursor itself is rendered as a glowing dot.
 */

(function () {
  const canvas = document.getElementById('spiderCanvas');
  const ctx    = canvas.getContext('2d');

  const NODE_COUNT   = 55;
  const MAX_DIST     = 190;   // max px for node-to-node web lines
  const MOUSE_DIST   = 150;   // max px for mouse silk threads
  const DRIFT_SPEED  = 0.25;  // base drift velocity

  let nodes = [];
  let mouse = { x: -999, y: -999, active: false };
  let W = 0, H = 0;

  // ── Resize ──────────────────────────────────────────────────────────────
  function resize() {
    W = canvas.width  = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }

  // ── Spawn nodes ─────────────────────────────────────────────────────────
  function initNodes() {
    nodes = [];
    for (let i = 0; i < NODE_COUNT; i++) {
      nodes.push({
        x:     Math.random() * W,
        y:     Math.random() * H,
        vx:    (Math.random() - 0.5) * DRIFT_SPEED,
        vy:    (Math.random() - 0.5) * DRIFT_SPEED,
        phase: Math.random() * Math.PI * 2,
        r:     1.5 + Math.random() * 1.5,
      });
    }
  }

  // ── Frame loop ───────────────────────────────────────────────────────────
  function frame(ts) {
    ctx.clearRect(0, 0, W, H);

    const t = ts * 0.001;

    // Move nodes
    for (const n of nodes) {
      n.x += n.vx + Math.sin(t * 0.5 + n.phase) * 0.12;
      n.y += n.vy + Math.cos(t * 0.4 + n.phase) * 0.10;

      // Soft bounce off viewport walls
      if (n.x < 0)  { n.x = 0;  n.vx = Math.abs(n.vx); }
      if (n.x > W)  { n.x = W;  n.vx = -Math.abs(n.vx); }
      if (n.y < 0)  { n.y = 0;  n.vy = Math.abs(n.vy); }
      if (n.y > H)  { n.y = H;  n.vy = -Math.abs(n.vy); }
    }

    // ── Draw node-to-node web lines ──────────────────────────────────────
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const dx   = nodes[i].x - nodes[j].x;
        const dy   = nodes[i].y - nodes[j].y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < MAX_DIST) {
          const t = 1 - dist / MAX_DIST;           // 0→1 as nodes get closer
          const alpha = t * 0.35;
          const lw    = 0.4 + t * 0.9;

          ctx.beginPath();
          ctx.moveTo(nodes[i].x, nodes[i].y);
          ctx.lineTo(nodes[j].x, nodes[j].y);
          ctx.strokeStyle = `rgba(110, 130, 200, ${alpha})`;
          ctx.lineWidth   = lw;
          ctx.stroke();
        }
      }
    }

    // ── Draw mouse silk threads ──────────────────────────────────────────
    if (mouse.active) {
      for (const n of nodes) {
        const dx   = n.x - mouse.x;
        const dy   = n.y - mouse.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < MOUSE_DIST) {
          const t     = 1 - dist / MOUSE_DIST;
          const alpha = t * 0.65;

          ctx.beginPath();
          ctx.moveTo(n.x, n.y);
          ctx.lineTo(mouse.x, mouse.y);
          ctx.strokeStyle = `rgba(192, 57, 43, ${alpha})`;
          ctx.lineWidth   = 0.7 + t * 0.6;
          ctx.stroke();
        }
      }

      // Spider at cursor — glowing red dot
      ctx.save();
      ctx.shadowColor = 'rgba(192, 57, 43, 0.9)';
      ctx.shadowBlur  = 18;
      ctx.beginPath();
      ctx.arc(mouse.x, mouse.y, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#c0392b';
      ctx.fill();
      ctx.restore();
    }

    // ── Draw node dots ───────────────────────────────────────────────────
    for (const n of nodes) {
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(139, 0, 0, 0.75)';
      ctx.fill();
    }

    requestAnimationFrame(frame);
  }

  // ── Event listeners ──────────────────────────────────────────────────────
  window.addEventListener('resize', () => { resize(); });

  window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
  });

  window.addEventListener('mouseleave', () => {
    mouse.active = false;
  });

  // ── Boot ─────────────────────────────────────────────────────────────────
  resize();
  initNodes();
  requestAnimationFrame(frame);
})();
