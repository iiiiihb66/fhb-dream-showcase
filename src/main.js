import './styles/main.css';
import './styles/tide.css';
import { Ocean } from './webgl/tide.js';
import { TideScore } from './audio/tideScore.js';
const prefersStill = matchMedia('(prefers-reduced-motion: reduce)');
const score = new TideScore();
let ocean;
let night = false;
let immersive = false;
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
let opener;
let inDream = false;
let toastTimer = null;

const sound = new DreamSoundEngine();
let dreamWorld = null;
let resumeScore = false;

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

let section = 'all';
let listView = false;
const shortNames = {
  zh: ['全部','AI 产品与 UX','设计与代码','游戏','AI 影像'],
  en: ['All','AI & UX','Code','Games','AI Film'],
};
// The first spreads pair tools with the imagery or worlds I make with them.
const sequence = [
  'huanhui-ai', 'celadon-cloud-tower',
  'films-1','used-car-a2a','satellite-gis',
  'cold-chain','tomorrow-children',
  'beef-platform','game-arcade',
  'ui-3','ui-4','aurora-api-hub',
  'films-3','fhbweb','films-4','films-5','films-6','films-7','films-8'
];
const reveal = new IntersectionObserver(records => {
  for (const entry of records) {
    if(!entry.isIntersecting) continue;
    entry.target.classList.add('open');
    reveal.unobserve(entry.target);
  }
}, { rootMargin: '0px 0px 25px' });

function renderPlate(item, i, span) {
  const action = item.external ? ' target="_blank" rel="noopener"' : '';
  const title = item.title.split(' · ');
  const [name, ...detail] = title;
  const raised = item.id === 'huanhui-ai'
    ? `<div class="prints" style="--ui:url('${item.cover}')" aria-hidden="true"><i></i><i></i><i></i></div>` : '';
  const second = item.alternate ? `<img class="second" alt="" src="${item.alternate}" loading="lazy">` : '';
  const text = item.isColdChain || item.wideCase ? item.summary : '';
  const meta = item.cat==='films' || (!detail.length && item.workIndex===-1) ? item.meta : detail.join(' · ') || item.kicker;
  return `
    <article class="plate span-${span}" data-kind="${item.cat}" data-card-id="${item.id}" id="${item.id}" style="--delay:${(i%2)*.065}s">
      <a class="cover" href="${item.primaryUrl}"${action}>
        <div class="mount">
          <img class="original" src="${item.cover}" alt="${item.title}" loading="${i < 2 ? 'eager':'lazy'}">
          ${second}${raised}
        </div>
        <span class="lens" aria-hidden="true">${item.cat==='films' ? '▶':'↗'}</span>
      </a>
      <div class="legend">
        <span class="folio">${pad2(i+1)}</span>
        <div class="caption">
          <h3><a href="${item.primaryUrl}"${action}>${name}</a></h3>
          <p class="descriptor">${meta}</p>
        </div>
        <span class="kind">${shortNames[lang][item.kind]}</span>
      </div>
      ${text ? `<p class="case-note">${text}</p>` : ''}
      <div class="routes">${renderItemLinks(item)}</div>
    </article>`;
}

function renderCatalog(){
  const grid = $('#work-showcase');
  for(const el of grid.children)reveal.unobserve(el);
  const all = CATEGORY_DEFS.flatMap(({id}, index) =>
    getNormalizedItems(id).map(item=>({...item,cat:id,kind:index+1})));
  const rank = item => sequence.includes(item.id) ? sequence.indexOf(item.id) : 99;
  const visible = section==='all'
    ? all.sort((a,b)=>rank(a)-rank(b))
    : all.filter(item=>item.cat===section);
  const spans = { all:[7,5,4,4,4,6,6,5,7,4,4,4,6,6,6,6,4,4,4], films:[7,5], ui:[7,5,6,6,7,5], code:[6,6,12], games:[6,6] };
  const ids=['all',...CATEGORY_DEFS.map(c=>c.id)];
  $('#work-total').textContent='('+pad2(visible.length)+')';
  $('#categories').setAttribute('aria-label',t('categoriesLabel'));
  $('#categories').innerHTML=ids.map((id,i)=>`
    <button type="button" data-section="${id}" aria-pressed="${section===id}">
      ${shortNames[lang][i]}<sup>${pad2(i===0?all.length:catalogItems[id].length)}</sup>
    </button>`).join('');
  grid.innerHTML = visible.map((item,i) => renderPlate(item,i,spans[section][i] || 4)).join('');
  $('#dream').hidden = !['all','games'].includes(section);
  for(const el of grid.children) reveal.observe(el);
  scrollUpdateFn?.();
}

function switchSection(id, jump) {
  const focus = document.activeElement.matches('[data-section]');
  if (id!==section) {
    section=id;
    renderCatalog();
    if(focus) $('[data-section="'+section+'"]').focus({preventScroll:true});
  }
  if(jump) $('#work').scrollIntoView({behavior:'instant'});
}

function followCatalogHash(){
  const hash = location.hash;
  const next = hash==='#work' ? 'all' : catalogRoutes[hash];
  if(!next)return;
  switchSection(next, false);
  const target = hash==='#dream'||hash==='#cold-chain' ? $(hash) : $('#work');
  target?.scrollIntoView({behavior:'instant'});
}

function setupGallery() {
  $('#categories').addEventListener('click', e=>{
    const btn=e.target.closest('[data-section]');
    if (!btn) return;
    const id=btn.dataset.section;
    score.chime(['all','ui','code','games','films'].indexOf(id));
    history.replaceState(null,'',id==='all'?'#work':'#work-'+id);
    switchSection(id,true);
  });
  function changeView(compact){
    if(listView===compact)return;
    listView=compact;
    $('#gallery-view').setAttribute('aria-pressed',String(!compact));
    $('#list-view').setAttribute('aria-pressed',String(compact));
    $('#work-showcase').classList.toggle('index-mode',compact);
    if(!prefersStill.matches) $('#work-showcase').animate([{opacity:.22,transform:'translateY(14px)'},{opacity:1,transform:'none'}],{duration:520,easing:'cubic-bezier(.2,.7,.2,1)'});
    score.chime(compact?2:0);
  }
  $('#gallery-view').onclick=()=>changeView(false);
  $('#list-view').onclick=()=>changeView(true);
  $('#work-showcase').addEventListener('pointermove',e=>{
    const link=e.target.closest('.cover');
    if(!link||listView||e.pointerType!=='mouse'||prefersStill.matches)return;
    const b=link.getBoundingClientRect();
    const x=(e.clientX-b.left)/b.width, y=(e.clientY-b.top)/b.height;
    link.style.setProperty('--rx',(y-.5)*-11+'deg');
    link.style.setProperty('--ry',(x-.5)*14+'deg');
    link.style.setProperty('--mx',x*100+'%');
    link.style.setProperty('--my',y*100+'%');
  });
  $$('.event-photos figure,.award-photos figure,.award-feature-pair article,.award-year-group,.about-statement,.contact-hello').forEach(el=>reveal.observe(el));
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

  navLangBtn.textContent = lang === 'zh' ? 'EN' : '中';
  updateSceneControls();
  $('#nav-contact').setAttribute('aria-label', t('navContact'));
  $('.scroll-mark').setAttribute('aria-label',t('explore'));
  $('#gallery-view').setAttribute('aria-label', t('gallery'));
  $('#list-view').setAttribute('aria-label', t('list'));
  $('#mm-close').textContent = lang==='zh'?'关闭 ×':'Close ×';
  $('#mm-next').textContent = lang==='zh'?'下一个 →':'Next →';
  $('#mm-prev').textContent = lang==='zh'?'← 上一个':'← Prev';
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
    .filter(el => !el.hidden && el.getBoundingClientRect().top <= readingY).at(-1);
  const previousTop = landmark?.getBoundingClientRect().top;
  lang = lang === 'en' ? 'zh' : 'en';
  try { localStorage.setItem(LANG_KEY, lang); } catch {}
  score.chime(2);
  applyLanguage();
  if (!inDream && landmark) {
    const replacement = document.getElementById(landmark.id);
    window.scrollBy({ top: replacement.getBoundingClientRect().top - previousTop, behavior: 'instant' });
    scrollUpdateFn?.();
  }
}

function syncSoundUI() {
  $('#stop-audio').hidden = !score.enabled;
  $('#btn-sound').setAttribute('aria-pressed', String(score.enabled));
  $('#sound-label').textContent = score.enabled ? t('soundOn') : t('soundOff');
  $('#dream-sound-btn').textContent = sound.enabled ? t('soundOn') : t('soundOff');
}
function toggleSound(){
  if (inDream) sound.toggle();
  else score.set(!score.enabled);
  syncSoundUI();
}

function updateSceneControls() {
  document.body.classList.toggle('moonlit',night);
  document.body.classList.toggle('immersive',immersive);
  $('#nav-contact').setAttribute('aria-label',t('navContact'));
  $('#tonight').setAttribute('aria-pressed',String(night));
  $('#tonight span').textContent = t(night?'daylight':'night');
  const label=t(immersive?'exitArt':'immersive');
  $('#view-scene').setAttribute('aria-pressed',String(immersive));
  $('#view-scene').setAttribute('aria-label',label);
  $('#view-scene').title=label;
  $('.invitation').inert=immersive;
  $('#top-nav').inert=immersive;
  ocean?.setImmersive(immersive);
}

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
  if(inDream) sound.playClick();
  else score.chime(idx);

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
  if(!modal.classList.contains('is-open'))opener=document.activeElement;
  modal.classList.add('is-open');
  $('.mm-sheet').scrollTop=0;
  $('#waking-root').inert=true;
  $('#top-nav').inert=true;
  $('#dream-layer').inert=true;
  modal.setAttribute('aria-hidden', 'false');
  $('#mm-close').focus({preventScroll:true});
  if (inDream && dreamWorld) dreamWorld.setPlaying(false);
}

function closeMemoryModal() {
  const modal = $('#memory-modal');
  if (!modal.classList.contains('is-open')) return;
  $('#waking-root').inert=false;
  $('#top-nav').inert=false;
  $('#dream-layer').inert=false;
  opener?.focus({preventScroll:true});
  modal.classList.remove('is-open');
  modal.setAttribute('aria-hidden', 'true');
  if (inDream && dreamWorld && $('#dream-guide').classList.contains('is-hidden')) {
    dreamWorld.setPlaying(true);
  }
}

// ==================== SCROLL CHOREOGRAPHY ====================
function initScrollEngine() {
  let currentNav;
  function onScroll(){
    if (inDream) return;
    const y = window.scrollY;
    const vh = window.innerHeight;
    const fraction = Math.min(1,y/$('#top').clientHeight);
    if(immersive && y>24){
      immersive=false;
      updateSceneControls();
    }
    ocean?.setScrollChoreography({heroFrac:fraction});
    document.body.classList.toggle('past-hero', y>60);
    $('.invitation').style.setProperty('--move',prefersStill.matches?0:fraction);
    const nav = ['contact','about','events','awards','work'].find(id =>
      document.getElementById(id).getBoundingClientRect().top <= vh*.33);
    if (currentNav===nav)return;
    currentNav=nav;
    $$('.nav-links a,#nav-contact').forEach(a=>{
      if(a.hash==='#'+nav) a.setAttribute('aria-current','location');
      else a.removeAttribute('aria-current');
    });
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
  resumeScore = score.enabled;
  score.set(false);
  sound.setMode('dream');
  sound.enable(resumeScore);
  syncSoundUI();
  closeMemoryModal();
  sound.stopCharge();
  sound.playPortalDive(true);

  const veil = $('#portal-veil');
  const veilText = $('#portal-veil-text');
  veilText.textContent = 'Falling asleep…';

  if (withDive) {
    veil.classList.add('is-active');
  }

  const delay = withDive ? 560 : 50;
  setTimeout(() => {
    document.body.classList.add('in-dream');
    ocean?.setPaused(true);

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
    ocean?.setPaused(false);
    sound.enable(false);
    score.set(resumeScore);
    syncSoundUI();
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

function bindUIEvents() {
  const launcherLink = $('#footer-launcher-link');
  if (launcherLink) {
    launcherLink.hidden = !['127.0.0.1', 'localhost'].includes(window.location.hostname);
  }
  $('#btn-lang').addEventListener('click', toggleLanguage);
  $('#dream-lang-btn').addEventListener('click', toggleLanguage);
  $('#stop-audio').addEventListener('click',toggleSound);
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
    const trigger = e.target.closest('[data-open-work]');
    if (trigger) {
      openMemoryModal(Number(trigger.dataset.openWork));
    }
  });

  window.addEventListener('hashchange', followCatalogHash);
  // Native scrolling remains free. Animate only an explicit trip from the opening to the gallery.
  for(const link of $$('a[href="#work"]')) {
    link.addEventListener('click',e=>{
      if(e.ctrlKey||e.shiftKey||e.metaKey||e.altKey||e.defaultPrevented)return;
      e.preventDefault();
      if(location.hash!=='#work') history.pushState(null,'','#work');
      switchSection('all',false);
      score.chime(4);
      $('#work').scrollIntoView({behavior:prefersStill.matches?'instant':'smooth'});
      $('#work').focus({preventScroll:true});
    });
  }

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
    if (!$('#memory-modal').classList.contains('is-open')) return;
    if (!inDream && e.key === 'Escape') closeMemoryModal();
    if (!$('#mm-next').hidden && e.key === 'ArrowRight') stepProject(1);
    if (!$('#mm-prev').hidden && e.key === 'ArrowLeft') stepProject(-1);
  });

}

// ==================== BOOT ====================
function boot() {
  applyLanguage();
  bindUIEvents();
  setupGallery();
  window.addEventListener('resize',()=>dreamWorld?.resize());
  initScrollEngine();
  followCatalogHash();
  score.setDay(1);
  $('#tonight').onclick=()=>{
    night=!night;
    updateSceneControls();
    ocean?.setNight(night);
    score.setDay(night?0:1);
    score.chime(night?3:1);
  };
  $('#view-scene').onclick=()=>{
    immersive=!immersive;
    if(immersive)window.scrollTo({top:0,behavior:'instant'});
    updateSceneControls();
  };
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape' && immersive){ immersive=false; updateSceneControls(); }
  });

  const intro = new IntersectionObserver(([entry])=>{
    if(!entry.isIntersecting) return;
    intro.disconnect();
    try {
      ocean=new Ocean($('#ocean'),$('#lanterns'));
      ocean.setNight(night);
      ocean.setImmersive(immersive);
      scrollUpdateFn();
    } catch(err){
      $('#top').classList.add('static-art');
      console.warn('Ocean unavailable',err);
    }
  },{rootMargin:'-74px 0px 0px 0px'});
  intro.observe($('#top'));

  function frame(){
    if(inDream) dreamWorld?.update();
    else if(ocean) {
      try { ocean.update(); }
      catch(error) {
        $('#top').classList.add('static-art');
        ocean=null;
        console.warn('Using the static ocean',error);
      }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

boot();
