#!/usr/bin/env python3
"""Extract 2.5D optical transparent RGBA glass/porcelain layers and QC sheets for 《造物》V2 2.5D."""

import json
import math
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

ROOT = Path('/Users/fuhongbo/.codex/worktrees/zaowu-layered/dream-showcase')
ART = Path('/Users/fuhongbo/.gemini/antigravity/brain/f1f3a6d1-52fa-4984-884b-9afb905f95c0')
PLATES = Path('/Users/fuhongbo/Downloads/同步空间/work/ui部门/ui web/交付物/造物_V2_电影级母片与视频提示词/母片')
SCRATCH = ART / 'scratch'
OUT_DIR = ROOT / 'public/assets/cinema/layered'
MANIFEST_PATH = ROOT / 'src/data/layerManifest.js'

W, H = 1920, 1080


def fit_bg_plane(img_bgr: np.ndarray, mask_fg: np.ndarray) -> np.ndarray:
    """Fit smooth quadratic 2D background surface per channel from non-foreground pixels."""
    h, w = img_bgr.shape[:2]
    ys, xs = np.mgrid[0:h, 0:w]
    xn = (xs / float(w)) * 2.0 - 1.0
    yn = (ys / float(h)) * 2.0 - 1.0
    bg_mask = (cv2.dilate((mask_fg > 0.05).astype(np.uint8), np.ones((21, 21), np.uint8)) == 0)
    sy, sx = np.where(bg_mask)
    if len(sy) < 500:
        med = np.median(img_bgr.reshape(-1, 3), axis=0)
        return np.broadcast_to(med, img_bgr.shape).astype(np.float32)

    step = max(1, len(sy) // 8000)
    sy, sx = sy[::step], sx[::step]
    px = xn[sy, sx]
    py = yn[sy, sx]
    A = np.stack([np.ones_like(px), px, py, px * px, px * py, py * py], axis=1)
    A_full = np.stack([np.ones_like(xn), xn, yn, xn * xn, xn * yn, yn * yn], axis=-1)

    bg_est = np.zeros((h, w, 3), dtype=np.float32)
    for c in range(3):
        coef, *_ = np.linalg.lstsq(A, img_bgr[sy, sx, c].astype(np.float32), rcond=None)
        bg_est[:, :, c] = np.clip(np.tensordot(A_full, coef, axes=([2], [0])), 0, 255)
    return bg_est


def inpaint_ring_bg(img_bgr: np.ndarray, mask_u8: np.ndarray) -> np.ndarray:
    """Estimate smooth local background under a gradient backdrop object via dilated inpaint."""
    dil = cv2.dilate(mask_u8, np.ones((15, 15), np.uint8))
    bg = cv2.inpaint(img_bgr, dil, 12, cv2.INPAINT_TELEA)
    bg = cv2.GaussianBlur(bg.astype(np.float32), (31, 31), 0)
    return bg


def extract_glass_layer(
    img_bgr: np.ndarray,
    mask_float: np.ndarray,
    bg_est: np.ndarray,
    base_opacity: float = 0.24,
    gain_diff: float = 2.8,
    gain_sat: float = 2.5,
    preserve_cobalt: bool = True,
) -> np.ndarray:
    """Physical optical glass un-premultiplication matting with cobalt ink preservation."""
    img_f = img_bgr.astype(np.float32)
    diff = np.max(np.abs(img_f - bg_est), axis=2) / 255.0
    sat = (np.max(img_f, axis=2) - np.min(img_f, axis=2)) / 255.0

    # Emphasize luminous bright bevels & dark refractive edges relative to local backdrop
    alpha = mask_float * np.clip(base_opacity + diff * gain_diff + sat * gain_sat, 0.0, 1.0)

    if preserve_cobalt:
        b, g, r = img_f[:, :, 0], img_f[:, :, 1], img_f[:, :, 2]
        cobalt = (mask_float > 0.2) & ((b - r) > 34)
        alpha = np.where(cobalt, np.maximum(alpha, 0.98 * mask_float), alpha)
        bright_rim = (mask_float > 0.35) & ((np.max(img_f, axis=2) - np.max(bg_est, axis=2)) > 36)
        alpha = np.where(bright_rim, np.maximum(alpha, np.clip(0.55 + diff * 1.4, 0.0, 0.98)), alpha)

    alpha = np.clip(alpha, 0.0, 1.0)
    denom = np.maximum(alpha[:, :, None], 0.14)
    fg = (img_f - (1.0 - alpha[:, :, None]) * bg_est) / denom
    # Soften extreme low-alpha clamping noise while keeping highlights luminous
    fg = np.clip(fg, 0.0, 255.0)
    rgba_bgr = fg.astype(np.uint8)
    rgba = cv2.cvtColor(rgba_bgr, cv2.COLOR_BGR2RGBA)
    rgba[:, :, 3] = np.clip(alpha * 255.0, 0, 255).astype(np.uint8)
    return rgba


def save_tight_layer(rgba: np.ndarray, name: str, pad: int = 8) -> dict:
    """Tightly crop transparent RGBA canvas to non-empty bbox + normalize coordinates for Three.js."""
    alpha = rgba[:, :, 3]
    ys, xs = np.where(alpha > 4)
    if len(ys) == 0:
        raise RuntimeError(f'Empty alpha mask for {name}')
    h_img, w_img = rgba.shape[:2]
    x1 = max(0, int(xs.min()) - pad)
    y1 = max(0, int(ys.min()) - pad)
    x2 = min(w_img, int(xs.max()) + pad + 1)
    y2 = min(h_img, int(ys.max()) + pad + 1)

    crop = rgba[y1:y2, x1:x2]
    out_path = OUT_DIR / f'{name}.webp'
    Image.fromarray(crop, 'RGBA').save(out_path, 'WEBP', quality=90, method=5)

    cw = x2 - x1
    ch = y2 - y1
    cx = ((x1 + x2) * 0.5) / w_img
    cy = ((y1 + y2) * 0.5) / h_img
    return {
        'url': f'./assets/cinema/layered/{name}.webp',
        'cx': round(cx, 5),
        'cy': round(cy, 5),
        'w': round(cw / w_img, 5),
        'h': round(ch / h_img, 5),
        'px': [x1, y1, cw, ch],
    }


def make_ellipse_roi_mask(shape_hw, cx, cy, rx, ry, angle_deg=0.0):
    m = np.zeros(shape_hw, dtype=np.uint8)
    cv2.ellipse(m, (int(round(cx)), int(round(cy))), (int(round(rx)), int(round(ry))), angle_deg, 0, 360, 255, -1)
    return m


def run_grabcut_clean(
    img_bgr: np.ndarray,
    roi_rect,
    sure_fg_mask=None,
    sure_bg_mask=None,
    blur_k=5,
    close_k=15,
    hp_thresh=14,
    convex_bridge=False,
    allow_bottom_right_exit=False,
) -> np.ndarray:
    """Clean GrabCut segmentation inside an ROI rect (x1, y1, x2, y2), returning float [0,1] mask."""
    h, w = img_bgr.shape[:2]
    x1, y1, x2, y2 = roi_rect
    x1, y1 = max(0, x1), max(0, y1)
    x2, y2 = min(w, x2), min(h, y2)

    sub = img_bgr[y1:y2, x1:x2]
    sh, sw = sub.shape[:2]
    gc_mask = np.full((sh, sw), cv2.GC_PR_BGD, dtype=np.uint8)
    gray = cv2.cvtColor(sub, cv2.COLOR_BGR2GRAY)
    blur = cv2.GaussianBlur(gray, (121, 121), 0)
    hp = cv2.absdiff(gray, blur)
    edges = cv2.Canny(gray, 16, 55)
    seed_fg = cv2.morphologyEx(
        ((hp > hp_thresh) | (edges > 0)).astype(np.uint8),
        cv2.MORPH_CLOSE,
        np.ones((close_k, close_k), np.uint8),
    )
    if convex_bridge:
        cnts, _ = cv2.findContours(seed_fg, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        big = [c for c in cnts if cv2.contourArea(c) > 80]
        if big:
            all_pts = np.vstack(big)
            hull = cv2.convexHull(all_pts)
            hull_mask = np.zeros_like(seed_fg)
            cv2.drawContours(hull_mask, [hull], -1, 1, -1)
            gc_mask[hull_mask > 0] = cv2.GC_PR_FGD
            # Erode hull strongly for sure-bg outside hull
            dil_hull = cv2.dilate(hull_mask, np.ones((15, 15), np.uint8))
            gc_mask[dil_hull == 0] = cv2.GC_BGD

    gc_mask[seed_fg > 0] = cv2.GC_PR_FGD

    # Outer borders are sure background EXCEPT bottom/right where a glass wrist/forearm exits frame
    gc_mask[:6, :] = cv2.GC_BGD
    gc_mask[:, :6] = cv2.GC_BGD
    if not allow_bottom_right_exit:
        gc_mask[-6:, :] = cv2.GC_BGD
        gc_mask[:, -6:] = cv2.GC_BGD
    else:
        # Mark upper-right & bottom-left frame borders outside limb as background
        gc_mask[:int(sh * 0.45), -6:] = cv2.GC_BGD
        gc_mask[-6:, :int(sw * 0.55)] = cv2.GC_BGD

    if sure_fg_mask is not None:
        sub_fg = sure_fg_mask[y1:y2, x1:x2] > 0
        gc_mask[sub_fg] = cv2.GC_FGD
    if sure_bg_mask is not None:
        sub_bg = sure_bg_mask[y1:y2, x1:x2] > 0
        gc_mask[sub_bg] = cv2.GC_BGD

    bgd = np.zeros((1, 65), np.float64)
    fgd = np.zeros((1, 65), np.float64)
    cv2.grabCut(sub, gc_mask, None, bgd, fgd, 5, cv2.GC_INIT_WITH_MASK)

    bin_sub = np.where((gc_mask == cv2.GC_FGD) | (gc_mask == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)
    bin_sub = cv2.morphologyEx(bin_sub, cv2.MORPH_CLOSE, np.ones((close_k, close_k), np.uint8))
    if convex_bridge:
        cnts, _ = cv2.findContours(bin_sub, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        big = [c for c in cnts if cv2.contourArea(c) > 200]
        filled = np.zeros_like(bin_sub)
        if big:
            hull = cv2.convexHull(np.vstack(big))
            cv2.drawContours(filled, [hull], -1, 255, -1)
    else:
        contours, _ = cv2.findContours(bin_sub, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        filled = np.zeros_like(bin_sub)
        for cnt in contours:
            if cv2.contourArea(cnt) > 120:
                cv2.drawContours(filled, [cnt], -1, 255, -1)

    full = np.zeros((h, w), dtype=np.uint8)
    full[y1:y2, x1:x2] = filled
    if blur_k > 1:
        f = cv2.GaussianBlur(full.astype(np.float32) / 255.0, (blur_k, blur_k), 0)
    else:
        f = full.astype(np.float32) / 255.0
    return f


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    SCRATCH.mkdir(parents=True, exist_ok=True)
    MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)

    # 1. Backdrops (resize cleanly to 1920x1080)
    bg_studio = cv2.resize(cv2.imread(str(ART / 'layered_bg_studio_1797615513860.jpg')), (W, H), interpolation=cv2.INTER_LANCZOS4)
    bg_window = cv2.resize(cv2.imread(str(ART / 'layered_bg_window_1797615514795.jpg')), (W, H), interpolation=cv2.INTER_LANCZOS4)
    Image.fromarray(cv2.cvtColor(bg_studio, cv2.COLOR_BGR2RGB)).save(OUT_DIR / 'bg-studio.webp', 'WEBP', quality=88)
    Image.fromarray(cv2.cvtColor(bg_window, cv2.COLOR_BGR2RGB)).save(OUT_DIR / 'bg-window.webp', 'WEBP', quality=88)
    print('[layers] Exported bg-studio.webp & bg-window.webp')

    manifest = {
        'backdrops': {
            'studio': './assets/cinema/layered/bg-studio.webp',
            'window': './assets/cinema/layered/bg-window.webp',
        },
        'layers': {},
    }

    # ==================== ACT 01: TOUCH ====================
    p01 = cv2.imread(str(PLATES / '01-touch.png'))
    diff01 = np.max(np.abs(p01.astype(np.float32) - bg_studio.astype(np.float32)), axis=2)
    edges01 = cv2.Canny(cv2.cvtColor(p01, cv2.COLOR_BGR2GRAY), 20, 60)
    raw01 = ((diff01 > 11) | (edges01 > 0)).astype(np.uint8) * 255
    raw01 = cv2.morphologyEx(raw01, cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8))

    # Split cleanly into Droplet ROI vs Hand ROI (keep bottom edge flush at H)
    drop_roi = make_ellipse_roi_mask((H, W), 1564, 244, 96, 152)
    # GrabCut refinement for ultra-crisp silhouette on both
    hand01_mask = raw01.copy()
    hand01_mask[drop_roi > 0] = 0
    num, labels, stats, _ = cv2.connectedComponentsWithStats((hand01_mask > 0).astype(np.uint8))
    clean_hand01 = np.zeros((H, W), dtype=np.uint8)
    for i in range(1, num):
        if stats[i, cv2.CC_STAT_AREA] > 5000:
            clean_hand01[labels == i] = 255
    contours, _ = cv2.findContours(clean_hand01, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    filled_h01 = np.zeros_like(clean_hand01)
    cv2.drawContours(filled_h01, contours, -1, 255, -1)
    bg01_hand = inpaint_ring_bg(p01, filled_h01)
    h01_alpha = cv2.GaussianBlur(filled_h01.astype(np.float32) / 255.0, (5, 5), 0)
    manifest['layers']['01-hand'] = save_tight_layer(
        extract_glass_layer(p01, h01_alpha, bg01_hand, base_opacity=0.34, gain_diff=2.9, gain_sat=2.8),
        '01-hand',
    )

    drop01_raw = cv2.bitwise_and(raw01, drop_roi)
    contours, _ = cv2.findContours(drop01_raw, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    filled_d01 = np.zeros_like(drop01_raw)
    if contours:
        largest = max(contours, key=cv2.contourArea)
        cv2.drawContours(filled_d01, [largest], -1, 255, -1)
    bg01_drop = inpaint_ring_bg(p01, filled_d01)
    d01_alpha = cv2.GaussianBlur(filled_d01.astype(np.float32) / 255.0, (5, 5), 0)
    manifest['layers']['01-droplet'] = save_tight_layer(
        extract_glass_layer(p01, d01_alpha, bg01_drop, base_opacity=0.26, gain_diff=3.0, gain_sat=3.2),
        '01-droplet',
    )
    print('[layers] Extracted Act 01 (01-hand, 01-droplet)')

    # ==================== ACT 02: SHAPE ====================
    # Align generated mid & bot plates onto identical geometry (02-shape.png scale, center x=1315)
    TARGET_W = 755

    def load_uniform_plate(path: Path):
        img = cv2.imread(str(path))
        bg = fit_bg_plane(img, np.zeros(img.shape[:2], dtype=np.uint8))
        diff = np.max(np.abs(img.astype(np.float32) - bg), axis=2)
        edges = cv2.Canny(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY), 18, 55)
        m = ((diff > 8.5) | (edges > 0)).astype(np.uint8) * 255
        m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((19, 19), np.uint8))
        # Largest connected component
        num, labels, stats, _ = cv2.connectedComponentsWithStats((m > 0).astype(np.uint8))
        best = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
        clean = (labels == best).astype(np.uint8) * 255
        contours, _ = cv2.findContours(clean, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        filled = np.zeros_like(clean)
        cv2.drawContours(filled, contours, -1, 255, -1)
        x, y, bw, bh = cv2.boundingRect(filled)
        # Re-fit bg strictly outside dilated filled mask
        bg = fit_bg_plane(img, filled)
        rgba = extract_glass_layer(img, cv2.GaussianBlur(filled.astype(np.float32)/255.0, (5,5), 0), bg, base_opacity=0.16, gain_diff=3.2, gain_sat=3.0)
        crop = rgba[max(0, y-6):min(img.shape[0], y+bh+6), max(0, x-6):min(img.shape[1], x+bw+6)]
        scale = TARGET_W / float(crop.shape[1])
        new_h = int(round(crop.shape[0] * scale))
        resized = cv2.resize(crop, (TARGET_W, new_h), interpolation=cv2.INTER_LANCZOS4)
        return resized

    mid_crop = load_uniform_plate(ART / 'layered_02_plate_mid_1797615515947.jpg')
    bot_crop = load_uniform_plate(ART / 'layered_02_plate_bot_1797615523700.jpg')

    # Synthesize 02-plate-top on exact bot_crop geometry (crystal clear neutral bevel + glowing orbit ring + real cobalt bead)
    top_crop = bot_crop.copy().astype(np.float32)
    # Desaturate internal blue tint on clear top glass slab -> neutral crystalline silver/white specular
    lum = 0.114 * top_crop[:, :, 2] + 0.587 * top_crop[:, :, 1] + 0.299 * top_crop[:, :, 0]
    for c in range(3):
        top_crop[:, :, c] = top_crop[:, :, c] * 0.15 + lum * 0.85
    # Boost alpha slightly along bright white bevel edges, lower misty center
    top_crop[:, :, 3] = np.where(top_crop[:, :, 3] > 20, np.clip(top_crop[:, :, 3] * 0.78 + lum * 0.12, 0, 255), top_crop[:, :, 3])
    top_rgba = np.clip(top_crop, 0, 255).astype(np.uint8)

    # Draw 4x supersampled glowing elliptical orbit ring aligned to top diamond face
    th, tw = top_rgba.shape[:2]
    ss = 4
    ring_ss = np.zeros((th * ss, tw * ss, 4), dtype=np.uint8)
    rcx, rcy = int(tw * ss * 0.50), int(th * ss * 0.48)
    rrx, rry = int(tw * ss * 0.275), int(th * ss * 0.24)
    cv2.ellipse(ring_ss, (rcx, rcy), (rrx, rry), -3.0, 0, 360, (255, 255, 255, 240), 11, cv2.LINE_AA)
    ring_1x = cv2.resize(ring_ss, (tw, th), interpolation=cv2.INTER_AREA)
    # Soft additive glow around orbit ring
    glow = cv2.GaussianBlur(ring_1x[:, :, 3].astype(np.float32), (17, 17), 0) * 0.42
    for c in range(3):
        top_rgba[:, :, c] = np.clip(top_rgba[:, :, c].astype(np.float32) + (ring_1x[:, :, 3].astype(np.float32) + glow) * 0.75, 0, 255).astype(np.uint8)
    top_rgba[:, :, 3] = np.clip(np.maximum(top_rgba[:, :, 3].astype(np.float32), ring_1x[:, :, 3].astype(np.float32) + glow * 0.6), 0, 255).astype(np.uint8)

    # Crop real glossy cobalt sphere from 02-shape.png (x~1500, y~375) and place on right curve of orbit ring!
    p02 = cv2.imread(str(PLATES / '02-shape.png'))
    b2, g2, r2 = p02[:, :, 0].astype(int), p02[:, :, 1].astype(int), p02[:, :, 2].astype(int)
    # Find compact cobalt bead component specifically around x=1440..1555, y=330..415
    roi_bead = np.zeros((H, W), dtype=np.uint8)
    roi_bead[330:415, 1440:1555] = ((b2[330:415, 1440:1555] - r2[330:415, 1440:1555]) > 45).astype(np.uint8) * 255
    num_b, lbl_b, st_b, _ = cv2.connectedComponentsWithStats((roi_bead > 0).astype(np.uint8))
    if num_b > 1:
        best_b = 1 + int(np.argmax(st_b[1:, cv2.CC_STAT_AREA]))
        bx0, by0, bw0, bh0, _ = st_b[best_b]
        bx_c, by_c = bx0 + bw0 // 2, by0 + bh0 // 2
        brad = int(np.clip(max(bw0, bh0) * 0.56, 18, 34))
        patch = p02[by_c - brad:by_c + brad, bx_c - brad:bx_c + brad].copy()
        pm_u8 = np.zeros((patch.shape[0], patch.shape[1]), dtype=np.uint8)
        cv2.circle(pm_u8, (brad, brad), int(brad * 0.86), 255, -1)
        pm = cv2.GaussianBlur(pm_u8.astype(np.float32) / 255.0, (5, 5), 0)
        # Align cobalt sphere onto right curve of elliptical orbit ring
        ang_rad = math.radians(16.0)
        tx = int(round(tw * 0.50 + tw * 0.275 * math.cos(ang_rad)))
        ty = int(round(th * 0.48 + th * 0.24 * math.sin(ang_rad)))
        patch_rgb = cv2.cvtColor(patch, cv2.COLOR_BGR2RGBA)
        ph_b, pw_b = patch_rgb.shape[:2]
        y0 = max(0, min(th - ph_b, ty - ph_b // 2))
        x0 = max(0, min(tw - pw_b, tx - pw_b // 2))
        roi_t = top_rgba[y0:y0+ph_b, x0:x0+pw_b].astype(np.float32)
        ma = pm[:, :, None]
        roi_t[:, :, :3] = roi_t[:, :, :3] * (1.0 - ma) + patch_rgb[:, :, :3].astype(np.float32) * ma
        roi_t[:, :, 3] = np.maximum(roi_t[:, :, 3], pm * 255.0)
        top_rgba[y0:y0+ph_b, x0:x0+pw_b] = np.clip(roi_t, 0, 255).astype(np.uint8)

    # Save the 3 centered Act 02 plates at composed stage positions (cx=0.688, cy=0.33 / 0.48 / 0.65)
    def save_placed_crop(crop_rgba: np.ndarray, name: str, cx_px: int, cy_px: int) -> dict:
        ch_c, cw_c = crop_rgba.shape[:2]
        out_path = OUT_DIR / f'{name}.webp'
        Image.fromarray(crop_rgba, 'RGBA').save(out_path, 'WEBP', quality=90, method=5)
        return {
            'url': f'./assets/cinema/layered/{name}.webp',
            'cx': round(cx_px / W, 5),
            'cy': round(cy_px / H, 5),
            'w': round(cw_c / W, 5),
            'h': round(ch_c / H, 5),
            'px': [cx_px - cw_c // 2, cy_px - ch_c // 2, cw_c, ch_c],
        }

    manifest['layers']['02-plate-top'] = save_placed_crop(top_rgba, '02-plate-top', 1315, 348)
    manifest['layers']['02-plate-mid'] = save_placed_crop(mid_crop, '02-plate-mid', 1315, 518)
    manifest['layers']['02-plate-bot'] = save_placed_crop(bot_crop, '02-plate-bot', 1315, 706)

    # 02-lens-ring: Extract right tilted circular glass lens cleanly from 02-shape.png
    # Outer edge points on right clean half -> fit exact rotated ellipse!
    gray02 = cv2.cvtColor(p02, cv2.COLOR_BGR2GRAY)
    hp02 = cv2.absdiff(gray02, cv2.GaussianBlur(gray02, (121, 121), 0))
    ed02 = cv2.Canny(gray02, 24, 72)
    lens_roi_raw = ((hp02 > 14) | (ed02 > 0)).astype(np.uint8)
    # Inspect clean right side (x > 1620, y 440..880) & top/bottom arcs (x 1520..1790) to fit exact outer ellipse
    pts_y, pts_x = np.where((ed02 > 0) & (np.arange(W)[None, :] > 1580) & (np.arange(H)[:, None] > 435) & (np.arange(H)[:, None] < 890))
    # Keep outermost contour using hull on upper/right/lower clean zone
    clean_zone = np.zeros((H, W), dtype=np.uint8)
    clean_zone[445:885, 1625:1795] = lens_roi_raw[445:885, 1625:1795]
    # Also include top crown & bottom crown away from stacked plates
    clean_zone[445:515, 1550:1770] = lens_roi_raw[445:515, 1550:1770]
    clean_zone[805:885, 1550:1770] = lens_roi_raw[805:885, 1550:1770]
    # Mirror-estimated ellipse centered around tilted disc (cx=1616, cy=664) if insufficient points, else fitEllipse
    # Fit outer boundary points of right arc
    pts_list = []
    for yy in range(445, 885, 2):
        xs_row = np.where(clean_zone[yy, 1540:1800] > 0)[0]
        if len(xs_row):
            pts_list.append([1540 + int(xs_row.max()), yy])
    pts_arr = np.array(pts_list, dtype=np.int32)
    if len(pts_arr) >= 20:
        ellipse = cv2.fitEllipse(pts_arr)
        (el_cx, el_cy), (el_w, el_h), el_ang = ellipse
    else:
        el_cx, el_cy, el_w, el_h, el_ang = 1618.0, 666.0, 325.0, 424.0, 14.0

    # Clamp plausible fitted ellipse bounds so minor noise never skews
    el_cx = float(np.clip(el_cx, 1585, 1650))
    el_cy = float(np.clip(el_cy, 645, 685))
    el_w = float(np.clip(el_w, 295, 345))
    el_h = float(np.clip(el_h, 405, 445))

    outer_m = make_ellipse_roi_mask((H, W), el_cx, el_cy, el_w * 0.5, el_h * 0.5, el_ang)
    inner_m = make_ellipse_roi_mask((H, W), el_cx + 4, el_cy - 2, el_w * 0.5 - 26, el_h * 0.5 - 28, el_ang)
    rim_m = cv2.bitwise_and(outer_m, cv2.bitwise_not(inner_m))

    # Extract true prismatic glass lens rim from p02 cleanly
    bg02_ring = inpaint_ring_bg(p02, outer_m)
    outer_f = cv2.GaussianBlur(outer_m.astype(np.float32) / 255.0, (5, 5), 0)
    lens_rgba = extract_glass_layer(p02, outer_f, bg02_ring, base_opacity=0.14, gain_diff=3.2, gain_sat=3.5)

    # Clean interior face of lens (inside inner_m) so ZERO plate overlap ghosts appear inside glass interior!
    inner_f = cv2.GaussianBlur(inner_m.astype(np.float32) / 255.0, (15, 15), 0)
    ys_l, xs_l = np.mgrid[0:H, 0:W]
    grad_face = np.clip(0.55 + 0.45 * np.sin((xs_l - el_cx) * 0.011 - (ys_l - el_cy) * 0.009), 0.15, 1.0)
    clean_face_rgb = np.zeros((H, W, 3), dtype=np.float32)
    clean_face_rgb[:, :, 0] = 232 + 22 * grad_face
    clean_face_rgb[:, :, 1] = 240 + 15 * grad_face
    clean_face_rgb[:, :, 2] = 248 + 7 * grad_face
    clean_face_a = (30.0 + 36.0 * grad_face) * outer_f
    for c in range(3):
        lens_rgba[:, :, c] = np.clip(
            lens_rgba[:, :, c].astype(np.float32) * (1.0 - inner_f * 0.94) + clean_face_rgb[:, :, c] * (inner_f * 0.94),
            0, 255
        ).astype(np.uint8)
    lens_rgba[:, :, 3] = np.clip(
        lens_rgba[:, :, 3].astype(np.float32) * (1.0 - inner_f) + clean_face_a * inner_f,
        0, 255
    ).astype(np.uint8)

    # Clean narrow left bevel overlap zone (x < 1515, 535 < y < 785) using bright optical specular bevel polish
    left_fix = (outer_f > 0.2) & (inner_f < 0.85) & (xs_l < 1505) & (ys_l > 530) & (ys_l < 785)
    lens_rgba[:, :, 0] = np.where(left_fix, np.maximum(lens_rgba[:, :, 0], 222), lens_rgba[:, :, 0])
    lens_rgba[:, :, 1] = np.where(left_fix, np.maximum(lens_rgba[:, :, 1], 228), lens_rgba[:, :, 1])
    lens_rgba[:, :, 2] = np.where(left_fix, np.maximum(lens_rgba[:, :, 2], 238), lens_rgba[:, :, 2])
    lens_rgba[:, :, 3] = np.where(left_fix, np.clip(lens_rgba[:, :, 3].astype(np.float32) * 0.65 + 75, 0, 230).astype(np.uint8), lens_rgba[:, :, 3])

    manifest['layers']['02-lens-ring'] = save_tight_layer(lens_rgba, '02-lens-ring')
    print('[layers] Extracted Act 02 (plates + aligned orb + circular lens)')

    # ==================== ACT 03: TOWER ====================
    p03 = cv2.imread(str(PLATES / '03-tower.png'))
    g03 = cv2.cvtColor(p03, cv2.COLOR_BGR2GRAY)
    hp03 = cv2.absdiff(g03, cv2.GaussianBlur(g03, (91, 91), 0))
    # Explicitly seed thin finial spire (x=1235..1255, y=126..220) + bright matte porcelain tiers
    sure_fg_pag = np.zeros((H, W), dtype=np.uint8)
    sure_fg_pag[126:225, 1235:1255] = (hp03[126:225, 1235:1255] > 13).astype(np.uint8) * 255
    sure_fg_pag[225:694, 1135:1350] = (hp03[225:694, 1135:1350] > 18).astype(np.uint8) * 255

    pag_mask_f = run_grabcut_clean(
        p03, (1055, 118, 1435, 700),
        sure_fg_mask=sure_fg_pag,
        blur_k=3,
        close_k=11,
        hp_thresh=9,
    )
    # Hard base cutoff tapering smoothly at y=694 (pagoda octagonal plinth base on top of glass disc)
    ys3 = np.arange(H)[:, None]
    base_cut = np.clip((695.0 - ys3) / 3.0, 0.0, 1.0)
    pag_alpha = np.clip(pag_mask_f * base_cut, 0.0, 1.0)
    pag_rgba = cv2.cvtColor(p03.copy(), cv2.COLOR_BGR2RGBA)
    pag_rgba[:, :, 3] = np.clip(pag_alpha * 255.0, 0, 255).astype(np.uint8)
    manifest['layers']['03-pagoda'] = save_tight_layer(pag_rgba, '03-pagoda')

    # Hand + Empty Disc: cleanly reconstruct smooth continuous circular glass disc top across pagoda footprint!
    p03_clean = p03.copy()
    pag_fp = (pag_alpha > 0.12).astype(np.uint8) * 255
    # Replace ONLY the pagoda column above disc back arc (y < 648, x 1060..1420)
    p03_clean[:648, 1060:1420] = bg_studio[:648, 1060:1420]
    repair_mask = np.zeros((H, W), dtype=np.uint8)
    repair_mask[646:698, 1105:1380] = cv2.dilate(pag_fp[646:698, 1105:1380], np.ones((11, 11), np.uint8))
    p03_clean = cv2.inpaint(p03_clean, repair_mask, 16, cv2.INPAINT_NS)

    # Seed sure foreground on disc ellipse & bottom-right wrist/forearm exit
    sure_fg_hd = np.zeros((H, W), dtype=np.uint8)
    cv2.ellipse(sure_fg_hd, (1242, 696), (225, 36), 0, 0, 360, 255, -1)
    sure_fg_hd[660:1080, 1080:1620] = np.maximum(
        sure_fg_hd[660:1080, 1080:1620],
        (cv2.Canny(cv2.cvtColor(p03_clean[660:1080, 1080:1620], cv2.COLOR_BGR2GRAY), 24, 70) > 0).astype(np.uint8) * 255,
    )
    # Diagonal wrist slab entering bottom-right corner
    cv2.fillConvexPoly(sure_fg_hd, np.array([[1730, 860], [1919, 940], [1919, 1079], [1815, 1079]]), 255)
    sure_bg_hd = np.zeros((H, W), dtype=np.uint8)
    sure_bg_hd[:644, 1055:1415] = 255

    hand_disc_mask = run_grabcut_clean(
        p03_clean, (790, 610, 1920, 1080),
        sure_fg_mask=sure_fg_hd,
        sure_bg_mask=sure_bg_hd,
        blur_k=5,
        close_k=27,
        hp_thresh=9,
        allow_bottom_right_exit=True,
    )
    hand_disc_mask[:644, 1055:1415] = 0.0
    bg03_hd = inpaint_ring_bg(p03_clean, (hand_disc_mask > 0.15).astype(np.uint8) * 255)
    manifest['layers']['03-hand-disc'] = save_tight_layer(
        extract_glass_layer(p03_clean, hand_disc_mask, bg03_hd, base_opacity=0.34, gain_diff=2.9, gain_sat=2.8, preserve_cobalt=False),
        '03-hand-disc',
    )
    print('[layers] Extracted Act 03 (03-pagoda, 03-hand-disc)')

    # ==================== ACT 04: MEMORY ====================
    p04 = cv2.imread(str(PLATES / '04-memory.png'))
    films_bg = np.zeros((H, W), dtype=np.uint8)
    films_bg[435:, 1218:] = 255
    act04_rois = {
        '04-lens-films': ((895, 130, 1264, 615), 0.22, True, films_bg),
        '04-lens-awards': ((1355, 195, 1760, 635), 0.22, True, None),
        '04-lens-talks': ((1085, 635, 1615, 990), 0.22, True, None),
        '04-droplet': ((1228, 442, 1392, 622), 0.26, False, None),
    }
    for name, (rect, base_op, use_convex, extra_bg) in act04_rois.items():
        m = run_grabcut_clean(
            p04, rect,
            sure_bg_mask=extra_bg,
            blur_k=5,
            close_k=31 if use_convex else 15,
            hp_thresh=8 if use_convex else 13,
            convex_bridge=use_convex,
        )
        bg04 = inpaint_ring_bg(p04, (m > 0.15).astype(np.uint8) * 255)
        manifest['layers'][name] = save_tight_layer(
            extract_glass_layer(p04, m, bg04, base_opacity=base_op, gain_diff=3.0, gain_sat=3.2),
            name,
        )
    print('[layers] Extracted Act 04 (droplet + 3 independent optical lenses)')

    # ==================== ACT 05: CREATE ====================
    p05 = cv2.imread(str(PLATES / '05-create.png'))
    d05_mask = run_grabcut_clean(p05, (1150, 412, 1298, 612), blur_k=5, close_k=15, hp_thresh=11)
    drop05_roi = make_ellipse_roi_mask((H, W), 1226, 512, 62, 102)
    d05_mask = d05_mask * (cv2.GaussianBlur(drop05_roi.astype(np.float32) / 255.0, (7, 7), 0))
    bg05_d = inpaint_ring_bg(p05, (d05_mask > 0.15).astype(np.uint8) * 255)
    manifest['layers']['05-droplet'] = save_tight_layer(
        extract_glass_layer(p05, d05_mask, bg05_d, base_opacity=0.28, gain_diff=3.0, gain_sat=3.4),
        '05-droplet',
    )

    p05_no_drop = cv2.inpaint(p05, cv2.dilate((d05_mask > 0.18).astype(np.uint8) * 255, np.ones((7, 7), np.uint8)), 10, cv2.INPAINT_TELEA)
    # Build solid finger & palm silhouette strictly from p05 high-pass + Canny (never bg_window diff which catches shifted window mullions)
    g05 = cv2.cvtColor(p05_no_drop, cv2.COLOR_BGR2GRAY)
    hp05 = cv2.absdiff(g05, cv2.GaussianBlur(g05, (101, 101), 0))
    ed05 = cv2.Canny(g05, 18, 56)
    rim05 = cv2.morphologyEx(((hp05 > 9) | (ed05 > 0)).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((23, 23), np.uint8))

    sure_bg_h05 = np.zeros((H, W), dtype=np.uint8)
    sure_bg_h05[:210, :] = 255
    sure_bg_h05[:, :760] = 255
    # Exclude background studio window zone cleanly right & above thumb + forearm contour
    cv2.fillConvexPoly(sure_bg_h05, np.array([[1435, 210], [1919, 210], [1919, 860], [1665, 675], [1505, 455]]), 255)
    # Clear stray under-wrist wedge below bottom forearm edge on lower-right
    cv2.fillConvexPoly(sure_bg_h05, np.array([[1200, 975], [1660, 995], [1680, 1079], [1200, 1079]]), 255)

    rim05[sure_bg_h05 > 0] = 0
    rim05_fill = np.zeros_like(rim05)
    cnts05, _ = cv2.findContours(rim05, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    for c in cnts05:
        if cv2.contourArea(c) > 600:
            cv2.drawContours(rim05_fill, [c], -1, 255, -1)

    sure_fg_h05 = np.zeros((H, W), dtype=np.uint8)
    b5, g5, r5 = p05_no_drop[:, :, 0].astype(int), p05_no_drop[:, :, 1].astype(int), p05_no_drop[:, :, 2].astype(int)
    sure_fg_h05[560:950, 1050:1550] = ((b5[560:950, 1050:1550] - r5[560:950, 1050:1550]) > 24).astype(np.uint8) * 255
    eroded_hand = cv2.erode(rim05_fill, np.ones((9, 9), np.uint8))
    sure_fg_h05[235:980, 795:1650] = np.maximum(sure_fg_h05[235:980, 795:1650], eroded_hand[235:980, 795:1650])
    cv2.fillConvexPoly(sure_fg_h05, np.array([[1560, 780], [1919, 930], [1919, 1079], [1690, 1079]]), 255)
    sure_fg_h05[sure_bg_h05 > 0] = 0

    h05_mask = run_grabcut_clean(
        p05_no_drop, (775, 215, 1920, 1080),
        sure_fg_mask=sure_fg_h05,
        sure_bg_mask=sure_bg_h05,
        blur_k=5,
        close_k=27,
        hp_thresh=7,
        allow_bottom_right_exit=True,
    )
    h05_mask[sure_bg_h05 > 0] = 0.0
    bg05_h = inpaint_ring_bg(p05_no_drop, (h05_mask > 0.15).astype(np.uint8) * 255)
    manifest['layers']['05-hand'] = save_tight_layer(
        extract_glass_layer(p05_no_drop, h05_mask, bg05_h, base_opacity=0.34, gain_diff=2.8, gain_sat=4.0),
        '05-hand',
    )
    print('[layers] Extracted Act 05 (05-droplet, 05-hand)')

    # Write JS manifest
    MANIFEST_PATH.write_text(
        f'export const LAYER_MANIFEST = {json.dumps(manifest, indent=2, ensure_ascii=False)};\n',
        encoding='utf-8',
    )

    # ==================== VISUAL QC CONTACT SHEETS ====================
    # Sheet 1: Dark checkerboard with every extracted layer!
    tile_w, tile_h = 460, 270
    cols = 4
    names_list = list(manifest['layers'].keys())
    rows = math.ceil(len(names_list) / cols)
    qc_dark = np.zeros((rows * tile_h, cols * tile_w, 3), dtype=np.uint8)
    # Checkerboard pattern
    cb_y, cb_x = np.mgrid[0:tile_h, 0:tile_w]
    checker = (((cb_x // 16) + (cb_y // 16)) % 2) * 18 + 26
    checker_rgb = np.stack([checker, checker + 2, checker + 6], axis=-1).astype(np.uint8)

    for idx, lname in enumerate(names_list):
        r_idx, c_idx = divmod(idx, cols)
        y0, x0 = r_idx * tile_h, c_idx * tile_w
        tile = checker_rgb.copy()
        rgba = np.array(Image.open(OUT_DIR / f'{lname}.webp').convert('RGBA'))
        lh, lw = rgba.shape[:2]
        scale = min((tile_w - 28) / float(lw), (tile_h - 46) / float(lh))
        nw, nh = max(1, int(lw * scale)), max(1, int(lh * scale))
        rsz = cv2.resize(rgba, (nw, nh), interpolation=cv2.INTER_AREA)
        oy = (tile_h - 24 - nh) // 2 + 24
        ox = (tile_w - nw) // 2
        a = rsz[:, :, 3:4].astype(np.float32) / 255.0
        tile[oy:oy+nh, ox:ox+nw] = np.clip(
            tile[oy:oy+nh, ox:ox+nw].astype(np.float32) * (1 - a) + rsz[:, :, :3].astype(np.float32) * a,
            0, 255
        ).astype(np.uint8)
        tile_bgr = cv2.cvtColor(tile, cv2.COLOR_RGB2BGR)
        cv2.putText(tile_bgr, lname, (12, 22), cv2.FONT_HERSHEY_SIMPLEX, 0.62, (220, 234, 255), 1, cv2.LINE_AA)
        qc_dark[y0:y0+tile_h, x0:x0+tile_w] = tile_bgr

    cv2.imwrite(str(SCRATCH / 'layered_qc_dark.png'), qc_dark)

    # Sheet 2: All 5 composited acts onto bg-studio / bg-window!
    def composite_act(bg_bgr, layer_names):
        canvas = cv2.cvtColor(bg_bgr, cv2.COLOR_BGR2RGB).astype(np.float32)
        for ln in layer_names:
            meta = manifest['layers'][ln]
            rgba = np.array(Image.open(OUT_DIR / f'{ln}.webp').convert('RGBA')).astype(np.float32)
            x1, y1, cw_p, ch_p = meta['px']
            # clip cleanly to WxH
            sx1, sy1 = max(0, x1), max(0, y1)
            sx2, sy2 = min(W, x1 + cw_p), min(H, y1 + ch_p)
            sub = rgba[sy1 - y1:sy2 - y1, sx1 - x1:sx2 - x1]
            a = sub[:, :, 3:4] / 255.0
            canvas[sy1:sy2, sx1:sx2] = canvas[sy1:sy2, sx1:sx2] * (1.0 - a) + sub[:, :, :3] * a
        return cv2.cvtColor(np.clip(canvas, 0, 255).astype(np.uint8), cv2.COLOR_RGB2BGR)

    acts_comp = [
        ('Act 01 Touch', composite_act(bg_studio, ['01-hand', '01-droplet'])),
        ('Act 02 Shape', composite_act(bg_studio, ['02-plate-bot', '02-plate-mid', '02-plate-top', '02-lens-ring'])),
        ('Act 03 Tower', composite_act(bg_studio, ['03-hand-disc', '03-pagoda'])),
        ('Act 04 Memory', composite_act(bg_studio, ['04-droplet', '04-lens-films', '04-lens-awards', '04-lens-talks'])),
        ('Act 05 Create', composite_act(bg_window, ['05-hand', '05-droplet'])),
        ('Original 02 Ref', cv2.imread(str(PLATES / '02-shape.png'))),
    ]
    tiles = []
    for title, im in acts_comp:
        sm = cv2.resize(im, (960, 540), interpolation=cv2.INTER_AREA)
        cv2.putText(sm, title, (24, 42), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (255, 255, 255), 2, cv2.LINE_AA)
        tiles.append(sm)
    qc_studio = np.vstack([
        np.hstack([tiles[0], tiles[1]]),
        np.hstack([tiles[2], tiles[3]]),
        np.hstack([tiles[4], tiles[5]]),
    ])
    cv2.imwrite(str(SCRATCH / 'layered_qc_studio.png'), qc_studio)
    print(f'[layers] Done! Wrote manifest & QC sheets to {SCRATCH}')


if __name__ == '__main__':
    main()
