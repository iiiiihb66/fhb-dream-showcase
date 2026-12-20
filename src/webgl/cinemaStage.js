import * as THREE from 'three';
import { SEQUENCE_CONFIG } from '../data/sequenceConfig.js';
import { PLATE_URLS, clamp, getStageSampleParams } from '../timeline.js';

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FRAG = /* glsl */ `
  precision highp float;

  uniform sampler2D uTexA;
  uniform sampler2D uTexB;
  uniform float uMix;
  uniform float uSequenceActive;
  uniform float uTime;
  uniform vec2 uParallax;
  uniform vec2 uPointerUv;
  uniform float uRippleStrength;
  uniform float uViewportAspect;
  uniform float uImageAspect;
  uniform float uReducedMotion;

  varying vec2 vUv;

  vec2 coverUv(vec2 uv, float vpAspect, float imgAspect, vec2 parallax, out float mask) {
    vec2 outUv = uv;
    mask = 1.0;
    if (vpAspect > imgAspect) {
      float scale = imgAspect / vpAspect;
      outUv.y = (uv.y - 0.5) * scale + 0.5;
    } else if (vpAspect < 0.9) {
      float spanX = mix(0.50, 1.0, smoothstep(0.42, 0.9, vpAspect));
      outUv.x = (uv.x - 0.5) * spanX + 0.675;
      float targetRatio = (spanX * imgAspect) / vpAspect;
      float cy = (uv.y - 0.44) * targetRatio + 0.5;
      mask = smoothstep(-0.08, 0.08, cy) * (1.0 - smoothstep(0.92, 1.08, cy));
      outUv.y = cy;
    } else {
      float scale = vpAspect / imgAspect;
      outUv.x = (uv.x - 0.5) * scale + 0.5;
    }
    outUv = (outUv - 0.5) * 0.975 + 0.5 + parallax * 0.015;
    return clamp(outUv, 0.002, 0.998);
  }

  vec3 sampleWithDispersion(sampler2D tex, vec2 uv, vec2 shift) {
    float r = texture2D(tex, clamp(uv + shift, 0.001, 0.999)).r;
    float g = texture2D(tex, clamp(uv, 0.001, 0.999)).g;
    float b = texture2D(tex, clamp(uv - shift, 0.001, 0.999)).b;
    return vec3(r, g, b);
  }

  void main() {
    float frameMask;
    vec2 uv = coverUv(vUv, uViewportAspect, uImageAspect, uParallax, frameMask);

    float dPtr = distance(vUv, uPointerUv);
    float ring = exp(-dPtr * 7.5) * sin(dPtr * 28.0 - uTime * 3.2) * uRippleStrength * (1.0 - uReducedMotion);
    vec2 dirPtr = normalize(vUv - uPointerUv + vec2(0.0001));
    uv += dirPtr * ring * 0.007;

    // Disable liquid wave warp during real video frame playback so Google Flow frames render crisp & fluid
    float morphWeight = (1.0 - uSequenceActive);
    float morphBell = sin(uMix * 3.14159265) * morphWeight;
    vec2 wave = vec2(
      sin(uv.y * 8.0 + uMix * 5.0) * 0.014,
      cos(uv.x * 6.5 - uMix * 4.5) * 0.01
    ) * morphBell * (1.0 - uReducedMotion * 0.7);

    vec2 disp = dirPtr * (0.0038 * morphBell + abs(ring) * 0.003);

    vec3 colA = sampleWithDispersion(uTexA, uv - wave * uMix, disp);
    vec3 colB = sampleWithDispersion(uTexB, uv + wave * (1.0 - uMix), disp);
    vec3 col = mix(colA, colB, uMix);

    vec3 mistTop = vec3(0.58, 0.62, 0.68);
    vec3 mistBot = vec3(0.45, 0.49, 0.56);
    vec3 mistBg = mix(mistBot, mistTop, vUv.y);
    col = mix(mistBg, col, frameMask);

    float drift = (1.0 - uReducedMotion) * sin(uv.x * 2.4 - uv.y * 1.8 + uTime * 0.45) * 0.018;
    float rayMask = smoothstep(0.15, 0.85, uv.x * 0.75 + (1.0 - uv.y) * 0.35);
    col += vec3(0.92, 0.95, 1.0) * drift * rayMask;
    col += vec3(0.88, 0.93, 1.0) * morphBell * 0.055;

    float leftFeather = smoothstep(0.56, 0.0, vUv.x);
    col *= 1.0 - leftFeather * 0.14;

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createCinemaStage(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const loader = new THREE.TextureLoader();
  const plateTextures = [];
  const segCache = new Map();

  function loadTex(url) {
    const tex = loader.load(url, () => {
      renderOnce();
    });
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    return tex;
  }

  for (const url of PLATE_URLS) {
    plateTextures.push(loadTex(url));
  }

  function getSegTexture(segKey, idx) {
    const seg = SEQUENCE_CONFIG.segments?.[segKey];
    if (!seg || seg.count < 1) return plateTextures[0];
    const safe = clamp(idx, 1, seg.count);
    const cacheKey = `${segKey}:${safe}`;
    if (!segCache.has(cacheKey)) {
      const url = `${seg.path}f_${String(safe).padStart(4, '0')}.${SEQUENCE_CONFIG.ext || 'webp'}`;
      segCache.set(cacheKey, loadTex(url));
    }
    for (let off = -3; off <= 6; off += 3) {
      const n = safe + off;
      if (n >= 1 && n <= seg.count) {
        const nk = `${segKey}:${n}`;
        if (!segCache.has(nk)) {
          const u = `${seg.path}f_${String(n).padStart(4, '0')}.${SEQUENCE_CONFIG.ext || 'webp'}`;
          segCache.set(nk, loadTex(u));
        }
      }
    }
    return segCache.get(cacheKey);
  }

  const activeSegments = Object.keys(SEQUENCE_CONFIG.segments || {}).length;
  const stageMode =
    activeSegments === 4
      ? 'video-sequence'
      : activeSegments > 0
        ? `hybrid-video-${activeSegments}of4`
        : 'plates';

  const uniforms = {
    uTexA: { value: plateTextures[0] },
    uTexB: { value: plateTextures[0] },
    uMix: { value: 0 },
    uSequenceActive: { value: 0 },
    uTime: { value: 0 },
    uParallax: { value: new THREE.Vector2(0, 0) },
    uPointerUv: { value: new THREE.Vector2(0.7, 0.4) },
    uRippleStrength: { value: 0 },
    uViewportAspect: { value: window.innerWidth / Math.max(1, window.innerHeight) },
    uImageAspect: { value: 16 / 9 },
    uReducedMotion: { value: 0 },
  };

  const quad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms,
      depthTest: false,
      depthWrite: false,
    })
  );
  scene.add(quad);

  const state = {
    p: 0,
    reducedMotion: false,
    frozen: false,
    hidden: false,
    targetParallaxX: 0,
    targetParallaxY: 0,
    rippleTarget: 0,
    mode: stageMode,
  };

  function resize() {
    const w = Math.max(300, window.innerWidth);
    const h = Math.max(300, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, w < 768 ? 1.75 : 2));
    renderer.setSize(w, h, false);
    uniforms.uViewportAspect.value = w / h;
  }
  resize();

  function updateUniforms(nowMs = 0) {
    uniforms.uReducedMotion.value = state.reducedMotion ? 1 : 0;
    uniforms.uTime.value = nowMs * 0.001;

    if (state.reducedMotion) {
      uniforms.uParallax.value.set(0, 0);
      uniforms.uRippleStrength.value = 0;
    } else {
      uniforms.uParallax.value.x += (state.targetParallaxX - uniforms.uParallax.value.x) * 0.08;
      uniforms.uParallax.value.y += (state.targetParallaxY - uniforms.uParallax.value.y) * 0.08;
      state.rippleTarget *= 0.94;
      uniforms.uRippleStrength.value += (state.rippleTarget - uniforms.uRippleStrength.value) * 0.14;
    }

    const { fromIdx, toIdx, mix } = getStageSampleParams(state.p);
    const segKey = `${fromIdx}-${toIdx}`;
    const seg = SEQUENCE_CONFIG.segments?.[segKey];

    // Dwell zones keep 1920x1080 plates crisp; transitions scrub per-segment Google Flow video frames 1:1
    if (fromIdx !== toIdx && SEQUENCE_CONFIG.enabled && seg && seg.count > 1) {
      const fPos = clamp(mix, 0, 1) * (seg.count - 1) + 1;
      const idxA = Math.floor(fPos);
      const idxB = Math.min(seg.count, idxA + 1);
      uniforms.uTexA.value = getSegTexture(segKey, idxA);
      uniforms.uTexB.value = getSegTexture(segKey, idxB);
      uniforms.uMix.value = fPos - idxA;
      uniforms.uSequenceActive.value = 1;
    } else {
      uniforms.uTexA.value = plateTextures[fromIdx] || plateTextures[0];
      uniforms.uTexB.value = plateTextures[toIdx] || plateTextures[0];
      uniforms.uMix.value = mix;
      uniforms.uSequenceActive.value = 0;
      if (fromIdx < 4 && SEQUENCE_CONFIG.segments?.[`${fromIdx}-${fromIdx + 1}`]) {
        getSegTexture(`${fromIdx}-${fromIdx + 1}`, 1);
      }
    }
  }

  let rafId = 0;
  function renderOnce(now = performance.now()) {
    updateUniforms(now);
    renderer.render(scene, camera);
  }

  function startLoop(onTick) {
    if (rafId) return;
    const tick = (now) => {
      rafId = requestAnimationFrame(tick);
      if (state.hidden || state.frozen) return;
      onTick?.(now);
      renderOnce(now);
    };
    rafId = requestAnimationFrame(tick);
  }

  function handlePointerMove(clientX, clientY) {
    const nx = clientX / Math.max(1, window.innerWidth);
    const ny = clientY / Math.max(1, window.innerHeight);
    state.targetParallaxX = (nx - 0.5) * 2;
    state.targetParallaxY = (ny - 0.5) * 2;
    uniforms.uPointerUv.value.set(nx, 1 - ny);
    state.rippleTarget = 0.65;
  }

  return {
    resize,
    renderOnce,
    startLoop,
    handlePointerMove,
    setState(patch) {
      Object.assign(state, patch);
    },
    getState: () => ({ ...state }),
    getMode: () => state.mode,
    dispose() {
      if (rafId) cancelAnimationFrame(rafId);
      renderer.dispose();
    },
  };
}
