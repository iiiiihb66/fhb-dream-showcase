import './styles/main.css';
import './styles/opal.css';
import { mountSilk, revealGallery, galleryPointer, prefersStill } from './galleryMotion.js';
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
    return saved === 'en' ? 'en' : 'zh';
  } catch {
    return 'zh';
  }
}

let lang = loadLang();
let activeSpyCategory = 'ui';
let activeSpyCardId = '';
let chosenCardId = '';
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
  code: SELECTED_WORKS.filter(
    (work) => work.category === 'code' && work.id !== 'huanhui-ai' && work.id !== 'used-car-a2a'
  ),
  games: SELECTED_WORKS.filter((work) => work.category === 'games'),
  films: EXTRA_ARCHIVE.films,
};

function getNormalizedItems(cat) {
  return (catalogItems[cat] || []).map((item, i) => {
    const workIndex = SELECTED_WORKS.indexOf(item);
    const title = item.titleKey
      ? t(item.titleKey)
      : lang === 'zh' && item.titleZh
      ? item.titleZh
      : item.title;
    const primaryUrl = item.liveUrl || item.url;
    const external = !primaryUrl.startsWith('#');
    const primaryLabel = item.primaryLabelKey
      ? t(item.primaryLabelKey)
      : item.liveLabelKey
      ? t(item.liveLabelKey)
      : workIndex !== -1
      ? t('liveSite')
      : t('openLink');
    const meta = workIndex !== -1
      ? item.stack
      : item.metaKey
      ? t(item.metaKey)
      : (lang === 'zh' && item.metaZh ? item.metaZh : item.meta) || '';
    const summary = workIndex !== -1
      ? lang === 'zh'
        ? item.summaryZh
        : item.summaryEn
      : item.summaryKey
      ? t(item.summaryKey)
      : (lang === 'zh' ? item.summaryZh : item.summaryEn) || '';
    return {
      raw: item,
      workIndex,
      id: item.id || `${cat}-${i + 1}`,
      num: pad2(i + 1),
      title,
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
      cover: item.cover,
      alternate: item.gallery?.[1],
      primaryUrl,
      primaryLabel,
      external,
      relatedLinks: item.relatedLinks || [],
      caseLinks: item.caseLinks || [],
      isColdChain: item.id === 'cold-chain',
      wideCase: Boolean(item.wideCase),
    };
  });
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

function renderCardHtml(
  item,
  extraClasses = '',
  { showSummary = false, badgeText = '', eager = false } = {}
) {
  const linkAttrs = item.external ? ' target="_blank" rel="noopener"' : '';
  const bodyCopy = showSummary && item.summary ? item.summary : item.meta;
  const metaNote =
    showSummary && item.summary && item.meta && item.wideCase
      ? `<p class="card-meta-note">${item.meta}</p>`
      : '';
  const [title, caption] = badgeText ? item.title.split(' · ', 2) : [item.title];
  const heading = caption ? `${title}<small>${caption}</small>` : title;
  const posters = item.id === 'huanhui-ai' ? `
    <div class="print-stack" aria-hidden="true" style="--print:url('${item.cover}')">
      <span></span><span></span><span></span>
    </div>` : '';
  const alternate = item.alternate
    ? `<img class="alternate-cover" src="${item.alternate}" loading="lazy" alt="" />` : '';
  const action = item.external ? '↗' : '↓';
  return `
    <article class="catalog-card ${extraClasses}" id="${item.id}" data-card-id="${item.id}">
      <a class="card-cover-link" href="${item.primaryUrl}"${linkAttrs} data-cursor="${action}">
        <div class="artwork">
          <div class="extra-thumb"><img src="${item.cover}" alt="${item.title}" loading="${eager ? 'eager' : 'lazy'}" />${alternate}</div>
          ${posters}
        </div>
      </a>
      <div class="card-body">
        <div class="card-kicker-row">
          <span class="aw-label aw-dim">${badgeText ? `<b>${badgeText}</b>` : item.num} <i></i> ${item.kicker}</span>
        </div>
        <h3><a href="${item.primaryUrl}"${linkAttrs}>${heading}${badgeText ? '' : ` <span aria-hidden="true">${action}</span>`}</a></h3>
        ${bodyCopy ? `<p class="card-desc">${bodyCopy}</p>` : ''}
        ${metaNote}
        <div class="catalog-actions">${renderItemLinks(item, true)}</div>
      </div>
    </article>
  `;
}

function applyContinuousSpyDOM() {
  $$('#work-showcase .curator-nav-group').forEach((group) => {
    const active = group.dataset.navGroup === activeSpyCategory;
    group.classList.toggle('is-active', active);
    const chBtn = $('.curator-chapter-btn', group);
    if (chBtn) chBtn.setAttribute('aria-current', active ? 'true' : 'false');
  });
  $$('#work-showcase [data-jump-card]').forEach((btn) => {
    const active = btn.dataset.jumpCard === activeSpyCardId;
    btn.classList.toggle('is-active', active);
    if (active) btn.setAttribute('aria-current', 'location');
    else btn.removeAttribute('aria-current');
  });
}

function updateContinuousScrollSpy() {
  const chapters = $$('#work-showcase .curator-chapter');
  if (chapters.length === 0) return;
  const vh = window.innerHeight || 900;
  const readingLine = Math.max(vh * 0.36, 170);

  let currentCat = chapters[0].dataset.chapter;
  for (const ch of chapters) {
    if (ch.getBoundingClientRect().top <= readingLine) {
      currentCat = ch.dataset.chapter;
    }
  }
  const prevCat = activeSpyCategory;
  activeSpyCategory = currentCat;

  const activeChapter = $(`#work-showcase #chapter-${currentCat}`);
  const cards = activeChapter ? $$('[data-card-id]', activeChapter) : [];
  if (cards.length > 0) {
    // More than one work can share a row. Keep a clicked entry selected
    // within that row, or use its first item while scrolling naturally.
    let currentCard = cards[0].dataset.cardId;
    let row = -Infinity;
    for (const card of cards) {
      const top = card.getBoundingClientRect().top;
      if (top > Math.max(vh * 0.44, 170)) continue;
      if (top > row + 1 || chosenCardId === card.dataset.cardId) {
        currentCard = card.dataset.cardId;
        row = top;
      }
    }
    if (prevCat === currentCat && currentCard === activeSpyCardId) return;
    activeSpyCardId = currentCard;
  }
  applyContinuousSpyDOM();
}

function renderContinuousCurator() {
  const chaptersData = CATEGORY_DEFS.map((def, idx) => ({
    ...def,
    chapterNum: pad2(idx + 1),
    items: getNormalizedItems(def.id),
  }));

  const railNavHtml = chaptersData
    .map(({ id, copyKey, chapterNum, items }) => {
      const isAct = id === activeSpyCategory;
      const subItemsHtml = items
        .map(
          (item) => `
            <li>
              <button type="button" class="curator-jump${item.id === activeSpyCardId ? ' is-active' : ''}" data-jump-card="${item.id}">
                <span class="cj-num">${item.num}</span>
                <span class="cj-title">${item.title}</span>
              </button>
            </li>
          `
        )
        .join('');
      return `
        <div class="curator-nav-group${isAct ? ' is-active' : ''}" data-nav-group="${id}">
          <button type="button" class="curator-filter-btn curator-chapter-btn" data-jump-chapter="${id}" aria-current="${isAct ? 'true' : 'false'}">
            <em class="cf-num">${chapterNum}</em>
            <span class="cf-name">${t(copyKey)}</span>
            <span class="cf-short" aria-hidden="true">${(lang === 'zh' ? ['产品与 UX', '设计与代码', '游戏', 'AI 影像'] : ['AI & UX', 'Code', 'Games', 'AI Film'])[Number(chapterNum)-1]}</span>
            <span class="catalog-filter-count">${pad2(items.length)}</span>
          </button>
          <div class="chapter-index"><ol class="curator-sublist">${subItemsHtml}</ol></div>
        </div>
      `;
    })
    .join('');

  const chaptersHtml = chaptersData
    .map(({ id, copyKey, chapterNum, items }) => {
      const [featured, ...rest] = items;
      const isFilms = id === 'films';

      const featuredHtml = featured
        ? renderCardHtml(featured, 'curator-feature', {
            showSummary: true,
            badgeText: t('featuredTag'),
            eager: true,
          })
        : '';

      const gridClass = isFilms ? 'curator-grid curator-film-grid' : 'curator-grid';
      const gridHtml = rest
        .map(item => {
          const wide = item.isColdChain || item.relatedLinks.length > 0 || item.wideCase;
          return renderCardHtml(item, `curator-card${wide ? ' is-wide-case' : ''}`, {
            showSummary: wide,
          });
        })
        .join('');

      return `
        <section class="curator-chapter" id="chapter-${id}" data-chapter="${id}">
          <header class="curator-chapter-head">
            <span class="aw-label">/ ${chapterNum}</span>
            <h3>${t(copyKey)}</h3>
            <span class="curator-chapter-count aw-label">${pad2(items.length)} ${lang === 'zh' ? '件作品' : 'works'}</span>
          </header>
          ${featuredHtml}
          ${rest.length > 0 ? `<div class="${gridClass}">${gridHtml}</div>` : ''}
          ${id === 'games' ? '<div id="dream-slot"></div>' : ''}
        </section>
      `;
    })
    .join('');

  return `
    <div class="curator-shell">
      <aside class="curator-rail" aria-label="${t('categoriesLabel')}">
        <div class="curator-rail-block">
          <span class="aw-label aw-dim curator-rail-label">${t('categoriesLabel')}</span>
          <div class="curator-rail-nav">${railNavHtml}</div>
        </div>
        <a class="aw-u aw-label curator-awards-jump" href="#awards">${t('seeAwards')}</a>
      </aside>
      <div class="curator-main curator-flow-main">${chaptersHtml}</div>
    </div>
  `;
}

function renderCatalog() {
  const workSec = $('#work');
  // Preserve the live #dream node before replacing #work-showcase markup.
  const dreamEl = $('#dream');
  if (dreamEl && dreamEl.parentElement !== workSec) {
    workSec.appendChild(dreamEl);
  }

  $('#work-showcase').innerHTML = renderContinuousCurator();
  applyContinuousSpyDOM();
  $('#work-total').textContent = '(' + $$('#work-showcase [data-card-id]').length + ')';
  revealGallery();
  const slot = $('#dream-slot');
  if (dreamEl && slot) {
    slot.appendChild(dreamEl);
    dreamEl.hidden = false;
  }

  updateContinuousScrollSpy();
  scrollUpdateFn?.();
}

function followCatalogHash() {
  const hash = location.hash;
  const next = catalogRoutes[hash];
  if (!next) return;
  const target =
    hash === '#dream' || hash === '#cold-chain'
      ? $(hash)
      : $(`#chapter-${next}`) || $('#work');
  (target || $('#work')).scrollIntoView();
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
  // Keep the same chapter or project underneath the sticky header when copy reflows.
  const readingY = window.innerHeight * .3;
  const landmark = $$('main > section[id], [data-chapter], [data-card-id], #dream')
    .filter(el => el.getBoundingClientRect().top <= readingY).at(-1);
  const previousTop = landmark?.getBoundingClientRect().top;
  lang = lang === 'en' ? 'zh' : 'en';
  try { localStorage.setItem(LANG_KEY, lang); } catch {}
  sound.playClick();
  applyLanguage();
  if (!inDream && landmark) {
    const replacement = document.getElementById(landmark.id);
    window.scrollBy({ top: replacement.getBoundingClientRect().top - previousTop, behavior: 'instant' });
    scrollUpdateFn?.();
  }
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
function getModalGroupForWork(work) {
  if (inDream) return DREAM_MEMORIES;
  for (const def of CATEGORY_DEFS) {
    const grp = (catalogItems[def.id] || []).filter((item) => SELECTED_WORKS.includes(item));
    if (grp.includes(work)) return grp;
  }
  return SELECTED_WORKS.filter((w) => w.category === work.category);
}

function openMemoryModal(idx) {
  const work = SELECTED_WORKS[idx];
  if (!work) return;
  currentModalIdx = idx;
  const group = getModalGroupForWork(work);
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
    document.body.classList.toggle('is-night', top < vh * 0.35);
    shardPortal?.setScrollChoreography({ heroFrac, worksFrac: 0, dreamFrac: 0, awardsFrac: nightMix, nightMix });
    const section = ['contact', 'about', 'awards', 'work'].find(id =>
      document.getElementById(id).getBoundingClientRect().top <= vh * 0.32);
    if (section !== currentNav) {
      currentNav = section;
      $$('.nav-links a, #nav-contact').forEach(a => {
        if (a.hash === '#' + section) a.setAttribute('aria-current', 'location');
        else a.removeAttribute('aria-current');
      });
    }
    updateContinuousScrollSpy();
  }

  let currentNav;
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
    if (e.pointerType !== 'mouse') return;
    const nx = (e.clientX / window.innerWidth) * 2 - 1;
    const ny = -(e.clientY / window.innerHeight) * 2 + 1;
    dreamWorld.setPointerNDC(nx, ny);
    reticle.classList.add('is-shown');
    reticle.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
  });
  dCanvas.addEventListener('pointerdown', (e) => {
    if (!inDream) return;
    if (e.pointerType !== 'mouse') return;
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
    cursor.classList.toggle('is-visible', !inDream && !prefersStill.matches && e.pointerType === 'mouse');

    if (e.pointerType !== 'mouse') return;
    const nx = (e.clientX / window.innerWidth) * 2 - 1;
    const ny = -(e.clientY / window.innerHeight) * 2 + 1;
    shardPortal?.setPointer(nx, ny);

    const target = e.target.closest?.('[data-cursor]');
    const cover = target?.classList.contains('card-cover-link');
    const label = cover ? target.dataset.cursor : '';
    cursor.classList.toggle('on-cover', !!cover);


    if (label) {
      pill.textContent = label;
      cursor.classList.add('has-label');
    } else {
      cursor.classList.remove('has-label');
    }
  });

  document.addEventListener('pointerleave', () => cursor.classList.remove('is-visible'));

  const updateTouchShard = (e) => {
    if (inDream || !e.touches?.[0]) return;
    const touch = e.touches[0];
    const nx = (touch.clientX / window.innerWidth) * 2 - 1;
    const ny = -(touch.clientY / window.innerHeight) * 2 + 1;
    shardPortal?.setPointer(nx, ny);
  };
  const heroEl = $('#top');
  heroEl?.addEventListener('touchstart', updateTouchShard, { passive: true });
  heroEl?.addEventListener('touchmove', updateTouchShard, { passive: true });
  heroEl?.addEventListener('touchend', () => shardPortal?.setPointer(0, 0), { passive: true });
  // A stationary pointer can leave an image when the page scrolls underneath.
  document.addEventListener('pointerout', e => {
    if (e.target.closest?.('.card-cover-link') && !e.relatedTarget?.closest?.('.card-cover-link')) {
      cursor.classList.remove('on-cover', 'has-label');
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
    if (prefersStill.matches || (Math.abs(tx - cx) < .1 && Math.abs(ty - cy) < .1)) return;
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

  $('#work').addEventListener('click', (e) => {
    const chapterBtn = e.target.closest('[data-jump-chapter]');
    if (chapterBtn) {
      chosenCardId = '';
      const target = document.getElementById(`chapter-${chapterBtn.dataset.jumpChapter}`);
      if (target) target.scrollIntoView({ behavior: prefersStill.matches ? 'instant' : 'smooth', block: 'start' });
      sound.playClick();
      return;
    }

    const jumpBtn = e.target.closest('[data-jump-card]');
    if (jumpBtn) {
      chosenCardId = jumpBtn.dataset.jumpCard;
      const target = document.getElementById(chosenCardId);
      updateContinuousScrollSpy();
      if (target) {
        target.scrollIntoView({ behavior: prefersStill.matches ? 'instant' : 'smooth', block: 'start' });
        if (!prefersStill.matches) {
          $('.card-cover-link', target).animate([
            { scale: '1' }, { scale: '.965', offset: .4 }, { scale: '1' }
          ], { duration: 740, easing: 'ease-out' });
        }
      }
      return;
    }

    const trigger = e.target.closest('[data-open-work]');
    if (trigger) {
      openMemoryModal(Number(trigger.dataset.openWork));
    }
  });

  window.addEventListener('hashchange', followCatalogHash);

  function stepProject(step) {
    const current = SELECTED_WORKS[currentModalIdx];
    const group = getModalGroupForWork(current);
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
  const paintSilk = mountSilk($('.silk'));
  galleryPointer($('#work-showcase'));
  initPreloader();

  // People opening #work should never wait on a WebGL context.
  const heroArt = $('.hero-art');
  const nearHero = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    nearHero.disconnect();
    try {
      shardPortal = new ShardPortal($('#shard-canvas'));
      shardPortal.setEntered(true);
      scrollUpdateFn?.();
    } catch (error) {
      heroArt.classList.add('use-mark');
      console.warn('The decorative 3D portal could not initialize.', error);
    }
  });
  nearHero.observe(heroArt);

  window.addEventListener('resize', () => {
    shardPortal?.resize();
    dreamWorld?.resize();
  });

  // Unified RAF loop
  function frame() {
    tickCursor();
    if (!inDream) {
      shardPortal?.update();
      paintSilk();
    } else {
      dreamWorld?.update();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

boot();
