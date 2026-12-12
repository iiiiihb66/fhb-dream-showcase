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
const LAYOUT_KEY = 'fhb:dream:v2:layout';
const VALID_LAYOUTS = ['curator', 'stage', 'bento'];
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const pad2 = (n) => String(n).padStart(2, '0');

function loadLang() {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    return saved === 'en' ? 'en' : 'zh';
  } catch {
    return 'zh';
  }
}

function loadLayout() {
  try {
    const param = new URLSearchParams(window.location.search).get('layout');
    if (VALID_LAYOUTS.includes(param)) return param;
    const saved = localStorage.getItem(LAYOUT_KEY);
    if (VALID_LAYOUTS.includes(saved)) return saved;
  } catch {}
  return 'curator';
}

function saveLayout(mode) {
  try {
    localStorage.setItem(LAYOUT_KEY, mode);
  } catch {}
}

let lang = loadLang();
let layoutMode = loadLayout();
let stageActiveIdx = 0;
let curatorObserver = null;
let scrollUpdateFn = null;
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

  renderCatalog();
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

}

// The hash keeps each category shareable and preserves older archive links.
const catalogRoutes = {
  '#work-ui': 'ui', '#work-code': 'code', '#work-games': 'games', '#work-films': 'films',
  '#ai-films': 'films', '#cold-chain': 'ui', '#dream': 'games', '#dream-mode': 'games',
};
let category = catalogRoutes[location.hash] || 'ui';

const CATEGORY_DEFS = [
  { id: 'ui', copyKey: 'uiDesign' },
  { id: 'code', copyKey: 'builtWork' },
  { id: 'games', copyKey: 'gameWork' },
  { id: 'films', copyKey: 'filmWork' },
];

const catalogItems = {
  ui: [
    SELECTED_WORKS.find((work) => work.id === 'huanhui-ai'),
    SELECTED_WORKS.find((work) => work.id === 'used-car-a2a'),
    ...EXTRA_ARCHIVE.designs,
    ...SELECTED_WORKS.filter((work) => work.category === 'ui'),
  ],
  code: SELECTED_WORKS.filter((work) => work.category === 'code'),
  games: SELECTED_WORKS.filter((work) => work.category === 'games'),
  films: EXTRA_ARCHIVE.films,
};

function getNormalizedItems(cat = category) {
  return (catalogItems[cat] || []).map((item, i) => {
    const workIndex = SELECTED_WORKS.indexOf(item);
    const title = item.titleKey
      ? t(item.titleKey)
      : lang === 'zh' && item.titleZh
      ? item.titleZh
      : item.title;
    const altTitle = workIndex !== -1 ? (lang === 'zh' ? item.title : item.titleZh) || '' : '';
    const primaryUrl = item.liveUrl || item.url;
    const external = !primaryUrl.startsWith('#');
    const primaryLabel = item.primaryLabelKey
      ? t(item.primaryLabelKey)
      : item.liveLabelKey
      ? t(item.liveLabelKey)
      : workIndex !== -1
      ? t('liveSite')
      : t('openLink');
    const meta = workIndex !== -1 ? item.stack : item.metaKey ? t(item.metaKey) : item.meta || '';
    const summary = workIndex !== -1
      ? lang === 'zh'
        ? item.summaryZh
        : item.summaryEn
      : item.summaryKey
      ? t(item.summaryKey)
      : '';
    return {
      raw: item,
      workIndex,
      id: item.id || `${cat}-${i + 1}`,
      num: pad2(i + 1),
      title,
      altTitle,
      kicker:
        workIndex !== -1
          ? item.type
          : item.id === 'cold-chain'
          ? 'Figma / MasterGo'
          : cat === 'films'
          ? t('filmWork')
          : t('uiDesign'),
      meta,
      summary,
      highlights: workIndex !== -1 && Array.isArray(item.highlights) ? item.highlights : [],
      cover: item.cover,
      primaryUrl,
      primaryLabel,
      external,
      relatedLinks: item.relatedLinks || [],
      caseLinks: item.caseLinks || [],
      isColdChain: item.id === 'cold-chain',
    };
  });
}

function renderFilterButtons(extraClass = '') {
  return CATEGORY_DEFS.map(({ id, copyKey }) => `
    <button type="button" class="${extraClass}" data-filter="${id}" aria-pressed="${String(id === category)}">
      <span class="cf-name">${t(copyKey)}</span>
      <span class="catalog-filter-count">${catalogItems[id].length}</span>
    </button>
  `).join('');
}

function renderItemLinks(item, includePrimary = true) {
  if (item.isColdChain && item.caseLinks.length > 0) {
    return item.caseLinks
      .map(
        ({ url, labelKey }) =>
          `<a class="work-open-btn" href="${url}" target="_blank" rel="noopener">${t(labelKey)}</a>`
      )
      .join('');
  }
  const parts = [];
  if (includePrimary) {
    parts.push(
      `<a class="work-open-btn" href="${item.primaryUrl}"${
        item.external ? ' target="_blank" rel="noopener"' : ''
      }>${item.primaryLabel}</a>`
    );
  }
  if (item.workIndex !== -1) {
    parts.push(
      `<button class="work-open-btn" type="button" data-open-work="${item.workIndex}">${t('detailsLink')}</button>`
    );
  }
  item.relatedLinks.forEach(({ url, labelKey }) => {
    parts.push(
      `<a class="work-open-btn work-open-sub" href="${url}" target="_blank" rel="noopener">${t(labelKey)}</a>`
    );
  });
  return parts.join('');
}

function renderCardHtml(item, extraClasses = '', { showHighlights = false, showSummary = false, badgeText = '' } = {}) {
  const linkAttrs = item.external ? ' target="_blank" rel="noopener"' : '';
  const bodyCopy = showSummary && item.summary ? item.summary : item.meta;
  const highlightsHtml =
    showHighlights && item.highlights.length > 0
      ? `<ul class="card-highlights">${item.highlights.map((h) => `<li>${h}</li>`).join('')}</ul>`
      : '';
  const badgeHtml = badgeText ? `<span class="curator-badge">${badgeText}</span>` : '';
  return `
    <article class="catalog-card ${extraClasses}" id="${item.id}" data-card-id="${item.id}">
      <a class="card-cover-link" href="${item.primaryUrl}"${linkAttrs}>
        <div class="extra-thumb"><img src="${item.cover}" alt="${item.title}" loading="lazy" /></div>
      </a>
      <div class="card-body">
        <div class="card-kicker-row">
          <span class="aw-label aw-dim">${item.num} · ${item.kicker}</span>
          ${badgeHtml}
        </div>
        <h3><a href="${item.primaryUrl}"${linkAttrs}>${item.title} <span aria-hidden="true">${item.external ? '↗' : '↓'}</span></a></h3>
        ${bodyCopy ? `<p class="card-desc">${bodyCopy}</p>` : ''}
        ${highlightsHtml}
        <div class="catalog-actions">${renderItemLinks(item, true)}</div>
      </div>
    </article>
  `;
}

function setupCuratorObserver() {
  curatorObserver?.disconnect();
  curatorObserver = null;
  if (layoutMode !== 'curator') return;
  const cards = $$('#work-showcase [data-card-id]');
  if (cards.length === 0) return;

  const setActiveJump = (id) => {
    $$('#work-showcase [data-jump-card]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.jumpCard === id);
    });
  };
  setActiveJump(cards[0].dataset.cardId);

  curatorObserver = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((e) => e.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (visible[0]) {
        setActiveJump(visible[0].target.dataset.cardId);
      }
    },
    { rootMargin: '-22% 0px -56% 0px', threshold: 0.05 }
  );
  cards.forEach((card) => curatorObserver.observe(card));
}

function renderCuratorLayout(items) {
  const [featured, ...rest] = items;
  const indexRows = items
    .map(
      (item, i) => `
        <li>
          <button type="button" class="curator-jump${i === 0 ? ' is-active' : ''}" data-jump-card="${item.id}">
            <span class="cj-num">${item.num}</span>
            <span class="cj-title">${item.title}</span>
          </button>
        </li>
      `
    )
    .join('');

  const featuredHtml = featured
    ? renderCardHtml(featured, 'curator-feature', {
        showHighlights: true,
        showSummary: true,
        badgeText: t('featuredTag'),
      })
    : '';

  const gridHtml = rest
    .map((item) =>
      renderCardHtml(item, `curator-card${item.isColdChain ? ' is-wide-case' : ''}`, {
        showSummary: item.isColdChain,
        showHighlights: false,
      })
    )
    .join('');

  return `
    <div class="curator-shell">
      <aside class="curator-rail" aria-label="${t('categoriesLabel')}">
        <div class="curator-rail-block">
          <span class="aw-label aw-dim curator-rail-label">${t('categoriesLabel')}</span>
          <div class="curator-filters" role="group" aria-labelledby="catalog-title">
            ${renderFilterButtons('curator-filter-btn')}
          </div>
        </div>
        <div class="curator-rail-block curator-index-wrap">
          <span class="aw-label aw-dim curator-rail-label">${t('indexLabel')}</span>
          <ol class="curator-index">${indexRows}</ol>
        </div>
        <a class="aw-u aw-label curator-awards-jump" href="#awards">${t('seeAwards')}</a>
      </aside>
      <div class="curator-main">
        ${featuredHtml}
        ${rest.length > 0 ? `<div class="curator-grid">${gridHtml}</div>` : ''}
      </div>
    </div>
  `;
}

function renderStageViewportHtml(items) {
  const item = items[stageActiveIdx] || items[0];
  if (!item) return '';
  const linkAttrs = item.external ? ' target="_blank" rel="noopener"' : '';
  const hasSteps = items.length > 1;
  const highlightsHtml =
    item.highlights.length > 0
      ? `<ul class="card-highlights">${item.highlights.map((h) => `<li>${h}</li>`).join('')}</ul>`
      : '';

  return `
    <div class="stage-card" id="${item.id}">
      <a class="stage-media" href="${item.primaryUrl}"${linkAttrs}>
        <img src="${item.cover}" alt="${item.title}" />
      </a>
      <div class="stage-body">
        <div class="stage-meta-top">
          <span class="aw-label aw-dim">${item.num} / ${pad2(items.length)} · ${item.kicker}</span>
          ${
            hasSteps
              ? `<div class="stage-step-btns">
                  <button type="button" class="stage-step-btn" data-stage-step="-1">${t('prevItem')}</button>
                  <button type="button" class="stage-step-btn" data-stage-step="1">${t('nextItem')}</button>
                </div>`
              : ''
          }
        </div>
        <h3 class="stage-title"><a href="${item.primaryUrl}"${linkAttrs}>${item.title} <span aria-hidden="true">${item.external ? '↗' : '↓'}</span></a></h3>
        ${item.altTitle ? `<p class="stage-alt">${item.altTitle}</p>` : ''}
        ${item.summary ? `<p class="stage-summary">${item.summary}</p>` : ''}
        ${item.meta ? `<p class="stage-stack aw-label aw-dim">${item.meta}</p>` : ''}
        ${highlightsHtml}
        <div class="catalog-actions">${renderItemLinks(item, true)}</div>
      </div>
    </div>
  `;
}

function renderStageLayout(items) {
  if (stageActiveIdx >= items.length || stageActiveIdx < 0) stageActiveIdx = 0;
  const rosterHtml = items
    .map(
      (item, i) => `
        <button type="button" class="stage-row${i === stageActiveIdx ? ' is-active' : ''}" data-stage-idx="${i}" role="option" aria-selected="${String(i === stageActiveIdx)}">
          <span class="stage-row-thumb"><img src="${item.cover}" alt="" loading="lazy" /></span>
          <span class="stage-row-copy">
            <span class="stage-row-kicker aw-label">${item.num} · ${item.kicker}</span>
            <strong class="stage-row-title">${item.title}</strong>
          </span>
          <span class="stage-row-arrow" aria-hidden="true">→</span>
        </button>
      `
    )
    .join('');

  return `
    <div class="stage-filters" role="group" aria-labelledby="catalog-title">
      ${renderFilterButtons('stage-filter-btn')}
    </div>
    <div class="stage-shell">
      <div id="stage-viewport" class="stage-viewport">${renderStageViewportHtml(items)}</div>
      <div class="stage-roster" role="listbox" aria-label="${t('indexLabel')}">${rosterHtml}</div>
    </div>
  `;
}

function assignBentoSpans(items) {
  const restCount = Math.max(0, items.length - 1);
  const restSpansMap = {
    1: [12],
    2: [7, 5],
    3: [7, 5, 12],
    4: [7, 5, 5, 7],
    5: [7, 5, 5, 7, 12],
    6: [7, 5, 5, 7, 6, 6],
  };
  const restSpans = restSpansMap[restCount] || items.slice(1).map(() => 6);
  return items.map((_, i) => (i === 0 ? 12 : restSpans[i - 1] || 6));
}

function renderBentoLayout(items) {
  const spans = assignBentoSpans(items);
  const cardsHtml = items
    .map((item, i) => {
      const span = spans[i];
      const isHero = i === 0;
      const isWide = span === 12;
      return renderCardHtml(
        item,
        `bento-card bento-span-${span}${isHero ? ' bento-hero-card' : ''}${isWide && !isHero ? ' is-wide-case' : ''}`,
        {
          showSummary: isHero || item.isColdChain || isWide,
          showHighlights: isHero,
          badgeText: isHero ? t('featuredTag') : '',
        }
      );
    })
    .join('');

  return `
    <div class="bento-filters" role="group" aria-labelledby="catalog-title">
      ${renderFilterButtons('bento-filter-btn')}
    </div>
    <div class="bento-grid">${cardsHtml}</div>
  `;
}

function updateDockVisibility() {
  const dock = $('#catalog-dock');
  if (!dock) return;
  if (layoutMode !== 'bento' || inDream || $('#memory-modal')?.classList.contains('is-open')) {
    dock.hidden = true;
    dock.classList.remove('is-visible');
    return;
  }
  dock.hidden = false;
  const workEl = $('#work');
  const filtersEl = $('.bento-filters', workEl);
  if (!workEl || !filtersEl) {
    dock.classList.remove('is-visible');
    return;
  }
  const vh = window.innerHeight || 900;
  const workRect = workEl.getBoundingClientRect();
  const filtersRect = filtersEl.getBoundingClientRect();
  const shouldShow = filtersRect.bottom < 88 && workRect.bottom > vh * 0.36;
  dock.classList.toggle('is-visible', shouldShow);
}

function renderCatalog() {
  const workSec = $('#work');
  workSec.dataset.layoutMode = layoutMode;

  $$('[data-layout]').forEach((btn) => {
    const active = btn.dataset.layout === layoutMode;
    btn.setAttribute('aria-pressed', String(active));
    btn.setAttribute('aria-selected', String(active));
  });

  const hintKey =
    layoutMode === 'stage'
      ? 'layoutHintStage'
      : layoutMode === 'bento'
      ? 'layoutHintBento'
      : 'layoutHintCurator';
  const hintEl = $('#layout-hint');
  if (hintEl) hintEl.textContent = t(hintKey);

  const items = getNormalizedItems(category);
  const showcase = $('#work-showcase');
  curatorObserver?.disconnect();
  curatorObserver = null;

  if (layoutMode === 'stage') {
    showcase.innerHTML = renderStageLayout(items);
  } else if (layoutMode === 'bento') {
    showcase.innerHTML = renderBentoLayout(items);
  } else {
    showcase.innerHTML = renderCuratorLayout(items);
    setupCuratorObserver();
  }

  const dock = $('#catalog-dock');
  if (dock) {
    dock.innerHTML = `<div class="catalog-dock-inner">${renderFilterButtons('dock-filter-btn')}</div>`;
  }

  $('#dream').hidden = category !== 'games';
  scrollUpdateFn?.();
  updateDockVisibility();
}

function followCatalogHash() {
  const hash = location.hash;
  const next = catalogRoutes[hash];
  if (!next) return;
  if (next !== category) {
    category = next;
    stageActiveIdx = 0;
  }
  if (hash === '#cold-chain' && layoutMode === 'stage') {
    const idx = catalogItems.ui.findIndex((item) => item.id === 'cold-chain');
    if (idx !== -1) stageActiveIdx = idx;
  }
  renderCatalog();
  const anchor = hash === '#dream' || hash === '#cold-chain' ? $(hash) : $('#work');
  (anchor || $('#work')).scrollIntoView();
}

function updateFlightGuide() {
  const complete = reclaimedState.every(Boolean);
  $('.dg-title').textContent = complete ? t('flightComplete') : t('dgTitlePre') + t('dgTitleEm');
  $('.dg-steps').hidden = complete;
  $('#dream-start-btn').textContent = complete ? t('flyAgain') : t('dgStart');
  const steps = $$('.dg-step');
  steps[0].querySelector('strong').textContent = t('dgS1Title');
  steps[0].querySelector('p').textContent = t('dgS1Desc');
  steps[1].querySelector('strong').textContent = t('flightGoal');
  steps[1].querySelector('p').textContent = t('flightGoalInfo');
}

function renderDreamStatusUI() {
  const count = reclaimedState.filter(Boolean).length;
  const total = DREAM_MEMORIES.length;
  const dhCount = $('#dh-reclaimed-count');
  if (dhCount) dhCount.textContent = lang === 'zh' ? `已收集 ${count} / ${total}` : `MEMORIES ${count} / ${total}`;

  // Dream HUD shard slots
  const hudShards = $('#dream-hud-shards');
  if (hudShards) {
    hudShards.innerHTML = DREAM_MEMORIES.map((m, i) => {
      const done = reclaimedState[i];
      return `
        <button class="dhs-slot ${done ? 'is-reclaimed' : ''}" type="button" data-hud-mem="${i}" title="${lang === 'zh' ? m.titleZh : m.title}">
          <span class="dhs-gem"></span>
          <span>${done ? '✓ ' : ''}${lang === 'zh' ? m.titleZh.split(' · ')[0] : m.title}</span>
        </button>
      `;
    }).join('');
  }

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
  const awHead = $$('#awards .sec-head span');
  if (awHead[0]) awHead[0].textContent = t('awardsHead');
  if (awHead[1]) awHead[1].textContent = t('awardsMid');
  if (awHead[2]) awHead[2].textContent = t('awardsRight');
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
    dhStatLbls[1].firstChild.textContent = t('dreamOverdrive') + ' ';
  }
  const dHint = $('#dream-hint-line');
  if (dHint) dHint.textContent = t('dreamHintDefault');
  const dgKick = $('.dg-kicker');
  if (dgKick) dgKick.textContent = t('dgKicker');
  updateFlightGuide();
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
  preloader.classList.add('is-done');
  document.body.classList.remove('is-locked');
  document.body.classList.add('is-entered');
  shardPortal?.setEntered(true);
}

// ==================== MEMORY MODAL ====================
function openMemoryModal(idx) {
  const work = SELECTED_WORKS[idx];
  if (!work) return;
  currentModalIdx = idx;
  const group = inDream
    ? DREAM_MEMORIES
    : (catalogItems[category] || []).filter((item) => SELECTED_WORKS.includes(item));
  const canStep = group.length > 1;
  $('#mm-prev').hidden = $('#mm-next').hidden = !canStep;
  sound.playClick();

  $('#mm-index').textContent = `${work.number} — ${work.type.toUpperCase()}`;
  $('#mm-title').textContent = lang === 'zh' ? work.titleZh : work.title;
  $('#mm-title-zh').textContent = lang === 'zh' ? work.title : work.titleZh;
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
  updateDockVisibility();
  if (inDream && dreamWorld) dreamWorld.setPlaying(false);
}

function closeMemoryModal() {
  const modal = $('#memory-modal');
  if (!modal.classList.contains('is-open')) return;
  modal.classList.remove('is-open');
  modal.setAttribute('aria-hidden', 'true');
  updateDockVisibility();
  if (inDream && dreamWorld && $('#dream-guide').classList.contains('is-hidden')) {
    dreamWorld.setPlaying(true);
  }
}

// ==================== SCROLL CHOREOGRAPHY ====================
function initScrollEngine() {
  const awardsSec = $('#awards');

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

  function onScroll() {
    if (inDream) return;
    const vh = window.innerHeight || 900;
    const sy = window.scrollY;


    // Hero -> About progress & past-hero layering switch
    const heroFrac = Math.max(0, Math.min(1, sy / (vh * 1.4)));
    document.body.classList.toggle('past-hero', sy > vh * 0.48);

    const top = awardsSec.getBoundingClientRect().top;
    const nightMix = Math.max(0, Math.min(1, (vh * 0.72 - top) / (vh * 0.6)));
    document.body.classList.toggle('is-night', top < vh * 0.58);
    shardPortal?.setScrollChoreography({ heroFrac, worksFrac: 0, dreamFrac: 0, awardsFrac: nightMix, nightMix });
    updateDockVisibility();
  }

  scrollUpdateFn = onScroll;
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  onScroll();

}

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
        dreamWorld.setPlaying(false);
        updateFlightGuide();
        $('#dream-guide').classList.remove('is-hidden');
        $('#dream-wake-from-guide').focus();
        showDreamToast(lang === 'zh' ? '三张封面已收齐，点击上方项目查看详情' : 'All three covers collected. Select a project above to view it.', 5500);
      } else {
        showDreamToast(lang === 'zh' ? `已收集 ${count}/3 · ${mem.titleZh}` : `Collected ${count}/3 · ${mem.title}`, 4000);
      }
    },
  });

  // Start floating button in guide
  const startPlay = () => {
    if (reclaimedState.every(Boolean)) {
      reclaimedState = DREAM_MEMORIES.map(() => false);
      dreamWorld.setReclaimedState(reclaimedState);
      saveReclaimed(reclaimedState);
      renderDreamStatusUI();
      updateFlightGuide();
    }
    $('#dream-guide').classList.add('is-hidden');
    dreamWorld.setPlaying(true);
    sound.playClick();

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
    const label = target?.dataset.cursor || '';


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

  const handleFilterClick = (filter) => {
    if (!filter || !catalogItems[filter]) return;
    const workEl = $('#work');
    const workTop = workEl.getBoundingClientRect().top;
    category = filter;
    stageActiveIdx = 0;
    const url = new URL(window.location.href);
    url.hash = '#work-' + category;
    history.replaceState(null, '', url.pathname + url.search + url.hash);
    renderCatalog();
    sound.playClick();
    if (workTop < 0 || workTop > window.innerHeight * 0.5) {
      workEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const selectStageIdx = (nextIdx) => {
    const items = getNormalizedItems(category);
    if (items.length === 0) return;
    const normalized = ((nextIdx % items.length) + items.length) % items.length;
    if (normalized === stageActiveIdx) return;
    stageActiveIdx = normalized;
    const viewport = $('#stage-viewport');
    if (viewport) viewport.innerHTML = renderStageViewportHtml(items);
    $$('#work-showcase .stage-row').forEach((row) => {
      const active = Number(row.dataset.stageIdx) === stageActiveIdx;
      row.classList.toggle('is-active', active);
      row.setAttribute('aria-selected', String(active));
    });
  };

  $('#work').addEventListener('click', (e) => {
    const layoutBtn = e.target.closest('[data-layout]');
    if (layoutBtn) {
      const next = layoutBtn.dataset.layout;
      if (VALID_LAYOUTS.includes(next) && next !== layoutMode) {
        layoutMode = next;
        stageActiveIdx = 0;
        saveLayout(layoutMode);
        const url = new URL(window.location.href);
        url.searchParams.set('layout', layoutMode);
        history.replaceState(null, '', url.pathname + url.search + url.hash);
        sound.playClick();
        renderCatalog();
      }
      return;
    }

    const filterBtn = e.target.closest('[data-filter]');
    if (filterBtn) {
      handleFilterClick(filterBtn.dataset.filter);
      return;
    }

    const jumpBtn = e.target.closest('[data-jump-card]');
    if (jumpBtn) {
      const target = document.getElementById(jumpBtn.dataset.jumpCard);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    const stageRow = e.target.closest('[data-stage-idx]');
    if (stageRow) {
      selectStageIdx(Number(stageRow.dataset.stageIdx));
      sound.playClick();
      return;
    }

    const stageStep = e.target.closest('[data-stage-step]');
    if (stageStep) {
      selectStageIdx(stageActiveIdx + Number(stageStep.dataset.stageStep));
      sound.playClick();
      return;
    }

    const trigger = e.target.closest('[data-open-work]');
    if (trigger) {
      openMemoryModal(Number(trigger.dataset.openWork));
    }
  });

  // Hover preview on Stage roster for desktop fine pointers
  $('#work').addEventListener('pointerover', (e) => {
    if (layoutMode !== 'stage' || !window.matchMedia('(hover: hover)').matches) return;
    const stageRow = e.target.closest('[data-stage-idx]');
    if (stageRow) selectStageIdx(Number(stageRow.dataset.stageIdx));
  });

  $('#catalog-dock')?.addEventListener('click', (e) => {
    const filterBtn = e.target.closest('[data-filter]');
    if (filterBtn) handleFilterClick(filterBtn.dataset.filter);
  });

  window.addEventListener('hashchange', followCatalogHash);

  function stepProject(step) {
    const current = SELECTED_WORKS[currentModalIdx];
    const activeGroup = (catalogItems[category] || []).filter((item) => SELECTED_WORKS.includes(item));
    const group = inDream
      ? DREAM_MEMORIES
      : activeGroup.includes(current)
      ? activeGroup
      : SELECTED_WORKS.filter((w) => w.category === current.category);
    const next = group[(group.indexOf(current) + step + group.length) % group.length];
    openMemoryModal(SELECTED_WORKS.indexOf(next));
  }

  // Modal controls
  $$('[data-close-modal]').forEach((el) => el.addEventListener('click', closeMemoryModal));
  $('#mm-prev').addEventListener('click', () => {
    stepProject(-1);
  });
  $('#mm-next').addEventListener('click', () => {
    stepProject(1);
  });
  window.addEventListener('keydown', (e) => {
    if (!inDream && e.key === 'Escape') closeMemoryModal();
  });

}

// ==================== BOOT ====================
function boot() {
  applyLanguage();
  startClock();
  bindUIEvents();

  initScrollEngine();
  followCatalogHash();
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
  function frame() {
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
