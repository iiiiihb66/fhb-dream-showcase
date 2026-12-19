import * as THREE from 'three';
import { D8_LAYER_MANIFEST } from '../data/d8LayerManifest.js';
import { SEQUENCE_CONFIG } from '../data/sequenceConfig.js';
import { clamp, getStageSampleParams, smoothstep } from '../timeline.js';

const BASE_CAM_Z = 7.6;
const FOV_DEG = 28;
const SCENE_ASPECT = 16 / 9;
const BG_Z = -4.6;
const ACT_COUNT = 8;

const BG_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BG_FRAG = /* glsl */ `
  precision highp float;

  uniform sampler2D uBgMoody;
  uniform sampler2D uBgWindow;
  uniform float uWindowMix;
  uniform float uTime;
  uniform float uReducedMotion;
  uniform float uAspectFade;

  varying vec2 vUv;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  void main() {
    vec2 uv = clamp(vUv, 0.002, 0.998);
    vec3 colMoody = texture2D(uBgMoody, uv).rgb;
    vec3 colWindow = texture2D(uBgWindow, uv).rgb;
    vec3 col = mix(colMoody, colWindow, uWindowMix);

    float drift = (1.0 - uReducedMotion) * sin(uv.x * 2.5 - uv.y * 1.9 + uTime * 0.42) * 0.015;
    float rayMask = smoothstep(0.18, 0.88, uv.x * 0.72 + (1.0 - uv.y) * 0.34);
    col += vec3(0.90, 0.94, 1.0) * drift * rayMask;

    // Subtle left slate readability feather so pure white typography breathes with zero box
    float leftFeather = smoothstep(0.56, 0.0, uv.x) * uAspectFade;
    col *= 1.0 - leftFeather * 0.16;

    // Subtle 35mm analog film grain
    float grainSeed = floor(uTime * 18.0) * (1.0 - uReducedMotion);
    float grain = (hash12(gl_FragCoord.xy + grainSeed) - 0.5) * 0.022;
    col += vec3(grain);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const LAYER_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const LAYER_FRAG = /* glsl */ `
  precision highp float;

  uniform sampler2D uTex;
  uniform float uOpacity;
  uniform float uGlow;
  uniform float uChromatic;
  uniform float uTime;
  uniform float uReducedMotion;
  uniform float uVignetteLeft;

  varying vec2 vUv;

  void main() {
    vec2 uv = vUv;
    vec4 base = texture2D(uTex, uv);

    if (uChromatic > 0.001 && uReducedMotion < 0.5) {
      vec2 shift = (uv - 0.5) * uChromatic * 0.014;
      float r = texture2D(uTex, clamp(uv + shift, 0.001, 0.999)).r;
      float b = texture2D(uTex, clamp(uv - shift, 0.001, 0.999)).b;
      base.rgb = mix(base.rgb, vec3(r, base.g, b), 0.72);
    }

    vec3 col = base.rgb;
    float specWave = 0.5 + 0.5 * sin(uv.x * 5.2 - uv.y * 4.0 + uTime * 1.35);
    col += vec3(0.76, 0.88, 1.0) * uGlow * (0.28 + 0.34 * specWave);

    if (uVignetteLeft > 0.001) {
      float vf = smoothstep(0.54, 0.0, uv.x) * uVignetteLeft;
      col *= 1.0 - vf * 0.24;
    }

    float alpha = base.a * uOpacity;
    if (alpha < 0.003) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

const GLOW_DISC_FRAG = /* glsl */ `
  precision highp float;
  uniform float uOpacity;
  uniform float uTime;
  uniform float uReducedMotion;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  varying vec2 vUv;

  void main() {
    vec2 d = (vUv - 0.5) * 2.0;
    float r = length(d);
    float ring = exp(-pow((r - 0.34) * 5.0, 2.0));
    float core = exp(-r * r * 6.0);
    float pulse = 0.86 + 0.14 * sin(uTime * 1.9) * (1.0 - uReducedMotion);
    vec3 col = mix(uColorA, uColorB, ring) * (core * 0.65 + ring * 0.55) * pulse;
    float alpha = clamp((core * 0.55 + ring * 0.55) * uOpacity, 0.0, 1.0);
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

const LAYER_DEFS = [
  // Act 01: Touch
  { id: '01-hand', act: 0, z: 0.0, order: 10, parallaxMul: 0.26 },
  { id: '01-droplet', act: 0, z: 1.38, order: 14, parallaxMul: 1.08, breathAmp: 0.022, breathSpeed: 1.25 },

  // Act 02: Shape (stacked glass slabs)
  { id: '02-plate-bot', act: 1, z: -0.36, order: 20, parallaxMul: 0.35, shapeIdx: 2 },
  { id: '02-plate-mid', act: 1, z: 0.08, order: 22, parallaxMul: 0.68, shapeIdx: 1 },
  { id: '02-plate-top', act: 1, z: 0.54, order: 24, parallaxMul: 0.98, shapeIdx: 0 },

  // Act 03: Tower exterior
  { id: '03-hand-disc', act: 2, z: -0.14, order: 30, parallaxMul: 0.35 },
  { id: '03-pagoda', act: 2, z: 0.62, order: 34, parallaxMul: 0.96, breathAmp: 0.022, breathSpeed: 1.05 },

  // Act 04: Tower interior shaft (4-layer continuous Z-tunnel!)
  { id: '04-shaft-far', act: 3, z: -0.80, order: 40, parallaxMul: 0.14, isTunnel: 'far', vignetteLeft: 0.95 },
  { id: '04-shaft-orb', act: 3, z: 0.10, order: 42, parallaxMul: 0.65, isTunnel: 'orb', breathAmp: 0.024, breathSpeed: 1.15 },
  { id: '04-shaft-mid', act: 3, z: 0.42, order: 44, parallaxMul: 0.52, isTunnel: 'mid', vignetteLeft: 0.65 },
  { id: '04-shaft-near', act: 3, z: 1.12, order: 46, parallaxMul: 0.92, isTunnel: 'near', vignetteLeft: 0.50 },

  // Act 05: Memory lenses
  { id: '05-droplet', act: 4, z: 0.16, order: 50, parallaxMul: 0.65, breathAmp: 0.016, breathSpeed: 1.3 },
  { id: '05-lens-films', act: 4, z: 0.48, order: 52, parallaxMul: 0.95, hotspotTab: 'films', breathAmp: 0.018, breathSpeed: 0.9 },
  { id: '05-lens-awards', act: 4, z: 0.72, order: 54, parallaxMul: 1.08, hotspotTab: 'awards', breathAmp: 0.018, breathSpeed: 1.05 },
  { id: '05-lens-talks', act: 4, z: 0.94, order: 56, parallaxMul: 1.22, hotspotTab: 'talks', breathAmp: 0.018, breathSpeed: 0.85 },

  // Act 06: Creator (room + desk pagoda seated flush on table + human figure in foreground)
  { id: '06-bg-room', act: 5, z: -0.75, order: 60, parallaxMul: 0.12, isFullBg: true, vignetteLeft: 0.65 },
  { id: '06-desk-pagoda', act: 5, z: -0.74, order: 62, parallaxMul: 0.12 },
  { id: '06-creator-figure', act: 5, z: 1.08, order: 66, parallaxMul: 1.02 },

  // Act 07: Meet (light seam + human finger x glass finger)
  { id: '07-bg-seam', act: 6, z: -0.70, order: 70, parallaxMul: 0.10, isFullBg: true, vignetteLeft: 0.55 },
  { id: '07-human-finger', act: 6, z: 0.55, order: 72, parallaxMul: 0.82, isFinger: 'left' },
  { id: '07-glass-finger', act: 6, z: 0.72, order: 74, parallaxMul: 0.92, isFinger: 'right' },

  // Act 08: Create (glass palm + cobalt pearl)
  { id: '08-hand', act: 7, z: -0.06, order: 80, parallaxMul: 0.35 },
  { id: '08-pearl', act: 7, z: 0.88, order: 84, parallaxMul: 1.05, breathAmp: 0.02, breathSpeed: 1.2 },
];

export function createDLayeredStage(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x616b78);

  const camera = new THREE.PerspectiveCamera(FOV_DEG, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 40);
  camera.position.set(0, 0, BASE_CAM_Z);

  const loader = new THREE.TextureLoader();
  let disposed = false;

  function loadTex(url, onReady) {
    const tex = loader.load(url, () => {
      if (!disposed) onReady?.();
    });
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return tex;
  }

  const refH = 2 * Math.tan(THREE.MathUtils.degToRad(FOV_DEG * 0.5)) * BASE_CAM_Z;
  const refW = refH * SCENE_ASPECT;

  // Oversized backdrop plane at BG_Z
  const bgScale = ((BASE_CAM_Z - BG_Z) / BASE_CAM_Z) * 1.65;
  const bgUniforms = {
    uBgMoody: { value: null },
    uBgWindow: { value: null },
    uWindowMix: { value: 0 },
    uTime: { value: 0 },
    uReducedMotion: { value: 0 },
    uAspectFade: { value: 1 },
  };
  bgUniforms.uBgMoody.value = loadTex(D8_LAYER_MANIFEST.backdrops.moody, () => renderOnce());
  bgUniforms.uBgWindow.value = loadTex(D8_LAYER_MANIFEST.backdrops.window, () => renderOnce());

  const bgMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(refW * bgScale, refH * bgScale),
    new THREE.ShaderMaterial({
      vertexShader: BG_VERT,
      fragmentShader: BG_FRAG,
      uniforms: bgUniforms,
      depthWrite: false,
      depthTest: false,
    })
  );
  bgMesh.position.set(0, 0, BG_Z);
  bgMesh.renderOrder = 0;
  scene.add(bgMesh);

  // Subtle floating dust motes
  const moteCount = 46;
  const motePos = new Float32Array(moteCount * 3);
  const moteSeed = new Float32Array(moteCount * 2);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.15) * refW * 0.78;
    motePos[i * 3 + 1] = (Math.random() - 0.5) * refH * 0.88;
    motePos[i * 3 + 2] = -0.8 + Math.random() * 1.9;
    moteSeed[i * 2] = Math.random() * Math.PI * 2;
    moteSeed[i * 2 + 1] = 0.4 + Math.random() * 0.85;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0xe6effc,
    size: 0.03,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const motePoints = new THREE.Points(moteGeo, moteMat);
  motePoints.renderOrder = 5;
  scene.add(motePoints);

  // Act 07 fingertip convergence glow at seam (x=978, y=468)
  const meetGlowUniforms = {
    uOpacity: { value: 0 },
    uTime: { value: 0 },
    uReducedMotion: { value: 0 },
    uColorA: { value: new THREE.Color(0xdbe8ff) },
    uColorB: { value: new THREE.Color(0x5282f2) },
  };
  const meetGlowZ = 0.82;
  const meetScale = (BASE_CAM_Z - meetGlowZ) / BASE_CAM_Z;
  const meetGlowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95 * meetScale, 0.95 * meetScale),
    new THREE.ShaderMaterial({
      vertexShader: LAYER_VERT,
      fragmentShader: GLOW_DISC_FRAG,
      uniforms: meetGlowUniforms,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    })
  );
  meetGlowMesh.position.set(
    (978 / 1920 - 0.5) * refW * meetScale,
    (0.5 - 468 / 1080) * refH * meetScale,
    meetGlowZ
  );
  meetGlowMesh.renderOrder = 76;
  meetGlowMesh.visible = false;
  scene.add(meetGlowMesh);

  // Act 08 palm caustic glow
  const causticUniforms = {
    uOpacity: { value: 0 },
    uTime: { value: 0 },
    uReducedMotion: { value: 0 },
    uColorA: { value: new THREE.Color(0x2d66eb) },
    uColorB: { value: new THREE.Color(0x9ac4ff) },
  };
  const causticZ = 0.34;
  const causticScale = (BASE_CAM_Z - causticZ) / BASE_CAM_Z;
  const causticMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15 * causticScale, 0.72 * causticScale),
    new THREE.ShaderMaterial({
      vertexShader: LAYER_VERT,
      fragmentShader: GLOW_DISC_FRAG,
      uniforms: causticUniforms,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const causticBaseX = (1274 / 1920 - 0.5) * refW * causticScale;
  const causticBaseY = (0.5 - 705 / 1080) * refH * causticScale;
  causticMesh.position.set(causticBaseX, causticBaseY, causticZ);
  causticMesh.renderOrder = 82;
  causticMesh.visible = false;
  scene.add(causticMesh);

  // Optional hybrid video-sequence plane (activates automatically when extract-frames populates SEQUENCE_CONFIG)
  const seqCache = new Map();
  let activeSeqKey = '';
  const seqUniforms = {
    uTex: { value: null },
    uOpacity: { value: 0 },
    uGlow: { value: 0 },
    uChromatic: { value: 0 },
    uTime: { value: 0 },
    uReducedMotion: { value: 0 },
    uVignetteLeft: { value: 0.5 },
  };
  const seqMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(refW * 1.08, refH * 1.08),
    new THREE.ShaderMaterial({
      vertexShader: LAYER_VERT,
      fragmentShader: LAYER_FRAG,
      uniforms: seqUniforms,
      transparent: true,
      depthWrite: false,
      depthTest: false,
    })
  );
  seqMesh.position.set(0, 0, 0.0);
  seqMesh.renderOrder = 120;
  seqMesh.visible = false;
  scene.add(seqMesh);

  function getSeqFrameTex(segKey, frameIdx) {
    const seg = SEQUENCE_CONFIG.segments?.[segKey];
    if (!seg || !SEQUENCE_CONFIG.enabled) return null;
    const clampedIdx = clamp(Math.round(frameIdx), 1, seg.count);
    const cacheKey = `${segKey}:${clampedIdx}`;
    if (seqCache.has(cacheKey)) return seqCache.get(cacheKey);
    const pad = String(clampedIdx).padStart(4, '0');
    const url = `${seg.path}f_${pad}.${SEQUENCE_CONFIG.ext || 'webp'}`;
    const tex = loadTex(url, () => renderOnce());
    seqCache.set(cacheKey, tex);
    return tex;
  }

  // Build 2.5D layer meshes
  const layerItems = [];
  for (const def of LAYER_DEFS) {
    const meta = D8_LAYER_MANIFEST.layers[def.id];
    if (!meta) continue;
    const scaleDepth = (BASE_CAM_Z - def.z) / BASE_CAM_Z;
    // Keep 1.18x overscan strictly on tunnel layers; 06-bg-room & 07-bg-seam match 1:1 with desk/finger layers (1.02x bleed for pointer)
    const overscan = def.isTunnel === 'far' || def.isTunnel === 'mid' || def.isTunnel === 'near' ? 1.18 : def.isFullBg ? 1.02 : 1.0;
    const baseX = (meta.cx - 0.5) * refW * scaleDepth;
    const baseY = (0.5 - meta.cy) * refH * scaleDepth;
    const worldW = meta.w * refW * scaleDepth * overscan;
    const worldH = meta.h * refH * scaleDepth * overscan;

    const uniforms = {
      uTex: { value: loadTex(meta.url, () => renderOnce()) },
      uOpacity: { value: 0 },
      uGlow: { value: 0 },
      uChromatic: { value: 0 },
      uTime: { value: 0 },
      uReducedMotion: { value: 0 },
      uVignetteLeft: { value: def.vignetteLeft || 0 },
    };

    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(worldW, worldH),
      new THREE.ShaderMaterial({
        vertexShader: LAYER_VERT,
        fragmentShader: LAYER_FRAG,
        uniforms,
        transparent: true,
        depthWrite: false,
        depthTest: false,
      })
    );
    mesh.position.set(baseX, baseY, def.z);
    mesh.renderOrder = def.order;
    mesh.visible = false;
    scene.add(mesh);

    layerItems.push({
      def,
      meta,
      mesh,
      uniforms,
      baseX,
      baseY,
      baseZ: def.z,
      extraZ: 0,
      extraY: 0,
      glowCur: 0,
      tiltCur: 0,
    });
  }

  const state = {
    p: 0,
    reducedMotion: false,
    frozen: false,
    hidden: false,
    selectedShapeIdx: 0,
    hoveredHotspot: null,
    targetPtrX: 0,
    targetPtrY: 0,
    smoothPtrX: 0,
    smoothPtrY: 0,
    viewW: window.innerWidth,
    viewH: window.innerHeight,
    vpAspect: window.innerWidth / Math.max(1, window.innerHeight),
    restCamX: 0,
    restCamY: 0,
    restCamZ: BASE_CAM_Z,
  };

  function getRestCamForAct(pVal) {
    if (state.vpAspect >= 0.9) {
      if (state.vpAspect > SCENE_ASPECT) {
        return { x: 0, y: 0, z: BASE_CAM_Z * (SCENE_ASPECT / state.vpAspect) };
      }
      return { x: 0, y: 0, z: BASE_CAM_Z };
    }
    // Mobile portrait framing: stay within overscan height so tall 9:19.5 screens NEVER expose top/bottom bars
    const { fromIdx, toIdx, mix } = getStageSampleParams(pVal);
    const focusX = [1.05, 1.08, 1.06, 0.85, 0.98, 0.92, 0.04, 0.96];
    const focusY = [-0.14, -0.10, -0.06, 0.04, -0.08, -0.08, 0.0, -0.08];
    const cx = focusX[fromIdx] + (focusX[toIdx] - focusX[fromIdx]) * mix;
    const cy = focusY[fromIdx] + (focusY[toIdx] - focusY[fromIdx]) * mix;
    const cz = BASE_CAM_Z * 0.98;
    return { x: cx, y: cy, z: cz };
  }

  function updateCameraRest() {
    const w = Math.max(300, window.innerWidth);
    const h = Math.max(300, window.innerHeight);
    state.viewW = w;
    state.viewH = h;
    state.vpAspect = w / h;
    camera.aspect = state.vpAspect;
    camera.updateProjectionMatrix();
    bgUniforms.uAspectFade.value = state.vpAspect < 0.9 ? 0.35 : 1.0;
    const rc = getRestCamForAct(state.p);
    state.restCamX = rc.x;
    state.restCamY = rc.y;
    state.restCamZ = rc.z;
  }

  function resize() {
    const w = Math.max(300, window.innerWidth);
    const h = Math.max(300, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, w < 768 ? 1.75 : 2));
    renderer.setSize(w, h, false);
    updateCameraRest();
  }
  resize();

  function updateScene(nowMs = 0) {
    const t = nowMs * 0.001;
    const motionMul = state.reducedMotion ? 0 : 1;

    if (state.reducedMotion) {
      state.smoothPtrX = 0;
      state.smoothPtrY = 0;
    } else {
      state.smoothPtrX += (state.targetPtrX - state.smoothPtrX) * 0.09;
      state.smoothPtrY += (state.targetPtrY - state.smoothPtrY) * 0.09;
    }

    const rc = getRestCamForAct(state.p);
    state.restCamX = rc.x;
    state.restCamY = rc.y;
    state.restCamZ = rc.z;

    const idleX = Math.sin(t * 0.38) * 0.08 * motionMul;
    const idleY = Math.cos(t * 0.29) * 0.045 * motionMul;
    const px = state.smoothPtrX + idleX;
    const py = state.smoothPtrY + idleY;

    const camAmpX = state.vpAspect < 0.9 ? 0.22 : 0.60;
    const camAmpY = state.vpAspect < 0.9 ? 0.14 : 0.35;
    camera.position.set(
      state.restCamX + px * camAmpX,
      state.restCamY - py * camAmpY,
      state.restCamZ
    );
    camera.lookAt(state.restCamX + px * 0.08, state.restCamY - py * 0.04, 0);
    camera.updateMatrixWorld();

    // Update drifting motes
    moteMat.opacity = state.reducedMotion ? 0.12 : 0.24;
    if (motionMul > 0) {
      const attr = moteGeo.getAttribute('position');
      for (let i = 0; i < moteCount; i++) {
        const phase = moteSeed[i * 2];
        const spd = moteSeed[i * 2 + 1];
        attr.setY(i, attr.getY(i) + Math.sin(t * spd + phase) * 0.00065);
      }
      attr.needsUpdate = true;
    }

    const { fromIdx, toIdx, mix } = getStageSampleParams(state.p);
    const actOpacity = new Array(ACT_COUNT).fill(0);
    const actDollyZ = new Array(ACT_COUNT).fill(0);
    const actChromatic = new Array(ACT_COUNT).fill(0);

    // Hybrid video-sequence transition check
    const segKey = fromIdx !== toIdx ? `${fromIdx}-${toIdx}` : '';
    const hasSeq = Boolean(segKey && SEQUENCE_CONFIG.enabled && SEQUENCE_CONFIG.segments?.[segKey]);
    if (hasSeq) {
      const seg = SEQUENCE_CONFIG.segments[segKey];
      const fIdx = 1 + mix * (seg.count - 1);
      const tex = getSeqFrameTex(segKey, fIdx);
      if (tex) {
        seqUniforms.uTex.value = tex;
        seqUniforms.uOpacity.value = Math.sin(mix * Math.PI) > 0.06 ? 1 : 0;
        seqUniforms.uTime.value = t;
        seqUniforms.uReducedMotion.value = state.reducedMotion ? 1 : 0;
        seqMesh.visible = true;
        activeSeqKey = segKey;
      }
    } else {
      seqMesh.visible = false;
      activeSeqKey = '';
    }

    if (fromIdx === toIdx) {
      actOpacity[fromIdx] = 1;
    } else {
      const morphBell = Math.sin(mix * Math.PI);
      actOpacity[fromIdx] = Math.pow(Math.cos(mix * Math.PI * 0.5), 1.15);
      actOpacity[toIdx] = Math.pow(Math.sin(mix * Math.PI * 0.5), 1.15);
      actDollyZ[fromIdx] = mix * 2.0 * motionMul;
      actDollyZ[toIdx] = -(1 - mix) * 2.1 * motionMul;
      actChromatic[fromIdx] = morphBell * 0.62;
      actChromatic[toIdx] = morphBell * 0.62;
    }

    // Window backdrop blend (Act 03 Tower exterior & Act 08 Create)
    const winWeight = (idx) => (idx === 2 || idx === 7 ? 1 : 0);
    const winMix = winWeight(fromIdx) * (1 - mix) + winWeight(toIdx) * mix;
    bgUniforms.uWindowMix.value = winMix;
    bgUniforms.uTime.value = t;
    bgUniforms.uReducedMotion.value = state.reducedMotion ? 1 : 0;

    // Continuous scroll progress variables for bespoke acts
    const act02Spread = clamp((state.p - 12) / 14, 0, 1);
    const tunnelProg = clamp((state.p - 34) / 23.5, 0, 1); // Act 04 continuous pagoda fly-through
    const creatorProg = clamp((state.p - 68) / 13, 0, 1); // Act 06 dolly zoom
    const meetProg = clamp((state.p - 82) / 10, 0, 1); // Act 07 fingertip convergence

    for (const item of layerItems) {
      const { def, mesh, uniforms, baseX, baseY, baseZ } = item;
      const op = actOpacity[def.act];
      mesh.visible = op > 0.005;
      if (!mesh.visible) continue;

      let targetExtraX = 0;
      let targetExtraY = 0;
      let targetExtraZ = 0;
      let targetGlow = 0;
      let targetTilt = 0;
      let scaleXY = 1.0;
      let rollZ = 0.0;

      // Act 02: Glass slabs fan + selected pill lift
      if (def.act === 1 && typeof def.shapeIdx === 'number') {
        const fanSign = def.shapeIdx === 0 ? 1 : def.shapeIdx === 2 ? -1 : 0;
        targetExtraY += fanSign * act02Spread * 0.08 * motionMul;
        if (def.shapeIdx === state.selectedShapeIdx) {
          targetExtraZ += 0.30;
          targetExtraY += 0.065;
          targetGlow = 0.24;
        } else {
          targetExtraZ -= 0.08;
        }
      }

      // Act 03: Pagoda gentle levitation above circular disc
      if (def.id === '03-pagoda') {
        targetExtraY += Math.sin(smoothstep(26, 36, state.p) * Math.PI) * 0.04 * motionMul;
      }

      // Act 04: Continuous 4-layer octagonal Z-tunnel fly-through anchored at skylight (1254, 380)!
      if (def.act === 3 && def.isTunnel) {
        const tp = (tunnelProg - 0.5) * 2.0; // -1 .. +1
        if (def.isTunnel === 'far') {
          scaleXY = 1.0 + tunnelProg * 0.14 * motionMul;
          targetExtraZ += tunnelProg * 0.35 * motionMul;
          rollZ = tp * 0.015 * motionMul;
        } else if (def.isTunnel === 'orb') {
          scaleXY = 1.0 + tunnelProg * 0.18 * motionMul;
          targetExtraZ += tunnelProg * 0.42 * motionMul;
          targetGlow = 0.08 + 0.12 * smoothstep(0.3, 0.85, tunnelProg);
        } else if (def.isTunnel === 'mid') {
          scaleXY = 1.0 + tunnelProg * 0.34 * motionMul;
          targetExtraZ += tunnelProg * 1.15 * motionMul;
          rollZ = tp * 0.036 * motionMul;
        } else if (def.isTunnel === 'near') {
          scaleXY = 1.0 + tunnelProg * 0.62 * motionMul;
          targetExtraZ += tunnelProg * 1.85 * motionMul;
          rollZ = tp * 0.062 * motionMul;
        }
        if (def.isTunnel !== 'orb') {
          const oxN = 1254 / 1920 - 0.5;
          const oyN = 0.5 - 380 / 1080;
          const scaleDepth = (BASE_CAM_Z - def.z) / BASE_CAM_Z;
          targetExtraX += -(scaleXY - 1.0) * (oxN * refW * scaleDepth);
          targetExtraY += -(scaleXY - 1.0) * (oyN * refH * scaleDepth);
        }
      }

      // Act 05: Optical memory hotspot hover response
      if (def.act === 4 && def.hotspotTab) {
        if (state.hoveredHotspot === def.hotspotTab) {
          targetExtraZ += 0.36;
          targetExtraY += 0.04;
          targetGlow = 0.28;
          targetTilt = def.hotspotTab === 'films' ? 0.09 : def.hotspotTab === 'awards' ? -0.09 : 0.07;
        }
      }

      // Act 06: Creator human figure dolly-zoom parallax (desk pagoda tracks room 1:1 so it never floats!)
      if (def.act === 5) {
        const cp = (creatorProg - 0.5) * 2.0;
        if (def.id === '06-bg-room') {
          scaleXY = 1.0 + creatorProg * 0.05 * motionMul;
        } else if (def.id === '06-desk-pagoda') {
          scaleXY = 1.0 + creatorProg * 0.05 * motionMul;
          targetExtraX += (scaleXY - 1.0) * baseX;
          targetExtraY += (scaleXY - 1.0) * baseY;
        } else if (def.id === '06-creator-figure') {
          targetExtraX += cp * 0.10 * motionMul;
          targetExtraZ += creatorProg * 0.48 * motionMul;
        }
      }

      // Act 07: Scroll-driven fingertip convergence across vertical light seam!
      if (def.act === 6 && def.isFinger) {
        const conv = smoothstep(0.08, 0.78, meetProg);
        const startGap = 0.46 * motionMul;
        if (def.isFinger === 'left') {
          targetExtraX = -startGap * (1.0 - conv);
        } else if (def.isFinger === 'right') {
          targetExtraX = startGap * (1.0 - conv);
        }
      }

      const lerpRate = state.reducedMotion ? 1 : 0.14;
      item.extraZ += (targetExtraZ - item.extraZ) * lerpRate;
      item.extraY += (targetExtraY - item.extraY) * lerpRate;
      item.glowCur += (targetGlow - item.glowCur) * lerpRate;
      item.tiltCur += (targetTilt - item.tiltCur) * lerpRate;

      const breath = (def.breathAmp || 0) * Math.sin(t * (def.breathSpeed || 1) + baseZ * 2.0) * motionMul;
      const dMul = state.vpAspect < 0.9 ? 0.32 : 1.0;
      const depthParallaxX = -px * def.parallaxMul * 0.28 * dMul;
      const depthParallaxY = py * def.parallaxMul * 0.14 * dMul;

      mesh.position.set(
        baseX + depthParallaxX + targetExtraX,
        baseY + depthParallaxY + item.extraY + breath,
        baseZ + actDollyZ[def.act] + item.extraZ
      );
      mesh.scale.set(scaleXY, scaleXY, 1);
      mesh.rotation.y = -px * 0.055 * def.parallaxMul * motionMul + item.tiltCur;
      mesh.rotation.x = py * 0.04 * def.parallaxMul * motionMul;
      mesh.rotation.z = rollZ;

      uniforms.uOpacity.value = op;
      uniforms.uGlow.value = item.glowCur;
      uniforms.uChromatic.value = actChromatic[def.act];
      uniforms.uTime.value = t;
      uniforms.uReducedMotion.value = state.reducedMotion ? 1 : 0;
    }

    // Act 07 seam contact glow peaks when fingertips converge
    const op7 = actOpacity[6];
    const convPeak = smoothstep(0.45, 0.85, meetProg);
    meetGlowMesh.visible = op7 > 0.01 && convPeak > 0.02;
    if (meetGlowMesh.visible) {
      meetGlowMesh.position.set(
        (978 / 1920 - 0.5) * refW * meetScale - px * 0.08,
        (0.5 - 468 / 1080) * refH * meetScale + py * 0.04,
        meetGlowZ + actDollyZ[6]
      );
      meetGlowUniforms.uOpacity.value = op7 * convPeak * 0.52;
      meetGlowUniforms.uTime.value = t;
      meetGlowUniforms.uReducedMotion.value = state.reducedMotion ? 1 : 0;
    }

    // Act 08 palm caustic glow
    const op8 = actOpacity[7];
    causticMesh.visible = op8 > 0.005;
    if (causticMesh.visible) {
      causticMesh.position.set(
        causticBaseX - px * 0.16,
        causticBaseY + py * 0.08,
        causticZ + actDollyZ[7]
      );
      causticUniforms.uOpacity.value = op8 * 0.28;
      causticUniforms.uTime.value = t;
      causticUniforms.uReducedMotion.value = state.reducedMotion ? 1 : 0;
    }
  }

  let rafId = 0;
  function renderOnce(now = performance.now()) {
    updateScene(now);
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

  function handlePointerMove(clientX, clientY, { immediate = false } = {}) {
    const nx = clamp(clientX / Math.max(1, state.viewW), 0, 1);
    const ny = clamp(clientY / Math.max(1, state.viewH), 0, 1);
    state.targetPtrX = (nx - 0.5) * 2;
    state.targetPtrY = (ny - 0.5) * 2;
    if (immediate) {
      state.smoothPtrX = state.targetPtrX;
      state.smoothPtrY = state.targetPtrY;
      renderOnce();
    }
  }

  function setPointerNorm(nx, ny, immediate = true) {
    handlePointerMove(nx * state.viewW, ny * state.viewH, { immediate });
  }

  function projectWorldToScreen(vec3) {
    const projected = vec3.clone().project(camera);
    return {
      x: (projected.x * 0.5 + 0.5) * state.viewW,
      y: (-projected.y * 0.5 + 0.5) * state.viewH,
      xPct: (projected.x * 0.5 + 0.5) * 100,
      yPct: (-projected.y * 0.5 + 0.5) * 100,
    };
  }

  function getLayerScreenPositions() {
    camera.updateMatrixWorld();
    const out = {
      'bg-moody': { ...projectWorldToScreen(bgMesh.position), scale: bgMesh.scale.x, z: bgMesh.position.z },
    };
    for (const item of layerItems) {
      if (item.mesh.visible) {
        out[item.def.id] = {
          ...projectWorldToScreen(item.mesh.position),
          scale: item.mesh.scale.x,
          z: item.mesh.position.z,
        };
      }
    }
    return out;
  }

  const restCam = camera.clone();
  function getHotspotScreenCoords() {
    const px = state.reducedMotion ? 0 : state.smoothPtrX;
    const py = state.reducedMotion ? 0 : state.smoothPtrY;
    const camAmpX = state.vpAspect < 0.9 ? 0.22 : 0.60;
    const camAmpY = state.vpAspect < 0.9 ? 0.14 : 0.35;
    restCam.aspect = camera.aspect;
    restCam.updateProjectionMatrix();
    restCam.position.set(
      state.restCamX + px * camAmpX,
      state.restCamY - py * camAmpY,
      state.restCamZ
    );
    restCam.lookAt(state.restCamX + px * 0.08, state.restCamY - py * 0.04, 0);
    restCam.updateMatrixWorld();

    const map = {};
    for (const item of layerItems) {
      if (item.def.hotspotTab) {
        const dMul = state.vpAspect < 0.9 ? 0.32 : 1.0;
        const dpx = -px * item.def.parallaxMul * 0.28 * dMul;
        const dpy = py * item.def.parallaxMul * 0.14 * dMul;
        const vec = new THREE.Vector3(item.baseX + dpx, item.baseY + dpy, item.baseZ);
        const projected = vec.project(restCam);
        const xPct = (projected.x * 0.5 + 0.5) * 100;
        const yPct = (-projected.y * 0.5 + 0.5) * 100;
        map[item.def.hotspotTab] = {
          left: `${clamp(xPct, 12, 92).toFixed(2)}%`,
          top: `${clamp(yPct + (item.def.hotspotTab === 'talks' ? 11 : -4), 14, 88).toFixed(2)}%`,
        };
      }
    }
    return map;
  }

  return {
    resize,
    renderOnce,
    startLoop,
    handlePointerMove,
    setPointerNorm,
    getLayerScreenPositions,
    getHotspotScreenCoords,
    setState(patch) {
      Object.assign(state, patch);
    },
    getState: () => ({ ...state, activeSeqKey }),
    getMode: () => (SEQUENCE_CONFIG.enabled ? 'd8-layered-hybrid' : 'd8-layered'),
    dispose() {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      renderer.dispose();
    },
  };
}
