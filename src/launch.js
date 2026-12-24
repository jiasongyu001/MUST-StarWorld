// Start the countdown before the main module loads.
(() => {
  const root = document.documentElement;
  root.dataset.launch = 'count';
  const panel = document.createElement('div');
  panel.id = 'launch';
  panel.innerHTML = `<style>
 html[data-launch],#launch{background:#040b18;color:#edfaff}
 html[data-launch] .app{visibility:hidden!important;pointer-events:none}
 #launch{position:fixed;inset:0;overflow:hidden;z-index:1000;display:grid;place-items:center;touch-action:manipulation;
 background:radial-gradient(ellipse at center,#112e48 0%,#081729 34%,#040a16 76%);font:14px/1.2 system-ui,sans-serif}
 #launch canvas{position:absolute;inset:0;width:100%;height:100%}
 #launch .clock{width:min(74vw,44vh,340px);position:relative;aspect-ratio:1;display:grid;place-items:center}
 #launch .clock:before{content:"";display:block;padding-top:100%;grid-area:1/1}
 #launch .dialface{grid-area:1/1;width:100%;display:block;overflow:visible}
 #launch .sweep{transform-origin:120px 120px;animation:orbit 3s linear infinite}
 #launch .trail{transform-origin:120px 120px;animation:orbit 12s linear infinite reverse}
 #launch .beam{transform-origin:120px 120px;animation:orbit 1s linear infinite}
 #launch .num{grid-area:1/1;font:300 min(24vw,14vh,106px)/1 "Segoe UI",system-ui,sans-serif;color:#fff;text-shadow:0 0 28px #6dfaff8a;font-variant-numeric:tabular-nums}
 #launch .num.pulse{animation:focus .68s ease-out both}
 #launch .cap,#launch .note{position:absolute;left:50%;transform:translateX(-50%);white-space:nowrap;text-align:center}
 #launch .cap{bottom:112%;color:#a9f9ef;letter-spacing:.48em;text-indent:.48em;font-size:16px;font-weight:600}
 #launch .note{top:114%;letter-spacing:.24em;text-indent:.24em;font-size:13px;color:#b8daea}
 #launch button{background:none;color:#9ff6e5;border:1px solid #64bcbf;border-radius:22px;padding:10px 21px;font:inherit}
 @keyframes orbit{to{transform:rotate(360deg)}}
 @keyframes focus{0%{transform:scale(1.27);opacity:.35}to{transform:scale(1);opacity:1}}
 @media(prefers-reduced-motion:reduce){#launch *{animation:none!important}}
 </style>
 <canvas aria-hidden="true"></canvas>
 <div class="clock">
 <div class="cap">MUST</div>
 <svg class="dialface" viewBox="0 0 240 240" fill="none" stroke="#7aede0" aria-hidden="true">
 <defs><linearGradient id="arcColor"><stop stop-color="#63ffe4" stop-opacity="0"/><stop offset="1" stop-color="#b6fff5"/></linearGradient></defs>
 <circle cx="120" cy="120" r="108" opacity=".4" stroke-width="3" stroke-dasharray=".7 4.955"/>
 <circle cx="120" cy="120" r="108" stroke-width="7" stroke-dasharray="1 55.55"/>
 <circle cx="120" cy="120" r="98" opacity=".35" stroke-width=".6"/>
 <circle cx="120" cy="120" r="73" opacity=".22" stroke-width=".5"/>
 <path d="M0 120h16m208 0h16M120 0v16m0 208v16" stroke="#ffcb8c" stroke-width="1.5"/>
 <g class="trail" stroke="#79adff" stroke-width=".6"><ellipse cx="120" cy="120" rx="133" ry="83" transform="rotate(-30 120 120)" opacity=".48"/><circle cx="235" cy="53.5" r="2.6" fill="#ffd895" stroke="none"/></g>
 <g class="sweep"><path d="M22 120A98 98 0 0 1 120 22" stroke="url(#arcColor)" stroke-width="2.3"/><circle cx="120" cy="22" r="6" fill="#7df7eb" opacity=".25"/><circle cx="120" cy="22" r="2.8" fill="white"/></g>
 <g class="beam"><circle cx="120" cy="120" r="83" stroke-dasharray="52 121.83" stroke-linecap="round" opacity=".8"/></g>
 </svg>
 <div class="num" aria-hidden="true">3</div><div class="note" role="status">准备观测</div>
 </div>`;
  document.body.append(panel);
  const num = panel.querySelector('.num'),
    note = panel.querySelector('.note'),
    canvas = panel.querySelector('canvas');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Draw the sky once. Only the small SVG rings move.
  const sky = canvas.getContext('2d');
  if (sky) {
    const w = (canvas.width = Math.min(innerWidth, 1000)),
      h = (canvas.height = Math.min(innerHeight, 1200));
    for (let i = 0; i < Math.min(360, (w * h) / 1050); i++) {
      const x = Math.random() * w,
        y = Math.random() * h;
      if (Math.hypot(x - w / 2, y - h / 2) < Math.min(w * 0.37, h * 0.22, 170)) continue;
      const r = Math.random();
      sky.fillStyle = i % 6 ? '#b1e5ff' : '#ffdbad';
      sky.globalAlpha = 0.2 + r * 0.68;
      sky.fillRect(x, y, r * 1.6 + 0.4, r * 1.6 + 0.4);
      if (i % 17 === 0) {
        sky.fillRect(x - 2, y, 6, 0.7);
        sky.fillRect(x, y - 2, 0.7, 6);
      }
    }
  }
  let start,
    finish,
    digit = 3,
    ready = false,
    done = false,
    failed = false,
    release;
  const shown = new Promise((resolve) => {
    release = resolve;
  });
  const retry = () => {
    if (done || failed) return;
    failed = true;
    note.innerHTML = '<button type="button">重新加载</button>';
    note.firstChild.onclick = () =>
      location.replace(location.pathname + '?retry=' + Date.now() + location.hash);
  };
  function count(now) {
    if (done) return;
    if (start == null) start = now;
    const elapsed = now - start;
    // Never show the last digit until the complete cover is decoded. A late
    // connection can extend the orbit, but cannot stall after the final beat.
    if (ready && elapsed >= 2000 && finish == null) finish = Math.max(start + 3000, now + 650);
    const current = elapsed < 1000 ? 3 : finish == null ? 2 : 1;
    if (current !== digit) {
      digit = current;
      num.textContent = current;
      if (!reduced) {
        num.classList.remove('pulse');
        void num.offsetWidth;
        num.classList.add('pulse');
      }
    }
    if (finish != null && now >= finish) {
      done = true;
      delete root.dataset.launch;
      window.mustReady = true;
      if (!reduced && panel.animate) {
        panel.style.pointerEvents = 'none';
        panel.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' });
        setTimeout(() => panel.remove(), 250);
      } else panel.remove();
      release();
      return;
    }
    if (elapsed >= 2400 && !ready && !failed && note.textContent === '准备观测')
      note.textContent = '正在准备封面';
    if (elapsed >= 18000 && !ready) retry();
    requestAnimationFrame(count);
  }
  window.mustLaunch = {
    shown,
    retry,
    async prepared() {
      const img = document.getElementById('coverFrame');
      try {
        if (!img.complete)
          await new Promise((resolve, reject) => {
            img.addEventListener('load', resolve, { once: true });
            img.addEventListener('error', reject, { once: true });
          });
        if (!img.naturalWidth) throw Error('cover');
        if (img.decode) {
          try {
            await img.decode();
          } catch (error) {
            if (!img.complete || !img.naturalWidth) throw error;
          }
        }
        if (!failed) note.textContent = '准备观测';
        ready = true;
      } catch {
        retry();
      }
    },
  };
  requestAnimationFrame(count);
})();
