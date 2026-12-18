import './styles/zaowu.css';
import {
  ACTS,
  ACT_3_PRESETS,
  MAP_LAYERS,
  clamp,
  getActiveActByP,
  getActCopyState,
  getTransitionDebugInfo,
  scrollYToP,
  pToScrollY,
} from './timeline.js';
import { CONTACT_DATA } from './data/catalog.js';
import { createSceneController } from './webgl/sceneController.js';
import { createOverlayManager } from './ui/overlays.js';

const params = new URLSearchParams(window.location.search);
const debugMode = params.get('debug') === '1';
const forceNoWebGL = params.get('nowebgl') === '1';
const initialPParam = params.has('p') ? clamp(parseFloat(params.get('p')) || 0, 0, 100) : null;

const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let reducedMotion = reducedMotionQuery.matches;

const canvas = document.getElementById('zaowu-canvas');
const fallbackEl = document.getElementById('webgl-fallback');
const fallbackChaptersEl = document.getElementById('fallback-chapters');
const railEl = document.getElementById('chapter-rail');
const mobileChapterBtn = document.getElementById('mobile-chapter-btn');
const mobileChapterLabel = document.getElementById('mobile-chapter-label');
const mobileChapterMenu = document.getElementById('mobile-chapter-menu');

const actCopyEl = document.getElementById('act-copy');
const actLine1 = document.getElementById('act-line1');
const actLine2 = document.getElementById('act-line2');
const actNoteText = document.getElementById('act-note-text');
const actPillBar = document.getElementById('act-pill-bar');
const actPrimaryBtn = document.getElementById('act-primary-cta');
const actSecondaryBtn = document.getElementById('act-secondary-cta');
const actTertiaryBtn = document.getElementById('act-tertiary-cta');
const actHintEl = document.getElementById('act-hint');

const debugHud = document.getElementById('debug-hud');
const dbgActLabel = document.getElementById('dbg-act-label');
const dbgP = document.getElementById('dbg-p');
const dbgR = document.getElementById('dbg-r');
const dbgFov = document.getElementById('dbg-fov');
const dbgDot = document.getElementById('dbg-dot');
const dbgScrubP = document.getElementById('dbg-scrub-p');
const dbgScrubR = document.getElementById('dbg-scrub-r');

let pTarget = 0;
let pSmooth = 0;
let frozen = false;
let autoAnim = null;
let replayAnim = null;
let sceneCtrl = null;
let currentActId = '';
let lastRenderedActiveIdx = -1;

function jumpToP(targetP, { smooth = false } = {}) {
  const clamped = clamp(targetP, 0, 100);
  cancelAutoAnim();
  pTarget = clamped;
  pSmooth = clamped;
  window.scrollTo({
    top: pToScrollY(clamped),
    behavior: smooth && !reducedMotion ? 'smooth' : 'instant',
  });
  sceneCtrl?.setState({ p: clamped, r: 0, replaying: false });
  sceneCtrl?.renderOnce();
  syncUI(clamped);
}

function cancelAutoAnim() {
  if (autoAnim) {
    cancelAnimationFrame(autoAnim.rafId);
    autoAnim = null;
  }
}

function startAutoAdvance(toP, durationMs = 1350) {
  cancelAutoAnim();
  if (reducedMotion) {
    jumpToP(toP);
    return;
  }
  const fromP = pTarget;
  const startTime = performance.now();
  const step = (now) => {
    const t = clamp((now - startTime) / durationMs, 0, 1);
    const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    const nextP = fromP + (toP - fromP) * eased;
    pTarget = nextP;
    pSmooth = nextP;
    window.scrollTo(0, pToScrollY(nextP));
    if (t < 1 && autoAnim) {
      autoAnim.rafId = requestAnimationFrame(step);
    } else {
      autoAnim = null;
    }
  };
  autoAnim = { rafId: requestAnimationFrame(step) };
}

function cancelReplay({ toEnd = true } = {}) {
  if (!replayAnim) return;
  cancelAnimationFrame(replayAnim.rafId);
  replayAnim = null;
  sceneCtrl?.setState({ replaying: false, r: 0 });
  if (toEnd) {
    pTarget = 100;
    pSmooth = 100;
    window.scrollTo(0, pToScrollY(100));
    syncUI(100);
  }
}

function startReplayLoop() {
  cancelAutoAnim();
  cancelReplay({ toEnd: false });
  if (reducedMotion) {
    jumpToP(0);
    return;
  }
  actCopyEl.style.opacity = '0';
  actCopyEl.dataset.interactive = 'false';

  const startTime = performance.now();
  const durationMs = 1200;
  const step = (now) => {
    if (!replayAnim) return;
    const r = clamp((now - startTime) / durationMs, 0, 1);
    sceneCtrl?.setState({ replaying: true, r });
    if (debugMode) dbgR.textContent = r.toFixed(2);
    if (r < 1) {
      replayAnim.rafId = requestAnimationFrame(step);
    } else {
      replayAnim = null;
      pTarget = 0;
      pSmooth = 0;
      window.scrollTo(0, 0);
      sceneCtrl?.setState({ replaying: false, r: 0, p: 0 });
      sceneCtrl?.renderOnce();
      syncUI(0);
    }
  };
  replayAnim = { rafId: requestAnimationFrame(step) };
}

const overlays = createOverlayManager({
  getCurrentP: () => pTarget,
  restoreP: (savedP) => {
    pTarget = savedP;
    pSmooth = savedP;
    window.scrollTo(0, pToScrollY(savedP));
    sceneCtrl?.setState({ p: savedP });
    sceneCtrl?.renderOnce();
    syncUI(savedP);
  },
  getSceneSnapshot: () => {
    const s = sceneCtrl?.getState();
    return s
      ? {
          selectedMapLayer: s.selectedMapLayer,
          presetIndex: s.presetIndex,
          towerOrbitYaw: s.towerOrbitYaw,
        }
      : null;
  },
  restoreSceneSnapshot: (snap) => {
    sceneCtrl?.setState(snap);
    sceneCtrl?.renderOnce();
  },
  onFreezeChange: (val) => {
    frozen = val;
    sceneCtrl?.setState({ frozen: val });
    actCopyEl.inert = val;
  },
  onJumpToAct: (pVal) => jumpToP(pVal),
});

function buildChapterNavs() {
  railEl.innerHTML = ACTS.map(
    (act) => `
    <button class="rail-dot" type="button" data-jump-p="${act.jumpP}" aria-label="第 ${act.num} 幕：${act.name}">
      <span class="rail-label">${act.num} · ${act.name}</span>
    </button>`
  ).join('');

  mobileChapterMenu.innerHTML = ACTS.map(
    (act) => `
    <button class="mobile-ch-item" type="button" data-jump-p="${act.jumpP}">
      <span>${act.num} · ${act.name}</span>
      <span style="color:var(--dim);font-size:11px;">${act.jumpP}%</span>
    </button>`
  ).join('');

  fallbackChaptersEl.innerHTML = ACTS.map(
    (act) => `
    <button class="fallback-ch-btn" type="button" data-jump-p="${act.jumpP}">
      ${act.num} ${act.name}
    </button>`
  ).join('');
}
buildChapterNavs();

function renderActLocalPills(act) {
  const st = sceneCtrl?.getState();
  if (act.id === 'shape') {
    actPillBar.hidden = false;
    actPillBar.innerHTML = MAP_LAYERS.map((layer) => {
      const active = st?.selectedMapLayer === layer.id || st?.hoveredMapLayer === layer.id;
      return `<button class="pill-option${active ? ' is-active' : ''}" type="button" data-map-pill="${layer.id}">${layer.name}</button>`;
    }).join('');
  } else if (act.id === 'empower') {
    actPillBar.hidden = false;
    const presetIdx = st?.presetIndex ?? 0;
    actPillBar.innerHTML = `<span style="font-size:12px;color:var(--dim);align-self:center;">场景示意：</span>${ACT_3_PRESETS.map(
      (pr, i) =>
        `<button class="pill-option${presetIdx === i ? ' is-active' : ''}" type="button" data-preset-pill="${i}">${pr.name}</button>`
    ).join('')}`;
  } else {
    actPillBar.hidden = true;
    actPillBar.innerHTML = '';
  }
}

function syncUI(pVal) {
  const activeAct = getActiveActByP(pVal);
  if (activeAct.index !== lastRenderedActiveIdx) {
    lastRenderedActiveIdx = activeAct.index;
    railEl.querySelectorAll('.rail-dot').forEach((btn, i) => {
      btn.classList.toggle('is-active', i === activeAct.index);
    });
    mobileChapterMenu.querySelectorAll('.mobile-ch-item').forEach((btn, i) => {
      btn.classList.toggle('is-active', i === activeAct.index);
    });
    fallbackChaptersEl.querySelectorAll('.fallback-ch-btn').forEach((btn, i) => {
      btn.classList.toggle('is-active', i === activeAct.index);
    });
    mobileChapterLabel.textContent = `${activeAct.num} / 08 · ${activeAct.name}`;
  }

  if (replayAnim) return;

  const copyState = getActCopyState(pVal);
  const { act, opacity, interactive } = copyState;

  if (currentActId !== act.id) {
    currentActId = act.id;
    actLine1.textContent = act.line1;
    actLine2.textContent = act.line2;
    actNoteText.textContent = act.note;
    actPrimaryBtn.textContent = act.ctaLabel;
    actPrimaryBtn.dataset.action = act.ctaAction;

    if (act.secondaryLabel) {
      actSecondaryBtn.hidden = false;
      actSecondaryBtn.textContent = act.secondaryLabel;
      actSecondaryBtn.dataset.action = act.secondaryAction;
    } else {
      actSecondaryBtn.hidden = true;
    }

    if (act.tertiaryLabel) {
      actTertiaryBtn.hidden = false;
      actTertiaryBtn.textContent = act.tertiaryLabel;
      actTertiaryBtn.dataset.action = act.tertiaryAction;
    } else {
      actTertiaryBtn.hidden = true;
    }
    actHintEl.textContent = act.hint;
    renderActLocalPills(act);
  }

  actCopyEl.style.opacity = String(opacity);
  actCopyEl.dataset.interactive = String(interactive);
  actPrimaryBtn.tabIndex = interactive ? 0 : -1;
  actSecondaryBtn.tabIndex = interactive && !actSecondaryBtn.hidden ? 0 : -1;
  actTertiaryBtn.tabIndex = interactive && !actTertiaryBtn.hidden ? 0 : -1;

  if (debugMode && sceneCtrl) {
    const tel = sceneCtrl.getTelemetry();
    const info = getTransitionDebugInfo(pVal);
    dbgActLabel.textContent = info.label;
    dbgP.textContent = pVal.toFixed(1);
    dbgR.textContent = tel.r.toFixed(2);
    dbgFov.textContent = tel.fov.toFixed(1);
    dbgDot.textContent = `(${tel.dotScreenX}, ${tel.dotScreenY})`;
    dbgScrubP.value = String(pVal);
  }
}

function runAction(action, triggerEl) {
  switch (action) {
    case 'start-explore':
      startAutoAdvance(14, 1400);
      break;
    case 'open-satellite':
      overlays.openDetail('satellite-gis', triggerEl);
      break;
    case 'cycle-preset': {
      const next = ((sceneCtrl?.getState().presetIndex ?? 0) + 1) % 3;
      sceneCtrl?.setState({ presetIndex: next });
      sceneCtrl?.renderOnce();
      renderActLocalPills(ACTS[2]);
      break;
    }
    case 'open-huanhui':
      overlays.openDetail('huanhui-ai', triggerEl);
      break;
    case 'enter-tower':
      startAutoAdvance(56, 2100);
      break;
    case 'open-tower':
      overlays.openDetail('celadon-cloud-tower', triggerEl);
      break;
    case 'watch-slowmo':
      jumpToP(56);
      startAutoAdvance(70, 2400);
      break;
    case 'open-index-games':
      overlays.openIndex('games', 'game-arcade', triggerEl);
      break;
    case 'open-memory-menu':
      overlays.openMemory('films', triggerEl);
      break;
    case 'open-about':
      overlays.openAbout(triggerEl);
      break;
    case 'send-email':
      window.location.href = CONTACT_DATA.mailto;
      break;
    case 'copy-email':
      if (navigator.clipboard?.writeText) {
        navigator.clipboard
          .writeText(CONTACT_DATA.email)
          .then(() => overlays.showToast(`已复制邮箱：${CONTACT_DATA.email}`))
          .catch(() => overlays.showToast(`请手动复制：${CONTACT_DATA.email}`));
      } else {
        overlays.showToast(`公开邮箱：${CONTACT_DATA.email}`);
      }
      break;
    case 'replay-loop':
      startReplayLoop();
      break;
  }
}

// ==================== INITIALIZE THREE.JS OR FALLBACK ====================
function activateFallbackMode() {
  canvas.hidden = true;
  fallbackEl.hidden = false;
  syncUI(pTarget);
}

if (forceNoWebGL) {
  activateFallbackMode();
} else {
  try {
    sceneCtrl = createSceneController(canvas, {
      onTouchDroplet: () => startAutoAdvance(14, 1400),
      onMapLayerHover: () => renderActLocalPills(ACTS[1]),
      onMapLayerSelect: () => renderActLocalPills(ACTS[1]),
      onPresetChange: () => renderActLocalPills(ACTS[2]),
      onOpenMemory: (key) => overlays.openMemory(key, actPrimaryBtn),
    });

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      activateFallbackMode();
    });

    sceneCtrl.setState({ reducedMotion });
    sceneCtrl.startLoop(() => {
      if (replayAnim) return;
      if (reducedMotion) {
        pSmooth = pTarget;
      } else {
        const diff = pTarget - pSmooth;
        pSmooth = Math.abs(diff) < 0.02 ? pTarget : pSmooth + diff * 0.22;
      }
      sceneCtrl.setState({ p: pSmooth });
      syncUI(pSmooth);
    });
  } catch (err) {
    console.warn('[zaowu] WebGL init fallback:', err);
    activateFallbackMode();
  }
}

// ==================== EVENT WIRING ====================
document.getElementById('brand-home-btn')?.addEventListener('click', () => {
  mobileChapterMenu.hidden = true;
  jumpToP(0);
});

document.getElementById('open-index-btn')?.addEventListener('click', (e) => {
  mobileChapterMenu.hidden = true;
  overlays.openIndex('all', '', e.currentTarget);
});

mobileChapterBtn?.addEventListener('click', () => {
  const open = !mobileChapterMenu.hidden;
  mobileChapterMenu.hidden = open;
  mobileChapterBtn.setAttribute('aria-expanded', String(!open));
});

document.addEventListener('click', (e) => {
  const jumpBtn = e.target.closest('[data-jump-p]');
  if (jumpBtn) {
    mobileChapterMenu.hidden = true;
    mobileChapterBtn.setAttribute('aria-expanded', 'false');
    jumpToP(parseFloat(jumpBtn.dataset.jumpP) || 0);
    return;
  }

  const mapPill = e.target.closest('[data-map-pill]');
  if (mapPill && sceneCtrl) {
    const id = parseInt(mapPill.dataset.mapPill, 10);
    const cur = sceneCtrl.getState().selectedMapLayer;
    sceneCtrl.setState({ selectedMapLayer: cur === id ? -1 : id });
    sceneCtrl.renderOnce();
    renderActLocalPills(ACTS[1]);
    return;
  }

  const presetPill = e.target.closest('[data-preset-pill]');
  if (presetPill && sceneCtrl) {
    const id = parseInt(presetPill.dataset.presetPill, 10);
    sceneCtrl.setState({ presetIndex: id });
    sceneCtrl.renderOnce();
    renderActLocalPills(ACTS[2]);
  }
});

[actPrimaryBtn, actSecondaryBtn, actTertiaryBtn].forEach((btn) => {
  btn?.addEventListener('click', (e) => {
    const action = e.currentTarget.dataset.action;
    if (action) runAction(action, e.currentTarget);
  });
});

// Native scroll drives pTarget cleanly
window.addEventListener(
  'scroll',
  () => {
    if (frozen || replayAnim) return;
    pTarget = scrollYToP(window.scrollY);
    if (!sceneCtrl) syncUI(pTarget);
  },
  { passive: true }
);

// Cancel auto-advance on real user gesture
['wheel', 'touchstart'].forEach((ev) => {
  window.addEventListener(ev, () => cancelAutoAnim(), { passive: true });
});

// Pointer drag on canvas (Act 03 preset drag & Act 04 ±30° tower orbit, >8px horizontal threshold)
let dragStart = null;
let dragged = false;

canvas?.addEventListener('pointerdown', (e) => {
  if (frozen || replayAnim) return;
  dragStart = {
    x: e.clientX,
    y: e.clientY,
    yaw: sceneCtrl?.getState().towerOrbitYaw || 0,
  };
  dragged = false;
});

window.addEventListener('pointermove', (e) => {
  if (!sceneCtrl) return;
  sceneCtrl.handlePointerMove(e.clientX, e.clientY);

  if (!dragStart || frozen || replayAnim) return;
  const dx = e.clientX - dragStart.x;
  const dy = e.clientY - dragStart.y;
  if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.35) {
    dragged = true;
    const curP = sceneCtrl.getState().p;
    if (curP >= 40 && curP <= 45) {
      const nextYaw = clamp(dragStart.yaw + (dx / 180) * 0.52, -0.52, 0.52);
      sceneCtrl.setState({ towerOrbitYaw: nextYaw });
    }
  }
});

window.addEventListener('pointerup', (e) => {
  if (dragStart && dragged && sceneCtrl) {
    const curP = sceneCtrl.getState().p;
    if (curP >= 26 && curP <= 31) {
      const dx = e.clientX - dragStart.x;
      if (Math.abs(dx) > 28) {
        const cur = sceneCtrl.getState().presetIndex;
        const next = (cur + (dx > 0 ? 1 : 2)) % 3;
        sceneCtrl.setState({ presetIndex: next });
        renderActLocalPills(ACTS[2]);
      }
    }
  }
  dragStart = null;
});

canvas?.addEventListener('click', (e) => {
  if (dragged) {
    dragged = false;
    return;
  }
  sceneCtrl?.handleClick(e.clientX, e.clientY);
});

// Keyboard shortcuts when no overlay is open
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && replayAnim) {
    e.preventDefault();
    cancelReplay({ toEnd: true });
    return;
  }
  if (overlays.isOpen() || frozen) return;
  const tag = e.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

  const curAct = getActiveActByP(pTarget);
  if (e.key === 'PageDown') {
    e.preventDefault();
    const next = ACTS[Math.min(ACTS.length - 1, curAct.index + 1)];
    jumpToP(next.jumpP, { smooth: true });
  } else if (e.key === 'PageUp') {
    e.preventDefault();
    const prev = ACTS[Math.max(0, curAct.index - 1)];
    jumpToP(prev.jumpP, { smooth: true });
  } else if (e.key === 'Home') {
    e.preventDefault();
    jumpToP(0);
  } else if (e.key === 'End') {
    e.preventDefault();
    jumpToP(100);
  }
});

// Preserve exact p on viewport resize / mobile orientation change
window.addEventListener('resize', () => {
  const savedP = pTarget;
  sceneCtrl?.resize();
  if (!frozen) {
    window.scrollTo(0, pToScrollY(savedP));
    pTarget = savedP;
    pSmooth = savedP;
    sceneCtrl?.setState({ p: savedP });
    sceneCtrl?.renderOnce();
    syncUI(savedP);
  }
});

document.addEventListener('visibilitychange', () => {
  sceneCtrl?.setState({ hidden: document.hidden });
});

reducedMotionQuery.addEventListener('change', (e) => {
  reducedMotion = e.matches;
  sceneCtrl?.setState({ reducedMotion });
});

// Deep-link hash routing (#work, #work-ui, #cold-chain, #contact, #about, etc.)
function handleInitialRoute() {
  if (initialPParam !== null) {
    jumpToP(initialPParam);
  } else {
    const hash = window.location.hash;
    if (hash === '#work') overlays.openIndex('all');
    else if (hash === '#work-ui') overlays.openIndex('ui');
    else if (hash === '#work-code') overlays.openIndex('code');
    else if (hash === '#work-games') overlays.openIndex('games', 'game-arcade');
    else if (hash === '#work-films' || hash === '#ai-films') overlays.openIndex('films', 'tomorrow-children');
    else if (hash === '#cold-chain') overlays.openDetail('cold-chain');
    else if (hash === '#contact') jumpToP(100);
    else if (hash === '#about') jumpToP(84);
    else syncUI(0);
  }
}
handleInitialRoute();

// Debug HUD (?debug=1)
if (debugMode) {
  debugHud.hidden = false;
  dbgScrubP.addEventListener('input', (e) => {
    cancelReplay({ toEnd: false });
    jumpToP(parseFloat(e.target.value));
  });
  dbgScrubR.addEventListener('input', (e) => {
    cancelAutoAnim();
    const r = parseFloat(e.target.value);
    sceneCtrl?.setState({ replaying: true, r });
    sceneCtrl?.renderOnce();
    dbgR.textContent = r.toFixed(2);
    const tel = sceneCtrl?.getTelemetry();
    if (tel) {
      dbgFov.textContent = tel.fov.toFixed(1);
      dbgDot.textContent = `(${tel.dotScreenX}, ${tel.dotScreenY})`;
    }
  });
  document.getElementById('dbg-replay-btn')?.addEventListener('click', () => {
    cancelAutoAnim();
    sceneCtrl?.setState({ replaying: true, r: 0.7 });
    sceneCtrl?.renderOnce();
    dbgScrubR.value = '0.7';
    dbgR.textContent = '0.70';
    const tel = sceneCtrl?.getTelemetry();
    if (tel) {
      dbgFov.textContent = tel.fov.toFixed(1);
      dbgDot.textContent = `(${tel.dotScreenX}, ${tel.dotScreenY})`;
    }
  });
  document.getElementById('dbg-close-btn')?.addEventListener('click', () => {
    debugHud.hidden = true;
  });
}

// Deterministic verification handle
window.__ZAOWU_DEBUG__ = {
  setP(p) {
    cancelReplay({ toEnd: false });
    jumpToP(p);
  },
  setR(r) {
    cancelAutoAnim();
    sceneCtrl?.setState({ replaying: true, r });
    sceneCtrl?.renderOnce();
  },
  exitReplay() {
    sceneCtrl?.setState({ replaying: false, r: 0 });
    sceneCtrl?.renderOnce();
  },
  getState: () => ({
    pTarget,
    pSmooth,
    frozen,
    replaying: Boolean(replayAnim || sceneCtrl?.getState().replaying),
    currentActId,
    overlayDepth: overlays.getStackDepth(),
    overlayTop: overlays.getTopName(),
    reducedMotion,
    webglActive: Boolean(sceneCtrl),
  }),
  getTelemetry: () => sceneCtrl?.getTelemetry() || null,
  openIndex: (cat, id) => overlays.openIndex(cat, id),
  openMemory: (tab) => overlays.openMemory(tab),
  openDetail: (id) => overlays.openDetail(id),
};
