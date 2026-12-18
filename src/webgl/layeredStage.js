import * as THREE from 'three';
import { LAYER_MANIFEST } from '../data/layerManifest.js';
import { clamp, getStageSampleParams, smoothstep } from '../timeline.js';

const BASE_CAM_Z = 7.6;
const FOV_DEG = 28;
const SCENE_ASPECT = 16 / 9;
const BG_Z = -4.6;

const BG_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BG_FRAG = /* glsl */ `
  precision highp float;

  uniform sampler2D uBgStudio;
  uniform sampler2D uBgWindow;
  uniform float uWindowMix;
  uniform float uTime;
  uniform float uReducedMotion;
  uniform float uAspectFade;

  varying vec2 vUv;

  void main() {
    vec2 uv = clamp(vUv, 0.002, 0.998);
    vec3 colStudio = texture2D(uBgStudio, uv).rgb;
    vec3 colWindow = texture2D(uBgWindow, uv).rgb;
    vec3 col = mix(colStudio, colWindow, uWindowMix);

    float drift = (1.0 - uReducedMotion) * sin(uv.x * 2.5 - uv.y * 1.9 + uTime * 0.42) * 0.016;
    float rayMask = smoothstep(0.18, 0.88, uv.x * 0.72 + (1.0 - uv.y) * 0.34);
    col += vec3(0.92, 0.95, 1.0) * drift * rayMask;

    // Subtle left optical readability feather so floating white typography always breathes
    float leftFeather = smoothstep(0.54, 0.0, uv.x) * uAspectFade;
    col *= 1.0 - leftFeather * 0.13;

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

  varying vec2 vUv;

  void main() {
    vec2 uv = vUv;
    vec4 base = texture2D(uTex, uv);

    if (uChromatic > 0.001 && uReducedMotion < 0.5) {
      vec2 shift = (uv - 0.5) * uChromatic * 0.014;
      float r = texture2D(uTex, clamp(uv + shift, 0.001, 0.999)).r;
      float b = texture2D(uTex, clamp(uv - shift, 0.001, 0.999)).b;
      base.rgb = mix(base.rgb, vec3(r, base.g, b), 0.75);
    }

    vec3 col = base.rgb;
    // Interactive rim & optical lift when selected or hovered
    float specWave = 0.5 + 0.5 * sin(uv.x * 5.2 - uv.y * 4.0 + uTime * 1.4);
    col += vec3(0.76, 0.88, 1.0) * uGlow * (0.28 + 0.35 * specWave);

    float alpha = base.a * uOpacity;
    if (alpha < 0.003) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

const CAUSTIC_FRAG = /* glsl */ `
  precision highp float;
  uniform float uOpacity;
  uniform float uTime;
  uniform float uReducedMotion;
  varying vec2 vUv;

  void main() {
    vec2 d = (vUv - 0.5) * 2.0;
    float r = length(d);
    float ring = exp(-pow((r - 0.36) * 5.2, 2.0));
    float core = exp(-r * r * 5.5);
    float pulse = 0.85 + 0.15 * sin(uTime * 1.8) * (1.0 - uReducedMotion);
    vec3 col = mix(vec3(0.24, 0.52, 0.98), vec3(0.62, 0.84, 1.0), ring) * (core * 0.55 + ring * 0.65) * pulse;
    float alpha = clamp((core * 0.45 + ring * 0.65) * uOpacity, 0.0, 1.0);
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

const LAYER_DEFS = [
  { id: '01-hand', act: 0, z: 0.0, order: 10, parallaxMul: 0.25 },
  { id: '01-droplet', act: 0, z: 1.35, order: 14, parallaxMul: 1.05, breathAmp: 0.022, breathSpeed: 1.25 },

  { id: '02-plate-bot', act: 1, z: -0.36, order: 20, parallaxMul: 0.35, shapeIdx: 2 },
  { id: '02-plate-mid', act: 1, z: 0.08, order: 22, parallaxMul: 0.65, shapeIdx: 1 },
  { id: '02-plate-top', act: 1, z: 0.52, order: 24, parallaxMul: 0.95, shapeIdx: 0 },
  { id: '02-lens-ring', act: 1, z: 0.96, order: 26, parallaxMul: 1.2 },

  { id: '03-hand-disc', act: 2, z: -0.14, order: 30, parallaxMul: 0.35 },
  { id: '03-pagoda', act: 2, z: 0.62, order: 34, parallaxMul: 0.95, breathAmp: 0.024, breathSpeed: 1.05 },

  { id: '04-droplet', act: 3, z: 0.16, order: 40, parallaxMul: 0.65, breathAmp: 0.016, breathSpeed: 1.3 },
  { id: '04-lens-films', act: 3, z: 0.46, order: 42, parallaxMul: 0.95, hotspotTab: 'films', breathAmp: 0.018, breathSpeed: 0.9 },
  { id: '04-lens-awards', act: 3, z: 0.68, order: 44, parallaxMul: 1.08, hotspotTab: 'awards', breathAmp: 0.018, breathSpeed: 1.05 },
  { id: '04-lens-talks', act: 3, z: 0.92, order: 46, parallaxMul: 1.2, hotspotTab: 'talks', breathAmp: 0.018, breathSpeed: 0.85 },

  { id: '05-hand', act: 4, z: -0.04, order: 50, parallaxMul: 0.35 },
  { id: '05-droplet', act: 4, z: 0.86, order: 54, parallaxMul: 1.05, breathAmp: 0.02, breathSpeed: 1.2 },
];

export function createLayeredStage(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x959fae);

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

  // Background oversized plane at BG_Z
  const bgScale = ((BASE_CAM_Z - BG_Z) / BASE_CAM_Z) * 1.65;
  const bgUniforms = {
    uBgStudio: { value: null },
    uBgWindow: { value: null },
    uWindowMix: { value: 0 },
    uTime: { value: 0 },
    uReducedMotion: { value: 0 },
    uAspectFade: { value: 1 },
  };
  bgUniforms.uBgStudio.value = loadTex(LAYER_MANIFEST.backdrops.studio, () => renderOnce());
  bgUniforms.uBgWindow.value = loadTex(LAYER_MANIFEST.backdrops.window, () => renderOnce());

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

  // Subtle floating glass dust motes
  const moteCount = 42;
  const motePos = new Float32Array(moteCount * 3);
  const moteSeed = new Float32Array(moteCount * 2);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.15) * refW * 0.72;
    motePos[i * 3 + 1] = (Math.random() - 0.5) * refH * 0.85;
    motePos[i * 3 + 2] = -0.8 + Math.random() * 1.75;
    moteSeed[i * 2] = Math.random() * Math.PI * 2;
    moteSeed[i * 2 + 1] = 0.4 + Math.random() * 0.8;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0xeaf2ff,
    size: 0.032,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const motePoints = new THREE.Points(moteGeo, moteMat);
  motePoints.renderOrder = 5;
  scene.add(motePoints);

  // Act 05 procedural palm caustic disc between 05-hand and 05-droplet
  const causticUniforms = {
    uOpacity: { value: 0 },
    uTime: { value: 0 },
    uReducedMotion: { value: 0 },
  };
  const causticZ = 0.34;
  const causticScale = (BASE_CAM_Z - causticZ) / BASE_CAM_Z;
  const causticMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15 * causticScale, 0.78 * causticScale),
    new THREE.ShaderMaterial({
      vertexShader: LAYER_VERT,
      fragmentShader: CAUSTIC_FRAG,
      uniforms: causticUniforms,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const causticBaseX = (0.648 - 0.5) * refW * causticScale;
  const causticBaseY = (0.5 - 0.625) * refH * causticScale;
  causticMesh.position.set(causticBaseX, causticBaseY, causticZ);
  causticMesh.renderOrder = 52;
  causticMesh.visible = false;
  scene.add(causticMesh);

  // Build 13 2.5D layer meshes
  const layerItems = [];
  for (const def of LAYER_DEFS) {
    const meta = LAYER_MANIFEST.layers[def.id];
    if (!meta) continue;
    const scaleDepth = (BASE_CAM_Z - def.z) / BASE_CAM_Z;
    const baseX = (meta.cx - 0.5) * refW * scaleDepth;
    const baseY = (0.5 - meta.cy) * refH * scaleDepth;
    const worldW = meta.w * refW * scaleDepth;
    const worldH = meta.h * refH * scaleDepth;

    const uniforms = {
      uTex: { value: loadTex(meta.url, () => renderOnce()) },
      uOpacity: { value: 0 },
      uGlow: { value: 0 },
      uChromatic: { value: 0 },
      uTime: { value: 0 },
      uReducedMotion: { value: 0 },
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

  function updateCameraRest() {
    const w = Math.max(300, window.innerWidth);
    const h = Math.max(300, window.innerHeight);
    state.viewW = w;
    state.viewH = h;
    state.vpAspect = w / h;
    camera.aspect = state.vpAspect;
    camera.updateProjectionMatrix();

    if (state.vpAspect < 0.9) {
      // Portrait phone framing: pull slightly back and focus onto right-hand subjects above copy
      state.restCamX = 1.14;
      state.restCamY = -0.32;
      state.restCamZ = clamp(BASE_CAM_Z * (0.98 / Math.max(state.vpAspect, 0.42)), 9.2, 11.6);
      bgUniforms.uAspectFade.value = 0.35;
    } else if (state.vpAspect > SCENE_ASPECT) {
      state.restCamX = 0;
      state.restCamY = 0;
      state.restCamZ = BASE_CAM_Z * (SCENE_ASPECT / state.vpAspect);
      bgUniforms.uAspectFade.value = 1.0;
    } else {
      state.restCamX = 0;
      state.restCamY = 0;
      state.restCamZ = BASE_CAM_Z;
      bgUniforms.uAspectFade.value = 1.0;
    }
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

    const idleX = Math.sin(t * 0.38) * 0.09 * motionMul;
    const idleY = Math.cos(t * 0.29) * 0.05 * motionMul;
    const px = state.smoothPtrX + idleX;
    const py = state.smoothPtrY + idleY;

    // Camera perspective shift + subtle look-at tilt
    const camAmpX = state.vpAspect < 0.9 ? 0.25 : 0.64;
    const camAmpY = state.vpAspect < 0.9 ? 0.16 : 0.38;
    camera.position.set(
      state.restCamX + px * camAmpX,
      state.restCamY - py * camAmpY,
      state.restCamZ
    );
    camera.lookAt(state.restCamX + px * 0.08, state.restCamY - py * 0.04, 0);
    camera.updateMatrixWorld();

    // Update drifting motes
    moteMat.opacity = state.reducedMotion ? 0.14 : 0.28;
    if (motionMul > 0) {
      const attr = moteGeo.getAttribute('position');
      for (let i = 0; i < moteCount; i++) {
        const phase = moteSeed[i * 2];
        const spd = moteSeed[i * 2 + 1];
        attr.setY(i, attr.getY(i) + Math.sin(t * spd + phase) * 0.0007);
      }
      attr.needsUpdate = true;
    }

    // Compute per-act opacity, Z-dolly, chromatic dispersion, and backdrop blend
    const { fromIdx, toIdx, mix } = getStageSampleParams(state.p);
    const actOpacity = [0, 0, 0, 0, 0];
    const actDollyZ = [0, 0, 0, 0, 0];
    const actChromatic = [0, 0, 0, 0, 0];

    if (fromIdx === toIdx) {
      actOpacity[fromIdx] = 1;
    } else {
      const morphBell = Math.sin(mix * Math.PI);
      actOpacity[fromIdx] = Math.pow(Math.cos(mix * Math.PI * 0.5), 1.15);
      actOpacity[toIdx] = Math.pow(Math.sin(mix * Math.PI * 0.5), 1.15);
      actDollyZ[fromIdx] = mix * 2.1 * motionMul;
      actDollyZ[toIdx] = -(1 - mix) * 2.2 * motionMul;
      actChromatic[fromIdx] = morphBell * 0.65;
      actChromatic[toIdx] = morphBell * 0.65;
    }

    let winMix = 0;
    if (fromIdx === 4 && toIdx === 4) winMix = 1;
    else if (toIdx === 4) winMix = smoothstep(0.15, 0.92, mix);
    else if (fromIdx === 4) winMix = 1 - smoothstep(0.1, 0.85, mix);

    bgUniforms.uWindowMix.value = winMix;
    bgUniforms.uTime.value = t;
    bgUniforms.uReducedMotion.value = state.reducedMotion ? 1 : 0;

    // Fan-out curve in Act 02 proportional to dwell progress around p=25..32
    const act02Spread = clamp((state.p - 18) / 22, 0, 1);

    // Update each 2.5D layer
    for (const item of layerItems) {
      const { def, mesh, uniforms, baseX, baseY, baseZ } = item;
      const op = actOpacity[def.act];
      mesh.visible = op > 0.005;
      if (!mesh.visible) continue;

      let targetExtraZ = 0;
      let targetExtraY = 0;
      let targetGlow = 0;
      let targetTilt = 0;

      // Act 02 product pill selection + scroll fanning
      if (def.act === 1 && typeof def.shapeIdx === 'number') {
        const fanSign = def.shapeIdx === 0 ? 1 : def.shapeIdx === 2 ? -1 : 0;
        targetExtraY += fanSign * act02Spread * 0.075 * motionMul;
        if (def.shapeIdx === state.selectedShapeIdx) {
          targetExtraZ += 0.30;
          targetExtraY += 0.065;
          targetGlow = 0.24;
        } else {
          targetExtraZ -= 0.08;
        }
      }

      // Act 03 pagoda subtle scroll levitation above glass disc
      if (def.id === '03-pagoda') {
        targetExtraY += Math.sin(smoothstep(40, 56, state.p) * Math.PI) * 0.042 * motionMul;
      }

      // Act 04 optical memory hotspot hover/focus response
      if (def.act === 3 && def.hotspotTab) {
        if (state.hoveredHotspot === def.hotspotTab) {
          targetExtraZ += 0.36;
          targetExtraY += 0.04;
          targetGlow = 0.28;
          targetTilt = def.hotspotTab === 'films' ? 0.09 : def.hotspotTab === 'awards' ? -0.09 : 0.07;
        }
      }

      const lerpRate = state.reducedMotion ? 1 : 0.14;
      item.extraZ += (targetExtraZ - item.extraZ) * lerpRate;
      item.extraY += (targetExtraY - item.extraY) * lerpRate;
      item.glowCur += (targetGlow - item.glowCur) * lerpRate;
      item.tiltCur += (targetTilt - item.tiltCur) * lerpRate;

      const breath = (def.breathAmp || 0) * Math.sin(t * (def.breathSpeed || 1) + baseZ * 2.0) * motionMul;

      // Differential Z-depth pointer offset so foreground objects glide genuinely faster across background
      const depthParallaxX = -px * def.parallaxMul * 0.28 * (state.vpAspect < 0.9 ? 0.35 : 1.0);
      const depthParallaxY = py * def.parallaxMul * 0.14 * (state.vpAspect < 0.9 ? 0.35 : 1.0);

      mesh.position.set(
        baseX + depthParallaxX,
        baseY + depthParallaxY + item.extraY + breath,
        baseZ + actDollyZ[def.act] + item.extraZ
      );

      mesh.rotation.y = -px * 0.065 * def.parallaxMul * motionMul + item.tiltCur;
      mesh.rotation.x = py * 0.045 * def.parallaxMul * motionMul;

      uniforms.uOpacity.value = op;
      uniforms.uGlow.value = item.glowCur;
      uniforms.uChromatic.value = actChromatic[def.act];
      uniforms.uTime.value = t;
      uniforms.uReducedMotion.value = state.reducedMotion ? 1 : 0;
    }

    // Act 05 gentle luminous palm caustic breath layered softly over extracted palm caustic
    const op5 = actOpacity[4];
    causticMesh.visible = op5 > 0.005;
    if (causticMesh.visible) {
      causticMesh.position.set(
        causticBaseX - px * 0.16,
        causticBaseY + py * 0.08,
        causticZ + actDollyZ[4]
      );
      causticUniforms.uOpacity.value = op5 * 0.28;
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
      'bg-studio': projectWorldToScreen(bgMesh.position),
    };
    for (const item of layerItems) {
      if (item.mesh.visible) {
        out[item.def.id] = projectWorldToScreen(item.mesh.position);
      }
    }
    return out;
  }

  const restCam = camera.clone();

  function getHotspotScreenCoords() {
    const px = state.reducedMotion ? 0 : state.smoothPtrX;
    const py = state.reducedMotion ? 0 : state.smoothPtrY;
    const camAmpX = state.vpAspect < 0.9 ? 0.25 : 0.64;
    const camAmpY = state.vpAspect < 0.9 ? 0.16 : 0.38;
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
        const dpx = -px * item.def.parallaxMul * 0.28 * (state.vpAspect < 0.9 ? 0.35 : 1.0);
        const dpy = py * item.def.parallaxMul * 0.14 * (state.vpAspect < 0.9 ? 0.35 : 1.0);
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
    getState: () => ({ ...state }),
    getMode: () => 'layered-2.5d',
    dispose() {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      renderer.dispose();
    },
  };
}
