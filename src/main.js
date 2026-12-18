import './styles/cinema.css';
import {
  ACTS,
  PLATE_URLS,
  SHAPE_WORKS,
  MEMORY_HOTSPOTS,
  clamp,
  getActiveActByP,
  getActCopyState,
  scrollYToP,
  pToScrollY,
} from './timeline.js';
import { CONTACT_DATA } from './data/catalog.js';
import { createLayeredStage } from './webgl/layeredStage.js';
import { createOverlayManager } from './ui/overlays.js';

const params = new URLSearchParams(window.location.search);
const debugMode = params.get('debug') === '1';
const forceNoWebGL = params.get('nowebgl') === '1';
const initialPParam = params.has('p') ? clamp(parseFloat(params.get('p')) || 0, 0, 100) : null;

const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let reducedMotion = reducedMotionQuery.matches;

const canvas = document.getElementById('cinema-canvas');
const fallbackStageEl = document.getElementById('fallback-stage');
const fallbackImgEl = document.getElementById('fallback-plate-img');
const railEl = document.getElementById('chapter-rail');
const railNextBtn = document.getElementById('rail-next-btn');
const mobileChapterBtn = document.getElementById('mobile-chapter-btn');
const mobileChapterLabel = document.getElementById('mobile-chapter-label');
const mobileChapterMenu = document.getElementById('mobile-chapter-menu');
const memoryHotspotsEl = document.getElementById('memory-hotspots');

const actCopyEl = document.getElementById('act-copy');
const actLine1 = document.getElementById('act-line1');
const actLine2 = document.getElementById('act-line2');
const actNoteText = document.getElementById('act-note-text');
const actDetailSummary = document.getElementById('act-detail-summary');
const actPillBar = document.getElementById('act-pill-bar');
const actPrimaryBtn = document.getElementById('act-primary-cta');
const actSecondaryBtn = document.getElementById('act-secondary-cta');
const actTertiaryBtn = document.getElementById('act-tertiary-cta');
const actHintEl = document.getElementById('act-hint');

const debugHud = document.getElementById('debug-hud');
const dbgModeTag = document.getElementById('dbg-mode-tag');
const dbgP = document.getElementById('dbg-p');
const dbgAct = document.getElementById('dbg-act');
const dbgScrubP = document.getElementById('dbg-scrub-p');

let pTarget = 0;
let pSmooth = 0;
let frozen = false;
let autoAnim = null;
let cinemaStage = null;
let currentActId = '';
let lastRailIdx = -1;
let selectedShapeIdx = 0;
let hoveredHotspot = null;

function cancelAutoAnim() {
  if (autoAnim) {
    cancelAnimationFrame(autoAnim.rafId);
    autoAnim = null;
  }
}

function jumpToP(targetP, { smooth = false } = {}) {
  const clamped = clamp(targetP, 0, 100);
  cancelAutoAnim();
  pTarget = clamped;
  pSmooth = clamped;
  window.scrollTo({
    top: pToScrollY(clamped),
    behavior: smooth && !reducedMotion ? 'smooth' : 'instant',
  });
  cinemaStage?.setState({ p: clamped });
  cinemaStage?.renderOnce();
  syncUI(clamped);
}

function startAutoAdvance(toP, durationMs = 1250) {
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

const overlays = createOverlayManager({
  getCurrentP: () => pTarget,
  restoreP: (savedP) => {
    pTarget = savedP;
    pSmooth = savedP;
    window.scrollTo(0, pToScrollY(savedP));
    cinemaStage?.setState({ p: savedP });
    cinemaStage?.renderOnce();
    syncUI(savedP);
  },
  getSceneSnapshot: () => ({ selectedShapeIdx }),
  restoreSceneSnapshot: (snap) => {
    if (typeof snap?.selectedShapeIdx === 'number') {
      selectedShapeIdx = snap.selectedShapeIdx;
      cinemaStage?.setState({ selectedShapeIdx });
      renderActExtras(ACTS[1]);
    }
  },
  onFreezeChange: (val) => {
    frozen = val;
    cinemaStage?.setState({ frozen: val });
    actCopyEl.inert = val;
    if (memoryHotspotsEl) memoryHotspotsEl.inert = val;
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

  memoryHotspotsEl.innerHTML = MEMORY_HOTSPOTS.map(
    (hs) => `
    <button class="mem-hotspot-btn" type="button" data-hotspot-tab="${hs.tab}" style="left:${hs.desktopPos.left};top:${hs.desktopPos.top};">
      <span class="mem-hs-kicker">${hs.kicker}</span>
      <span class="mem-hs-title">${hs.title} ↗</span>
    </button>`
  ).join('');
}
buildChapterNavs();

function renderActExtras(act) {
  if (act.id === 'shape') {
    const sw = SHAPE_WORKS[selectedShapeIdx] || SHAPE_WORKS[0];
    actDetailSummary.hidden = false;
    actDetailSummary.textContent = sw.summary;
    actPillBar.hidden = false;
    actPillBar.innerHTML = SHAPE_WORKS.map(
      (item, idx) =>
        `<button class="pill-option${idx === selectedShapeIdx ? ' is-active' : ''}" type="button" data-shape-idx="${idx}">${item.label}</button>`
    ).join('');
  } else {
    actDetailSummary.hidden = true;
    actDetailSummary.textContent = '';
    actPillBar.hidden = true;
    actPillBar.innerHTML = '';
  }
}

function syncUI(pVal) {
  const activeAct = getActiveActByP(pVal);
  if (activeAct.index !== lastRailIdx) {
    lastRailIdx = activeAct.index;
    railEl.querySelectorAll('.rail-dot').forEach((btn, i) => {
      btn.classList.toggle('is-active', i === activeAct.index);
    });
    mobileChapterMenu.querySelectorAll('.mobile-ch-item').forEach((btn, i) => {
      btn.classList.toggle('is-active', i === activeAct.index);
    });
    mobileChapterLabel.textContent = `${activeAct.num} / 05`;
    if (railNextBtn) {
      railNextBtn.textContent = activeAct.index < ACTS.length - 1 ? 'NEXT' : 'END';
      railNextBtn.disabled = activeAct.index >= ACTS.length - 1;
      railNextBtn.style.opacity = activeAct.index < ACTS.length - 1 ? '0.82' : '0.36';
    }
    if (!cinemaStage && fallbackImgEl) {
      fallbackImgEl.src = PLATE_URLS[activeAct.index] || PLATE_URLS[0];
    }
  }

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
    renderActExtras(act);
  }

  actCopyEl.style.opacity = String(opacity);
  actCopyEl.dataset.interactive = String(interactive);
  actPrimaryBtn.tabIndex = interactive ? 0 : -1;
  actSecondaryBtn.tabIndex = interactive && !actSecondaryBtn.hidden ? 0 : -1;
  actTertiaryBtn.tabIndex = interactive && !actTertiaryBtn.hidden ? 0 : -1;

  const showHotspots = act.id === 'memory' && opacity > 0.65 && !frozen;
  memoryHotspotsEl.hidden = !showHotspots;
  memoryHotspotsEl.style.opacity = showHotspots ? String(opacity) : '0';
  if (showHotspots && window.innerWidth >= 768 && cinemaStage?.getHotspotScreenCoords) {
    const coords = cinemaStage.getHotspotScreenCoords();
    memoryHotspotsEl.querySelectorAll('.mem-hotspot-btn').forEach((btn) => {
      const pos = coords[btn.dataset.hotspotTab];
      if (pos) {
        if (btn.style.left !== pos.left) btn.style.left = pos.left;
        if (btn.style.top !== pos.top) btn.style.top = pos.top;
      }
    });
  } else if (!showHotspots && hoveredHotspot) {
    hoveredHotspot = null;
    cinemaStage?.setState({ hoveredHotspot: null });
  }

  if (debugMode) {
    dbgModeTag.textContent = cinemaStage ? cinemaStage.getMode() : 'fallback';
    dbgP.textContent = pVal.toFixed(1);
    dbgAct.textContent = `${activeAct.num} ${activeAct.name}`;
    dbgScrubP.value = String(pVal);
  }
}

function runAction(action, triggerEl) {
  switch (action) {
    case 'start-explore':
      startAutoAdvance(25, 1300);
      break;
    case 'open-selected-shape': {
      const targetWork = SHAPE_WORKS[selectedShapeIdx] || SHAPE_WORKS[0];
      overlays.openDetail(targetWork.id, triggerEl);
      break;
    }
    case 'open-tower':
      overlays.openDetail('celadon-cloud-tower', triggerEl);
      break;
    case 'play-tower':
      window.open('https://celadon-cloud-tower.pages.dev/', '_blank', 'noopener');
      break;
    case 'open-memory-menu':
      overlays.openMemory('films', triggerEl);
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
      startAutoAdvance(0, 1400);
      break;
  }
}

function activateFallbackMode() {
  canvas.hidden = true;
  fallbackStageEl.hidden = false;
  syncUI(pTarget);
}

if (forceNoWebGL) {
  activateFallbackMode();
} else {
  try {
    cinemaStage = createLayeredStage(canvas);
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      cinemaStage = null;
      activateFallbackMode();
    });
    cinemaStage.setState({ reducedMotion });
    cinemaStage.startLoop(() => {
      if (reducedMotion) {
        pSmooth = pTarget;
      } else {
        const diff = pTarget - pSmooth;
        pSmooth = Math.abs(diff) < 0.02 ? pTarget : pSmooth + diff * 0.18;
      }
      cinemaStage.setState({ p: pSmooth });
      syncUI(pSmooth);
    });
  } catch (err) {
    console.warn('[zaowu-cinema] WebGL fallback active:', err);
    activateFallbackMode();
  }
}

// ==================== EVENTS ====================
document.getElementById('brand-home-btn')?.addEventListener('click', () => {
  mobileChapterMenu.hidden = true;
  jumpToP(0);
});

document.getElementById('top-about-btn')?.addEventListener('click', (e) => {
  mobileChapterMenu.hidden = true;
  overlays.openAbout(e.currentTarget);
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

railNextBtn?.addEventListener('click', () => {
  const cur = getActiveActByP(pTarget);
  if (cur.index < ACTS.length - 1) {
    startAutoAdvance(ACTS[cur.index + 1].jumpP, 1100);
  }
});

document.addEventListener('click', (e) => {
  const jumpBtn = e.target.closest('[data-jump-p]');
  if (jumpBtn) {
    mobileChapterMenu.hidden = true;
    mobileChapterBtn?.setAttribute('aria-expanded', 'false');
    jumpToP(parseFloat(jumpBtn.dataset.jumpP) || 0, { smooth: true });
    return;
  }

  const shapeBtn = e.target.closest('[data-shape-idx]');
  if (shapeBtn) {
    selectedShapeIdx = parseInt(shapeBtn.dataset.shapeIdx, 10) || 0;
    cinemaStage?.setState({ selectedShapeIdx });
    renderActExtras(ACTS[1]);
    return;
  }

  const hsBtn = e.target.closest('[data-hotspot-tab]');
  if (hsBtn) {
    overlays.openMemory(hsBtn.dataset.hotspotTab, hsBtn);
  }
});

memoryHotspotsEl?.addEventListener('pointerover', (e) => {
  const hsBtn = e.target.closest('[data-hotspot-tab]');
  if (hsBtn) {
    hoveredHotspot = hsBtn.dataset.hotspotTab;
    cinemaStage?.setState({ hoveredHotspot });
  }
});

memoryHotspotsEl?.addEventListener('pointerout', (e) => {
  const hsBtn = e.target.closest('[data-hotspot-tab]');
  if (hsBtn && !hsBtn.contains(e.relatedTarget)) {
    hoveredHotspot = null;
    cinemaStage?.setState({ hoveredHotspot: null });
  }
});

memoryHotspotsEl?.addEventListener('focusin', (e) => {
  const hsBtn = e.target.closest('[data-hotspot-tab]');
  if (hsBtn) {
    hoveredHotspot = hsBtn.dataset.hotspotTab;
    cinemaStage?.setState({ hoveredHotspot });
  }
});

memoryHotspotsEl?.addEventListener('focusout', (e) => {
  const hsBtn = e.target.closest('[data-hotspot-tab]');
  if (hsBtn && !hsBtn.contains(e.relatedTarget)) {
    hoveredHotspot = null;
    cinemaStage?.setState({ hoveredHotspot: null });
  }
});

[actPrimaryBtn, actSecondaryBtn, actTertiaryBtn].forEach((btn) => {
  btn?.addEventListener('click', (e) => {
    const action = e.currentTarget.dataset.action;
    if (action) runAction(action, e.currentTarget);
  });
});

window.addEventListener(
  'scroll',
  () => {
    if (frozen) return;
    pTarget = scrollYToP(window.scrollY);
    if (!cinemaStage) {
      pSmooth = pTarget;
      syncUI(pTarget);
    }
  },
  { passive: true }
);

['wheel', 'touchstart'].forEach((ev) => {
  window.addEventListener(ev, () => cancelAutoAnim(), { passive: true });
});

window.addEventListener('pointermove', (e) => {
  if (!frozen && cinemaStage) {
    cinemaStage.handlePointerMove(e.clientX, e.clientY);
  }
});

document.addEventListener('keydown', (e) => {
  if (overlays.isOpen() || frozen) return;
  const tag = e.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

  const cur = getActiveActByP(pTarget);
  if (e.key === 'PageDown') {
    e.preventDefault();
    jumpToP(ACTS[Math.min(ACTS.length - 1, cur.index + 1)].jumpP, { smooth: true });
  } else if (e.key === 'PageUp') {
    e.preventDefault();
    jumpToP(ACTS[Math.max(0, cur.index - 1)].jumpP, { smooth: true });
  } else if (e.key === 'Home') {
    e.preventDefault();
    jumpToP(0);
  } else if (e.key === 'End') {
    e.preventDefault();
    jumpToP(100);
  }
});

window.addEventListener('resize', () => {
  const savedP = pTarget;
  cinemaStage?.resize();
  if (!frozen) {
    window.scrollTo(0, pToScrollY(savedP));
    pTarget = savedP;
    pSmooth = savedP;
    cinemaStage?.setState({ p: savedP });
    cinemaStage?.renderOnce();
    syncUI(savedP);
  }
});

document.addEventListener('visibilitychange', () => {
  cinemaStage?.setState({ hidden: document.hidden });
});

reducedMotionQuery.addEventListener('change', (e) => {
  reducedMotion = e.matches;
  cinemaStage?.setState({ reducedMotion });
});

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
    else if (hash === '#about') overlays.openAbout();
    else syncUI(0);
  }
}
handleInitialRoute();

if (debugMode) {
  debugHud.hidden = false;
  dbgScrubP.addEventListener('input', (e) => {
    jumpToP(parseFloat(e.target.value));
  });
}

window.__ZAOWU_DEBUG__ = {
  setP(p) {
    jumpToP(p);
  },
  setPointer(nx, ny) {
    cinemaStage?.setPointerNorm?.(nx, ny, true);
  },
  setHoveredHotspot(tab) {
    hoveredHotspot = tab || null;
    cinemaStage?.setState({ hoveredHotspot });
    cinemaStage?.renderOnce();
  },
  setSelectedShape(idx) {
    selectedShapeIdx = clamp(parseInt(idx, 10) || 0, 0, SHAPE_WORKS.length - 1);
    cinemaStage?.setState({ selectedShapeIdx });
    renderActExtras(ACTS[1]);
    cinemaStage?.renderOnce();
  },
  getLayerScreenPositions: () => cinemaStage?.getLayerScreenPositions?.() || {},
  getState: () => ({
    pTarget,
    pSmooth,
    frozen,
    currentActId,
    overlayDepth: overlays.getStackDepth(),
    overlayTop: overlays.getTopName(),
    reducedMotion,
    webglActive: Boolean(cinemaStage),
    mode: cinemaStage ? cinemaStage.getMode() : 'fallback',
    selectedShapeId: SHAPE_WORKS[selectedShapeIdx]?.id,
    hoveredHotspot,
  }),
  openIndex: (cat, id) => overlays.openIndex(cat, id),
  openMemory: (tab) => overlays.openMemory(tab),
  openDetail: (id) => overlays.openDetail(id),
};
