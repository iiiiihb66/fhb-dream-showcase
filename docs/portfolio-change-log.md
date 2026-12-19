# Personal portfolio · change log and handoff

Last updated: 2026-12-19

Project: iiiiihb66/fhb-dream-showcase

This document carries the portfolio decisions and current release state between AI tools. The change dates below come from the user's messages and the repository history. A brief summarizes the user's stated reason. It does not imply that an unconfirmed work-history or project claim was independently verified.

## Current release state

- Local 《造物》V2 · 分镜 D 胶片风版（方案 1 五幕重绘 / 方案 3 原图去字一键切换）, 2026-12-19. [Plan 1](http://127.0.0.1:4408/?set=plan1) · [Plan 3](http://127.0.0.1:4408/?set=plan3). Branch `codex/zaowu-filmic` in `/Users/fuhongbo/.codex/worktrees/zaowu-filmic/dream-showcase`, local tag `preview-zaowu-v2-filmic-2026-12-19`. Preserves `:4404` and `:4406` untouched. Local preview only; no push or deployment.
- Local 《造物》V2 Cinema optical study (方案一), 2026-12-19. [Opening](http://127.0.0.1:4404/) · [Debug HUD](http://127.0.0.1:4404/?debug=1). Branch `codex/zaowu-cinema` in `/Users/fuhongbo/.codex/worktrees/zaowu/dream-showcase`, local tag `preview-zaowu-v2-cinema-2026-12-19`. Prior greybox prototype preserved on branch `codex/zaowu` / tag `preview-zaowu-v2-whitebox-2026-12-18`. Local preview only; no push or deployment.
- Local 《造物》V2 greybox prototype, 2026-12-18. Branch `codex/zaowu`, local tag `preview-zaowu-v2-whitebox-2026-12-18`, backup tag `preview-before-zaowu-2026-12-18` (pointing to `b9b53ae`). Local preview only; no push or deployment.
- Local 《浮冰》 study, 2026-12-16. [Home](http://127.0.0.1:4402/) · [Practice](http://127.0.0.1:4402/#skills) · [Projects](http://127.0.0.1:4402/#work). Branch `codex/floe`, commit tagged `preview-floe-2026-12-16`. Public sites remain unchanged.

- Local Prism study, 2026-12-16. [Home](http://127.0.0.1:4400/) · [Skills](http://127.0.0.1:4400/#skills) · [Projects](http://127.0.0.1:4400/#work). Public sites remain unchanged.

- Local action study of 《鲲游》 on `codex/breaker`, tagged `preview-breaker-2026-12-15`. [Opening](http://127.0.0.1:4398/) · [work](http://127.0.0.1:4398/#work). No publication or changes to previously published sites.

- 《鲲游》 preview alias: https://kunyou.fhb-dream-showcase.pages.dev/ (branch `kunyou`, branched from `codex/tide` code commit `b7f9839`; immutable snapshot `https://eadbdbbf.fhb-dream-showcase.pages.dev/`). Local preview remains available at [鲲游 · opening](http://127.0.0.1:4396/) and [work](http://127.0.0.1:4396/#work).
- The earlier [Opal preview](http://127.0.0.1:4394/?mode=a1-full#top) remains available on `opal` at `17f86ef`. Its last recorded public preview is [opal on Pages](https://opal.fhb-dream-showcase.pages.dev/).

- Formal production site: https://fhb-dream-showcase.pages.dev/. Now promoted from `v2` (continuous full-open curator flow, code commit `ba798ed`) as of 2026-12-12.
- Immutable snapshot of the latest production deployment: https://dc4c959c.fhb-dream-showcase.pages.dev/.
- `v2` preview alias: https://v2.fhb-dream-showcase.pages.dev/ (immutable snapshot `https://d1a3898a.fhb-dream-showcase.pages.dev/`, commit `ba798ed` / docs `7780168`).
- Previous Codex preview: https://codex-portfolio-cold-chain-a.fhb-dream-showcase.pages.dev/ (tracks `codex/portfolio-cold-chain-archive`, commit `629a6de` / docs `53e6880`, immutable snapshot `https://23cda4f4.fhb-dream-showcase.pages.dev/`).
- Repository: https://github.com/iiiiihb66/fhb-dream-showcase.
- Production branch: `main`, tracking `origin/main`.
- Latest production restore point: tag `production-before-v2-curator-2026-12-12`, commit `15d1c29`.
- Pre-v2 preview restore point: tag `preview-before-layout-v2-2026-12-12`, commit `53e6880`.
- Earlier restore points: tag `preview-before-work-gallery-2026-12-12` (`2e3014b`), tag `production-before-cold-chain-archive-2026-12-10` (`15d1c29`).

Production and previously published previews are separate deployments. The two 127.0.0.1 addresses require the local preview servers. A unique *.pages.dev deployment URL is an immutable snapshot. Share the stable alias when referring to the current preview.

## User's portfolio direction

The user wants a comprehensive portfolio for public presentation and freelance work. The projects can span several disciplines, so visitors should be able to find work by category. Job applications need more focused portfolio versions selected for the role, such as UI/UX, game, brand, product, or AI film. Those role-specific versions remain a plan. Do not imply they have been built.

The user wants project work to lead the story. Awards provide supporting evidence, while actual work is what visitors may want to inspect. The game or dream experience should be optional. The site should open in Chinese by default while keeping the language switch.

## Decision and change history

### 2026-12-10 · Add award evidence and improve award presentation

The user wanted the portfolio to show original award evidence and supporting links. The user was pleased to see personal photographs featured and suggested showing major awards visually. They said the Mango TV award could be listed without a special featured treatment. They provided the VACAT ceremony group photo for the award section and asked for photographed certificates to be straightened.

- Added featured award photos, verified certificate images, and source links. Commits include 89d9b2d, b1c1613, and 927b875.
- Added a public contact email alongside the Mango TV award evidence. Commit 0e49f51.
- Kept the Mango TV award as a regular ledger row rather than a featured award block. Commits cde46ab and 0e49f51.
- Corrected perspective on the featured certificate images. Commit 6b0c6f0.
- Added and aligned the VACAT group ceremony and trophy photos. Commits 862a4e8 and 1bdf89a.
- These changes were merged into main by 2026-12-10. Their detailed Git history remains in the repository.

### 2026-12-10 · Add cold-chain design and event work to the preview

The user asked to add the Kiro contest project, check their existing satellite project entry, add recent WaytoAGI presentation photos and links, and include cold-chain brand and component work. They wanted an independently reviewable updated address while keeping the old site available.

- Added the cold-chain design entry to the independent preview branch. Commit 9158b6e.
- Kept the formal site at the production version while work continued on codex/portfolio-cold-chain-archive.
- Later the user provided a MasterGo backup containing field and interaction descriptions. Added that fourth cold-chain resource link in commit 746e90f.
- User explained that the MasterGo file should help demonstrate product field and interaction specifications. The user said similar documentation may be useful in future projects, but for this task asked to add the link only.

### 2026-12-11 · Correct MasterGo access guidance

The user said their Figma and MasterGo links were set to allow anyone with the link to view. After correcting local network proxy mode, MasterGo opened for them. Removed an incorrect login warning from the portfolio. Commit e2cec72.

### 2026-12-12 · Make direct browsing the default

The user found that automatically entering the game interrupted browsing, especially on mobile. They asked that the game remain available only when visitors choose it and that Chinese be the default language.

- Changed initial page entry to open the portfolio directly in Chinese. A saved explicit language choice remains available. Commit 8381cad.
- Removed implicit game activation and retained explicit game controls.

### 2026-12-12 · Group the projects and explain the dream game

The user felt the dream scene was hard to understand, and the original long horizontal project gallery made it difficult to reach awards. They wanted the comprehensive portfolio to cover several kinds of work and imagined focused versions for individual job disciplines.

- Replaced the long horizontal gallery with four filters: AI products and UX, design and code, games, and AI films. Added counts. Commit ae26d36.
- Moved the dream flight into the games category and provided a stated collection goal and an ending state. The game is optional.
- Restored the dream-themed home headline and reduced the prominence of the author's name. Commit 2e3014b.
- Renamed the UI/UX category to “AI 产品与 UX 设计” and added HuanHui AI and the used-car workspace to it.
- Renamed the cattle project “智慧牛只管理 · 3D 数据平台” and removed the company name from its public title. The current name is a presentation choice and can be revised by the user.

### 2026-12-12 · Give projects more space and move cold chain into the work section

The user observed that the award and event photos were large while the project covers felt too small. They said projects demonstrate ability and awards serve as supporting evidence. The user also questioned why cold chain appeared after awards, since it is a project.

- Enlarged the project gallery. It uses two columns on desktop and one column on mobile. Category buttons and item counts appear above the covers. Commit 629a6de.
- Moved the cold-chain detail and its four design/specification links into the “AI 产品与 UX 设计” section before awards.
- Placed HuanHui AI and the used-car workspace first in that category so visitors can immediately see product examples.

### 2026-12-12 · Compare three work showcase layouts on branch v2

The user felt the vertical 2-column gallery lacked visual hierarchy and forced visitors to scroll back up to switch categories after reading 6–7 items. They also wanted a shorter preview branch name so the resulting URL would be shorter, while keeping both the formal site and the `codex/portfolio-cold-chain-archive` preview intact. Before choosing one layout to publish, they asked to build all three proposed layout directions locally so they could visually compare them.

- Branched `v2` from `codex/portfolio-cold-chain-archive` (commit `53e6880`) with backup tag `preview-before-layout-v2-2026-12-12`.
- Integrated the cold-chain case study and all four Figma/MasterGo links directly into the work item data instead of repeating a separate block below the grid.
- Added an interactive layout comparison bar (`?layout=curator`, `?layout=stage`, `?layout=bento`) in the work section while preserving the existing visual theme, bilingual support, awards, events, and optional dream flight game (commit `ac1f4ed`).
- Publication status: Built and verified locally on branch `v2` (not yet pushed or deployed to Cloudflare Pages). Formal production (`https://fhb-dream-showcase.pages.dev/`) and Codex preview (`https://codex-portfolio-cold-chain-a.fhb-dream-showcase.pages.dev/`) remain unchanged.

### 2026-12-12 · Refine Scheme A into three scroll-flow options on branch v2

After comparing the three layouts, the user preferred Scheme A (`curator`) but noted that passive visitors scrolling down the right column might overlook the left sidebar and fail to switch categories. They asked to build three Scheme A scroll-flow variations locally so they could compare them before publishing.

- Removed the rejected `stage` and `bento`/dock experiments from branch `v2`.
- Replaced the comparison bar with three Scheme A scroll-flow modes (`?mode=a1-curated`, `?mode=a1-full`, `?mode=a2-relay`):
  - `a1-curated`: renders all four categories continuously (deduplicated) with live left-rail scroll-spy accordion, keeping flagship cards open and folding extra items behind an inline expand bar with preview thumbnails.
  - `a1-full`: renders all four categories continuously with every item expanded and live left-rail scroll-spy.
  - `a2-relay`: keeps the focused single-category view and adds a visual Next-Category relay card (with 3 cover previews and quick-jump pills) at the bottom of each category.
- Integrated `#dream` inside `#chapter-games` when browsing continuous flow modes, and added a 3-column compact film grid for AI cinema items (commit `afa59a6`).
- Publication status: Intermediate local comparison step on branch `v2` before final selection.

### 2026-12-12 · Finalize continuous full-open curator flow on branch v2

The user selected the continuous full-open layout (`A1 · 连续流全展开`) because showing all four categories expanded consecutively highlights the breadth and volume of their work without requiring visitors to notice or click sidebar tabs.

- Removed the temporary comparison bar, unused `a1-curated` folding logic, and `a2-relay` code so branch `v2` ships only the clean continuous full-open curator showcase (18 deduplicated works across 4 chapters, Cold Chain 4-link wide card, `#dream` inside `#chapter-games`, 3-column AI film grid, and live left-rail/mobile-bar scroll-spy). Commit `ba798ed`, backup tag `preview-before-layout-v2-2026-12-12`.
- Publication status: Deployed to Cloudflare Pages on branch `v2`. Stable alias `https://v2.fhb-dream-showcase.pages.dev/` (immutable snapshot `https://d1a3898a.fhb-dream-showcase.pages.dev/`).

### 2026-12-12 · Promote v2 continuous full-open layout to main production

After reviewing `v2` online, the user approved the version and asked to switch the formal production site to it.

- Tagged prior production (`15d1c29`) as `production-before-v2-curator-2026-12-12`, fast-forward merged `v2` into `main`, and deployed `dist` to Cloudflare Pages `--branch main`.
- Kept `v2` and `codex/portfolio-cold-chain-archive` branches and their preview aliases intact.
- Publication status: Live on formal production `https://fhb-dream-showcase.pages.dev/` (immutable snapshot `https://dc4c959c.fhb-dream-showcase.pages.dev/`).

### 2026-12-13 · Opal motion study for the local full portfolio

**User goal, 2026-12-12.** Give the afternoon `a1-full#work` version a much stronger first impression and more expressive animation. The user explicitly wants to review it locally before any cloud changes.

**Design choices.** I kept the continuous four chapters and 18 projects. The work index uses a pointer-responsive line animation, the opening uses a reflective WebGL knot, and each chapter opens with a distinctive full-width spread. HuanHui AI lifts three product posters from its actual screenshot. Celadon Cloud Tower switches between its two original scenes on hover or focus. Key details and secondary links remain available, including all four Cold Chain design and handoff links. The smaller mobile navigation exposes all four categories together. The game still requires a click.

**Local review.** Built the inlined page and checked the direct work link, chapter navigation, details dialog, language switching, cold-chain card and reduced motion in Chromium at desktop and simulated mobile sizes. The opening only requests WebGL when visible. The line animation and 3D object pause off screen. External sites and physical mobile devices were outside this review.

**Version.** Local commit `Polish the continuous portfolio with a kinetic gallery and opal sculpture` (local tag `preview-opal-2026-12-13`) on `codex/opal`. The pre-edit backup tag `preview-before-opal-2026-12-12` points to `66c5535`. With a clean working tree, switching to `main` restores the afternoon version while it still points at that commit. To inspect the exact backup later use `git switch --detach preview-before-opal-2026-12-12`. Switch back with `git switch codex/opal`. The tracked `dist/index.html` is what the local server serves. Run `npm run preview` if port 4394 is idle. No cloud publication, push or merge.

### 2026-12-13 · Add concert video and polish Opal preview on branch opal

The user reviewed the local `codex/opal` study, asked to push it to a short preview URL before updating `main`, and requested adding their WaytoAGI 3rd Anniversary Concert video (`愿世界和平【明天的孩子】`, Bilibili `BV1yMRTBaEZQ`), noting accurately that they created the full-film music with AI assistance and participated in video production.

- Branched `opal` from `codex/opal` (`560d141`), with backup tag `preview-before-opal-polish-2026-12-13` at `560d141`.
- Added `tomorrow-children` (`明天的孩子 · WaytoAGI 三周年音乐会`) with official cover `public/assets/covers/mingtian-de-haizi.webp`, Bilibili link (`https://www.bilibili.com/video/BV1yMRTBaEZQ/`), and bilingual co-creation description as a wide spotlight card in AI Films (total works now 19, leaving the remaining 6 films in a balanced 3×2 grid).
- Polished `#work` light-token pinning & `is-night` scroll threshold (`top < vh * 0.35`), fixed single-line `#contact .contact-hello` in Chinese, balanced `#about` statement wrapping, and widened `.disc-list` alignment.
- Publication status: Deployed to Cloudflare Pages on branch `opal` (commit `2ad6e2f`). Stable preview alias `https://opal.fhb-dream-showcase.pages.dev/` (immutable snapshot `https://920f296d.fhb-dream-showcase.pages.dev/`). `main` remains untouched at `66c5535`.

### 2026-12-13 · Fix iOS certificate distortion and enable mobile 3D Opal motion on opal

On iPhone Safari, the user reported that the two award certificate frames looked severely squished/clipped into a tilted corner and that the opening 3D sculpture looked static compared to desktop.

- Root cause (certificates): `src/styles/main.css` used CSS `tan(atan2(100cqw, 1px))` inside `matrix3d(...)` to straighten photographed certificates at runtime, which Safari WebKit mis-evaluated on mobile. Permanently pre-rectified `public/assets/awards/nvidia-artist100.webp` (`1200×1600`) and `public/assets/awards/kan-tai-keung-certificate.webp` (`1168×1600`) using the exact inverse homography, updated `index.html` dimensions, and removed the CSS `tan(atan2(...))` `matrix3d` hack.
- Mobile 3D motion & touch (`src/webgl/shardPortal.js`, `src/main.js`, `src/styles/opal.css`): adapted ribbon mesh density for compact screens, added `OES_standard_derivatives` fallback guard, boosted idle rotation and iridescent light sweep on touch/mobile viewports (still honoring `prefers-reduced-motion: reduce`), and wired passive touch listeners on `#top` so finger drag tilts the 3D sculpture.
- Backup tag `preview-before-ios-fixes-2026-12-13` at `c991c56`.
- Publication status: Deployed to Cloudflare Pages on branch `opal` (code commit `466d918`). Stable preview alias `https://opal.fhb-dream-showcase.pages.dev/` (immutable snapshot `https://b7170ae0.fhb-dream-showcase.pages.dev/`). `main` remains untouched at `66c5535`.

### 2026-12-14 · 鲲游 · An independent local portfolio

**User goal** — Preserve the existing version and explore a wholly different design with expressive movement and 3D. Keep the experiment local. Earlier feedback called for the work to stand out and be easy to browse without entering a game.

**Design decisions**

- Turn “醒时造器，梦里造境” into a moving landscape with an original articulated 3D whale, a boat for scale, ink mountains, birds and rippling reflections. Viewers can shift from sunset to moonlight, hide the text or switch on a synthesized score. Audio starts off. There is no entrance prompt or automatic game.
- A direct link and ordinary vertical scrolling lead to 19 works, with larger paired covers, sticky filters, a compact list and direct project links. Preserve the four cold-chain resources in the work gallery, the concert film and its attribution, award evidence, event photographs, bilingual copy and contact options. The optional game stays accessible on request.
- Use separate portrait and desktop stills rendered from the scene for first paint and loss of WebGL support. Respect reduced motion and stop rendering the seascape out of view.

**Version and recovery** — Independent worktree `codex/tide` based on `main` at `66c5535`. Brought across the latest Opal content, rectified certificate images and handoff history. Local commit `Build Kun, an interactive seascape and gallery for the portfolio` is identified by the tag `preview-tide-2026-12-14`. The pre-edit tag `preview-before-tide-2026-12-14` points to the preserved Opal commit `17f86ef`. To compare or revert to the old presentation, open [Opal](http://127.0.0.1:4394/) from the original checkout. No branch switch is required. No push, merge or deployment.

**Reproduction and checks** — In the tide worktree, run `npm ci` for a fresh checkout, then `npm run build` and `npm run preview` for [port 4396](http://127.0.0.1:4396/). The tracked dist folder includes local image assets. The build passed with a size warning for the Three.js bundle. Local Chrome checks covered Chinese and English layouts from 320 to 1600 CSS pixels, category counts, project links, certificate viewing, scene controls, optional game entry and exit, and a simulated WebGL failure. Mobile checks used browser viewports. Physical iOS devices and third-party link availability were not tested in this pass.

### 2026-12-15 · Publish 鲲游 preview to kunyou.fhb-dream-showcase.pages.dev

The user asked to assign a new independent address to the Codex-built 《鲲游》 preview and deploy it online.

- Branched `kunyou` directly from `codex/tide` (`b7f9839`) without altering existing application code.
- Deployed `dist/` to Cloudflare Pages project `fhb-dream-showcase` on `--branch kunyou`, verified HTTP 200 on the index document, immutable snapshot, and `/assets/tide/evening.jpg`.
- Pushed branch `kunyou` and tags `preview-before-tide-2026-12-14` (`17f86ef`) and `preview-tide-2026-12-14` (`b7f9839`) to GitHub `origin`.
- Publication status: Stable preview alias `https://kunyou.fhb-dream-showcase.pages.dev/` (immutable snapshot `https://eadbdbbf.fhb-dream-showcase.pages.dev/`). Formal production (`https://fhb-dream-showcase.pages.dev/` on `main`) and `opal` (`https://opal.fhb-dream-showcase.pages.dev/`) remain untouched.

### 2026-12-15 · Reimagine 鲲游 as a short action sequence

**User brief** — The previous preview felt too much like the original portfolio with a different whale. The user asked for an intense fight and cited the painted look of Arcane and the kinetic framing of Kill la Kill. They suggested Three.js and want a separate handoff for tasks suitable for Luna.

**Local study** — New original illustrations and lettering, an optional 6.32-second cut with an articulated silhouette duel, a close-up, contact hold, flying fragments and the surfacing Kun. The hero is a hybrid of painted stills and real-time Three.js meshes. It is not a fully modelled 3D character film. Sound starts off. The spotlight pairs a large sticky screening area with a selectable index and an alternative grid. Smaller screens keep all works and their direct links within the scroll. All four categories, 19 projects, award evidence, talks, language control, contact methods and optional game remain available.

**Version** — Local commit `Reframe Kun as an interactive action short and screening room`, named by local tag `preview-breaker-2026-12-15` on `codex/breaker`. Branched from main at 66c5535 and brought across the project content, corrected certificates and handoff from kunyou at a0fd030. Backup tag `preview-before-breaker-2026-12-15` points to a0fd030. The old worktree remains intact. Nothing pushed, deployed or merged. User review pending.

**Checks** — Run npm run build followed by npm run preview on port 4398. Local Chrome tests cover opening, frame choices, playback, sound control, pausing, skipping, desktop spotlight, grid, four categories, project dialog, language change, certificate and game entry/exit. Mobile checks use simulated viewports. No physical iOS check, third-party link verification or device performance guarantee. Vite warns about a Three.js chunk over 500 kB. The inlined page remains usable via the file system.

### 2026-12-16 · 棱镜 · Orbital portfolio

**Brief.** The user especially liked the transitions in the Milkinside Mural study. They suggested a tangible satellite inspired by Disc Archive, glass materials and an interactive personal capability graph. The user supplied two films and five reference images. The structure below is a local design proposal pending review.

**Implementation.** An original procedural satellite leads to the existing satellite GIS design. It is a conceptual navigation model and makes no claim about hardware design. Drag, arrow keys or Home control the model. Scroll from the optical barrel into four clusters. Each cluster links to two examples with the first on the central sphere. Small points and lines are decorative. The 19 projects, four categories, credits, award evidence, talks and optional game are preserved. The new map replaces the former text list of disciplines. Audio stays inside the game.

**History.** Started from main 66c5535, reusing the content and gallery from 119e333. The pre-edit tag preview-before-prism-2026-12-16 is on 119e333. The local change is identified by commit title “Build a glass satellite and interactive project map for the portfolio” on codex/prism. No merge, push or deployment.

**Checks.** Build with npm ci and npm run build. Use npm run preview on port 4400 or open dist/index.html directly. The inlined JS bundle exceeds Vite’s 500 kB warning threshold. Browser checks used Chrome with simulated desktop and phone viewports. Third-party access, physical phones and low-end GPU speeds were not verified. The generic landing-page checker’s initial report included template rules conflicting with this portfolio, notably single-screen sections, fixed column heights, captions and pinned scenes. The prototype keeps the long project list, award captions and pinned transition. No claim of passing the generic gate.

## Project map for the next AI

- index.html, src/main.js, src/styles/main.css and src/styles/prism.css own the page, archive, dialogs, navigation and game UI.
- src/journey.js connects the skill map to real entries in src/data/fhbPortfolio.js.
- src/webgl/optics.js builds the model and material shaders. src/webgl/prism.js handles scene rendering, projection, rotation, scroll and fallback. Four stills from the rendered scene are in public/assets/prism.
- src/webgl/dreamWorld.js and src/audio/soundEngine.js support the opt-in game. The standalone build is tracked under dist/.

## Continue safely

1. Read this file and AGENTS.md, then inspect Git status, the latest preview branch, and its recent commits.
2. Preserve any local work. Before editing, create a new dated Git tag at the current preview commit using the existing preview-before-<change>-YYYY-MM-DD convention.
3. Branch off `main` with a short preview branch (e.g. `v3`) for experimental edits; do not merge into `main` or deploy `--branch main` unless the user asks.
4. For a website edit, run npm run build, inspect git diff --check, and review the affected mobile and desktop states before publishing.
5. Record the user's reason and the implementation in this file in the same commit. For a local-only experiment keep all commits and tags on the machine. Push the branch and tags only when authorized. Deploy the branch to Cloudflare Pages only when the user has asked to publish the work. Report the stable alias, and distinguish it from the immutable deployment URL.

This is an independent preview workflow. It does not establish that the planned role-specific portfolios exist.

## 2026-12-16 · Floe / 浮冰

The user felt the old crystal was far from the reference and wanted a fresh study informed by [Daiki Fujita’s technical article](https://tympanus.net/codrops/2026/12/09/daiki-fujita-portfolio-2026/). This is a local proposal awaiting visual feedback.

- Based on production main at 66c5535. Kept Prism’s 19 projects, award images, four areas of practice and the existing opt-in flight game. The previous study is backed up as `preview-before-floe-2026-12-16` (6f22aa2). The new commit is tagged `preview-floe-2026-12-16` on `codex/floe`. No push or deployment.
- A generated Three.js cut-ice mesh and three cells share a volume. The shader traces internal reflections and samples a canvas of the moving headline and grid, with approximate channel separation. The orbit and original project marks use canvas layers. A pointer hover, tap or keyboard opens three case links and an optional dream entrance. The project index remains directly available.
- The paper layout, original bilingual copy, marks and chapter sequence are choices for this study. The dream portal opens the existing flight game. No reproduction of the reference game, retro mode or original site assets. Fallback art is a still of the new mesh. Font licenses accompany the build.
- Vite build, Chrome local HTTP and file preview, desktop hover, touch emulation, bilingual layout, category counts 6/3/2/8, certificate dialog, project detail, dream entry and return, and simulated WebGL loss checked. Mobile layouts were emulated. Performance on physical phones remains unmeasured. The 10-second preview is sampled at 24 fps, not a device performance measurement.

### 2026-12-18 · 造物 V2 · 可交互白模原型

**User goal** — Start building the full interactive Three.js greybox prototype of 《造物》 V2 directly according to `交付物/造物_V2_Luna白模执行包/01-造物V2白模执行书.md` and `02-镜头核对表.csv`, keeping previous versions (`floe`, `kunyou`, `opal`, `main`) intact and serving locally on port `4404` without pushing or deploying.

**Implementation**

- Built a continuous single-timeline Three.js + native-scroll greybox experience (`p = 0..100`, no legacy long page after Act 08) connecting all 8 acts (`触碰` → `塑形` → `赋能` → `掌中世界` → `失控` → `记忆` → `造物者` → `下一次创造`), 7 reversible transitions, and an explicit active-only replay loop (`r = 0..1`).
- Built modular architecture: `src/webgl/{materials,handRig,pagoda,acts,sceneController}.js`, `src/timeline.js`, `src/data/catalog.js`, `src/ui/overlays.js`, `src/styles/zaowu.css`, and `src/main.js`. Reused one continuous blue ink dot and an articulated multi-joint procedural 3D hand rig, plus shared miniature pagoda and full-scale hollow interior shaft.
- Wired the exact 19 deduplicated works from `preview-floe-2026-12-16` (`ui=6`, `code=3`, `games=2`, `films=8`), all 4 `cold-chain` links, featured & ledger award certificates, WaytoAGI talk photos, and creator bio/email (`1071850176@qq.com`) via a stacked overlay manager (`index` / `memory` / `detail` / `about` / `lightbox`) restoring exact `p` (`±0.2%`) and keyboard focus on exit.
- Added `?debug=1`, `?p=`, `?nowebgl=1` static chapter fallback, and `prefers-reduced-motion` support.

**Checks & delivery** — Built `dist/index.html` (613.0 KB) via `npm run build` and verified `http://127.0.0.1:4404/` in headless Chrome with SwiftShader: zero HTTP 404s or page errors, `19` works / `4` cold-chain links, `p=50` overlay recovery (`diff: 0`), two-layer awards lightbox closing, Act 08 end-stop + 2x replay, `1280×720` / `1440×900` desktop and `390×844` / `320×640` simulated mobile viewports. Physical phones and third-party external links remain untested. Recorded 16 CSV keyframes, 4 simulated mobile captures, 38s frame-synthesized walkthrough MP4, and `验收记录.md` in `ui web/交付物/造物_V2_白模交付_20261218/`. Local-only branch `codex/zaowu`, tagged `preview-zaowu-v2-whitebox-2026-12-18` (backup tag `preview-before-zaowu-2026-12-18` at `b9b53ae`). Not pushed or deployed.

### 2026-12-19 · 造物 V2 · 电影级光学版（方案一）

**User goal** — After reviewing the greybox prototype, the user felt the procedural Three.js greybox geometry lacked the calm luxury, seamless glass hand, and refined lighting of the Milkinside《Mural》reference video, and chose **Plan 1**: cinema-grade text-free 16:9 optical plates + WebGL optical refraction/morph shader + drop-in video frame-sequence pipeline, serving locally on port `4404`.

**Implementation**

- Branched `codex/zaowu-cinema` from `codex/zaowu` (`4ef9e5c`), leaving the greybox branch and tag intact.
- Generated 5 cohesive 1920×1080 text-free optical glass plates (`01-touch` through `05-create`, converted to ~251 KB total WebP in `public/assets/cinema/plates/`) pairing cool silver-mist left negative space with sculptural optical glass geometry.
- Built `src/webgl/cinemaStage.js` (single-pass OrthographicCamera GLSL fragment shader with pointer parallax, interactive refractive hover ripple, liquid caustic & chromatic dispersion morph transitions, portrait mobile framing adjustment, and seamless automatic switch to frame-sequence playback via `src/data/sequenceConfig.js` and `npm run extract-frames`).
- Redesigned foreground shell (`index.html`, `src/styles/cinema.css`, `src/timeline.js`, `src/main.js`) into 5 distilled acts (`触碰`, `造器`, `入境`, `记忆`, `共创`) with Milkinside floating white typography (zero dark box scrim), Act 02 product switcher pills, Act 04 floating optical hotspots, right 5-dot rail + `NEXT`, full 19-work overlays (`6/3/2/8`), all 4 `cold-chain` links, and `?nowebgl=1` plate fallback.
- Saved full-res PNG master plates, real-Chrome captures, and 4 Seedance 2.0 / 即梦 first-to-last-frame prompts in `ui web/交付物/造物_V2_电影级母片与视频提示词/`.

**Checks & version** — Built `dist/index.html` (526.9 KB) via `npm run build` and verified `http://127.0.0.1:4404/` in headless Chrome: `webgl_active: true`, zero console/page/HTTP 404 errors, `19` works, all 4 `cold-chain` links, `p=38` overlay recovery (`p=38`), Act 04 hotspot -> certificate lightbox close, Act 05 end-stop + replay to `p=0`, `320×640` no horizontal overflow, and `?nowebgl=1` fallback. Physical mobile devices and Seedance generated transition video sequences remain unverified until user provides the 4 clips. Local commit tagged `preview-zaowu-v2-cinema-2026-12-19` on `codex/zaowu-cinema`. Not pushed or deployed.

### 2026-12-19 · 造物 V2 · 分镜 D 胶片风版（方案 1 + 方案 3 双模式切换）

**User goal** — The user preferred Codex Storyboard D's moody overcast slate-silver live-action film aesthetic and asked to try both **方案 1** (new 16:9 text-free 5-act set matching Storyboard D's grading and restrained cobalt-pearl optics) and **方案 3** (crop all 4 Storyboard D panels, cleanly remove baked UI text/pills/dots, and upscale to 1920×1080) side-by-side.

**Implementation**

- Branched `codex/zaowu-filmic` from `codex/zaowu-cinema` (`5ed6c19`) into `/Users/fuhongbo/.codex/worktrees/zaowu-filmic/dream-showcase` (preview port `4408`).
- Generated & normalized to 1920×1080 PNG + WebP: 5 cohesive Plan 1 plates (`public/assets/cinema/plan1/`, ~253 KB WebP) and 4 UI-removed Plan 3 restorations (`public/assets/cinema/plan3/`, ~202 KB WebP). Full-res archives saved in `ui web/交付物/造物_V2_分镜D风格对比/`.
- Added `?set=plan1` / `?set=plan3` switcher pill (`src/timeline.js`, `index.html`, `src/styles/cinema.css`, `src/main.js`) and subtle analog 35mm film grain + deeper slate-silver vignette (`src/webgl/cinemaStage.js`) while keeping all 19 works (`6/3/2/8`), 4 `cold-chain` links, overlays, and `?nowebgl=1` fallback intact.

**Checks & version** — Built `dist/index.html` (529.9 KB) via `npm run build` and verified `http://127.0.0.1:4408/` in headless Chrome (`SwiftShader`) for BOTH `?set=plan1` and `?set=plan3`: zero console/page/HTTP errors, `19` works, `4` cold-chain links, `p=38` recovery, Plan 3 4-act CTA flow, `?nowebgl=1&set=plan3` fallback, and simulated `390×844` / `320×640` mobile viewports with zero overflow. Physical phones remain untested. Local commit tagged `preview-zaowu-v2-filmic-2026-12-19` on `codex/zaowu-filmic`. Local only; not pushed or deployed.

### 2026-12-19 · 造物 V2 · 分镜 D 终极 8 幕分层穿塔版（`:4409`）

**User goal** — The user asked why the looking-up pagoda interior continuous scroll scene was missing, stated they strongly prefer the aesthetic featuring the human creator, and wanted that version built in true 2.5D transparent layers AND prepared for video-sequence transition upgrade.

**Implementation**

- Branched `codex/zaowu-d-layered` from `codex/zaowu-filmic` (`afdd719`) into `/Users/fuhongbo/.codex/worktrees/zaowu-d-layered/dream-showcase` (preview port `4409`). Removed unused `:4408` `plan1`/`plan3`/`plates`/`cinemaStage.js` strictly inside this new worktree while keeping `:4404`, `:4406`, and `:4408` untouched.
- Restored the Storyboard B bottom-right pagoda interior panel via `image-generator` (all UI removed, cobalt pearl centered in skylight) and synthesized `d_bg_moody`/`d_bg_window` via LAB color transfer matched to Storyboard D grading (`generate_image` hit 429 after the interior plate). Archived all 8 clean 1920×1080 PNG master plates and 7 Chinese/English Google Flow `Frames to Video` prompts (`t01-02`..`t07-08`) in `ui web/交付物/造物_V2_分镜D终极母片与Flow提示词/`.
- Built `scripts/extract-d-layers.py` extracting 23 RGBA/RGB WebP layers (`public/assets/cinema/d8-layered/` + `src/data/d8LayerManifest.js`), refined masks via visual QC on dark & studio contact sheets, and persisted detached-speck cleanup on `08-hand`.
- Built `src/webgl/dLayeredStage.js` + 8-act `src/timeline.js` (`.scroll-track` `960dvh` desktop / `840dvh` mobile) + minimal `index.html` (no temporary switcher pill; 8-dot rail): Act 01 `3.75x` parallax, Act 02 glass slab pill lift, Act 03 pagoda float, **Act 04 continuous 4-layer octagonal Z-tunnel fly-through anchored at skylight `(1254, 380)`**, Act 05 stabilized lens-tracked hotspots, **Act 06 human creator `8.9x` foreground parallax with desk pagoda mathematically locked 1:1 to table**, **Act 07 scroll-driven human×glass fingertip convergence (`203.1px`) across luminous vertical seam**, Act 08 palm caustic, plus upgraded 7-segment video-sequence hybrid interface (`scripts/extract-frames.mjs`, `src/data/sequenceConfig.js`).

**Checks & version** — Built `dist/index.html` (545.8 KB) via `npm run build` and verified `http://127.0.0.1:4409/` in headless Chrome (`SwiftShader`): `ALL_4409_CHECKS_PASSED` (`webglActive: true`, `mode: 'd8-layered'`, `actCount: 8`, zero console/page/HTTP errors, `19` works `6/3/2/8`, `4` cold-chain links, `p=45` recovery, Act 01 `3.75x` parallax, Act 02 pill lift, Act 04 concentric scale growth `far 1.0477→1.0953 / mid 1.1158→1.2315 / near 1.2111→1.4221 / orb 1.0613→1.1226`, Act 05 hover & memory sheet, Act 06 `8.9x` parallax, Act 07 fingertip convergence `1004.8→801.7px`, replay to `p=0`, `?nowebgl=1` fallback, simulated `390×844` & `320×640` zero overflow with full-bleed framing). Physical phones and real Google Flow MP4 video transitions remain unverified pending manual Flow upload. Local commit tagged `preview-zaowu-v2-d8-layered-2026-12-19` on `codex/zaowu-d-layered`. Local only; not pushed or deployed.
