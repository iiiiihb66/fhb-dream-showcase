#!/usr/bin/env python3
"""Extract 8-act 2.5D transparent RGBA layers and QC contact sheets for 《造物》V2 · 分镜 D 终极 8 幕分层穿塔版."""

import json
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

ROOT = Path('/Users/fuhongbo/.codex/worktrees/zaowu-d-layered/dream-showcase')
ART = Path('/Users/fuhongbo/.gemini/antigravity/brain/f1f3a6d1-52fa-4984-884b-9afb905f95c0')
PLATES = Path('/Users/fuhongbo/Downloads/同步空间/work/ui部门/ui web/交付物/造物_V2_分镜D终极母片与Flow提示词/母片')
SCRATCH = ART / 'scratch'
OUT_DIR = ROOT / 'public/assets/cinema/d8-layered'
MANIFEST_PATH = ROOT / 'src/data/d8LayerManifest.js'

W, H = 1920, 1080


def fit_bg_plane(img_bgr: np.ndarray, mask_fg: np.ndarray) -> np.ndarray:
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
    px, py = xn[sy, sx], yn[sy, sx]
    A = np.stack([np.ones_like(px), px, py, px * px, px * py, py * py], axis=1)
    A_full = np.stack([np.ones_like(xn), xn, yn, xn * xn, xn * yn, yn * yn], axis=-1)
    bg_est = np.zeros((h, w, 3), dtype=np.float32)
    for c in range(3):
        coef, *_ = np.linalg.lstsq(A, img_bgr[sy, sx, c].astype(np.float32), rcond=None)
        bg_est[:, :, c] = np.clip(np.tensordot(A_full, coef, axes=([2], [0])), 0, 255)
    return bg_est


def inpaint_ring_bg(img_bgr: np.ndarray, mask_u8: np.ndarray) -> np.ndarray:
    dil = cv2.dilate(mask_u8, np.ones((15, 15), np.uint8))
    bg = cv2.inpaint(img_bgr, dil, 14, cv2.INPAINT_TELEA)
    return cv2.GaussianBlur(bg.astype(np.float32), (31, 31), 0)


def lab_color_transfer(src_bgr, ref_bgr, strength=0.9, ref_mask=None):
    src_lab = cv2.cvtColor(src_bgr, cv2.COLOR_BGR2LAB).astype(np.float32)
    ref_lab = cv2.cvtColor(ref_bgr, cv2.COLOR_BGR2LAB).astype(np.float32)
    out = src_lab.copy()
    for c in range(3):
        s_ch = src_lab[:, :, c]
        r_ch = ref_lab[:, :, c][ref_mask] if ref_mask is not None else ref_lab[:, :, c]
        s_mean, s_std = s_ch.mean(), max(s_ch.std(), 1e-4)
        r_mean, r_std = r_ch.mean(), max(r_ch.std(), 1e-4)
        mapped = (s_ch - s_mean) * (r_std / s_std) + r_mean
        out[:, :, c] = s_ch * (1.0 - strength) + mapped * strength
    return cv2.cvtColor(np.clip(out, 0, 255).astype(np.uint8), cv2.COLOR_LAB2BGR)


def extract_glass_layer(
    img_bgr: np.ndarray,
    mask_float: np.ndarray,
    bg_est: np.ndarray,
    base_opacity: float = 0.28,
    gain_diff: float = 2.8,
    gain_sat: float = 2.6,
    preserve_cobalt: bool = True,
) -> np.ndarray:
    img_f = img_bgr.astype(np.float32)
    diff = np.max(np.abs(img_f - bg_est), axis=2) / 255.0
    sat = (np.max(img_f, axis=2) - np.min(img_f, axis=2)) / 255.0
    alpha = mask_float * np.clip(base_opacity + diff * gain_diff + sat * gain_sat, 0.0, 1.0)
    if preserve_cobalt:
        b, g, r = img_f[:, :, 0], img_f[:, :, 1], img_f[:, :, 2]
        cobalt = (mask_float > 0.2) & ((b - r) > 32)
        alpha = np.where(cobalt, np.maximum(alpha, 0.98 * mask_float), alpha)
        bright_rim = (mask_float > 0.3) & ((np.max(img_f, axis=2) - np.max(bg_est, axis=2)) > 30)
        alpha = np.where(bright_rim, np.maximum(alpha, np.clip(0.58 + diff * 1.4, 0.0, 0.98)), alpha)
    alpha = np.clip(alpha, 0.0, 1.0)
    denom = np.maximum(alpha[:, :, None], 0.16)
    fg = np.clip((img_f - (1.0 - alpha[:, :, None]) * bg_est) / denom, 0.0, 255.0)
    rgba = cv2.cvtColor(fg.astype(np.uint8), cv2.COLOR_BGR2RGBA)
    rgba[:, :, 3] = np.clip(alpha * 255.0, 0, 255).astype(np.uint8)
    return rgba


def extract_opaque_layer(img_bgr: np.ndarray, mask_float: np.ndarray) -> np.ndarray:
    rgba = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2RGBA)
    rgba[:, :, 3] = np.clip(mask_float * 255.0, 0, 255).astype(np.uint8)
    return rgba


def save_tight_layer(rgba: np.ndarray, name: str, pad: int = 8) -> dict:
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
    cw, ch = x2 - x1, y2 - y1
    return {
        'url': f'./assets/cinema/d8-layered/{name}.webp',
        'cx': round(((x1 + x2) * 0.5) / w_img, 5),
        'cy': round(((y1 + y2) * 0.5) / h_img, 5),
        'w': round(cw / w_img, 5),
        'h': round(ch / h_img, 5),
        'px': [x1, y1, cw, ch],
    }


def save_full_rgb(bgr: np.ndarray, name: str, quality: int = 88) -> str:
    out_path = OUT_DIR / f'{name}.webp'
    Image.fromarray(cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)).save(out_path, 'WEBP', quality=quality, method=5)
    return f'./assets/cinema/d8-layered/{name}.webp'


def save_full_rgba(rgba: np.ndarray, name: str, quality: int = 86) -> dict:
    out_path = OUT_DIR / f'{name}.webp'
    Image.fromarray(rgba, 'RGBA').save(out_path, 'WEBP', quality=quality, method=4)
    return {
        'url': f'./assets/cinema/d8-layered/{name}.webp',
        'cx': 0.5,
        'cy': 0.5,
        'w': 1.0,
        'h': 1.0,
        'px': [0, 0, W, H],
    }


def run_grabcut(
    img_bgr: np.ndarray,
    roi_rect,
    sure_fg_mask=None,
    sure_bg_mask=None,
    blur_k=5,
    close_k=15,
    hp_thresh=12,
    convex_bridge=False,
    allow_bottom_right_exit=False,
    allow_bottom_exit=False,
    allow_left_exit=False,
    allow_top_exit=False,
) -> np.ndarray:
    h, w = img_bgr.shape[:2]
    x1, y1, x2, y2 = max(0, roi_rect[0]), max(0, roi_rect[1]), min(w, roi_rect[2]), min(h, roi_rect[3])
    sub = img_bgr[y1:y2, x1:x2]
    sh, sw = sub.shape[:2]
    gc_mask = np.full((sh, sw), cv2.GC_PR_BGD, dtype=np.uint8)
    gray = cv2.cvtColor(sub, cv2.COLOR_BGR2GRAY)
    blur = cv2.GaussianBlur(gray, (121, 121), 0)
    hp = cv2.absdiff(gray, blur)
    edges = cv2.Canny(gray, 14, 48)
    seed_fg = cv2.morphologyEx(
        ((hp > hp_thresh) | (edges > 0)).astype(np.uint8),
        cv2.MORPH_CLOSE,
        np.ones((close_k, close_k), np.uint8),
    )
    if convex_bridge:
        cnts, _ = cv2.findContours(seed_fg, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        big = [c for c in cnts if cv2.contourArea(c) > 60]
        if big:
            hull = cv2.convexHull(np.vstack(big))
            hull_mask = np.zeros_like(seed_fg)
            cv2.drawContours(hull_mask, [hull], -1, 1, -1)
            gc_mask[hull_mask > 0] = cv2.GC_PR_FGD
            dil_hull = cv2.dilate(hull_mask, np.ones((15, 15), np.uint8))
            gc_mask[dil_hull == 0] = cv2.GC_BGD

    gc_mask[seed_fg > 0] = cv2.GC_PR_FGD

    if not allow_top_exit:
        gc_mask[:5, :] = cv2.GC_BGD
    if not allow_left_exit:
        gc_mask[:, :5] = cv2.GC_BGD
    if not (allow_bottom_exit or allow_bottom_right_exit):
        gc_mask[-5:, :] = cv2.GC_BGD
    if not allow_bottom_right_exit:
        gc_mask[:, -5:] = cv2.GC_BGD

    if sure_fg_mask is not None:
        gc_mask[sure_fg_mask[y1:y2, x1:x2] > 0] = cv2.GC_FGD
    if sure_bg_mask is not None:
        gc_mask[sure_bg_mask[y1:y2, x1:x2] > 0] = cv2.GC_BGD

    bgd = np.zeros((1, 65), np.float64)
    fgd = np.zeros((1, 65), np.float64)
    cv2.grabCut(sub, gc_mask, None, bgd, fgd, 5, cv2.GC_INIT_WITH_MASK)

    bin_sub = np.where((gc_mask == cv2.GC_FGD) | (gc_mask == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)
    bin_sub = cv2.morphologyEx(bin_sub, cv2.MORPH_CLOSE, np.ones((close_k, close_k), np.uint8))
    if convex_bridge:
        cnts, _ = cv2.findContours(bin_sub, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        big = [c for c in cnts if cv2.contourArea(c) > 150]
        filled = np.zeros_like(bin_sub)
        if big:
            hull = cv2.convexHull(np.vstack(big))
            cv2.drawContours(filled, [hull], -1, 255, -1)
    else:
        cnts, _ = cv2.findContours(bin_sub, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        filled = np.zeros_like(bin_sub)
        for c in cnts:
            if cv2.contourArea(c) > 160:
                cv2.drawContours(filled, [c], -1, 255, -1)

    full = np.zeros((h, w), dtype=np.uint8)
    full[y1:y2, x1:x2] = filled
    f = full.astype(np.float32) / 255.0
    if blur_k > 1:
        f = cv2.GaussianBlur(f, (blur_k, blur_k), 0)
    return f


def make_poly(pts):
    m = np.zeros((H, W), dtype=np.uint8)
    cv2.fillPoly(m, [np.array(pts, dtype=np.int32)], 255)
    return m


def make_ellipse(cx, cy, rx, ry, ang=0):
    m = np.zeros((H, W), dtype=np.uint8)
    cv2.ellipse(m, (int(cx), int(cy)), (int(rx), int(ry)), ang, 0, 360, 255, -1)
    return m


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    SCRATCH.mkdir(parents=True, exist_ok=True)
    MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)

    # Backdrops
    bg_moody = cv2.imread(str(SCRATCH / 'd_bg_moody.png'))
    bg_window = cv2.imread(str(SCRATCH / 'd_bg_window.png'))
    manifest = {
        'backdrops': {
            'moody': save_full_rgb(bg_moody, 'bg-moody', 88),
            'window': save_full_rgb(bg_window, 'bg-window', 88),
        },
        'layers': {},
    }
    print('[d8] Saved backdrops bg-moody & bg-window')

    # ==================== ACT 01: TOUCH ====================
    p01 = cv2.imread(str(PLATES / '01-touch.png'))
    # Droplet + hanging thread
    drop01_fg = make_ellipse(1538, 224, 24, 28)
    drop01_fg[0:208, 1534:1544] = 255
    drop01_bg = np.ones((H, W), dtype=np.uint8) * 255
    drop01_bg[0:275, 1495:1582] = 0
    m_d01 = run_grabcut(p01, (1485, 0, 1592, 278), sure_fg_mask=drop01_fg, sure_bg_mask=drop01_bg,
                        blur_k=3, close_k=9, hp_thresh=10, allow_top_exit=True)
    # Force cobalt bead & thin thread cleanly included
    m_d01 = np.maximum(m_d01, cv2.GaussianBlur(make_ellipse(1538, 224, 29, 34).astype(np.float32) / 255.0, (5, 5), 0))
    bg01_d = inpaint_ring_bg(p01, (m_d01 > 0.1).astype(np.uint8) * 255)
    manifest['layers']['01-droplet'] = save_tight_layer(
        extract_glass_layer(p01, m_d01, bg01_d, base_opacity=0.22, gain_diff=3.2, gain_sat=3.5),
        '01-droplet',
    )

    # Glass hand (exits bottom edge x=960..1450) — keep empty wedge between index & curled fingers clear
    h01_fg = make_poly([
        (1538, 290), (1492, 326), (1380, 412), (1260, 560), (1140, 770),
        (1045, 1079), (1300, 1079), (1430, 880), (1530, 745), (1618, 620),
        (1580, 495), (1495, 470), (1395, 515), (1345, 495), (1420, 425),
        (1538, 330),
    ])
    h01_bg = make_poly([(0, 0), (1920, 0), (1920, 275), (900, 275)])
    h01_bg = cv2.bitwise_or(h01_bg, make_poly([(0, 0), (960, 0), (960, 1080), (0, 1080)]))
    h01_bg = cv2.bitwise_or(h01_bg, make_poly([(1700, 0), (1920, 0), (1920, 1080), (1700, 1080)]))
    # Wedge strictly between extended index fingertip and curled middle finger
    h01_bg = cv2.bitwise_or(h01_bg, make_poly([(1465, 345), (1665, 325), (1665, 455), (1425, 435)]))
    m_h01 = run_grabcut(p01, (940, 260, 1730, 1080), sure_fg_mask=h01_fg, sure_bg_mask=h01_bg,
                        blur_k=5, close_k=13, hp_thresh=11, allow_bottom_exit=True)
    m_h01[:272, :] = 0
    bg01_h = inpaint_ring_bg(p01, (m_h01 > 0.08).astype(np.uint8) * 255)
    manifest['layers']['01-hand'] = save_tight_layer(
        extract_glass_layer(p01, m_h01, bg01_h, base_opacity=0.34, gain_diff=3.0, gain_sat=2.8),
        '01-hand',
    )
    print('[d8] Extracted Act 01 (01-droplet, 01-hand)')

    # ==================== ACT 02: SHAPE ====================
    p02 = cv2.imread(str(PLATES / '02-shape.png'))
    p02_ref_mask = np.zeros((H, W), dtype=bool)
    p02_ref_mask[200:860, 940:1720] = True

    def extract_isolated_slab(path: Path, target_w: int, target_cx: int, target_cy: int, name: str):
        raw_img = cv2.imread(str(path))
        # Segment on clean flat uniform original backdrop FIRST (zero noise blocks!)
        raw_bg = fit_bg_plane(raw_img, np.zeros(raw_img.shape[:2], dtype=np.uint8))
        raw_diff = np.max(np.abs(raw_img.astype(np.float32) - raw_bg), axis=2)
        raw_edges = cv2.Canny(cv2.cvtColor(raw_img, cv2.COLOR_BGR2GRAY), 22, 65)
        m = ((raw_diff > 15.0) | (raw_edges > 0)).astype(np.uint8) * 255
        m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8))
        m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((7, 7), np.uint8))
        num, labels, stats, _ = cv2.connectedComponentsWithStats((m > 0).astype(np.uint8))
        best = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
        clean = (labels == best).astype(np.uint8) * 255
        cnts, _ = cv2.findContours(clean, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        filled = np.zeros_like(clean)
        if cnts:
            hull = cv2.convexHull(max(cnts, key=cv2.contourArea))
            cv2.drawContours(filled, [hull], -1, 255, -1)
        x, y, bw, bh = cv2.boundingRect(filled)
        # Re-grade slab color cleanly to Storyboard D palette AFTER clean segmentation
        img = lab_color_transfer(raw_img, p02, strength=0.72, ref_mask=p02_ref_mask)
        bg = fit_bg_plane(img, filled)
        rgba = extract_glass_layer(img, cv2.GaussianBlur(filled.astype(np.float32) / 255.0, (5, 5), 0), bg,
                                   base_opacity=0.22, gain_diff=3.1, gain_sat=2.8, preserve_cobalt=False)
        crop = rgba[max(0, y - 4):min(img.shape[0], y + bh + 4), max(0, x - 4):min(img.shape[1], x + bw + 4)]
        scale = target_w / crop.shape[1]
        nh = int(round(crop.shape[0] * scale))
        resized = cv2.resize(crop, (target_w, nh), interpolation=cv2.INTER_LANCZOS4)
        canvas = np.zeros((H, W, 4), dtype=np.uint8)
        x0 = max(0, target_cx - target_w // 2)
        y0 = max(0, target_cy - nh // 2)
        canvas[y0:y0 + nh, x0:x0 + target_w] = resized
        return save_tight_layer(canvas, name)

    manifest['layers']['02-plate-bot'] = extract_isolated_slab(
        ART / 'layered_02_plate_bot_1797615523700.jpg', 780, 1326, 756, '02-plate-bot'
    )
    manifest['layers']['02-plate-mid'] = extract_isolated_slab(
        ART / 'layered_02_plate_mid_1797615515947.jpg', 780, 1326, 560, '02-plate-mid'
    )
    # Top slab directly from Storyboard D 02-shape.png with exact rounded-diamond GrabCut + hull
    top_fg = make_poly([
        (1322, 224), (1685, 360), (1325, 520), (968, 362),
    ])
    top_bg = np.ones((H, W), dtype=np.uint8) * 255
    cv2.fillPoly(top_bg, [np.array([
        (1322, 198), (1720, 355), (1720, 392), (1325, 558), (936, 390), (936, 356)
    ], dtype=np.int32)], 0)
    m_top_raw = run_grabcut(p02, (925, 190, 1732, 570), sure_fg_mask=top_fg, sure_bg_mask=top_bg,
                            blur_k=5, close_k=17, hp_thresh=10, convex_bridge=True)
    m_top = cv2.GaussianBlur(m_top_raw, (5, 5), 0)
    bg_top = fit_bg_plane(p02, make_poly([(900, 170), (1760, 170), (1760, 920), (900, 920)]))
    manifest['layers']['02-plate-top'] = save_tight_layer(
        extract_glass_layer(p02, m_top, bg_top, base_opacity=0.22, gain_diff=3.2, gain_sat=3.2),
        '02-plate-top',
    )
    print('[d8] Extracted Act 02 (02-plate-bot, 02-plate-mid, 02-plate-top)')

    # ==================== ACT 03: TOWER ====================
    p03 = cv2.imread(str(PLATES / '03-tower.png'))
    # Clean white ceramic pagoda above acrylic disc (y=120..736)
    pag_fg = make_poly([
        (1300, 145), (1314, 240), (1385, 310), (1440, 336), (1405, 390),
        (1450, 445), (1410, 505), (1470, 565), (1415, 625), (1430, 725),
        (1170, 725), (1182, 625), (1126, 565), (1190, 505), (1152, 445),
        (1196, 390), (1162, 336), (1216, 310), (1288, 240),
    ])
    pag_bg = np.zeros((H, W), dtype=np.uint8)
    pag_bg[:, :1085] = 255
    pag_bg[:, 1515:] = 255
    pag_bg[:115, :] = 255
    pag_bg[744:, :] = 255
    m_pag = run_grabcut(p03, (1080, 110, 1520, 748), sure_fg_mask=pag_fg, sure_bg_mask=pag_bg,
                        blur_k=3, close_k=11, hp_thresh=14)
    # Trim clean bottom edge along acrylic base contact so it seats sharply
    m_pag[738:, :] = 0
    manifest['layers']['03-pagoda'] = save_tight_layer(extract_opaque_layer(p03, m_pag), '03-pagoda')

    # Hand + acrylic disc with pagoda plinth cleanly inpainted away
    h03_src = p03.copy()
    inpaint_mask_03 = np.zeros((H, W), dtype=np.uint8)
    inpaint_mask_03[680:742, 1145:1455] = 255
    h03_src = cv2.inpaint(h03_src, inpaint_mask_03, 18, cv2.INPAINT_NS)

    h03_fg = make_poly([
        (800, 625), (960, 730), (1180, 810), (1450, 860), (1710, 950),
        (1919, 1079), (1919, 860), (1720, 750), (1540, 685), (1410, 680),
        (1170, 680), (960, 640),
    ])
    h03_bg = make_poly([(0, 0), (1920, 0), (1920, 560), (0, 560)])
    h03_bg = cv2.bitwise_or(h03_bg, make_poly([(0, 0), (775, 0), (775, 1080), (0, 1080)]))
    h03_bg = cv2.bitwise_or(h03_bg, make_poly([(1760, 560), (1920, 560), (1920, 760), (1760, 760)]))
    m_h03 = run_grabcut(h03_src, (770, 560, 1920, 1080), sure_fg_mask=h03_fg, sure_bg_mask=h03_bg,
                        blur_k=5, close_k=17, hp_thresh=10, allow_bottom_right_exit=True)
    # Remove any stray pagoda pixels above glass disc
    m_h03[:638, 1070:1530] = 0
    # Smoothly keep glass hand right exit & lower acrylic rim
    bg03_h = inpaint_ring_bg(h03_src, (m_h03 > 0.08).astype(np.uint8) * 255)
    manifest['layers']['03-hand-disc'] = save_tight_layer(
        extract_glass_layer(h03_src, m_h03, bg03_h, base_opacity=0.32, gain_diff=2.9, gain_sat=2.6, preserve_cobalt=False),
        '03-hand-disc',
    )
    print('[d8] Extracted Act 03 (03-pagoda, 03-hand-disc)')

    # ==================== ACT 04: TOWER INTERIOR (3D Z-TUNNEL!) ====================
    p04 = cv2.imread(str(PLATES / '04-tower-interior.png'))
    ox, oy = 1254.0, 380.0
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    dist = np.hypot(xx - ox, yy - oy)

    # 1) Cobalt pearl orb isolated cleanly
    b4, g4, r4 = p04[:, :, 0].astype(np.int16), p04[:, :, 1].astype(np.int16), p04[:, :, 2].astype(np.int16)
    orb_raw = ((b4 - r4) > 28) & (dist < 76)
    orb_mask_u8 = (cv2.morphologyEx(orb_raw.astype(np.uint8) * 255, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8)))
    cnts4, _ = cv2.findContours(orb_mask_u8, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    orb_circle = np.zeros((H, W), dtype=np.uint8)
    if cnts4:
        c = max(cnts4, key=cv2.contourArea)
        (cx_o, cy_o), rad_o = cv2.minEnclosingCircle(c)
        cv2.circle(orb_circle, (int(round(cx_o)), int(round(cy_o))), int(round(rad_o)) + 2, 255, -1)
    else:
        cv2.circle(orb_circle, (int(ox), int(oy)), 48, 255, -1)
    orb_alpha = cv2.GaussianBlur(orb_circle.astype(np.float32) / 255.0, (5, 5), 0)
    manifest['layers']['04-shaft-orb'] = save_tight_layer(extract_opaque_layer(p04, orb_alpha), '04-shaft-orb', pad=10)

    # 2) Far shaft plate with orb cleanly inpainted out (pale overcast sky inside octagon!)
    far_inpaint_mask = cv2.dilate(orb_circle, np.ones((15, 15), np.uint8))
    p04_far = cv2.inpaint(p04, far_inpaint_mask, 24, cv2.INPAINT_NS)
    manifest['layers']['04-shaft-far'] = {
        'url': save_full_rgb(p04_far, '04-shaft-far', 90),
        'cx': 0.5, 'cy': 0.5, 'w': 1.0, 'h': 1.0, 'px': [0, 0, W, H],
    }

    # 3) Mid shaft annular ring (r ∈ [0.16H .. 0.56H] feathered, clear skylight center)
    r_inner_mid = 0.145 * H
    r_outer_mid = 0.56 * H
    mid_in = np.clip((dist - r_inner_mid) / (0.095 * H), 0, 1)
    mid_in = mid_in * mid_in * (3 - 2 * mid_in)
    mid_out = 1.0 - np.clip((dist - (r_outer_mid - 0.10 * H)) / (0.12 * H), 0, 1)
    mid_out = mid_out * mid_out * (3 - 2 * mid_out)
    mid_alpha = mid_in * mid_out
    mid_rgba = cv2.cvtColor(p04_far, cv2.COLOR_BGR2RGBA)
    mid_rgba[:, :, 3] = np.clip(mid_alpha * 255.0, 0, 255).astype(np.uint8)
    manifest['layers']['04-shaft-mid'] = save_full_rgba(mid_rgba, '04-shaft-mid', 86)

    # 4) Near shaft outer foreground column ring (r >= 0.40H feathered inward)
    r_inner_near = 0.36 * H
    near_alpha = np.clip((dist - r_inner_near) / (0.18 * H), 0, 1)
    near_alpha = near_alpha * near_alpha * (3 - 2 * near_alpha)
    near_rgba = cv2.cvtColor(p04_far, cv2.COLOR_BGR2RGBA)
    near_rgba[:, :, 3] = np.clip(near_alpha * 255.0, 0, 255).astype(np.uint8)
    manifest['layers']['04-shaft-near'] = save_full_rgba(near_rgba, '04-shaft-near', 86)
    print(f'[d8] Extracted Act 04 tunnel rings (skylight center {ox},{oy})')

    # ==================== ACT 05: MEMORY ====================
    p05 = cv2.imread(str(PLATES / '05-memory.png'))
    # Center droplet
    m_d05 = np.maximum(
        run_grabcut(p05, (1218, 476, 1346, 616), sure_fg_mask=make_ellipse(1282, 540, 24, 24),
                    blur_k=3, close_k=9, hp_thresh=10, convex_bridge=True),
        cv2.GaussianBlur(make_ellipse(1282, 540, 36, 36).astype(np.float32) / 255.0, (5, 5), 0),
    )
    bg05_d = inpaint_ring_bg(p05, (m_d05 > 0.1).astype(np.uint8) * 255)
    manifest['layers']['05-droplet'] = save_tight_layer(
        extract_glass_layer(p05, m_d05, bg05_d, base_opacity=0.22, gain_diff=3.2, gain_sat=3.6),
        '05-droplet',
    )

    # Top-left lens (films) — authentic curved lens silhouette (NO convex hull flaps!)
    f05_bg = make_poly([(1218, 465), (1400, 465), (1400, 720), (1218, 720)])
    f05_bg = cv2.bitwise_or(f05_bg, make_poly([(970, 200), (1120, 200), (1040, 390), (970, 390)]))
    f05_fg = make_poly([(1140, 240), (1178, 285), (1142, 480), (1088, 635), (1052, 520), (1058, 390)])
    m_films = run_grabcut(p05, (970, 200, 1236, 735), sure_fg_mask=f05_fg, sure_bg_mask=f05_bg,
                          blur_k=5, close_k=17, hp_thresh=8, convex_bridge=False)
    m_films[470:, 1210:] = 0
    bg05_f = inpaint_ring_bg(p05, (m_films > 0.08).astype(np.uint8) * 255)
    manifest['layers']['05-lens-films'] = save_tight_layer(
        extract_glass_layer(p05, m_films, bg05_f, base_opacity=0.24, gain_diff=3.0, gain_sat=2.8, preserve_cobalt=False),
        '05-lens-films',
    )

    # Right lens (awards) — authentic curved crescent (NO convex hull flaps!)
    a05_bg = make_poly([(1265, 290), (1535, 290), (1325, 575), (1265, 575)])
    a05_fg = make_poly([(1620, 338), (1538, 465), (1425, 608), (1338, 700), (1358, 615), (1485, 438)])
    m_awards = run_grabcut(p05, (1265, 290, 1680, 760), sure_fg_mask=a05_fg, sure_bg_mask=a05_bg,
                           blur_k=5, close_k=17, hp_thresh=8, convex_bridge=False)
    m_awards[:595, :1315] = 0
    bg05_a = inpaint_ring_bg(p05, (m_awards > 0.08).astype(np.uint8) * 255)
    manifest['layers']['05-lens-awards'] = save_tight_layer(
        extract_glass_layer(p05, m_awards, bg05_a, base_opacity=0.24, gain_diff=3.0, gain_sat=2.8, preserve_cobalt=False),
        '05-lens-awards',
    )

    # Bottom-left lens (talks) — authentic curved bowl (NO convex hull flaps!)
    t05_bg = make_poly([(1190, 465), (1400, 465), (1400, 620), (1190, 620)])
    t05_bg = cv2.bitwise_or(t05_bg, make_poly([(1005, 480), (1345, 480), (1345, 800), (1120, 620)]))
    t05_fg = make_poly([(895, 540), (960, 565), (1130, 725), (1275, 910), (1195, 918), (1035, 805), (925, 645)])
    m_talks = run_grabcut(p05, (850, 480, 1345, 975), sure_fg_mask=t05_fg, sure_bg_mask=t05_bg,
                          blur_k=5, close_k=19, hp_thresh=8, convex_bridge=False)
    m_talks[:610, 1185:] = 0
    bg05_t = inpaint_ring_bg(p05, (m_talks > 0.08).astype(np.uint8) * 255)
    manifest['layers']['05-lens-talks'] = save_tight_layer(
        extract_glass_layer(p05, m_talks, bg05_t, base_opacity=0.24, gain_diff=3.0, gain_sat=2.8, preserve_cobalt=False),
        '05-lens-talks',
    )
    print('[d8] Extracted Act 05 (05-droplet, 05-lens-films/awards/talks)')

    # ==================== ACT 06: CREATOR (HUMAN + DESK PAGODA + ROOM) ====================
    p06 = cv2.imread(str(PLATES / '06-creator.png'))
    # Miniature desk pagoda (white ceramic at bottom-left x=495..680, y=710..910) — tight core
    dp_fg = make_poly([
        (586, 748), (610, 778), (642, 800), (632, 840), (638, 888),
        (534, 888), (540, 840), (530, 800), (562, 778),
    ])
    dp_bg = np.zeros((H, W), dtype=np.uint8)
    dp_bg[:, :485] = 255
    dp_bg[:, 688:] = 255
    dp_bg[:700, :] = 255
    dp_bg[915:, :] = 255
    m_dp = run_grabcut(p06, (480, 695, 692, 918), sure_fg_mask=dp_fg, sure_bg_mask=dp_bg,
                       blur_k=3, close_k=9, hp_thresh=16)
    m_dp = cv2.erode(m_dp, np.ones((3, 3), np.uint8))
    manifest['layers']['06-desk-pagoda'] = save_tight_layer(extract_opaque_layer(p06, m_dp), '06-desk-pagoda')

    # Creator figure + raised hand (tighter polygon excluding sky/wall gap right of head)
    cr_fg = make_poly([
        (1605, 315), (1685, 338), (1710, 455), (1675, 585), (1815, 705),
        (1900, 875), (1905, 1079), (1215, 1079), (1295, 815), (1395, 665),
        (1275, 558), (1248, 495), (1262, 480), (1325, 535), (1440, 600),
        (1515, 540), (1505, 420), (1532, 330),
    ])
    cr_bg = np.zeros((H, W), dtype=np.uint8)
    cr_bg[:, :1175] = 255
    cr_bg[:250, :] = 255
    cr_bg[250:445, 1175:1475] = 255
    cr_bg[250:620, 1745:] = 255
    m_cr = run_grabcut(p06, (1170, 250, 1920, 1080), sure_fg_mask=cr_fg, sure_bg_mask=cr_bg,
                       blur_k=5, close_k=11, hp_thresh=12, allow_bottom_right_exit=True)
    m_cr[:445, :1208] = 0
    m_cr = cv2.GaussianBlur(cv2.erode(m_cr, np.ones((3, 3), np.uint8)), (3, 3), 0)
    manifest['layers']['06-creator-figure'] = save_tight_layer(extract_opaque_layer(p06, m_cr), '06-creator-figure')

    # Inpainted room background so dolly-zoom reveals clean studio behind both creator & desk pagoda
    inpaint_06 = ((m_dp > 0.08) | (m_cr > 0.08)).astype(np.uint8) * 255
    inpaint_06 = cv2.dilate(inpaint_06, np.ones((21, 21), np.uint8))
    p06_bg = cv2.inpaint(p06, inpaint_06, 20, cv2.INPAINT_TELEA)
    # Soften residual smears gently inside the inpainted zones
    p06_bg_blur = cv2.GaussianBlur(p06_bg, (35, 35), 0)
    alpha_b06 = cv2.GaussianBlur((inpaint_06 > 0).astype(np.float32), (25, 25), 0)[:, :, None]
    p06_bg = np.clip(p06_bg * (1 - alpha_b06) + p06_bg_blur * alpha_b06, 0, 255).astype(np.uint8)
    manifest['layers']['06-bg-room'] = {
        'url': save_full_rgb(p06_bg, '06-bg-room', 88),
        'cx': 0.5, 'cy': 0.5, 'w': 1.0, 'h': 1.0, 'px': [0, 0, W, H],
    }
    print('[d8] Extracted Act 06 (06-bg-room, 06-desk-pagoda, 06-creator-figure)')

    # ==================== ACT 07: MEET (HUMAN FINGER x GLASS FINGER) ====================
    p07 = cv2.imread(str(PLATES / '07-meet.png'))
    # Human finger entering from left edge up to seam x=964
    hf_fg = make_poly([
        (0, 620), (240, 505), (560, 445), (840, 425), (945, 435),
        (940, 515), (790, 595), (420, 745), (0, 880),
    ])
    hf_bg = np.zeros((H, W), dtype=np.uint8)
    hf_bg[:365, :] = 255
    hf_bg[:, 968:] = 255
    m_hf = run_grabcut(p07, (0, 360, 972, 1080), sure_fg_mask=hf_fg, sure_bg_mask=hf_bg,
                       blur_k=5, close_k=15, hp_thresh=10, allow_left_exit=True, allow_bottom_exit=True)
    m_hf[:, 964:] = 0
    manifest['layers']['07-human-finger'] = save_tight_layer(extract_opaque_layer(p07, m_hf), '07-human-finger')

    # Glass finger entering from right edge to seam x=984
    gf_fg = make_poly([
        (995, 445), (1080, 428), (1380, 480), (1700, 540), (1919, 595),
        (1919, 980), (1460, 825), (1180, 665), (998, 520),
    ])
    gf_bg = np.zeros((H, W), dtype=np.uint8)
    gf_bg[:365, :] = 255
    gf_bg[:, :980] = 255
    m_gf = run_grabcut(p07, (976, 360, 1920, 1080), sure_fg_mask=gf_fg, sure_bg_mask=gf_bg,
                       blur_k=5, close_k=15, hp_thresh=9, allow_bottom_right_exit=True)
    m_gf[:, :982] = 0
    bg07_g = inpaint_ring_bg(p07, (m_gf > 0.08).astype(np.uint8) * 255)
    manifest['layers']['07-glass-finger'] = save_tight_layer(
        extract_glass_layer(p07, m_gf, bg07_g, base_opacity=0.36, gain_diff=2.9, gain_sat=2.8, preserve_cobalt=False),
        '07-glass-finger',
    )

    # Background plate keeping the luminous vertical light seam clean!
    inpaint_07 = ((m_hf > 0.08) | (m_gf > 0.08)).astype(np.uint8) * 255
    inpaint_07 = cv2.dilate(inpaint_07, np.ones((21, 21), np.uint8))
    p07_bg = cv2.inpaint(p07, inpaint_07, 24, cv2.INPAINT_TELEA)
    # Restore crisp clean vertical light seam along x=978 using clean upper rows!
    seam_strip = p07[20:320, 910:1045].mean(axis=0, keepdims=True)
    seam_full = np.repeat(seam_strip, H, axis=0)
    # Gentle horizontal feather blend onto background
    wx = np.hanning(135)[None, :, None]
    p07_bg[:, 910:1045] = np.clip(p07_bg[:, 910:1045] * (1 - wx) + seam_full * wx, 0, 255).astype(np.uint8)
    manifest['layers']['07-bg-seam'] = {
        'url': save_full_rgb(p07_bg, '07-bg-seam', 88),
        'cx': 0.5, 'cy': 0.5, 'w': 1.0, 'h': 1.0, 'px': [0, 0, W, H],
    }
    print('[d8] Extracted Act 07 (07-bg-seam, 07-human-finger, 07-glass-finger)')

    # ==================== ACT 08: CREATE (GLASS PALM + PEARL) ====================
    p08 = cv2.imread(str(PLATES / '08-create.png'))
    # Cobalt pearl on palm
    m_p08 = cv2.GaussianBlur(make_ellipse(1274, 650, 44, 44).astype(np.float32) / 255.0, (5, 5), 0)
    bg08_p = inpaint_ring_bg(p08, (m_p08 > 0.1).astype(np.uint8) * 255)
    manifest['layers']['08-pearl'] = save_tight_layer(
        extract_glass_layer(p08, m_p08, bg08_p, base_opacity=0.28, gain_diff=3.3, gain_sat=3.6),
        '08-pearl',
    )

    # Open upturned glass hand exiting bottom-right — include entire upper thumb curve!
    h08_src = p08.copy()
    p08_inpaint = make_ellipse(1274, 650, 38, 38)
    h08_src = cv2.inpaint(h08_src, p08_inpaint, 14, cv2.INPAINT_NS)
    h08_fg = make_poly([
        (725, 430), (900, 475), (1165, 515), (1145, 290), (1270, 275),
        (1450, 385), (1685, 535), (1919, 860), (1919, 1079), (1460, 1079),
        (1155, 865), (890, 685), (750, 520),
    ])
    h08_bg = make_poly([(0, 0), (1920, 0), (1920, 235), (0, 235)])
    h08_bg = cv2.bitwise_or(h08_bg, make_poly([(0, 0), (675, 0), (675, 1080), (0, 1080)]))
    # Empty gap between index fingers & upturned thumb tip
    h08_bg = cv2.bitwise_or(h08_bg, make_poly([(855, 235), (1115, 235), (1115, 430), (855, 410)]))
    m_h08 = run_grabcut(h08_src, (670, 225, 1920, 1080), sure_fg_mask=h08_fg, sure_bg_mask=h08_bg,
                        blur_k=5, close_k=13, hp_thresh=10, allow_bottom_right_exit=True)
    # Keep only largest connected component to drop detached fingertip specks
    h08_bin = (m_h08 > 0.04).astype(np.uint8)
    n_cc, cc_lbl, cc_st, _ = cv2.connectedComponentsWithStats(h08_bin)
    if n_cc > 2:
        best_cc = 1 + int(np.argmax(cc_st[1:, cv2.CC_STAT_AREA]))
        m_h08 = np.where(cc_lbl == best_cc, m_h08, 0.0).astype(np.float32)
    bg08_h = inpaint_ring_bg(h08_src, (m_h08 > 0.08).astype(np.uint8) * 255)
    manifest['layers']['08-hand'] = save_tight_layer(
        extract_glass_layer(h08_src, m_h08, bg08_h, base_opacity=0.34, gain_diff=2.9, gain_sat=2.8, preserve_cobalt=False),
        '08-hand',
    )
    print('[d8] Extracted Act 08 (08-pearl, 08-hand)')

    # Write manifest JS
    js = 'export const D8_LAYER_MANIFEST = ' + json.dumps(manifest, indent=2) + ';\n'
    MANIFEST_PATH.write_text(js, encoding='utf-8')
    print(f'[d8] Wrote manifest: {MANIFEST_PATH} ({len(manifest["layers"])} layers)')

    # ==================== BUILD QC CONTACT SHEETS ====================
    def build_qc_sheet(bg_mode: str, out_path: Path):
        tiles = []
        act_groups = [
            ('01 TOUCH', ['01-hand', '01-droplet'], None),
            ('02 SHAPE', ['02-plate-bot', '02-plate-mid', '02-plate-top'], None),
            ('03 TOWER', ['03-hand-disc', '03-pagoda'], None),
            ('04 SHAFT', ['04-shaft-far', '04-shaft-mid', '04-shaft-near', '04-shaft-orb'], None),
            ('05 MEMORY', ['05-droplet', '05-lens-films', '05-lens-awards', '05-lens-talks'], None),
            ('06 CREATOR', ['06-bg-room', '06-desk-pagoda', '06-creator-figure'], None),
            ('07 MEET', ['07-bg-seam', '07-human-finger', '07-glass-finger'], None),
            ('08 CREATE', ['08-hand', '08-pearl'], None),
        ]
        for label, keys, _ in act_groups:
            if bg_mode == 'dark':
                comp = np.full((H, W, 3), (38, 32, 26), dtype=np.float32)
            else:
                comp = (bg_window if label in ('03 TOWER', '08 CREATE') else bg_moody).astype(np.float32).copy()
            for k in keys:
                meta = manifest['layers'][k]
                if k in ('04-shaft-far', '06-bg-room', '07-bg-seam'):
                    # Show full layer only on dark/studio with subtle 0.72 alpha for QC contrast if dark
                    im = cv2.imread(str(OUT_DIR / f'{k}.webp'))
                    if bg_mode == 'dark':
                        comp = im.astype(np.float32) * 0.78 + comp * 0.22
                    else:
                        comp = im.astype(np.float32)
                    continue
                pil = Image.open(OUT_DIR / f'{k}.webp').convert('RGBA')
                arr = np.array(pil)
                x1, y1, cw, ch = meta['px']
                bgr = arr[:, :, [2, 1, 0]].astype(np.float32)
                a = arr[:, :, 3:4].astype(np.float32) / 255.0
                comp[y1:y1 + ch, x1:x1 + cw] = bgr * a + comp[y1:y1 + ch, x1:x1 + cw] * (1.0 - a)
            tile = np.clip(comp, 0, 255).astype(np.uint8)
            cv2.putText(tile, label, (36, 86), cv2.FONT_HERSHEY_SIMPLEX, 2.2, (255, 255, 255), 5)
            tiles.append(cv2.resize(tile, (640, 360), interpolation=cv2.INTER_AREA))
        grid = np.vstack([
            np.hstack(tiles[0:2]),
            np.hstack(tiles[2:4]),
            np.hstack(tiles[4:6]),
            np.hstack(tiles[6:8]),
        ])
        cv2.imwrite(str(out_path), grid)
        print(f'[d8] Saved QC sheet: {out_path}')

    build_qc_sheet('dark', SCRATCH / 'd8_qc_dark.png')
    build_qc_sheet('studio', SCRATCH / 'd8_qc_studio.png')


if __name__ == '__main__':
    main()
