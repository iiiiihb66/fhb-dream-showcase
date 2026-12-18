import {
  CATEGORY_TABS,
  ALL_WORKS,
  getWorksByCategory,
  getWorkById,
  FEATURED_AWARDS,
  AWARDS_BY_YEAR,
  TALKS_DATA,
  CONTACT_DATA,
} from '../data/catalog.js';

export function createOverlayManager({
  getCurrentP,
  restoreP,
  getSceneSnapshot,
  restoreSceneSnapshot,
  onFreezeChange,
  onJumpToAct,
}) {
  const indexEl = document.getElementById('index-overlay');
  const memoryEl = document.getElementById('memory-overlay');
  const detailEl = document.getElementById('detail-overlay');
  const aboutEl = document.getElementById('about-overlay');
  const lightboxEl = document.getElementById('lightbox-overlay');
  const toastEl = document.getElementById('toast-banner');

  const idxTabs = document.getElementById('idx-tabs');
  const idxList = document.getElementById('idx-list');
  const idxPreview = document.getElementById('idx-preview');
  const memContent = document.getElementById('mem-content');
  const abtContent = document.getElementById('abt-content');
  const detKicker = document.getElementById('det-kicker');
  const detTitle = document.getElementById('det-title');
  const detBody = document.getElementById('det-body');
  const lbImg = document.getElementById('lb-img');
  const lbCaption = document.getElementById('lb-caption');

  const layerEls = {
    index: indexEl,
    memory: memoryEl,
    about: aboutEl,
    detail: detailEl,
    lightbox: lightboxEl,
  };

  let layerStack = [];
  let activeCat = 'all';
  let activeWorkId = ALL_WORKS[0]?.id || '';
  let activeMemTab = 'films';
  let toastTimer = null;
  let ignorePopCount = 0;

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 2600);
  }

  function renderWorkLinksHTML(work) {
    const links = [];
    if (work.caseLinks?.length) {
      work.caseLinks.forEach((l, i) => {
        links.push(
          `<a class="${i === 0 ? 'btn-link-primary' : 'btn-link-secondary'}" href="${l.url}" target="_blank" rel="noopener">${l.label}</a>`
        );
      });
    } else if (work.primaryUrl) {
      links.push(
        `<a class="btn-link-primary" href="${work.primaryUrl}" target="_blank" rel="noopener">${work.primaryLabel}</a>`
      );
    }
    if (work.sourceUrl) {
      links.push(
        `<a class="btn-link-secondary" href="${work.sourceUrl}" target="_blank" rel="noopener">${work.sourceLabel}</a>`
      );
    }
    if (work.relatedLinks?.length) {
      work.relatedLinks.forEach((l) => {
        links.push(
          `<a class="btn-link-secondary" href="${l.url}" target="_blank" rel="noopener">${l.label}</a>`
        );
      });
    }
    return links.join('');
  }

  function renderIndex() {
    idxTabs.innerHTML = CATEGORY_TABS.map(
      (tab) =>
        `<button class="idx-tab${tab.id === activeCat ? ' is-active' : ''}" type="button" role="tab" aria-selected="${
          tab.id === activeCat
        }" data-cat="${tab.id}">${tab.label} · ${tab.count}</button>`
    ).join('');

    const items = getWorksByCategory(activeCat);
    if (!items.some((w) => w.id === activeWorkId)) {
      activeWorkId = items[0]?.id || '';
    }

    idxList.innerHTML = items
      .map(
        (w, i) => `
        <button class="idx-item${w.id === activeWorkId ? ' is-selected' : ''}" type="button" role="option" aria-selected="${
          w.id === activeWorkId
        }" data-work-id="${w.id}">
          <span>
            <span class="idx-item-title">${String(i + 1).padStart(2, '0')} · ${w.title}</span>
            <span class="idx-item-sub">${w.typeLabel}${w.year ? ` · ${w.year}` : ''}</span>
          </span>
          <span aria-hidden="true">→</span>
        </button>`
      )
      .join('');

    const current = items.find((w) => w.id === activeWorkId) || items[0];
    if (!current) {
      idxPreview.innerHTML = '';
      return;
    }

    idxPreview.innerHTML = `
      <img class="preview-cover" src="${current.cover}" alt="${current.title}" />
      <p class="overlay-kicker">${current.catLabel} · ${current.typeLabel}</p>
      <h3 class="preview-title">${current.title}</h3>
      <p class="preview-meta">${current.meta || ''}</p>
      <p class="preview-summary">${current.summary || ''}</p>
      <div class="link-row">
        ${renderWorkLinksHTML(current)}
        <button class="btn-link-secondary" type="button" data-open-detail="${current.id}">完整项目详情 →</button>
      </div>
    `;
  }

  function renderMemory() {
    document.querySelectorAll('.mem-tab').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.memTab === activeMemTab);
    });

    if (activeMemTab === 'films') {
      const films = [...getWorksByCategory('films')];
      films.sort((a, b) => (a.id === 'tomorrow-children' ? -1 : b.id === 'tomorrow-children' ? 1 : 0));
      memContent.innerHTML = `
        <div class="mem-grid">
          ${films
            .map(
              (f) => `
              <article class="mem-card">
                <img src="${f.cover}" alt="${f.title}" loading="lazy" />
                <div class="mem-card-body">
                  <h4>${f.title}</h4>
                  <p>${f.meta}</p>
                  ${f.summary ? `<p>${f.summary}</p>` : ''}
                  <div class="link-row">
                    <a class="btn-link-primary" href="${f.primaryUrl}" target="_blank" rel="noopener">${f.primaryLabel}</a>
                  </div>
                </div>
              </article>`
            )
            .join('')}
        </div>`;
    } else if (activeMemTab === 'awards') {
      const featuredHtml = FEATURED_AWARDS.map(
        (aw) => `
        <article class="award-block" id="${aw.id}">
          <p class="overlay-kicker">${aw.subtitle}</p>
          <h3 style="margin:0 0 8px;">${aw.title}</h3>
          <div class="award-photo-grid">
            ${aw.photos
              .map(
                (ph) => `
                <button class="photo-thumb-btn" type="button" data-lightbox-src="${ph.src}" data-lightbox-caption="${ph.caption}">
                  <img src="${ph.src}" alt="${ph.caption}" loading="lazy" />
                  <span>${ph.caption} · 点击放大</span>
                </button>`
              )
              .join('')}
          </div>
          <div class="link-row">
            ${aw.links
              .map(
                (l) => `<a class="btn-link-secondary" href="${l.url}" target="_blank" rel="noopener">${l.label}</a>`
              )
              .join('')}
          </div>
        </article>`
      ).join('');

      const ledgerHtml = AWARDS_BY_YEAR.map(
        (grp) => `
        <div style="margin-top:16px;">
          <p class="overlay-kicker">${grp.year}</p>
          ${grp.items
            .map((it) => {
              const isLocalImg = it.url && /\.(webp|jpg|png)$/i.test(it.url);
              const action = isLocalImg
                ? `<button type="button" data-lightbox-src="${it.url}" data-lightbox-caption="${it.project} · ${it.org}">${it.title} (查看实证)</button>`
                : it.url
                ? `<a href="${it.url}" target="_blank" rel="noopener">${it.title} ↗</a>`
                : `<span>${it.title}</span>`;
              return `<div class="ledger-row"><span>${it.project} · <em style="color:var(--dim);font-style:normal;">${it.org}</em></span>${action}</div>`;
            })
            .join('')}
        </div>`
      ).join('');

      memContent.innerHTML = featuredHtml + `<h3 style="margin:24px 0 8px;">历年获奖清单 (2011–2026)</h3>` + ledgerHtml;
    } else {
      memContent.innerHTML = `
        <h3 style="margin:0 0 8px;">${TALKS_DATA.title}</h3>
        <p class="preview-summary">${TALKS_DATA.summary}</p>
        <div class="award-photo-grid">
          ${TALKS_DATA.photos
            .map(
              (ph) => `
              <button class="photo-thumb-btn" type="button" data-lightbox-src="${ph.src}" data-lightbox-caption="${ph.caption}">
                <img src="${ph.src}" alt="${ph.caption}" loading="lazy" />
                <span>${ph.caption} · 点击放大</span>
              </button>`
            )
            .join('')}
        </div>
        <div class="link-row" style="margin-top:16px;">
          ${TALKS_DATA.links
            .map(
              (l) => `<a class="btn-link-primary" href="${l.url}" target="_blank" rel="noopener">${l.label}</a>`
            )
            .join('')}
        </div>`;
    }
  }

  function renderAbout() {
    abtContent.innerHTML = `
      <p class="preview-summary">${CONTACT_DATA.aboutZh}</p>
      <p class="preview-summary" style="color:var(--dim);">${CONTACT_DATA.aboutEn}</p>
      <div class="award-block" style="border-bottom:0;margin-bottom:0;padding-bottom:0;">
        <p class="overlay-kicker">公开联系与作品通道</p>
        <div class="link-row" style="margin-top:10px;">
          <a class="btn-link-primary" href="${CONTACT_DATA.mailto}">发邮件 · ${CONTACT_DATA.email} ↗</a>
          ${CONTACT_DATA.links
            .map(
              (l) => `<a class="btn-link-secondary" href="${l.url}" target="_blank" rel="noopener">${l.label}</a>`
            )
            .join('')}
        </div>
      </div>`;
  }

  function renderDetail(workId) {
    const work = getWorkById(workId);
    if (!work) return false;
    detKicker.textContent = `${work.catLabel} · ${work.typeLabel}${work.year ? ` · ${work.year}` : ''}`;
    detTitle.textContent = work.title;
    detBody.innerHTML = `
      <img class="preview-cover" src="${work.cover}" alt="${work.title}" />
      ${work.role ? `<p class="preview-meta">角色：${work.role}</p>` : ''}
      ${work.meta ? `<p class="preview-meta">技术与载体：${work.meta}</p>` : ''}
      <p class="preview-summary">${work.summary}</p>
      ${
        work.highlights?.length
          ? `<ul style="margin:0 0 18px;padding-left:20px;color:var(--muted);line-height:1.7;">${work.highlights
              .map((h) => `<li>${h}</li>`)
              .join('')}</ul>`
          : ''
      }
      <div class="link-row" style="margin-bottom:18px;">
        ${renderWorkLinksHTML(work)}
      </div>
      ${
        work.gallery?.length > 1
          ? `<div class="award-photo-grid">${work.gallery
              .map(
                (src) => `
                <button class="photo-thumb-btn" type="button" data-lightbox-src="${src}" data-lightbox-caption="${work.title}">
                  <img src="${src}" alt="${work.title}" loading="lazy" />
                  <span>点击查看大图</span>
                </button>`
              )
              .join('')}</div>`
          : ''
      }`;
    return true;
  }

  function pushLayer(name, openerEl) {
    const isRootOverlay = layerStack.length === 0;
    const entry = {
      name,
      opener: openerEl || document.activeElement,
      scrollSnap: isRootOverlay ? getCurrentP() : null,
      sceneSnap: isRootOverlay ? getSceneSnapshot() : null,
    };
    if (isRootOverlay) {
      document.body.classList.add('modal-open');
      onFreezeChange(true);
    }
    layerStack.push(entry);
    const el = layerEls[name];
    el.hidden = false;
    try {
      history.pushState({ zaowuLayer: layerStack.length }, '');
    } catch {}

    const firstFocus = el.querySelector('button, [href], input');
    firstFocus?.focus({ preventScroll: true });
  }

  function popLayer({ fromHistory = false } = {}) {
    if (layerStack.length === 0) return false;
    const popped = layerStack.pop();
    const el = layerEls[popped.name];
    if (el) el.hidden = true;

    if (!fromHistory) {
      ignorePopCount++;
      try {
        history.back();
      } catch {
        ignorePopCount = Math.max(0, ignorePopCount - 1);
      }
    }

    if (layerStack.length === 0) {
      document.body.classList.remove('modal-open');
      onFreezeChange(false);
      if (popped.sceneSnap) restoreSceneSnapshot(popped.sceneSnap);
      if (popped.scrollSnap !== null) restoreP(popped.scrollSnap);
    }

    const restoreTarget = popped.opener;
    if (restoreTarget && typeof restoreTarget.focus === 'function' && restoreTarget.isConnected) {
      requestAnimationFrame(() => restoreTarget.focus({ preventScroll: true }));
    }
    return true;
  }

  function openIndex(cat = 'all', workId = '', openerEl = null) {
    if (cat) activeCat = cat;
    if (workId) activeWorkId = workId;
    renderIndex();
    if (!layerStack.some((l) => l.name === 'index')) {
      pushLayer('index', openerEl);
    }
  }

  function openDetail(workId, openerEl = null) {
    if (!renderDetail(workId)) return;
    if (!layerStack.some((l) => l.name === 'detail')) {
      pushLayer('detail', openerEl);
    }
  }

  function openMemory(tab = 'films', openerEl = null) {
    activeMemTab = tab || 'films';
    renderMemory();
    if (!layerStack.some((l) => l.name === 'memory')) {
      pushLayer('memory', openerEl);
    }
  }

  function openAbout(openerEl = null) {
    renderAbout();
    if (!layerStack.some((l) => l.name === 'about')) {
      pushLayer('about', openerEl);
    }
  }

  function openLightbox(src, caption = '', openerEl = null) {
    lbImg.src = src;
    lbImg.alt = caption;
    lbCaption.textContent = caption;
    if (!layerStack.some((l) => l.name === 'lightbox')) {
      pushLayer('lightbox', openerEl);
    }
  }

  // Delegate overlay events
  document.addEventListener('click', (e) => {
    const closeBtn = e.target.closest('[data-close-layer]');
    if (closeBtn) {
      const targetName = closeBtn.dataset.closeLayer;
      const top = layerStack[layerStack.length - 1];
      if (top && top.name === targetName) popLayer();
      return;
    }

    const tabBtn = e.target.closest('.idx-tab');
    if (tabBtn) {
      activeCat = tabBtn.dataset.cat;
      renderIndex();
      return;
    }

    const itemBtn = e.target.closest('.idx-item');
    if (itemBtn) {
      activeWorkId = itemBtn.dataset.workId;
      renderIndex();
      return;
    }

    const detailBtn = e.target.closest('[data-open-detail]');
    if (detailBtn) {
      openDetail(detailBtn.dataset.openDetail, detailBtn);
      return;
    }

    const memTab = e.target.closest('.mem-tab');
    if (memTab) {
      activeMemTab = memTab.dataset.memTab;
      renderMemory();
      return;
    }

    const lbBtn = e.target.closest('[data-lightbox-src]');
    if (lbBtn) {
      openLightbox(lbBtn.dataset.lightboxSrc, lbBtn.dataset.lightboxCaption || '', lbBtn);
    }
  });

  document.getElementById('idx-jump-about')?.addEventListener('click', () => {
    while (layerStack.length) popLayer();
    onJumpToAct(84);
  });

  document.getElementById('idx-jump-awards')?.addEventListener('click', () => {
    openMemory('awards', document.getElementById('idx-jump-awards'));
  });

  document.getElementById('idx-jump-contact')?.addEventListener('click', () => {
    while (layerStack.length) popLayer();
    onJumpToAct(100);
  });

  window.addEventListener('popstate', () => {
    if (ignorePopCount > 0) {
      ignorePopCount--;
      return;
    }
    if (layerStack.length > 0) {
      popLayer({ fromHistory: true });
    }
  });

  // Keyboard focus trap + Esc close
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && layerStack.length > 0) {
      e.preventDefault();
      popLayer();
      return;
    }
    if (e.key === 'Tab' && layerStack.length > 0) {
      const top = layerStack[layerStack.length - 1];
      const panel = layerEls[top.name];
      const focusables = [...panel.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(
        (el) => !el.disabled && !el.hidden && el.offsetParent !== null
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });

  return {
    openIndex,
    openDetail,
    openMemory,
    openAbout,
    openLightbox,
    popLayer,
    showToast,
    isOpen: () => layerStack.length > 0,
    getTopName: () => layerStack[layerStack.length - 1]?.name || '',
    getStackDepth: () => layerStack.length,
  };
}
