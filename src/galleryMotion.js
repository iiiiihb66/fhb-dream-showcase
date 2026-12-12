export const prefersStill = window.matchMedia('(prefers-reduced-motion: reduce)');

let observer;
export function revealGallery() {
  observer?.disconnect();
  if (prefersStill.matches || !('IntersectionObserver' in window)) return;
  observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('unveiled');
      observer.unobserve(entry.target);
    }
  }, { rootMargin: '0px 0px -4% 0px' });
  document.querySelectorAll('.catalog-heading, .catalog-card, .curator-chapter-head, .award-photos figure, .event-photos figure, .archive-feature-title')
    .forEach(el => { if (!el.classList.contains('unveiled')) observer.observe(el); });
}

// Keep the target and its hit area stationary. Only move the artwork within it.
export function galleryPointer(root) {
  let active;
  function release() {
    if (active) {
      active.style.removeProperty('--pitch');
      active.style.removeProperty('--yaw');
      active.style.removeProperty('--shine');
      active = null;
    }
  }
  root.addEventListener('pointermove', e => {
    const link = e.target.closest('.curator-feature .card-cover-link');
    if (active !== link) release();
    if (!link || prefersStill.matches || e.pointerType !== 'mouse') return;
    const box = link.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width;
    const y = (e.clientY - box.top) / box.height;
    active = link;
    link.style.setProperty('--yaw', (x - 0.5) * 13 + 'deg');
    link.style.setProperty('--pitch', (0.5 - y) * 10 + 'deg');
    link.style.setProperty('--shine', x * 100 + '%');
  });
  root.addEventListener('pointerleave', release);
}

// A bundle of continuous strands turns edge-on at the folds. Vary the
// curvature across the width of the fabric, including under the pointer.
export function mountSilk(canvas) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};
  let w, h, ink, visible = false, last = 0, t = 0;
  let cursor = 0, x = 0, lift = 0, y = 0;
  const header = canvas.parentNode;
  function resize() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    const dpr = Math.min(2, 2800 / w);
    canvas.width = Math.ceil(w * dpr);
    canvas.height = Math.ceil(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ink = ctx.createLinearGradient(0, 0, w, 0);
    for (const [p, color] of [
      [0, '#7772ff00'], [.12, '#b094f9'], [.24, '#4861fa'], [.35, '#2021ea'],
      [.47, '#7538fc'], [.57, '#9589fe'], [.68, '#324bff'], [.79, '#1722c4'],
      [.9, '#2e74fb'], [1, '#ada2ff']
    ]) ink.addColorStop(p, color);
    last = 0;
  }
  resize();
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    last = 0;
  }).observe(canvas);
  header.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const rect = canvas.getBoundingClientRect();
    cursor = Math.max(0, Math.min(1, (e.clientX - rect.left) / w));
    lift = Math.max(-1, Math.min(1, 2 * (e.clientY - rect.top) / h - 1));
  });
  header.addEventListener('pointerleave', () => { lift = cursor = 0; });
  prefersStill.addEventListener('change', () => { last = 0; });
  return function draw() {
    if (!visible || document.hidden || !w || !h) return;
    const now = performance.now();
    if (last && (prefersStill.matches || now - last < 1000 / 48)) return;
    const dt = last ? Math.min((now - last) / 1000, .06) : 0;
    last = now;
    const follow = 1 - Math.exp(-dt * 6);
    x += (cursor - x) * follow;
    y += (lift - y) * follow;
    t += dt * .68;
    const a = Math.sin(t + x * 1.8), b = Math.sin(t * 1.17 + 2.4);
    const c = Math.cos(t * .82 + x * 2.2);
    const strands = w < 600 ? 38 : 72;
    ctx.clearRect(0, 0, w, h);
    ctx.lineWidth = w < 600 ? .67 : 1.05;
    ctx.strokeStyle = ink;
    for (let i = 0; i <= strands; i++) {
      const u = i / strands, v = u * 2 - 1;
      const bend = Math.sin(u * Math.PI);
      const dip = .12 * y * bend;
      const p = .24 + .07 * v + a * .025;
      const q = .49 + .055 * v + b * .022;
      const r = .77 + .095 * v + c * .036;
      const crest = .5 + .21 * v + a * .1 - .16 * bend + dip;
      const trough = .52 - .24 * v + .09 * c + .19 * bend + dip;
      const peak = .46 + .30 * v + .055 * b - .13 * bend + dip;
      ctx.globalAlpha = .46 + .41 * u;
      ctx.beginPath();
      ctx.moveTo(-.02 * w, (.67 + .09 * v + .1 * b) * h);
      ctx.bezierCurveTo(.08 * w, (.68 - .20 * v + .1 * a) * h, (p - .1) * w, (crest + .12 + .2 * v) * h, p * w, crest * h);
      ctx.bezierCurveTo((p + .1) * w, (crest - .12 - .2 * v) * h, (q - .10) * w, (trough - .22 * v) * h, q * w, trough * h);
      ctx.bezierCurveTo((q + .1) * w, (trough + .22 * v) * h, (r - .14) * w, (peak + .21 - .15 * v) * h, r * w, peak * h);
      ctx.bezierCurveTo((r + .14) * w, (peak - .21 + .15 * v) * h, (.96 + .04 * v) * w, (.68 - .27 * v + .1 * a) * h, 1.08 * w, (.44 - .38 * v) * h);
      ctx.stroke();
    }
  };
}
