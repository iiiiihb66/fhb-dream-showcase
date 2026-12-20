# 《造物》V2 多版本说明（给 AI Studio / 其他 AI 接手用）

仓库：`iiiiihb66/fhb-dream-showcase`。每个版本是一个独立分支，可单独检出、单独优化，互不影响。
通用：`npm install && npm run build`，`dist/` 是静态产物（`python3 -m http.server --directory dist` 即可预览）。
站点数据：19 件作品（UI 6 / 代码 3 / 游戏 2 / AI 影像 8）、4 个 cold-chain 链接，在 `src/data/catalog.js`，各版本共用。
先读 `docs/portfolio-change-log.md`（每次改动的原因与结果），再读本文件。

| 分支 | 说明 | 本地端口 | 已知问题 / 可优化点 |
|---|---|---|---|
| `codex/zaowu` | Three.js 8 幕白模原型 | - | 几何偏粗糙，仅作结构参考 |
| `codex/zaowu-cinema` | 5 幕单层电影级光学版（整图 + GLSL 视差/折射） | 4404 | 稳定；整图无抠图 |
| `codex/zaowu-layered` | 5 幕 2.5D 透明分层版 | 4406 | 玻璃手/透镜抠图边缘有灰块、黑弧 |
| `codex/zaowu-filmic` | 分镜 D 暗银灰胶片风，方案1(5幕重绘)/方案3(原图去字)切换 | 4408 | 稳定；整图无抠图 |
| `codex/zaowu-d-layered` | 8 幕终极分层穿塔版（含人物、宝塔内部仰视天井、指尖相遇）+ 7 段视频序列帧接口 | 4409 | **抠图未抠干净**（01 手指缝灰块、03 塔檐锯齿、05 透镜黑弧、08 手腕灰块）；建议改成整图+视频转场，或用更好的抠图/AI 分层 |
| `codex/zaowu-video` | 分段视频序列帧引擎脚手架（WIP） | 4407 | 等 Google Flow 视频文件；`npm run extract-frames` |

## 视频接口
把 MP4 放进 `public/assets/cinema/videos/`，命名 `t01-02.mp4` … `t07-08.mp4`，
运行 `npm run extract-frames && npm run build`，会自动抽成 20fps WebP 序列并启用。缺哪段就用原有过渡。

## 素材
- 8 张 1920×1080 母片在 `d-layered` 的 `public/assets/cinema/d8-plates/`（WebP）。
- 视频提示词思路：每段首尾帧 + 一镜到底，16:9，8 秒。

## 优化建议（任选一个版本做）
1. `d-layered`：重做抠图（用分割模型，不要 OpenCV GrabCut），或退回整图。
2. 所有版本：移动端真机性能与触控未测。
3. `main` 是线上正式版，不要直接改；先在新分支试。
