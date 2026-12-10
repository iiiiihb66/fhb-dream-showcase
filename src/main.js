import './styles/main.css';
import {
  PROFILE,
  DISCIPLINES,
  SELECTED_WORKS,
  DREAM_MEMORIES,
  AWARDS_BY_YEAR,
  EXTRA_ARCHIVE,
  I18N,
} from './data/fhbPortfolio.js';
import { DreamSoundEngine } from './audio/soundEngine.js';
import { ShardPortal } from './webgl/shardPortal.js';
import { DreamWorld } from './webgl/dreamWorld.js';

const STORAGE_KEY = 'fhb:dream:v1:reclaimed';
const LANG_KEY = 'fhb:dream:v1:lang';
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const pad2 = (n) => String(n).padStart(2, '0');

function loadLang() {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    return saved === 'zh' ? 'zh' : 'en';
  } catch {
    return 'en';
  }
}

let lang = loadLang();
const t = (key) => I18N[lang]?.[key] || I18N.en[key] || key;

function loadReclaimed() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return DREAM_MEMORIES.map((_, i) => Array.isArray(raw) && Boolean(raw[i]));
  } catch {
    return DREAM_MEMORIES.map(() => false);
  }
}

function saveReclaimed(arr) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(arr));
  } catch {}
}

let reclaimedState = loadReclaimed();
let currentModalIdx = 0;
let inDream = false;
let toastTimer = null;

const sound = new DreamSoundEngine();
let shardPortal = null;
let dreamWorld = null;

// ==================== RENDER WAKING CONTENT ====================
function renderContent() {
  $('#about-en').textContent = PROFILE.aboutEn;
  $('#about-zh').textContent = PROFILE.aboutZh;

  // (02) Disciplines
  const discList = $('#disciplines-list');
  discList.innerHTML = DISCIPLINES.map(
    (d, i) => `
      <li class="disc-item" data-rv style="--d: ${(i * 0.04).toFixed(2)}">
        <span class="disc-num">( ${d.num} )</span>
        <span class="disc-name">${lang === 'zh' ? d.nameZh : d.name}</span>
        <span class="disc-note">${lang === 'zh' ? d.noteZh : d.note}</span>
      </li>
    `
  ).join('');

  // (03) Selected Works (clean single plate — no unrelated subplate thumbnails)
  const track = $('#works-track');
  track.innerHTML = SELECTED_WORKS.map((w, idx) => {
    const dreamIdx = DREAM_MEMORIES.findIndex((m) => m.id === w.id);
    const dreamBadge =
      dreamIdx !== -1
        ? `<span class="work-dream-tag" data-work-dream-idx="${dreamIdx}">${t('heldInDream')}</span>`
        : '';
    return `
      <article class="work-slide" data-work-idx="${idx}">
        <div class="work-info">
          <div class="work-kicker aw-label">
            <span>${w.number} — ${w.type}</span>
            ${dreamBadge}
          </div>
          <h3 class="work-title" translate="no" data-open-work="${idx}" data-cursor="Open">${lang === 'zh' ? w.titleZh : w.title}</h3>
          <p class="work-title-zh">${lang === 'zh' ? w.title : w.titleZh}</p>
          <dl class="work-meta">
            <div><dt>${t('roleLabel')}</dt><dd>${w.role}</dd></div>
            <div><dt>${t('yearLabel')}</dt><dd>${w.year}</dd></div>
          </dl>
          <div class="work-actions">
            <button class="work-open-btn" type="button" data-open-work="${idx}" data-cursor="Memory">
              <span>${t('openMemory')}</span>
              <span aria-hidden="true">→</span>
            </button>
            <a class="work-live-quick aw-u" href="${w.liveUrl}" target="_blank" rel="noopener" data-cursor="Visit">
              ${t(w.liveLabelKey || 'liveSite')}
            </a>
          </div>
        </div>
        <div class="work-visual">
          <button class="work-plate" type="button" data-open-work="${idx}" data-tilt data-cursor="Open" aria-label="Open ${w.title}">
            <img src="${w.cover}" alt="${w.title}" loading="${idx < 2 ? 'eager' : 'lazy'}" />
            <span class="work-plate-gloss" aria-hidden="true"></span>
          </button>
        </div>
      </article>
    `;
  }).join('');

  // (04) Dream Shard Preview Chips
  renderDreamStatusUI();

  // (05) Awards
  $('#awards-ledger').innerHTML = AWARDS_BY_YEAR.map(
    (g) => `
      <div class="award-year-group" data-rv>
        <div class="ay-label">${g.year}</div>
        <div class="ay-rows">
          ${g.items
            .map((item) => {
              const titleEl = item.anchor
                ? `<a class="ar-title aw-u" href="#${item.anchor}" data-cursor="Open">${item.title} ↓</a>`
                : item.url
                ? `<a class="ar-title aw-u" href="${item.url}" target="_blank" rel="noopener" data-cursor="Verify">${item.title} ↗</a>`
                : `<span class="ar-title">${item.title}</span>`;
              return `
                <div class="award-row"${item.id ? ` id="${item.id}"` : ''}>
                  <span class="ar-project">${item.project}</span>
                  <span class="ar-org">${item.org}</span>
                  ${titleEl}
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `
  ).join('');

  renderExtraArchive($('[data-archive-tab][aria-selected="true"]').dataset.archiveTab);
}

function renderExtraArchive(tab) {
  const list = EXTRA_ARCHIVE[tab] || [];
  $('#extra-grid').innerHTML = list
    .map((item) => {
      const title = item.titleKey ? t(item.titleKey) : item.title;
      const meta = item.metaKey ? t(item.metaKey) : item.meta;
      const isSectionLink = item.url.startsWith('#');
      return `
        <a class="extra-card" href="${item.url}"${isSectionLink ? '' : ' target="_blank" rel="noopener"'} data-cursor="Open">
          <div class="extra-thumb">
            <img src="${item.cover}" alt="${title}" loading="lazy" />
          </div>
          <h4><span>${title}</span><span aria-hidden="true">${isSectionLink ? '→' : '↗'}</span></h4>
          <p>${meta}</p>
        </a>
      `;
    })
    .join('');
}

function renderDreamStatusUI() {
  const count = reclaimedState.filter(Boolean).length;
  const total = DREAM_MEMORIES.length;

  const badge = $('#dream-status-badge');
  if (badge) badge.textContent = `${count} / ${total} Reclaimed`;

  const dhCount = $('#dh-reclaimed-count');
  if (dhCount) dhCount.textContent = `MEMORIES ${count} / ${total}`;

  // Waking (04) chips
  const preview = $('#dream-shards-preview');
  if (preview) {
    preview.innerHTML = DREAM_MEMORIES.map((m, i) => {
      const done = reclaimedState[i];
      return `
        <button class="dsp-chip ${done ? 'is-reclaimed' : ''}" type="button" data-chip-mem="${i}" data-cursor="${done ? 'Open' : 'Dream'}">
          <span class="dsp-gem"></span>
          <span>${m.number} · ${m.title}</span>
          <span>${done ? '✓' : 'LOCKED'}</span>
        </button>
      `;
    }).join('');
  }

  // Dream HUD shard slots
  const hudShards = $('#dream-hud-shards');
  if (hudShards) {
    hudShards.innerHTML = DREAM_MEMORIES.map((m, i) => {
      const done = reclaimedState[i];
      return `
        <button class="dhs-slot ${done ? 'is-reclaimed' : ''}" type="button" data-hud-mem="${i}" title="${done ? 'Inspect ' + m.title : 'Held in the dream'}">
          <span class="dhs-gem"></span>
          <span>${m.number} ${done ? m.title : '???'}</span>
        </button>
      `;
    }).join('');
  }

  // Update badges on Selected Works slides
  $$('[data-work-dream-idx]').forEach((el) => {
    const i = Number(el.dataset.workDreamIdx);
    const done = reclaimedState[i];
    el.classList.toggle('is-reclaimed', done);
    el.textContent = done ? t('reclaimedFromDream') : t('heldInDream');
  });
}

// ==================== LANGUAGE SWITCHER (EN / 中文) ====================
function applyLanguage() {
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  $$('[data-copy]').forEach((el) => { el.textContent = t(el.dataset.copy); });
  $$('[data-alt]').forEach((img) => { img.alt = t(img.dataset.alt); });
  const dreamNotice = $('#dream-unavailable');
  if (dreamNotice.textContent) dreamNotice.textContent = t('webglUnavailable');
  const btnLabel = lang === 'zh' ? '中文 / EN' : 'EN / 中文';
  const navLangBtn = $('#btn-lang');
  if (navLangBtn) navLangBtn.textContent = btnLabel;
  const dreamLangBtn = $('#dream-lang-btn');
  if (dreamLangBtn) dreamLangBtn.textContent = btnLabel;

  // Top nav
  const navBrandName = $('.nav-brand span:nth-child(2)');
  if (navBrandName) navBrandName.textContent = t('brandName');
  const navLinks = $$('.nav-links a');
  if (navLinks[0]) navLinks[0].textContent = t('navWork');
  if (navLinks[1]) navLinks[1].textContent = t('navAbout');
  if (navLinks[2]) navLinks[2].textContent = t('navDream');
  const navCity = $('.nav-clock .aw-dim');
  if (navCity) navCity.textContent = t('navCity');
  const navContact = $('#nav-contact');
  if (navContact) navContact.textContent = t('navContact');

  // Preloader & Hero
  const preSub = $('.preloader-sub');
  if (preSub) preSub.textContent = t('preloaderSub');
  const hLine1 = $('.hero-line:first-child span');
  if (hLine1) hLine1.textContent = t('heroLine1');
  const hLine2 = $('.hero-line-2 span');
  if (hLine2) hLine2.innerHTML = `${t('heroLine2Pre')}<em>${t('heroLine2Em')}</em>`;
  const hZh = $('.hero-zh');
  if (hZh) hZh.textContent = t('heroSub');
  const hmRole = $$('.hm-role span');
  if (hmRole[0]) hmRole[0].textContent = t('heroRole1');
  if (hmRole[1]) hmRole[1].textContent = t('heroRole2');
  const holdTitle = $('.hold-copy strong');
  if (holdTitle) holdTitle.textContent = t('holdTitle');
  const holdSub = $('.hold-copy small');
  if (holdSub) holdSub.textContent = t('holdSub');
  const heroScroll = $('.hero-scroll');
  if (heroScroll) heroScroll.textContent = t('scrollExplore');

  // (01) About
  const aboutHead = $$('#about .sec-head span');
  if (aboutHead[0]) aboutHead[0].textContent = t('aboutHead');
  if (aboutHead[1]) aboutHead[1].textContent = t('aboutMid');
  if (aboutHead[2]) aboutHead[2].textContent = t('aboutRight');
  const aboutStmt = $('.about-statement');
  if (aboutStmt) aboutStmt.innerHTML = `${t('aboutStmtPre')}<em>${t('aboutStmtEm')}</em>${t('aboutStmtPost')}`;

  // (02) Disciplines & (03) Works heads
  const discHead = $$('#disciplines .sec-head span');
  if (discHead[0]) discHead[0].textContent = t('discHead');
  if (discHead[1]) discHead[1].textContent = t('discMid');
  if (discHead[2]) discHead[2].textContent = t('discRight');
  const worksHead = $('.works-head > span:first-child');
  if (worksHead) worksHead.textContent = t('worksHead');

  // (04) Dream mode
  const dreamTop = $$('#dream .dream-top span');
  if (dreamTop[0]) dreamTop[0].textContent = t('dreamHead');
  if (dreamTop[1]) dreamTop[1].textContent = t('dreamMid');
  const dh1 = $('.dh-1');
  if (dh1) dh1.textContent = t('dreamLine1');
  const dh2 = $('.dh-2');
  if (dh2) dh2.innerHTML = `${t('dreamLine2Pre')}<em>${t('dreamLine2Em')}</em>${t('dreamLine2Post')}`;
  const dZh = $('.dream-zh');
  if (dZh) dZh.textContent = t('dreamSub');
  const dCta = $('.dream-cta-label');
  if (dCta) dCta.textContent = t('enterDream');
  const dFoot = $$('#dream .dream-foot span');
  if (dFoot[0]) dFoot[0].textContent = t('dreamFootLeft');
  if (dFoot[1]) dFoot[1].textContent = t('dreamFootRight');

  // (05) Awards & Extended Archive
  const awHead = $$('#awards .sec-head span');
  if (awHead[0]) awHead[0].textContent = t('awardsHead');
  if (awHead[1]) awHead[1].textContent = t('awardsMid');
  if (awHead[2]) awHead[2].textContent = t('awardsRight');
  const exHead = $('.extra-head > span:first-child');
  if (exHead) exHead.textContent = t('extraHead');
  const exTabs = $$('.extra-tab');
  if (exTabs[0]) exTabs[0].textContent = `${t('tabFilms')} (${pad2(EXTRA_ARCHIVE.films.length)})`;
  if (exTabs[1]) exTabs[1].textContent = `${t('tabDesigns')} (${pad2(EXTRA_ARCHIVE.designs.length)})`;
  const exRight = $('.extra-head .col-right');
  if (exRight) exRight.textContent = t('extraRight');

  // (06) Contact & Footer
  const ctHead = $$('#contact .sec-head span');
  if (ctHead[0]) ctHead[0].textContent = t('contactHead');
  if (ctHead[1]) ctHead[1].textContent = t('contactMid');
  if (ctHead[2]) ctHead[2].textContent = t('contactRight');
  const ctHello = $('.contact-hello');
  if (ctHello) ctHello.innerHTML = `${t('contactHelloPre')}<em>${t('contactHelloEm')}</em>`;
  const ccLabels = $$('.cc-block > .aw-label');
  if (ccLabels[0]) ccLabels[0].textContent = t('contactCol1');
  if (ccLabels[1]) ccLabels[1].textContent = t('contactCol2');
  if (ccLabels[2]) ccLabels[2].textContent = t('contactCol3');
  const ftDream = $('#footer-enter-dream');
  if (ftDream) ftDream.textContent = t('contactDreamBtn');
  const btt = $('#back-to-top');
  if (btt) btt.textContent = t('backToTop');

  // Dream Mode HUD & Guide
  const dgBtn = $('#dream-guide-toggle');
  if (dgBtn) dgBtn.textContent = t('dreamGuideBtn');
  const dwBtn = $('#dream-wake-btn');
  if (dwBtn) dwBtn.textContent = t('dreamWakeBtn');
  const dhStatLbls = $$('.dh-stat-lbl');
  if (dhStatLbls[0]) dhStatLbls[0].textContent = t('dreamStability');
  if (dhStatLbls[1]) {
    const pctText = $('#dream-od-pct')?.textContent || '0%';
    dhStatLbls[1].innerHTML = `${t('dreamOverdrive')} <strong id="dream-od-pct">${pctText}</strong>`;
  }
  const dHint = $('#dream-hint-line');
  if (dHint) dHint.textContent = t('dreamHintDefault');
  const dgKick = $('.dg-kicker');
  if (dgKick) dgKick.textContent = t('dgKicker');
  const dgTitle = $('.dg-title');
  if (dgTitle) dgTitle.innerHTML = `${t('dgTitlePre')}<em>${t('dgTitleEm')}</em>`;
  const dgSteps = $$('.dg-step');
  if (dgSteps[0]) { dgSteps[0].querySelector('strong').textContent = t('dgS1Title'); dgSteps[0].querySelector('p').textContent = t('dgS1Desc'); }
  if (dgSteps[1]) { dgSteps[1].querySelector('strong').textContent = t('dgS2Title'); dgSteps[1].querySelector('p').textContent = t('dgS2Desc'); }
  if (dgSteps[2]) { dgSteps[2].querySelector('strong').textContent = t('dgS3Title'); dgSteps[2].querySelector('p').textContent = t('dgS3Desc'); }
  if (dgSteps[3]) { dgSteps[3].querySelector('strong').textContent = t('dgS4Title'); dgSteps[3].querySelector('p').textContent = t('dgS4Desc'); }
  const dgStart = $('#dream-start-btn');
  if (dgStart) dgStart.textContent = t('dgStart');
  const dgWake = $('#dream-wake-from-guide');
  if (dgWake) dgWake.textContent = t('dgWake');

  syncSoundUI();
  renderContent();
  // Ensure newly re-rendered [data-rv] elements are visible immediately
  $$('[data-rv]').forEach((el) => el.classList.add('in'));
}

function toggleLanguage() {
  lang = lang === 'en' ? 'zh' : 'en';
  try { localStorage.setItem(LANG_KEY, lang); } catch {}
  sound.playClick();
  applyLanguage();
}

// ==================== LIVE BEIJING CLOCK ====================
function startClock() {
  const el = $('#live-clock');
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: PROFILE.timezone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const tick = () => {
    el.textContent = fmt.format(new Date());
  };
  tick();
  setInterval(tick, 1000);
}

// ==================== SOUND CONTROLS ====================
function syncSoundUI() {
  const on = sound.enabled;
  const navBtn = $('#btn-sound');
  if (navBtn) navBtn.setAttribute('aria-pressed', String(on));
  const navLbl = $('#sound-label');
  if (navLbl) navLbl.textContent = on ? t('soundOn') : t('soundOff');
  const dreamBtn = $('#dream-sound-btn');
  if (dreamBtn) dreamBtn.textContent = on ? t('soundOn') : t('soundOff');
}

function toggleSound() {
  sound.toggle();
  syncSoundUI();
  if (sound.enabled) sound.playClick();
}

// ==================== PRELOADER ====================
function initPreloader() {
  const preloader = $('#preloader');
  const countEl = $('#preloader-count');
  const enterBtn = $('#preloader-enter');
  document.body.classList.add('is-locked');

  const skipDirect = window.location.hash === '#dream-mode' || new URLSearchParams(window.location.search).has('skip');
  if (skipDirect) {
    preloader.classList.add('is-done');
    document.body.classList.remove('is-locked');
    document.body.classList.add('is-entered');
    shardPortal?.setEntered(true);
    if (window.location.hash === '#dream-mode') {
      setTimeout(() => enterDreamMode(false), 180);
    }
    return;
  }

  let start = performance.now();
  const dur = 880;
  function step(now) {
    const p = Math.min(1, (now - start) / dur);
    const eased = 1 - Math.pow(1 - p, 3);
    countEl.textContent = String(Math.round(eased * 100)).padStart(3, '0');
    if (p < 1) {
      requestAnimationFrame(step);
    } else {
      enterBtn.disabled = false;
      enterBtn.focus({ preventScroll: true });
    }
  }
  requestAnimationFrame(step);

  const finishPreloader = (enableAudio = true) => {
    if (preloader.classList.contains('is-done')) return;
    if (enableAudio) {
      sound.enable(true);
      sound.playClick();
      syncSoundUI();
    }
    preloader.classList.add('is-done');
    document.body.classList.remove('is-locked');
    document.body.classList.add('is-entered');
    shardPortal?.setEntered(true);
  };

  enterBtn.addEventListener('click', () => finishPreloader(true));
  window.addEventListener('keydown', (e) => {
    if (!preloader.classList.contains('is-done') && !enterBtn.disabled && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      finishPreloader(true);
    }
  });
}

// ==================== MEMORY MODAL ====================
function openMemoryModal(idx) {
  const work = SELECTED_WORKS[idx];
  if (!work) return;
  currentModalIdx = idx;
  sound.playClick();

  $('#mm-index').textContent = `${work.number} — ${work.type.toUpperCase()}`;
  $('#mm-title').textContent = work.title;
  $('#mm-title-zh').textContent = work.titleZh;
  $('#mm-cover').src = work.cover;
  $('#mm-cover').alt = work.title;
  $('#mm-role').textContent = work.role;
  $('#mm-year').textContent = work.year;
  $('#mm-stack').textContent = work.stack;
  $('#mm-summary-en').textContent = work.summaryEn;
  $('#mm-summary-zh').textContent = work.summaryZh;
  $('#mm-highlights').innerHTML = work.highlights.map((h) => `<li>${h}</li>`).join('');

  const live = $('#mm-live');
  live.href = work.liveUrl;
  live.textContent = t(work.liveLabelKey || 'visitLive');
  const src = $('#mm-source');
  if (work.sourceUrl) {
    src.hidden = false;
    src.href = work.sourceUrl;
    src.textContent = work.sourceLabel || t('sourceCode');
  } else {
    src.hidden = true;
  }
  $('#mm-related-links').innerHTML = (work.relatedLinks || [])
    .map(({ url, labelKey }) => `<a class="mm-btn-secondary" href="${url}" target="_blank" rel="noopener">${t(labelKey)}</a>`)
    .join('');

  const extraGallery = (work.gallery || []).slice(1);
  const galleryEl = $('#mm-gallery');
  if (extraGallery.length > 0) {
    galleryEl.hidden = false;
    galleryEl.innerHTML = extraGallery
      .map((srcImg) => `<img src="${srcImg}" alt="${work.title}" loading="lazy" />`)
      .join('');
  } else {
    galleryEl.hidden = true;
    galleryEl.innerHTML = '';
  }

  const modal = $('#memory-modal');
  modal.classList.add('is-open');
  modal.setAttribute('aria-hidden', 'false');
  if (inDream && dreamWorld) dreamWorld.setPlaying(false);
}

function closeMemoryModal() {
  const modal = $('#memory-modal');
  if (!modal.classList.contains('is-open')) return;
  modal.classList.remove('is-open');
  modal.setAttribute('aria-hidden', 'true');
  if (inDream && dreamWorld && $('#dream-guide').classList.contains('is-hidden')) {
    dreamWorld.setPlaying(true);
  }
}

// ==================== SCROLL CHOREOGRAPHY ====================
function initScrollEngine() {
  const worksSec = $('#work');
  const worksTrack = $('#works-track');
  const worksCounter = $('#works-counter');
  const worksFill = $('#works-progress-fill');
  const dreamSec = $('#dream');
  const totalWorks = SELECTED_WORKS.length;

  // Blur-frost reveal observer
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          io.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.14 }
  );
  $$('[data-rv]').forEach((el) => io.observe(el));

  let activeWorkIndex = 0;

  function onScroll() {
    if (inDream) return;
    const vh = window.innerHeight || 900;
    const sy = window.scrollY;
    const isDesktop = window.innerWidth > 960;

    // Hero -> About progress & past-hero layering switch
    const heroFrac = Math.max(0, Math.min(1, sy / (vh * 1.4)));
    document.body.classList.toggle('past-hero', sy > vh * 0.48);

    // Sticky Horizontal Selected Works scrub
    let worksFrac = 0;
    if (worksSec && isDesktop) {
      const rect = worksSec.getBoundingClientRect();
      const scrollable = Math.max(1, rect.height - vh);
      worksFrac = Math.max(0, Math.min(1, -rect.top / scrollable));
      const shiftVw = worksFrac * (totalWorks - 1) * 100;
      worksTrack.style.transform = `translate3d(${-shiftVw}vw, 0, 0)`;
      worksFill.style.width = `${worksFrac * 100}%`;
      activeWorkIndex = Math.min(totalWorks - 1, Math.round(worksFrac * (totalWorks - 1)));
      worksCounter.textContent = `${pad2(activeWorkIndex + 1)} / ${pad2(totalWorks)}`;
    }

    // Dream Portal & Day-to-Night trigger
    let dreamFrac = 0;
    let awardsFrac = 0;
    let nightMix = 0;
    const awardsSec = $('#awards');
    if (dreamSec) {
      const dRect = dreamSec.getBoundingClientRect();
      const enteredNight = dRect.top < vh * 0.58;
      document.body.classList.toggle('is-night', enteredNight);
      nightMix = Math.max(0, Math.min(1, (vh * 0.72 - dRect.top) / (vh * 0.6)));
      dreamFrac = Math.max(0, Math.min(1, (vh * 0.65 - dRect.top) / (vh * 1.1)));
    }
    if (awardsSec) {
      const aRect = awardsSec.getBoundingClientRect();
      awardsFrac = Math.max(0, Math.min(1, (vh * 0.75 - aRect.top) / (vh * 0.6)));
    }

    shardPortal?.setScrollChoreography({ heroFrac, worksFrac, dreamFrac, awardsFrac, nightMix });
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  onScroll();

  // Prev/Next buttons jump cleanly to target scroll offset inside sticky works section
  const jumpToWork = (targetIdx) => {
    const clamped = Math.max(0, Math.min(totalWorks - 1, targetIdx));
    const rect = worksSec.getBoundingClientRect();
    const secTop = window.scrollY + rect.top;
    const scrollable = Math.max(1, worksSec.offsetHeight - window.innerHeight);
    const y = secTop + (clamped / Math.max(1, totalWorks - 1)) * scrollable;
    window.scrollTo({ top: y, behavior: 'smooth' });
  };
  $('#work-prev')?.addEventListener('click', () => jumpToWork(activeWorkIndex - 1));
  $('#work-next')?.addEventListener('click', () => jumpToWork(activeWorkIndex + 1));
}

// ==================== HOLD-TO-DREAM & PORTAL DIVE ====================
function initHoldToDream() {
  const holdBtn = $('#hold-dream-btn');
  const ringArc = $('#hold-ring-arc');
  const CIRC = 94.25;
  let holding = false;
  let charge = 0;
  let holdStart = 0;

  const startHold = () => {
    if (inDream) return;
    holding = true;
    holdStart = performance.now();
    holdBtn?.classList.add('is-holding');
  };

  const endHold = () => {
    if (!holding) return;
    const heldMs = performance.now() - holdStart;
    holding = false;
    holdBtn?.classList.remove('is-holding');
    // Quick click on Touch to dream button gives a gentle immediate dive option if > 160ms, or hint
    if (heldMs < 220 && charge < 0.3) {
      enterDreamMode(true);
    }
  };

  holdBtn?.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    startHold();
  });
  window.addEventListener('pointerup', endHold);
  window.addEventListener('pointercancel', endHold);

  // Also allow pressing & holding directly on the floating 3D crystal shard!
  window.addEventListener('pointerdown', (e) => {
    if (inDream || $('#memory-modal').classList.contains('is-open')) return;
    if (e.target.closest('a, button, input')) return;
    if (shardPortal?.isHovered) {
      startHold();
    }
  });

  // Per-frame charge update
  return function tickCharge(dt) {
    if (inDream) {
      charge = 0;
      sound.stopCharge();
      return;
    }
    if (holding) {
      charge = Math.min(1, charge + dt * 0.92);
      if (charge >= 1) {
        holding = false;
        holdBtn?.classList.remove('is-holding');
        enterDreamMode(true);
      }
    } else {
      charge = Math.max(0, charge - dt * 1.8);
    }

    shardPortal?.setCharge(charge);
    sound.setCharge(charge);
    if (ringArc) {
      ringArc.style.strokeDashoffset = String(CIRC * (1 - charge));
    }
  };
}

// ==================== DREAM MODE TRANSITIONS ====================
function showDreamToast(msg, ms = 3200) {
  const el = $('#dream-toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('is-shown');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-shown'), ms);
}

function enterDreamMode(withDive = true) {
  if (inDream) return;
  const notice = $('#dream-unavailable');
  if (!dreamWorld) {
    try {
      initDreamBindings();
    } catch (error) {
      console.warn('Dream Mode could not initialize.', error);
      notice.textContent = t('webglUnavailable');
      $('#dream').scrollIntoView();
      notice.focus({ preventScroll: true });
      return;
    }
  }
  notice.textContent = '';
  inDream = true;
  closeMemoryModal();
  sound.stopCharge();
  sound.playPortalDive(true);

  const veil = $('#portal-veil');
  const veilText = $('#portal-veil-text');
  veilText.textContent = 'Falling asleep…';

  if (withDive) {
    shardPortal?.setDive(true);
    veil.classList.add('is-active');
  }

  const delay = withDive ? 560 : 50;
  setTimeout(() => {
    document.body.classList.add('in-dream');
    shardPortal?.setPaused(true);
    shardPortal?.setDive(false);
    sound.setMode('dream');

    const layer = $('#dream-layer');
    layer.classList.add('is-active');
    layer.setAttribute('aria-hidden', 'false');

    // Show guide if player hasn't started yet; start floating background right away
    $('#dream-guide').classList.remove('is-hidden');
    dreamWorld.setReclaimedState(reclaimedState);
    dreamWorld.start(false);

    setTimeout(() => veil.classList.remove('is-active'), 260);
    if (window.location.hash !== '#dream-mode') {
      history.replaceState(null, '', '#dream-mode');
    }
  }, delay);
}

function wakeUpFromDream() {
  if (!inDream) return;
  sound.playPortalDive(false);

  const veil = $('#portal-veil');
  $('#portal-veil-text').textContent = 'Waking up…';
  veil.classList.add('is-active');

  setTimeout(() => {
    inDream = false;
    dreamWorld?.stop();
    const layer = $('#dream-layer');
    layer.classList.remove('is-active');
    layer.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('in-dream');
    shardPortal?.setPaused(false);
    sound.setMode('waking');
    renderDreamStatusUI();

    if (window.location.hash === '#dream-mode') {
      history.replaceState(null, '', '#dream');
    }
    setTimeout(() => veil.classList.remove('is-active'), 280);
  }, 420);
}

// ==================== DREAM HUD & INTERACTIONS ====================
function formatDreamClock(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const tenth = Math.floor((sec % 1) * 10);
  return `${pad2(m)}:${pad2(s)}.${tenth}`;
}

function initDreamBindings() {
  const reticle = $('#dream-reticle');
  const heartsEl = $('#dream-hearts');
  const odFill = $('#dream-od-fill');
  const odPct = $('#dream-od-pct');
  const clockEl = $('#dream-clock');
  const hintEl = $('#dream-hint-line');

  // Render initial hearts
  const renderHearts = (n, max) => {
    heartsEl.innerHTML = Array.from({ length: max }, (_, i) =>
      `<span class="dh-heart ${i < n ? 'is-full' : ''}">♥</span>`
    ).join('');
  };
  renderHearts(3, 3);

  dreamWorld = new DreamWorld($('#dream-canvas'), DREAM_MEMORIES, sound, {
    onToast: (msg) => showDreamToast(msg),
    onHudUpdate: ({ elapsed, hearts, maxHearts, overdrive }) => {
      clockEl.textContent = formatDreamClock(elapsed);
      renderHearts(hearts, maxHearts);
      odFill.style.width = `${overdrive}%`;
      odFill.classList.toggle('is-ready', overdrive >= 100);
      odPct.textContent = `${overdrive}%`;
      reticle.classList.toggle('is-overdrive', overdrive >= 100);
      if (overdrive >= 100) {
        hintEl.textContent = t('dreamHintReady');
      } else {
        hintEl.textContent = t('dreamHintDefault');
      }
    },
    onMemoryReclaimed: (idx, mem, allReclaimed) => {
      reclaimedState = allReclaimed;
      saveReclaimed(reclaimedState);
      renderDreamStatusUI();
      const count = allReclaimed.filter(Boolean).length;
      if (count === DREAM_MEMORIES.length) {
        showDreamToast(`ALL 3 MEMORIES RECLAIMED ✦ CLICK ANY SHARD ABOVE TO INSPECT`, 5500);
      } else {
        showDreamToast(`MEMORY RECLAIMED · ${mem.number} ${mem.title.toUpperCase()} (${count}/3) ✦`, 4000);
      }
    },
  });

  // Start floating button in guide
  const startPlay = () => {
    $('#dream-guide').classList.add('is-hidden');
    dreamWorld.setPlaying(true);
    sound.playClick();
    showDreamToast('DRIFT THROUGH THE DREAM · RECLAIM ALL 3 MEMORIES', 2800);
  };
  $('#dream-start-btn').addEventListener('click', startPlay);
  $('#dream-wake-from-guide').addEventListener('click', wakeUpFromDream);
  $('#dream-wake-btn').addEventListener('click', wakeUpFromDream);
  $('#dream-sound-btn').addEventListener('click', toggleSound);
  $('#dream-guide-toggle').addEventListener('click', () => {
    const g = $('#dream-guide');
    const hidden = g.classList.toggle('is-hidden');
    dreamWorld.setPlaying(hidden);
  });

  // Dream canvas pointer steering & Overdrive click
  const dCanvas = $('#dream-canvas');
  dCanvas.addEventListener('pointermove', (e) => {
    if (!inDream) return;
    const nx = (e.clientX / window.innerWidth) * 2 - 1;
    const ny = -(e.clientY / window.innerHeight) * 2 + 1;
    dreamWorld.setPointerNDC(nx, ny);
    reticle.classList.add('is-shown');
    reticle.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
  });
  dCanvas.addEventListener('pointerdown', (e) => {
    if (!inDream) return;
    const nx = (e.clientX / window.innerWidth) * 2 - 1;
    const ny = -(e.clientY / window.innerHeight) * 2 + 1;
    dreamWorld.setPointerNDC(nx, ny);
    dreamWorld.triggerOverdrive();
  });

  // Keyboard controls for Dream Mode
  window.addEventListener('keydown', (e) => {
    if (!inDream) return;
    if (e.code === 'Space') {
      e.preventDefault();
      if (!$('#dream-guide').classList.contains('is-hidden')) {
        startPlay();
      } else {
        dreamWorld.triggerOverdrive();
      }
      return;
    }
    if (e.code === 'Escape') {
      if ($('#memory-modal').classList.contains('is-open')) {
        closeMemoryModal();
      } else {
        wakeUpFromDream();
      }
      return;
    }
    dreamWorld.setKey(e.code, true);
  });
  window.addEventListener('keyup', (e) => {
    if (!inDream) return;
    dreamWorld.setKey(e.code, false);
  });

  // Clicking a reclaimed HUD shard opens that project's Memory Modal!
  $('#dream-hud-shards').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-hud-mem]');
    if (!btn) return;
    const mIdx = Number(btn.dataset.hudMem);
    if (!reclaimedState[mIdx]) {
      showDreamToast('STILL HELD BY THE DREAM — COLLECT SHARDS & OVERDRIVE TO SUMMON', 2400);
      return;
    }
    const workIdx = SELECTED_WORKS.findIndex((w) => w.id === DREAM_MEMORIES[mIdx].id);
    if (workIdx !== -1) openMemoryModal(workIdx);
  });
}

// ==================== CUSTOM CURSOR & CARD TILT ====================
function initPointerEffects() {
  const cursor = $('#custom-cursor');
  const pill = $('.cursor-pill', cursor);
  let cx = -100, cy = -100, tx = -100, ty = -100;

  window.addEventListener('pointermove', (e) => {
    tx = e.clientX;
    ty = e.clientY;
    cursor.classList.toggle('is-visible', !inDream);

    const nx = (e.clientX / window.innerWidth) * 2 - 1;
    const ny = -(e.clientY / window.innerHeight) * 2 + 1;
    shardPortal?.setPointer(nx, ny);

    const target = e.target.closest?.('[data-cursor]');
    let label = target?.dataset.cursor || '';
    if (!label && shardPortal?.isHovered && !inDream) label = 'Hold · Dream';

    if (label) {
      pill.textContent = label;
      cursor.classList.add('has-label');
    } else {
      cursor.classList.remove('has-label');
    }
  });

  // Subtle tactile audio hover cue on interactive elements
  let lastHoverEl = null;
  document.addEventListener('pointerover', (e) => {
    const el = e.target.closest?.('[data-cursor], .disc-item, .award-row');
    if (el && el !== lastHoverEl) {
      lastHoverEl = el;
      sound.playHover();
    }
  });

  // Subtle 3D tilt on work plates
  document.addEventListener('pointermove', (e) => {
    const plate = e.target.closest?.('[data-tilt]');
    if (!plate) return;
    const r = plate.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    plate.style.transform = `rotateY(${px * 9}deg) rotateX(${-py * 7}deg) scale(1.015)`;
  });
  document.addEventListener(
    'pointerout',
    (e) => {
      const plate = e.target.closest?.('[data-tilt]');
      if (plate && !plate.contains(e.relatedTarget)) {
        plate.style.transform = '';
      }
    },
    true
  );

  return function tickCursor() {
    cx += (tx - cx) * 0.18;
    cy += (ty - cy) * 0.18;
    cursor.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
  };
}

// ==================== GLOBAL CLICK & UI EVENTS ====================
function bindUIEvents() {
  const launcherLink = $('#footer-launcher-link');
  if (launcherLink) {
    launcherLink.hidden = !['127.0.0.1', 'localhost'].includes(window.location.hostname);
  }
  $('#btn-lang').addEventListener('click', toggleLanguage);
  $('#dream-lang-btn').addEventListener('click', toggleLanguage);
  $('#btn-sound').addEventListener('click', toggleSound);
  $('#enter-dream-cta').addEventListener('click', () => enterDreamMode(true));
  $('#footer-enter-dream').addEventListener('click', () => enterDreamMode(true));

  const certificateViewer = $('#certificate-viewer');
  $$('.award-certificate').forEach((link) => {
    link.addEventListener('click', (event) => {
      if (!certificateViewer.showModal || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const frame = $('.certificate-frame', link).cloneNode(true);
      const title = link.closest('article').getAttribute('aria-labelledby');
      certificateViewer.setAttribute('aria-labelledby', title);
      $('.certificate-viewer-image', certificateViewer).replaceChildren(frame);
      certificateViewer.showModal();
      event.preventDefault();
    });
  });

  // Waking (04) shard chips: open memory if reclaimed, else enter dream
  $('#dream-shards-preview').addEventListener('click', (e) => {
    const chip = e.target.closest('[data-chip-mem]');
    if (!chip) return;
    const mIdx = Number(chip.dataset.chipMem);
    if (reclaimedState[mIdx]) {
      const workIdx = SELECTED_WORKS.findIndex((w) => w.id === DREAM_MEMORIES[mIdx].id);
      if (workIdx !== -1) openMemoryModal(workIdx);
    } else {
      enterDreamMode(true);
    }
  });

  // Open memory modal from works track
  $('#works-track').addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-open-work]');
    if (!trigger) return;
    openMemoryModal(Number(trigger.dataset.openWork));
  });

  // Modal controls
  $$('[data-close-modal]').forEach((el) => el.addEventListener('click', closeMemoryModal));
  $('#mm-prev').addEventListener('click', () => {
    openMemoryModal((currentModalIdx - 1 + SELECTED_WORKS.length) % SELECTED_WORKS.length);
  });
  $('#mm-next').addEventListener('click', () => {
    openMemoryModal((currentModalIdx + 1) % SELECTED_WORKS.length);
  });
  window.addEventListener('keydown', (e) => {
    if (!inDream && e.key === 'Escape') closeMemoryModal();
  });

  // Extended archive tabs
  $$('[data-archive-tab]').forEach((tab) => {
    tab.addEventListener('click', () => {
      $$('[data-archive-tab]').forEach((t) => {
        t.classList.toggle('is-active', t === tab);
        t.setAttribute('aria-selected', String(t === tab));
      });
      renderExtraArchive(tab.dataset.archiveTab);
      sound.playClick();
    });
  });

  // Smooth anchor scrolling
  $$('a[href^="#"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const id = a.getAttribute('href');
      if (!id || id === '#') return;
      const target = $(id);
      if (target) {
        e.preventDefault();
        target.scrollIntoView({ behavior: 'smooth' });
      }
    });
  });
}

// ==================== BOOT ====================
function boot() {
  applyLanguage();
  startClock();
  bindUIEvents();

  initScrollEngine();
  const tickCharge = initHoldToDream();
  const tickCursor = initPointerEffects();
  initPreloader();

  try {
    shardPortal = new ShardPortal($('#shard-canvas'));
    if (document.body.classList.contains('is-entered')) shardPortal.setEntered(true);
  } catch (error) {
    console.warn('The decorative 3D portal could not initialize.', error);
  }

  window.addEventListener('resize', () => {
    shardPortal?.resize();
    dreamWorld?.resize();
  });

  // Unified RAF loop
  let lastTime = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    tickCharge(dt);
    tickCursor();
    if (!inDream) {
      shardPortal?.update();
    } else {
      dreamWorld?.update();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

boot();
