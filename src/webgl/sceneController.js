import * as THREE from 'three';
import {
  createStudioEnvironment,
  createMaterials,
  createBackdropCanvasTexture,
} from './materials.js';
import { buildAllActs, deformMembrane, updateLiquidNeck, updatePresetVisuals } from './acts.js';
import { clamp, lerp, smoothstep, getActiveActByP } from '../timeline.js';

function createPoseState() {
  return {
    camPos: new THREE.Vector3(0, 0.3, 6.2),
    camTarget: new THREE.Vector3(0.4, 0.35, 0),
    camUp: new THREE.Vector3(0, 1, 0),
    fov: 34,
    roll: 0,
    dotPos: new THREE.Vector3(1.1, 0.85, 0),
    dotScale: new THREE.Vector3(1, 1, 1),
    bgDarkness: 0,
    keyPower: 1,
    handVisible: false,
    handPos: new THREE.Vector3(),
    handRot: new THREE.Euler(),
    handScale: 1,
    handPoseA: 'point',
    handPoseB: 'point',
    handPoseT: 0,
    matteHandVisible: false,
    matteHandPos: new THREE.Vector3(),
    matteHandRot: new THREE.Euler(),
    dropletVisible: false,
    dropletPos: new THREE.Vector3(),
    dropletScale: new THREE.Vector3(1, 1, 1),
  };
}

export function createSceneController(canvas, callbacks = {}) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.transmissionResolutionScale = window.innerWidth < 768 ? 0.42 : 0.66;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const envTex = createStudioEnvironment(renderer);
  scene.environment = envTex;
  const bgTex = createBackdropCanvasTexture();
  scene.background = bgTex;

  const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.05, 80);

  // Studio lights
  const ambient = new THREE.AmbientLight(0xdde6f2, 0.72);
  scene.add(ambient);

  const keyLight = new THREE.DirectionalLight(0xf8fbff, 2.1);
  keyLight.position.set(-4.5, 6.5, 5.2);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xc8daf0, 1.35);
  rimLight.position.set(5.5, 2.5, -4.5);
  scene.add(rimLight);

  const bottomFill = new THREE.DirectionalLight(0x8fa0b5, 0.55);
  bottomFill.position.set(0, -5, 3);
  scene.add(bottomFill);

  const mats = createMaterials();
  const acts = buildAllActs(mats);

  scene.add(
    acts.blueDot,
    acts.dropletGroup,
    acts.glassHand.root,
    acts.matteHand.root,
    acts.act01,
    acts.act02,
    acts.act03,
    acts.act04,
    acts.act05,
    acts.act06,
    acts.act07
  );

  const bgOverlayMat = new THREE.MeshBasicMaterial({
    color: 0x1b232e,
    transparent: true,
    opacity: 0,
    depthTest: false,
    depthWrite: false,
  });
  const bgVeil = new THREE.Mesh(new THREE.PlaneGeometry(40, 26), bgOverlayMat);
  bgVeil.position.z = -18;
  bgVeil.renderOrder = -10;
  camera.add(bgVeil);
  scene.add(camera);

  // Local interactive states
  const state = {
    p: 0,
    r: 0,
    replaying: false,
    reducedMotion: false,
    frozen: false,
    hidden: false,
    pointerX: 0,
    pointerY: 0,
    parallaxX: 0,
    parallaxY: 0,
    selectedMapLayer: -1,
    hoveredMapLayer: -1,
    presetIndex: 0,
    towerOrbitYaw: 0,
    hoveredShard: -1,
    heroTargetX: 0.5,
    heroTargetY: 0.5,
  };

  const raycaster = new THREE.Raycaster();
  const pointerNDC = new THREE.Vector2();

  function resize() {
    const w = Math.max(300, window.innerWidth);
    const h = Math.max(300, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, w < 768 ? 1.75 : 2));
    renderer.transmissionResolutionScale = w < 768 ? 0.42 : 0.66;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();

  function setMapLayerVisibility(p) {
    acts.act01.visible = p <= 12.2;
    acts.act02.visible = p >= 8.2 && p <= 26.2;
    acts.act03.visible = p >= 22.8 && p <= 40.2;
    acts.act04.visible = p >= 35.8 && p <= 54.4;
    acts.act05.visible = p >= 51.5 && p <= 68.4;
    acts.act06.visible = p >= 62.5 && p <= 82.4;
    acts.act07.visible = p >= 77.8 && p <= 96.4;
  }

  function applyTimeline(pInput, rInput = 0, replaying = false) {
    const p = clamp(pInput, 0, 100);
    const r = clamp(rInput, 0, 1);
    const aspect = camera.aspect;
    const isPortrait = aspect < 1.0;

    const ps = createPoseState();
    setMapLayerVisibility(replaying ? 0 : p);

    // Subtle pointer attraction in Act 01 dwell
    const act01HoverScale = p < 4 && !replaying ? 1 : 0;
    const hoverPullX = state.pointerX * 0.14 * act01HoverScale;
    const hoverPullY = -state.pointerY * 0.1 * act01HoverScale;

    if (replaying) {
      // Independent replay r = 0..1: p=100 palm -> droplet -> flip -> p=0
      acts.act01.visible = false;
      acts.act02.visible = false;
      acts.act03.visible = false;
      acts.act04.visible = false;
      acts.act05.visible = false;
      acts.act06.visible = false;
      acts.act07.visible = false;

      ps.handVisible = true;
      ps.dropletVisible = true;

      if (r <= 0.35) {
        const u = smoothstep(0, 0.35, r);
        ps.camPos.set(lerp(-0.48, -0.32, u), lerp(0.85, 0.65, u), lerp(5.4, 5.7, u));
        ps.camTarget.set(lerp(-0.45, -0.45, u), lerp(0.32, 0.28, u), 0);
        ps.fov = lerp(32, 33, u);
        ps.handPos.set(lerp(0.82, 0.68, u), lerp(-0.58, -0.68, u), 0.1);
        ps.handRot.set(lerp(-1.12, -0.55, u), lerp(-0.45, -0.28, u), lerp(0.45, 0.26, u));
        ps.handPoseA = 'invite';
        ps.handPoseB = 'point';
        ps.handPoseT = u;
        ps.dotPos.set(lerp(0.48, 0.92, u), lerp(0.08, 0.72, u), lerp(0.35, 0.15, u));
        ps.dropletPos.copy(ps.dotPos);
        const ds = lerp(0.55, 0.85, u);
        ps.dropletScale.set(ds, ds * 1.1, ds);
      } else if (r <= 0.7) {
        const u = smoothstep(0.35, 0.7, r);
        ps.camPos.set(lerp(-0.32, -0.25, u), lerp(0.65, 0.45, u), lerp(5.7, 5.9, u));
        ps.camTarget.set(-0.42, lerp(0.28, 0.32, u), 0);
        ps.fov = lerp(33, 32, u);
        ps.handPos.set(lerp(0.68, 0.56, u), lerp(-0.68, -0.82, u), 0.08);
        ps.handRot.set(lerp(-0.55, -0.18, u), lerp(-0.28, -0.24, u), lerp(0.26, -0.34, u));
        ps.handPoseA = 'point';
        ps.handPoseB = 'point';
        ps.handPoseT = 0;
        ps.dotPos.set(lerp(0.92, 0.98, u), lerp(0.72, 1.04, u), lerp(0.15, 0.02, u));
        ps.dropletPos.copy(ps.dotPos);
        ps.dropletScale.set(lerp(0.85, 0.95, u), lerp(0.95, 1.28, u), lerp(0.85, 0.95, u));
        // Show subtle liquid neck at r=0.70
        acts.act02.visible = true;
        acts.mapPlates.forEach((pl) => (pl.visible = false));
        acts.liquidNeckMesh.visible = true;
        const neckStart = new THREE.Vector3(0.85, 0.56, 0.04);
        updateLiquidNeck(acts.liquidNeckMesh, neckStart, ps.dotPos, lerp(0.9, 0.55, u));
      } else {
        const u = smoothstep(0.7, 1, r);
        acts.act02.visible = false;
        ps.camPos.set(lerp(-0.25, -0.18, u), lerp(0.45, 0.25, u), lerp(5.9, 6.0, u));
        ps.camTarget.set(lerp(-0.42, -0.36, u), lerp(0.32, 0.34, u), 0);
        ps.fov = lerp(32, 34, u);
        ps.handPos.set(lerp(0.56, 0.42, u), lerp(-0.82, -0.86, u), 0.05);
        ps.handRot.set(lerp(-0.18, -0.14, u), lerp(-0.24, -0.22, u), lerp(-0.34, -0.42, u));
        ps.handPoseA = 'point';
        ps.handPoseB = 'point';
        ps.handPoseT = 0;
        ps.dotPos.set(lerp(0.98, 1.04, u), lerp(1.04, 1.02, u), 0.02);
        ps.dropletPos.copy(ps.dotPos);
        ps.dropletScale.set(lerp(0.95, 1.08, u), lerp(1.28, 1.24, u), lerp(0.95, 1.08, u));
      }
    } else if (p < 12) {
      // ==================== ACT 01 (p 0..12) ====================
      ps.handVisible = true;
      ps.dropletVisible = true;

      if (p <= 4) {
        // Keyframe 01 (p=0): FOV 34, target (73,34)
        const u = smoothstep(0, 4, p);
        ps.camPos.set(-0.18, 0.25, 6.0);
        ps.camTarget.set(-0.36, 0.34, 0);
        ps.fov = 34;
        ps.handPos.set(0.42 + hoverPullX * 0.4, -0.86 + lerp(-0.08, 0.04, u) + hoverPullY * 0.4, 0.05);
        ps.handRot.set(-0.14, -0.22, -0.42);
        ps.handPoseA = 'point';
        ps.handPoseB = 'point';
        ps.handPoseT = 0;
        ps.dotPos.set(1.04 - hoverPullX * 0.45, 1.02 - hoverPullY * 0.35, 0.02);
        ps.dropletPos.copy(ps.dotPos);
        ps.dropletScale.set(1.08, 1.24, 1.08);
        deformMembrane(acts, 0, 0);
        acts.membrane.visible = false;
        acts.ripple1.visible = false;
        acts.ripple2.visible = false;
      } else if (p <= 8) {
        // Keyframe 02 (p=8): Push + orbit right 45°, FOV 26, contact (72,46)
        const u = smoothstep(4, 8, p);
        ps.camPos.set(lerp(-0.18, -1.65, u), lerp(0.25, 0.42, u), lerp(6.0, 3.85, u));
        ps.camTarget.set(lerp(-0.36, 0.56, u), lerp(0.34, 0.4, u), 0);
        ps.fov = lerp(34, 26, u);
        ps.handPos.set(lerp(0.42, -0.26, u), lerp(-0.82, 0.14, u), lerp(0.05, 0.08, u));
        ps.handRot.set(lerp(-0.14, 0.08, u), lerp(-0.22, -0.05, u), lerp(-0.42, -1.42, u));
        ps.handPoseA = 'point';
        ps.handPoseB = 'press';
        ps.handPoseT = u;
        ps.dotPos.set(lerp(1.04, 1.28, u), lerp(1.02, 0.3, u), 0.02);
        ps.dropletPos.copy(ps.dotPos);
        ps.dropletScale.set(lerp(1.08, 0.72, u), lerp(1.24, 1.15, u), lerp(1.08, 1.22, u));

        acts.membrane.visible = true;
        acts.membrane.position.set(1.25, 0.3, 0);
        acts.membrane.rotation.set(0, -Math.PI / 2, 0);
        deformMembrane(acts, u * 0.42, 0);
        acts.ripple1.visible = u > 0.25;
        acts.ripple2.visible = u > 0.45;
        acts.ripple1.scale.setScalar(0.7 + u * 0.65);
        acts.ripple2.scale.setScalar(0.7 + u * 0.9);
      } else {
        // p=8..12: tangent shift, membrane flattens -> separates into 3 map plates
        const u = smoothstep(8, 12, p);
        ps.camPos.set(lerp(-1.65, -0.75, u), lerp(0.42, 2.35, u), lerp(3.85, 5.5, u));
        ps.camTarget.set(lerp(0.56, -0.45, u), lerp(0.4, -0.1, u), 0);
        ps.fov = lerp(26, 30, u);
        ps.handPos.set(lerp(-0.26, -1.95, u), lerp(0.14, -1.5, u), 0.08);
        ps.handRot.set(0.08, -0.05, -1.42);
        ps.handPoseA = 'press';
        ps.handPoseB = 'press';
        ps.handPoseT = 0;

        acts.membrane.visible = u < 0.45;
        acts.ripple1.visible = false;
        acts.ripple2.visible = false;
        deformMembrane(acts, (1 - u) * 0.42, u);
        acts.membrane.rotation.x = lerp(0, -Math.PI / 2, u);

        // Reveal map plates splitting from membrane
        acts.mapPlates.forEach((pl, idx) => {
          pl.visible = true;
          const targetY = idx === 0 ? 0.45 : idx === 1 ? 0 : -0.45;
          pl.position.set(lerp(1.25, 0.55, u), lerp(0.3, targetY, u), 0);
          pl.rotation.set(0, lerp(0, 0.44, u), 0);
        });
        acts.liquidNeckMesh.visible = false;
        ps.dropletVisible = u < 0.65;
        ps.dropletPos.copy(ps.dotPos);
        ps.dotPos.set(lerp(1.28, 1.24, u), lerp(0.3, 0.52, u), lerp(0.02, 0.16, u));
      }
    } else if (p < 26) {
      // ==================== ACT 02 (p 12..26) ====================
      acts.mapPlates.forEach((pl, idx) => {
        pl.visible = true;
        const baseY = idx === 0 ? 0.45 : idx === 1 ? 0 : -0.45;
        const active =
          state.selectedMapLayer === idx || state.hoveredMapLayer === idx;
        const otherSelected =
          (state.selectedMapLayer !== -1 && state.selectedMapLayer !== idx) ||
          (state.hoveredMapLayer !== -1 && state.hoveredMapLayer !== idx);
        const lift = p <= 17 ? (active ? 0.22 : otherSelected ? -0.09 : 0) : 0;
        pl.position.set(0.55, baseY + lift, active ? 0.12 : 0);
        pl.rotation.set(0, 0.44, 0);
      });

      if (p <= 17) {
        // Keyframe 03 (p=14): FOV 30, 23°俯视, 3 plates at (68,51)
        const u = smoothstep(12, 17, p);
        ps.camPos.set(lerp(-0.75, -0.58, u), lerp(2.35, 2.42, u), lerp(5.5, 5.55, u));
        ps.camTarget.set(-0.45, -0.1, 0);
        ps.fov = 30;
        acts.liquidNeckMesh.visible = false;
        const orbAng = lerp(0.55, 0.95, u);
        ps.dotPos.set(0.32 + Math.cos(orbAng) * 0.48, 0.48, Math.sin(orbAng) * 0.35 + 0.15);
      } else if (p <= 22) {
        // Keyframe 04 (p=22): Parallel glide between layers, blue dot at (42,68) pulling neck to lens
        const u = smoothstep(17, 22, p);
        ps.camPos.set(lerp(-0.58, -0.35, u), lerp(2.42, 0.34, u), lerp(5.55, 4.65, u));
        ps.camTarget.set(lerp(-0.45, 0.65, u), lerp(-0.1, 0.18, u), 0);
        ps.fov = lerp(30, 27, u);
        ps.dotPos.set(lerp(0.65, 0.25, u), lerp(0.48, -0.22, u), lerp(0.35, 0.68, u));
        const neckEnd = new THREE.Vector3(1.42, 0.68, -0.28);
        acts.liquidNeckMesh.visible = u > 0.12;
        updateLiquidNeck(acts.liquidNeckMesh, ps.dotPos, neckEnd, 0.72 * u);
        ps.dropletVisible = u > 0.2;
        ps.dropletPos.copy(neckEnd);
        const s = lerp(0.15, 1.55, u);
        ps.dropletScale.set(s, s, s * 0.32);
      } else {
        // p=22..26: Follow neck up-right, map exits behind lens edge occlusion, bottle appears
        const u = smoothstep(22, 26, p);
        ps.camPos.set(lerp(-0.35, -0.58, u), lerp(0.34, 0.55, u), lerp(4.65, 5.85, u));
        ps.camTarget.set(lerp(0.65, -0.45, u), lerp(0.18, 0.1, u), 0);
        ps.fov = lerp(27, 32, u);
        acts.liquidNeckMesh.visible = u < 0.6;
        acts.mapPlates.forEach((pl) => {
          pl.visible = u < 0.7;
          pl.position.x = 0.55 - u * 1.5;
        });
        ps.dropletVisible = u < 0.45;
        ps.dotPos.set(lerp(0.25, 0.78, u), lerp(-0.22, -0.22, u), lerp(0.68, 0.36, u));

        // Reveal Act 03 lens & bottle from p=22.8 onward
        const grow = smoothstep(22.8, 25.8, p);
        acts.bottleGroup.visible = grow > 0.05;
        acts.bottleGroup.position.set(0.5, -0.42, -0.3);
        acts.bottleGroup.scale.setScalar(lerp(0.4, 1, grow));
        acts.mainLens.visible = grow > 0.05;
        acts.mainLensRim.visible = grow > 0.05;
        acts.mainLens.position.set(0.5, 0.08, 0.25);
        acts.mainLensRim.position.copy(acts.mainLens.position);
        acts.mainLens.scale.setScalar(lerp(0.35, 0.96, grow));
        acts.mainLensRim.scale.setScalar(lerp(0.35, 0.96, grow));
        acts.filterDiscA.visible = grow > 0.35;
        acts.filterDiscB.visible = grow > 0.35;
        acts.filterDiscA.position.set(lerp(0.5, -0.48, grow), lerp(0.08, -0.42, grow), 0.42);
        acts.filterDiscB.position.set(lerp(0.5, 1.25, grow), lerp(0.08, 0.52, grow), -0.08);
        acts.crystalOrb.visible = false;
      }
    } else if (p < 40) {
      // ==================== ACT 03 (p 26..40) ====================
      updatePresetVisuals(acts, state.presetIndex);

      if (p <= 31) {
        // Keyframe 05 (p=28): Bottle + main lens centered (62,48) + 2 offset filter discs
        const u = smoothstep(26, 31, p);
        ps.camPos.set(-0.58, 0.55, 5.85);
        ps.camTarget.set(-0.45, 0.1, 0);
        ps.fov = 32;

        acts.bottleGroup.visible = true;
        acts.bottleGroup.position.set(0.5, -0.42, -0.3);
        acts.bottleGroup.scale.setScalar(1);
        acts.mainLens.visible = true;
        acts.mainLensRim.visible = true;
        acts.mainLens.scale.setScalar(0.96);
        acts.mainLensRim.scale.setScalar(0.96);
        acts.mainLens.position.set(0.5, 0.08, 0.25);
        acts.mainLensRim.position.copy(acts.mainLens.position);
        acts.mainLens.rotation.set(Math.PI / 2, 0, 0);
        acts.filterDiscA.visible = true;
        acts.filterDiscB.visible = true;
        acts.filterDiscA.position.set(-0.48, -0.42, 0.42);
        acts.filterDiscB.position.set(1.25, 0.52, -0.08);
        acts.filterDiscA.rotation.y = lerp(-0.1, 0.06, u);
        acts.filterDiscB.rotation.y = lerp(0.1, -0.06, u);
        acts.crystalOrb.visible = false;
        ps.dotPos.set(0.84, 0.06, 0.38);
      } else if (p <= 36) {
        // Keyframe 06 (p=36): Discs fold edge-on into main lens -> spherical orb pinched by two fingers
        const u = smoothstep(31, 36, p);
        ps.camPos.set(lerp(-0.58, -0.45, u), lerp(0.55, 0.25, u), lerp(5.85, 4.35, u));
        ps.camTarget.set(lerp(-0.45, -0.08, u), lerp(0.1, 0.08, u), 0);
        ps.fov = lerp(32, 24, u);

        acts.filterDiscA.visible = u < 0.7;
        acts.filterDiscB.visible = u < 0.7;
        acts.filterDiscA.position.set(lerp(-0.48, 0.5, u), lerp(-0.42, 0.08, u), lerp(0.42, 0.1, u));
        acts.filterDiscB.position.set(lerp(1.25, 0.5, u), lerp(0.52, 0.08, u), lerp(-0.08, 0.1, u));
        acts.filterDiscA.rotation.y = lerp(0, Math.PI / 2, u);
        acts.filterDiscB.rotation.y = lerp(0, -Math.PI / 2, u);

        acts.mainLens.visible = u < 0.48;
        acts.mainLensRim.visible = u < 0.48;
        acts.crystalOrb.visible = u >= 0.3;
        acts.crystalOrb.position.set(0.5, 0.08, 0.05);
        acts.crystalOrb.scale.setScalar(lerp(0.6, 0.74, u));

        // Swap bottle -> mini pagoda under rim occlusion around u=0.52
        const showTower = u >= 0.52;
        acts.bottleGroup.visible = !showTower;
        acts.act04.visible = showTower;
        acts.towerInterior.visible = false;
        acts.pagodaDiskBase.visible = false;
        acts.miniPagoda.visible = showTower;
        acts.miniPagoda.position.set(0.5, -0.36, 0.05);
        acts.miniPagoda.scale.setScalar(0.52);

        // Glass hand enters in pinch pose gripping top & bottom of orb
        ps.handVisible = u > 0.15;
        ps.handPos.set(lerp(-1.6, -0.58, u), lerp(-0.8, -0.45, u), 0.05);
        ps.handRot.set(0.05, 0.18, lerp(-1.35, -1.08, u));
        ps.handPoseA = 'point';
        ps.handPoseB = 'pinch';
        ps.handPoseT = smoothstep(0.15, 0.9, u);

        ps.dotPos.set(lerp(0.84, 0.62, u), lerp(0.06, -0.05, u), 0.32);
      } else {
        // p=36..40: Pull back, wrist rotates 65° from pinch -> open cup palm cradling tower
        const u = smoothstep(36, 40, p);
        ps.camPos.set(lerp(-0.45, -0.52, u), lerp(0.25, 0.42, u), lerp(4.35, 5.55, u));
        ps.camTarget.set(lerp(-0.08, -0.38, u), lerp(0.08, 0.35, u), 0);
        ps.fov = lerp(24, 34, u);

        acts.bottleGroup.visible = false;
        acts.mainLens.visible = false;
        acts.mainLensRim.visible = false;
        acts.filterDiscA.visible = false;
        acts.filterDiscB.visible = false;

        acts.crystalOrb.visible = u < 0.72;
        acts.crystalOrb.position.set(0.5, lerp(0.08, -0.18, u), 0.05);
        acts.crystalOrb.scale.set(lerp(0.74, 0.82, u), lerp(0.74, 0.12, u), lerp(0.74, 0.82, u));

        acts.act04.visible = true;
        acts.towerInterior.visible = false;
        acts.pagodaDiskBase.visible = u > 0.35;
        acts.pagodaDiskBase.position.set(0.5, -0.2, 0);
        acts.miniPagoda.visible = true;
        acts.miniPagoda.position.set(0.5, -0.16, 0);
        acts.miniPagoda.scale.setScalar(lerp(0.52, 1.0, u));

        ps.handVisible = true;
        ps.handPos.set(lerp(-0.58, 0.5, u), lerp(-0.45, -0.82, u), lerp(0.05, -0.05, u));
        ps.handRot.set(lerp(0.05, -1.18, u), lerp(0.18, -0.22, u), lerp(-1.08, 0.16, u));
        ps.handPoseA = 'pinch';
        ps.handPoseB = 'cup';
        ps.handPoseT = u;

        ps.dotPos.set(lerp(0.62, 0.5, u), lerp(-0.05, 0.08, u), lerp(0.32, 0.36, u));
      }
    } else if (p < 54) {
      // ==================== ACT 04 (p 40..54) ====================
      const orbitFade = p <= 45 ? state.towerOrbitYaw : state.towerOrbitYaw * (1 - smoothstep(45, 47, p));
      acts.miniPagoda.rotation.y = orbitFade;
      acts.pagodaDiskBase.rotation.y = orbitFade;

      if (p <= 45) {
        // Keyframe 07 (p=42): Open palm + pagoda x=62%, height ~53%, blue dot in doorway
        ps.camPos.set(-0.52, 0.42, 5.55);
        ps.camTarget.set(-0.38, 0.35, 0);
        ps.fov = 34;

        acts.miniPagoda.visible = true;
        acts.miniPagoda.position.set(0.5, -0.16, 0);
        acts.miniPagoda.scale.setScalar(1.0);
        acts.pagodaDiskBase.visible = true;
        acts.pagodaDiskBase.position.set(0.5, -0.2, 0);
        acts.towerInterior.visible = false;

        ps.handVisible = true;
        ps.handPos.set(0.5, -0.82, -0.05);
        ps.handRot.set(-1.18, -0.22, 0.16);
        ps.handPoseA = 'cup';
        ps.handPoseB = 'cup';
        ps.handPoseT = 0;

        ps.dotPos.set(0.5, 0.06, 0.34);
      } else if (p <= 48) {
        // Push through doorway, hand exits, miniature swaps to full interior shaft behind pillars
        const u = smoothstep(45, 48, p);
        ps.camPos.set(lerp(-0.5, 0.5, u), lerp(0.45, 0.35, u), lerp(5.4, 1.35, u));
        ps.camTarget.set(lerp(-0.42, 0.5, u), lerp(0.52, 0.85, u), lerp(0, -1.2, u));
        ps.fov = lerp(34, 46, u);

        const inside = u >= 0.52;
        acts.miniPagoda.visible = !inside;
        acts.pagodaDiskBase.visible = !inside;
        acts.towerInterior.visible = inside;
        acts.towerInterior.position.set(0.5, -0.2, -1.6);

        ps.handVisible = u < 0.65;
        ps.handPos.set(0.5, -0.82 - u * 0.9, -0.05);
        ps.handRot.set(-1.18, -0.22, 0.16);
        ps.handPoseA = 'cup';
        ps.handPoseB = 'cup';

        ps.dotPos.set(0.5, lerp(0.06, 2.8, u), lerp(0.34, -1.6, u));
      } else if (p <= 50) {
        // Keyframe 08 (p=50): Pitch up ~78°, roll +12°, FOV 54°, skylight oculus (64,35)
        const u = smoothstep(48, 50, p);
        acts.miniPagoda.visible = false;
        acts.pagodaDiskBase.visible = false;
        acts.towerInterior.visible = true;
        acts.towerInterior.position.set(0.5, -0.2, -1.6);

        ps.camPos.set(0.5, lerp(0.35, 0.75, u), lerp(1.35, -1.55, u));
        ps.camTarget.set(lerp(0.5, 0.15, u), lerp(0.85, 11.2, u), lerp(-1.2, -2.5, u));
        ps.fov = lerp(46, 54, u);
        ps.roll = lerp(0, -0.21, u); // +12 deg clockwise
        ps.dotPos.set(0.5, lerp(2.8, 7.8, u), -1.6);
      } else {
        // p=50..54: Surge up shaft along diagonal beam into Act 05 slanted runway
        const u = smoothstep(50, 54, p);
        acts.towerInterior.visible = u < 0.75;
        acts.towerInterior.position.set(0.5, -0.2, -1.6);

        acts.act05.visible = u > 0.28;
        acts.runner.root.position.set(-0.25, -0.1, 0.02);
        acts.runner.root.scale.setScalar(0.75);

        ps.camPos.set(lerp(0.5, 0.1, u), lerp(0.75, 0.15, u), lerp(-1.55, 5.2, u));
        ps.camTarget.set(lerp(0.15, 0.15, u), lerp(11.2, -0.18, u), lerp(-2.5, 0, u));
        ps.fov = lerp(54, 43, u);
        ps.roll = lerp(-0.21, 0.175, u); // +12 deg -> -10 deg tilt
        ps.bgDarkness = lerp(0, 0.42, u);
        ps.dotPos.set(lerp(0.5, 0.95, u), lerp(7.8, -0.35, u), lerp(-1.6, 0.18, u));
      }
    } else if (p < 68) {
      // ==================== ACT 05 (p 54..68) ====================
      ps.bgDarkness = lerp(0.42, 0.08, smoothstep(63, 68, p));
      acts.runner.root.position.set(-0.25 + smoothstep(54, 59, p) * 0.65, -0.08 + smoothstep(54, 59, p) * 0.18, 0.02);
      acts.runner.root.scale.setScalar(0.75);

      if (p <= 58) {
        // Keyframe 09 (p=56): Low-angle chase, FOV 43, roll -10°, runner leaping toward dot + giant fingertip
        ps.camPos.set(0.1, 0.15, 5.2);
        ps.camTarget.set(0.15, -0.18, 0);
        ps.fov = 43;
        ps.roll = 0.175;

        ps.handVisible = true;
        ps.handPos.set(2.05, 1.58, 0.15);
        ps.handRot.set(0.15, -0.22, 2.38); // swooping down from upper right
        ps.handScale = 1.65;
        ps.handPoseA = 'chase';
        ps.handPoseB = 'chase';

        ps.dotPos.set(0.95, -0.35, 0.18);
        ps.dropletVisible = true;
        ps.dropletPos.copy(ps.dotPos);
        ps.dropletScale.set(1.25, 0.72, 0.85);
      } else if (p <= 63) {
        // Keyframe 10 (p=62): Rapid push-in (58-61) + compressed hold around p=62, splits 3 shards behind dot cleanly
        const push = smoothstep(58, 61.5, p);
        const holdShape = clamp((p - 61) / 2, 0, 1);
        const splitU = smoothstep(61.9, 68, p);

        ps.camPos.set(lerp(0.1, 0.48, push), lerp(0.15, 0.12, push), lerp(5.2, 3.35, push));
        ps.camTarget.set(lerp(0.15, 0.72, push), lerp(-0.18, -0.14, push), 0);
        ps.fov = lerp(43, 30, push);
        ps.roll = lerp(0.175, 0.12, push);

        ps.handVisible = true;
        ps.handPos.set(lerp(2.05, 1.56, push), lerp(1.58, 0.92, push), 0.15);
        ps.handRot.set(0.15, -0.22, 2.38);
        ps.handScale = 1.65;
        ps.handPoseA = 'chase';
        ps.handPoseB = 'press';
        ps.handPoseT = push;

        ps.dotPos.set(lerp(0.95, 1.15, push), lerp(-0.35, -0.22, push), 0.24);
        ps.dotScale.set(1 + holdShape * 0.45, 1 - holdShape * 0.25, 1);
        ps.dropletVisible = true;
        ps.dropletPos.copy(ps.dotPos);
        ps.dropletScale.set(1.1 + holdShape * 0.65, 0.55, 0.85);

        acts.act06.visible = splitU > 0.01;
        acts.shardMeshes.forEach((sh, idx) => {
          sh.visible = splitU > 0.01;
          const dirs = [
            new THREE.Vector3(-0.75, 0.92, -0.15),
            new THREE.Vector3(0.82, 0.55, -0.22),
            new THREE.Vector3(0.38, -0.82, -0.18),
          ];
          const origin = ps.dotPos;
          sh.position.set(
            lerp(origin.x + dirs[idx].x * 0.35, origin.x + dirs[idx].x * 1.45, splitU),
            lerp(origin.y + dirs[idx].y * 0.35, origin.y + dirs[idx].y * 1.45, splitU),
            lerp(origin.z - 0.35, origin.z + dirs[idx].z, splitU)
          );
          sh.scale.setScalar(lerp(0.24, 0.72, splitU));
          sh.rotation.set(0.12 * (1 - splitU), (idx - 1) * 0.25, (idx === 0 ? 0.3 : idx === 1 ? -0.22 : 0.12));
        });
      } else {
        // p=63..68: Pull back and level camera; shards fly to Act 06 coordinates
        const u = smoothstep(63, 68, p);
        ps.camPos.set(lerp(0.48, -0.5, u), lerp(0.12, 0.22, u), lerp(3.2, 5.4, u));
        ps.camTarget.set(lerp(0.78, -0.25, u), lerp(-0.16, 0.1, u), 0);
        ps.fov = lerp(30, 32, u);
        ps.roll = lerp(0.12, 0, u);

        acts.runner.root.position.x = -0.25 - u * 3.0;
        acts.ribbonMesh.position.x = -u * 3.5;

        acts.act06.visible = true;
        const targets = getAct06Targets(isPortrait);
        const splitFrom = new THREE.Vector3(1.15, -0.22, 0.18);
        acts.shardMeshes.forEach((sh, idx) => {
          sh.visible = true;
          const tPos = targets[idx].pos;
          sh.position.set(
            lerp(splitFrom.x + (idx - 1) * 0.35, tPos.x, u),
            lerp(splitFrom.y + (idx === 0 ? 0.45 : -0.2), tPos.y, u),
            lerp(splitFrom.z, tPos.z, u)
          );
          sh.scale.setScalar(lerp(0.68, targets[idx].scale, u));
          sh.rotation.set(
            lerp(0.2, 0, u),
            lerp((idx - 1) * 0.4, targets[idx].rotY, u),
            lerp(0.3, targets[idx].rotZ, u)
          );
        });
        ps.dotPos.set(lerp(1.15, 0.28, u), lerp(-0.22, 0.08, u), lerp(0.18, 0.22, u));
        ps.dotScale.set(lerp(1.35, 1, u), lerp(0.75, 1, u), 1);
      }
      // Reset track translation when entering <=63 cleanly
      if (p <= 63) {
        acts.ribbonMesh.position.set(0, 0, 0);
      }
    } else if (p < 82) {
      // ==================== ACT 06 (p 68..82) ====================
      const targets = getAct06Targets(isPortrait);
      acts.act06.visible = true;

      if (p <= 73) {
        // Keyframe 11 (p=70): 3 curved shards hover, blue dot (60,51), FOV 32
        ps.camPos.set(-0.5, 0.22, 5.4);
        ps.camTarget.set(-0.25, 0.1, 0);
        ps.fov = 32;

        acts.shardMeshes.forEach((sh, idx) => {
          sh.visible = true;
          sh.position.copy(targets[idx].pos);
          sh.scale.setScalar(targets[idx].scale);
          const tilt = state.hoveredShard === idx ? 0.14 : 0;
          sh.rotation.set(0, targets[idx].rotY - tilt, targets[idx].rotZ);
        });
        ps.dotPos.set(0.28, 0.08, 0.22);
      } else if (p <= 78) {
        // Keyframe 12 (p=78): Push into upper Film shard, glass fingertip grazes edge at (62,48)
        const u = smoothstep(73, 78, p);
        const filmPos = targets[0].pos;
        ps.camPos.set(lerp(-0.5, filmPos.x + 0.1, u), lerp(0.22, filmPos.y, u), lerp(5.4, 2.7, u));
        ps.camTarget.set(lerp(-0.25, filmPos.x + 0.16, u), lerp(0.1, filmPos.y, u), 0);
        ps.fov = lerp(32, 25, u);

        acts.shardMeshes.forEach((sh, idx) => {
          sh.visible = idx === 0 || u < 0.7;
          sh.position.copy(targets[idx].pos);
          sh.scale.setScalar(targets[idx].scale);
          sh.rotation.set(0, targets[idx].rotY, targets[idx].rotZ);
        });

        ps.handVisible = u > 0.2;
        ps.handPos.set(lerp(2.4, filmPos.x + 1.48, u), lerp(filmPos.y - 1.05, filmPos.y - 0.82, u), 0.16);
        ps.handRot.set(0.08, -0.25, 0.62);
        ps.handPoseA = 'touch';
        ps.handPoseB = 'touch';
        ps.dotPos.set(lerp(0.28, filmPos.x + 0.45, u), lerp(0.08, filmPos.y + 0.02, u), 0.18);
      } else {
        // p=78..82: Shard straight edge aligns with studio window frame; pulls back to creator studio
        const u = smoothstep(78, 82, p);
        acts.shardMeshes.forEach((sh, idx) => {
          sh.visible = idx === 0 && u < 0.55;
        });
        acts.act07.visible = u > 0.2;
        acts.matteHand.root.visible = true;

        ps.camPos.set(lerp(0.2, 0.35, u), lerp(0.75, 0.68, u), lerp(2.7, 4.15, u));
        ps.camTarget.set(lerp(0.26, -0.22, u), lerp(0.75, 0.38, u), lerp(0, 0.15, u));
        ps.fov = lerp(25, 36, u);

        ps.handVisible = u < 0.65;
        ps.handPos.set(1.4, -0.1, 0.1);
        ps.handRot.set(0.08, -0.25, 0.65);
        ps.handPoseA = 'touch';

        ps.matteHandVisible = u > 0.25;
        ps.matteHandPos.set(0.55, -0.25, 0.72);
        ps.matteHandRot.set(-0.18, 0.52, 0.48);
        ps.dotPos.set(lerp(0.42, -0.05, u), lerp(0.77, 0.48, u), lerp(0.18, -0.25, u));
      }
    } else if (p < 96) {
      // ==================== ACT 07 (p 82..96) ====================
      acts.act07.visible = true;

      if (p <= 87) {
        // Keyframe 13 (p=84): Behind shoulder studio shot (63,47), FOV 36
        ps.camPos.set(0.35, 0.68, 4.15);
        ps.camTarget.set(-0.22, 0.38, 0.15);
        ps.fov = 36;

        ps.matteHandVisible = true;
        ps.matteHandPos.set(0.55, -0.25, 0.72);
        ps.matteHandRot.set(-0.18, 0.52, 0.48);

        ps.handVisible = true;
        ps.handPos.set(0.52, -0.28, -0.82);
        ps.handRot.set(0.15, 2.7, -0.45);
        ps.handScale = 0.72;
        ps.handPoseA = 'touch';
        ps.handPoseB = 'touch';
        ps.dotPos.set(-0.05, 0.48, -0.25);
      } else if (p <= 92) {
        // Keyframe 14 (p=92): Over-shoulder close-up to vertical seam (55,48) where both index fingertips meet cleanly without intersecting
        const u = smoothstep(87, 92, p);
        ps.camPos.set(lerp(0.35, -0.08, u), lerp(0.68, 0.54, u), lerp(4.15, 2.55, u));
        ps.camTarget.set(lerp(-0.22, -0.05, u), lerp(0.38, 0.44, u), lerp(0.15, -0.35, u));
        ps.fov = lerp(36, 25, u);

        ps.matteHandVisible = true;
        ps.matteHandPos.set(lerp(0.55, -0.68, u), lerp(-0.25, -0.14, u), lerp(0.72, -0.18, u));
        ps.matteHandRot.set(lerp(-0.18, 0.05, u), lerp(0.52, 0.95, u), lerp(0.48, -1.12, u));

        ps.handVisible = true;
        ps.handPos.set(lerp(0.52, 0.74, u), lerp(-0.28, -0.14, u), lerp(-0.82, -0.52, u));
        ps.handRot.set(lerp(0.15, 0.04, u), lerp(2.7, -1.02, u), lerp(-0.45, 1.15, u));
        ps.handScale = lerp(0.72, 0.85, u);
        ps.handPoseA = 'touch';
        ps.handPoseB = 'touch';

        ps.dotPos.set(lerp(-0.05, 0.02, u), lerp(0.48, 0.42, u), lerp(-0.25, -0.35, u));
      } else {
        // p=92..96: Glide across seam to glass side; matte hand exits left; wrist turns palm-up
        const u = smoothstep(92, 96, p);
        ps.camPos.set(lerp(-0.08, -0.48, u), lerp(0.54, 0.85, u), lerp(2.55, 5.4, u));
        ps.camTarget.set(lerp(-0.05, -0.45, u), lerp(0.44, 0.32, u), lerp(-0.35, 0, u));
        ps.fov = lerp(25, 32, u);

        acts.act07.visible = u < 0.72;
        ps.matteHandVisible = u < 0.55;
        ps.matteHandPos.set(-0.68 - u * 1.4, -0.14, -0.18);
        ps.matteHandRot.set(0.05, 0.95, -1.12);

        ps.handVisible = true;
        ps.handPos.set(lerp(0.74, 0.82, u), lerp(-0.14, -0.58, u), lerp(-0.52, 0.1, u));
        ps.handRot.set(lerp(0.04, -1.12, u), lerp(-1.02, -0.45, u), lerp(1.15, 0.45, u));
        ps.handScale = lerp(0.85, 1.0, u);
        ps.handPoseA = 'touch';
        ps.handPoseB = 'invite';
        ps.handPoseT = u;

        ps.dotPos.set(lerp(0.02, 0.48, u), lerp(0.42, 0.08, u), lerp(-0.35, 0.35, u));
      }
    } else {
      // ==================== ACT 08 (p 96..100) ====================
      // Keyframe 15 (p=100): Calm Act 01 light, open palm from lower-right, blue dot at (67,56), FOV 32
      ps.camPos.set(-0.48, 0.85, 5.4);
      ps.camTarget.set(-0.45, 0.32, 0);
      ps.fov = 32;

      ps.handVisible = true;
      ps.handPos.set(0.82, -0.58 + hoverPullY * 0.2, 0.1);
      ps.handRot.set(-1.12, -0.45, 0.45);
      ps.handPoseA = 'invite';
      ps.handPoseB = 'invite';
      ps.handPoseT = 0;

      ps.dotPos.set(0.48, 0.08, 0.35);
      ps.dropletVisible = true;
      ps.dropletPos.copy(ps.dotPos);
      ps.dropletScale.setScalar(0.55);
    }

    // Mobile portrait framing shift: bring right-side subject near x~50%, y~35%
    if (isPortrait) {
      const portraitShift = clamp((1 - aspect) * 1.15, 0, 0.72);
      ps.camTarget.x += 1.05 * portraitShift;
      ps.camTarget.y -= 0.48 * portraitShift;
    }

    // Subtle pointer parallax ONLY in dwell windows
    const act = getActiveActByP(p);
    const inDwell = !replaying && !state.reducedMotion && p >= act.dwellStart && p <= act.dwellEnd;
    const targetPX = inDwell ? state.pointerX : 0;
    const targetPY = inDwell ? state.pointerY : 0;
    state.parallaxX = lerp(state.parallaxX, targetPX, 0.1);
    state.parallaxY = lerp(state.parallaxY, targetPY, 0.1);

    const yawOff = state.parallaxX * THREE.MathUtils.degToRad(3.0);
    const pitchOff = state.parallaxY * THREE.MathUtils.degToRad(2.0);
    const dist = ps.camPos.distanceTo(ps.camTarget);
    const finalTarget = ps.camTarget.clone();
    finalTarget.x += Math.sin(yawOff) * dist * 0.42;
    finalTarget.y += Math.sin(pitchOff) * dist * 0.35;

    camera.fov = ps.fov;
    camera.updateProjectionMatrix();
    camera.position.copy(ps.camPos);
    camera.up.copy(ps.camUp);
    camera.lookAt(finalTarget);
    if (Math.abs(ps.roll) > 0.0001) {
      camera.rotateZ(ps.roll);
    }
    camera.updateMatrixWorld();

    // Update backdrop darkness & key light
    bgOverlayMat.opacity = ps.bgDarkness;
    keyLight.intensity = 2.1 * (1 - ps.bgDarkness * 0.35);

    // Update hero blue dot
    acts.blueDot.visible = true;
    acts.blueDot.position.copy(ps.dotPos);
    acts.blueDot.scale.copy(ps.dotScale);

    // Update glass droplet
    acts.dropletGroup.visible = ps.dropletVisible;
    acts.dropletGroup.position.copy(ps.dropletPos);
    acts.dropletGroup.scale.copy(ps.dropletScale);

    // Update hero glass hand
    acts.glassHand.root.visible = ps.handVisible;
    if (ps.handVisible) {
      acts.glassHand.root.position.copy(ps.handPos);
      acts.glassHand.root.rotation.copy(ps.handRot);
      acts.glassHand.root.scale.setScalar(ps.handScale);
      acts.glassHand.setPose(ps.handPoseA, ps.handPoseB, ps.handPoseT);
    }

    // Update creator matte hand
    acts.matteHand.root.visible = ps.matteHandVisible;
    if (ps.matteHandVisible) {
      acts.matteHand.root.position.copy(ps.matteHandPos);
      acts.matteHand.root.rotation.copy(ps.matteHandRot);
      acts.matteHand.root.scale.setScalar(0.68);
      acts.matteHand.setPose('touch', 'touch', 0);
    }

    // Project blueDot onto screen % for debug / telemetry verification
    const proj = ps.dotPos.clone().project(camera);
    state.heroTargetX = Math.round(((proj.x + 1) * 0.5) * 1000) / 10;
    state.heroTargetY = Math.round(((1 - proj.y) * 0.5) * 1000) / 10;
  }

  function getAct06Targets(isPortrait) {
    if (isPortrait) {
      return [
        { pos: new THREE.Vector3(-0.35, 0.72, 0.1), scale: 0.72, rotY: 0.14, rotZ: 0.18 },
        { pos: new THREE.Vector3(0.75, 0.56, -0.08), scale: 0.64, rotY: -0.22, rotZ: -0.18 },
        { pos: new THREE.Vector3(0.2, -0.18, 0.12), scale: 0.68, rotY: -0.06, rotZ: 0.06 },
      ];
    }
    return [
      { pos: new THREE.Vector3(-0.08, 0.75, 0.08), scale: 0.86, rotY: 0.18, rotZ: 0.22 },
      { pos: new THREE.Vector3(1.18, 0.52, -0.15), scale: 0.72, rotY: -0.28, rotZ: -0.2 },
      { pos: new THREE.Vector3(0.62, -0.68, 0.12), scale: 0.82, rotY: -0.1, rotZ: 0.08 },
    ];
  }

  function handlePointerMove(clientX, clientY) {
    pointerNDC.x = (clientX / window.innerWidth) * 2 - 1;
    pointerNDC.y = -(clientY / window.innerHeight) * 2 + 1;
    state.pointerX = pointerNDC.x;
    state.pointerY = pointerNDC.y;

    if (state.frozen || state.replaying) return;
    raycaster.setFromCamera(pointerNDC, camera);

    if (state.p >= 12 && state.p <= 17) {
      const hits = raycaster.intersectObjects(acts.mapPlates, true);
      const hitLayer = hits.find((h) => h.object.userData?.mapLayerIndex !== undefined);
      const idx = hitLayer ? hitLayer.object.userData.mapLayerIndex : -1;
      if (idx !== state.hoveredMapLayer) {
        state.hoveredMapLayer = idx;
        canvas.style.cursor = idx !== -1 ? 'pointer' : 'default';
        callbacks.onMapLayerHover?.(idx);
      }
      return;
    }

    if (state.p >= 68 && state.p <= 73) {
      const hits = raycaster.intersectObjects(acts.shardMeshes, true);
      const hitShard = hits.find((h) => h.object.userData?.shardIndex !== undefined);
      const idx = hitShard ? hitShard.object.userData.shardIndex : -1;
      if (idx !== state.hoveredShard) {
        state.hoveredShard = idx;
        canvas.style.cursor = idx !== -1 ? 'pointer' : 'default';
        callbacks.onShardHover?.(idx);
      }
      return;
    }

    canvas.style.cursor =
      (state.p < 4 && acts.dropletGroup.visible) ||
      (state.p >= 26 && state.p <= 31) ||
      (state.p >= 40 && state.p <= 45)
        ? 'grab'
        : 'default';
  }

  function handleClick(clientX, clientY) {
    if (state.frozen || state.replaying) return false;
    pointerNDC.x = (clientX / window.innerWidth) * 2 - 1;
    pointerNDC.y = -(clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(pointerNDC, camera);

    if (state.p < 4) {
      const hits = raycaster.intersectObjects([acts.dropletGroup, acts.blueDot], true);
      if (hits.length > 0) {
        callbacks.onTouchDroplet?.();
        return true;
      }
    }

    if (state.p >= 12 && state.p <= 17) {
      const hits = raycaster.intersectObjects(acts.mapPlates, true);
      const hitLayer = hits.find((h) => h.object.userData?.mapLayerIndex !== undefined);
      if (hitLayer) {
        const idx = hitLayer.object.userData.mapLayerIndex;
        state.selectedMapLayer = state.selectedMapLayer === idx ? -1 : idx;
        callbacks.onMapLayerSelect?.(state.selectedMapLayer);
        return true;
      }
    }

    if (state.p >= 26 && state.p <= 31) {
      const hits = raycaster.intersectObjects([acts.filterDiscA, acts.filterDiscB], true);
      if (hits.length > 0) {
        state.presetIndex = (state.presetIndex + 1) % 3;
        callbacks.onPresetChange?.(state.presetIndex);
        return true;
      }
    }

    if (state.p >= 68 && state.p <= 73) {
      const hits = raycaster.intersectObjects(acts.shardMeshes, true);
      const hitShard = hits.find((h) => h.object.userData?.memoryKey);
      if (hitShard) {
        callbacks.onOpenMemory?.(hitShard.object.userData.memoryKey);
        return true;
      }
    }
    return false;
  }

  let rafId = 0;
  function renderOnce() {
    applyTimeline(state.p, state.r, state.replaying);
    renderer.render(scene, camera);
  }

  function startLoop(onTick) {
    if (rafId) return;
    const tick = (now) => {
      rafId = requestAnimationFrame(tick);
      if (state.hidden || state.frozen) return;
      onTick?.(now);
      renderOnce();
    };
    rafId = requestAnimationFrame(tick);
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  return {
    resize,
    renderOnce,
    startLoop,
    stopLoop,
    handlePointerMove,
    handleClick,
    setState(patch) {
      Object.assign(state, patch);
    },
    getState() {
      return state;
    },
    getTelemetry() {
      return {
        p: Number(state.p.toFixed(2)),
        r: Number(state.r.toFixed(3)),
        fov: Number(camera.fov.toFixed(1)),
        dotScreenX: state.heroTargetX,
        dotScreenY: state.heroTargetY,
        presetIndex: state.presetIndex,
        selectedMapLayer: state.selectedMapLayer,
        towerOrbitYawDeg: Math.round(THREE.MathUtils.radToDeg(state.towerOrbitYaw)),
      };
    },
    dispose() {
      stopLoop();
      renderer.dispose();
    },
  };
}
