import * as THREE from 'three';
import { createHandRig } from './handRig.js';
import { createMiniPagoda, createTowerInteriorShaft } from './pagoda.js';
import { clamp, lerp, smoothstep } from '../timeline.js';

function createRoundedPlateGeo(width, height, radius = 0.22) {
  const w = width * 0.5;
  const h = height * 0.5;
  const r = Math.min(radius, w * 0.45, h * 0.45);
  const s = new THREE.Shape();
  s.moveTo(-w + r, -h);
  s.lineTo(w - r, -h);
  s.quadraticCurveTo(w, -h, w, -h + r);
  s.lineTo(w, h - r);
  s.quadraticCurveTo(w, h, w - r, h);
  s.lineTo(-w + r, h);
  s.quadraticCurveTo(-w, h, -w, h - r);
  s.lineTo(-w, -h + r);
  s.quadraticCurveTo(-w, -h, -w + r, -h);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.045,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.014,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

function createCoastlineTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 384;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 384);
  ctx.strokeStyle = 'rgba(236, 243, 252, 0.85)';
  ctx.lineWidth = 2;

  // Contour ridges & coastline arcs
  for (let row = 0; row < 10; row++) {
    ctx.beginPath();
    const baseY = 42 + row * 32;
    for (let x = 20; x <= 492; x += 12) {
      const wave = Math.sin(x * 0.018 + row * 0.7) * 18 + Math.cos(x * 0.045 - row) * 8;
      if (x === 20) ctx.moveTo(x, baseY + wave);
      else ctx.lineTo(x, baseY + wave);
    }
    ctx.stroke();
  }
  // Highlight ridge + grid dots
  ctx.fillStyle = 'rgba(230, 240, 255, 0.75)';
  for (let gx = 40; gx <= 470; gx += 46) {
    for (let gy = 40; gy <= 340; gy += 46) {
      ctx.fillRect(gx - 1.5, gy - 1.5, 3, 3);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLiquidDropGeometry() {
  const profile = [
    [0.012, 0.43],
    [0.075, 0.39],
    [0.16, 0.3],
    [0.235, 0.17],
    [0.285, 0.025],
    [0.274, -0.105],
    [0.224, -0.225],
    [0.15, -0.315],
    [0.068, -0.37],
    [0.012, -0.385],
  ].map(([radius, y]) => new THREE.Vector2(radius, y));
  return new THREE.LatheGeometry(profile, 48);
}

function createSwathTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 384;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 384);
  ctx.strokeStyle = 'rgba(218, 229, 245, 0.55)';
  ctx.lineWidth = 1.5;
  for (let x = 24; x < 500; x += 36) {
    ctx.beginPath();
    ctx.moveTo(x, 18);
    ctx.lineTo(x, 366);
    ctx.stroke();
  }
  for (let y = 18; y < 370; y += 36) {
    ctx.beginPath();
    ctx.moveTo(24, y);
    ctx.lineTo(488, y);
    ctx.stroke();
  }
  // Satellite swath diagonal band
  ctx.fillStyle = 'rgba(40, 110, 255, 0.22)';
  ctx.beginPath();
  ctx.moveTo(80, 340);
  ctx.lineTo(190, 340);
  ctx.lineTo(440, 36);
  ctx.lineTo(330, 36);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStripeFilterTexture(vertical = true) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 10) {
    ctx.fillStyle = i % 20 === 0 ? 'rgba(255,255,255,0.28)' : 'rgba(20,30,45,0.12)';
    if (vertical) ctx.fillRect(i, 0, 5, 256);
    else ctx.fillRect(0, i, 256, 5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createShardLensGeo(width = 1.45, height = 0.92, curve = 0.16) {
  // Smooth vesica/almond shape using ShapeGeometry + normalized planar UVs (zero corner clipping)
  const hw = width * 0.5;
  const hh = height * 0.5;
  const s = new THREE.Shape();
  s.moveTo(-hw, 0);
  s.quadraticCurveTo(0, hh * 1.15, hw, 0);
  s.quadraticCurveTo(0, -hh * 1.15, -hw, 0);
  const geo = new THREE.ShapeGeometry(s, 36);
  const pos = geo.attributes.position;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = x / hw;
    const ny = y / hh;
    const r2 = Math.min(1, nx * nx * 0.55 + ny * ny * 0.45);
    pos.setZ(i, (1 - r2) * curve);
    uvs[i * 2] = x / width + 0.5;
    uvs[i * 2 + 1] = y / height + 0.5;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

function createFilmFrameTexture(imgTex) {
  // Wraps loaded image with monochrome dark-room toning + left sprocket edge
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#333c48';
  ctx.fillRect(0, 0, 512, 384);

  const img = imgTex?.image;
  if (img) {
    ctx.save();
    ctx.filter = 'grayscale(78%) contrast(1.08)';
    ctx.drawImage(img, 64, 18, 430, 348);
    ctx.restore();
  }
  // Film sprocket margin on left
  ctx.fillStyle = 'rgba(20, 26, 34, 0.88)';
  ctx.fillRect(0, 0, 62, 384);
  ctx.fillStyle = 'rgba(225, 234, 246, 0.72)';
  for (let y = 18; y < 370; y += 44) {
    ctx.fillRect(18, y, 24, 26);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRunnerRig(matteMat) {
  const root = new THREE.Group();

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.46, 6, 12), matteMat);
  torso.position.y = 0.25;
  torso.rotation.z = -0.52; // forward sprint lean
  root.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 12), matteMat);
  head.position.set(0.27, 0.63, 0);
  root.add(head);

  const makeLimb = (lenA, lenB, r) => {
    const hip = new THREE.Group();
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(r, lenA, 4, 8), matteMat);
    thigh.position.y = -lenA * 0.5;
    hip.add(thigh);
    const knee = new THREE.Group();
    knee.position.y = -lenA;
    hip.add(knee);
    const calf = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.8, lenB, 4, 8), matteMat);
    calf.position.y = -lenB * 0.5;
    knee.add(calf);
    return { hip, knee };
  };

  const legF = makeLimb(0.36, 0.36, 0.068);
  legF.hip.position.set(0.06, -0.02, 0.09);
  legF.hip.rotation.z = 1.15;
  legF.knee.rotation.z = -0.65;
  root.add(legF.hip);

  const legB = makeLimb(0.36, 0.36, 0.065);
  legB.hip.position.set(-0.08, -0.04, -0.09);
  legB.hip.rotation.z = -1.05;
  legB.knee.rotation.z = -0.35;
  root.add(legB.hip);

  const armF = makeLimb(0.28, 0.26, 0.05);
  armF.hip.position.set(0.16, 0.42, 0.14);
  armF.hip.rotation.z = 1.25;
  armF.knee.rotation.z = 0.55;
  root.add(armF.hip);

  const armB = makeLimb(0.28, 0.26, 0.048);
  armB.hip.position.set(0.1, 0.4, -0.14);
  armB.hip.rotation.z = -1.15;
  armB.knee.rotation.z = 0.45;
  root.add(armB.hip);

  return { root, legF, legB, armF, armB };
}

function createCreatorMannequin(matteMat) {
  const g = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.96, 18), matteMat);
  torso.scale.set(1.25, 1, 0.68);
  torso.position.y = 0.48;
  g.add(torso);

  const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 12), matteMat);
  shoulders.scale.set(1.25, 0.42, 0.68);
  shoulders.position.y = 0.9;
  g.add(shoulders);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, 0.18, 12), matteMat);
  neck.position.y = 1.06;
  g.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 14), matteMat);
  head.scale.set(0.88, 1.06, 0.95);
  head.position.set(0, 1.26, 0.03);
  g.add(head);

  // Chair back silhouette
  const chair = new THREE.Mesh(createRoundedPlateGeo(0.68, 0.46, 0.14), matteMat);
  chair.position.set(0, 0.34, 0.38);
  g.add(chair);

  return g;
}

export function buildAllActs(mats) {
  const texLoader = new THREE.TextureLoader();

  // ==================== SHARED HERO: BLUE DOT + LIQUID NECK ====================
  const blueDot = new THREE.Group();
  const dotCore = new THREE.Mesh(new THREE.SphereGeometry(0.068, 22, 18), mats.blueInk);
  const dotShell = new THREE.Mesh(new THREE.SphereGeometry(0.115, 22, 18), mats.heroGlass);
  blueDot.add(dotCore, dotShell);

  // Morphing liquid droplet / lens orb used in Act 01, Act 02 neck, Act 03 orb, Act 05 split, Replay
  const dropletGroup = new THREE.Group();
  const dropletMesh = new THREE.Mesh(createLiquidDropGeometry(), mats.heroGlass);
  dropletGroup.add(dropletMesh);

  // ==================== HERO HANDS ====================
  const glassHand = createHandRig(mats.handGlass);
  const matteHand = createHandRig(mats.matteGrey);

  // ==================== ACT 01: TOUCH & MEMBRANE ====================
  const act01 = new THREE.Group();
  const membraneGeo = new THREE.PlaneGeometry(5.6, 5.6, 36, 36);
  const memOrigPos = membraneGeo.attributes.position.array.slice();
  const membrane = new THREE.Mesh(membraneGeo, mats.glassEdge);
  membrane.rotation.y = -Math.PI / 2;
  membrane.position.set(1.25, 0.3, 0);
  act01.add(membrane);

  const ripple1 = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.255, 40), mats.glassEdge);
  ripple1.rotation.y = -Math.PI / 2;
  ripple1.position.set(1.22, 0.32, 0);
  act01.add(ripple1);

  const ripple2 = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.48, 40), mats.glassEdge);
  ripple2.rotation.y = -Math.PI / 2;
  ripple2.position.set(1.22, 0.32, 0);
  act01.add(ripple2);

  // ==================== ACT 02: 3-LAYER SATELLITE MAP ====================
  const act02 = new THREE.Group();
  const plateGeo = createRoundedPlateGeo(2.8, 1.9, 0.24);

  const mapPlates = [];
  const coastTex = createCoastlineTexture();
  const swathTex = createSwathTexture();

  for (let i = 0; i < 3; i++) {
    const layer = new THREE.Group();
    const plate = new THREE.Mesh(plateGeo, mats.glassEdge);
    plate.rotation.x = -Math.PI / 2;
    plate.userData = { mapLayerIndex: i };
    layer.add(plate);

    if (i === 0) {
      // Orbit ellipse + satellite blip
      const orbitCurve = new THREE.EllipseCurve(0, 0, 0.96, 0.56, 0, Math.PI * 2, false, 0.25);
      const pts = orbitCurve.getPoints(64).map((pt) => new THREE.Vector3(pt.x, 0.042, pt.y));
      const orbitLine = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), mats.wireLine);
      layer.add(orbitLine);
    } else if (i === 1) {
      const coastMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(2.5, 1.65),
        new THREE.MeshBasicMaterial({ map: coastTex, transparent: true, opacity: 0.92, depthWrite: false })
      );
      coastMesh.rotation.x = -Math.PI / 2;
      coastMesh.position.y = 0.04;
      layer.add(coastMesh);
    } else {
      const swathMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(2.55, 1.7),
        new THREE.MeshBasicMaterial({ map: swathTex, transparent: true, opacity: 0.85, depthWrite: false })
      );
      swathMesh.rotation.x = -Math.PI / 2;
      swathMesh.position.y = 0.04;
      layer.add(swathMesh);
    }
    act02.add(layer);
    mapPlates.push(layer);
  }

  // Curved liquid neck connecting map dot (Act 02) to main lens (Act 03)
  const liquidNeckMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.095, 1, 16, 8, true),
    mats.glassEdge
  );
  act02.add(liquidNeckMesh);

  // ==================== ACT 03: PRODUCT LENS & FILTER DISCS ====================
  const act03 = new THREE.Group();
  const bottleGroup = new THREE.Group();
  const bottleBody = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.82, 28), mats.silverMetal);
  bottleBody.position.y = 0.41;
  const bottleCap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.19, 0.26, 28), mats.porcelain);
  bottleCap.position.y = 0.96;
  const bottleRim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.015, 10, 28), mats.silverMetal);
  bottleRim.rotation.x = Math.PI / 2;
  bottleRim.position.y = 0.82;
  bottleGroup.add(bottleBody, bottleCap, bottleRim);
  act03.add(bottleGroup);

  const mainLens = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.12, 0.12, 48), mats.glassEdge);
  mainLens.rotation.x = Math.PI / 2;
  act03.add(mainLens);

  const mainLensRim = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.045, 14, 48), mats.glassEdge);
  act03.add(mainLensRim);

  const stripeTexV = createStripeFilterTexture(true);
  const discOverlayMatA = new THREE.MeshBasicMaterial({
    map: stripeTexV,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const filterDiscA = new THREE.Group();
  const fAMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.74, 0.05, 36), mats.glassEdge);
  fAMesh.rotation.x = Math.PI / 2;
  fAMesh.userData = { filterDiscIndex: 0 };
  const fASurface = new THREE.Mesh(new THREE.CircleGeometry(0.72, 36), discOverlayMatA);
  fASurface.position.z = 0.032;
  fASurface.userData = { filterDiscIndex: 0 };
  const fABottle = bottleGroup.clone();
  fABottle.scale.setScalar(0.84);
  fABottle.position.set(0, -0.45, -0.2);
  filterDiscA.add(fAMesh, fASurface, fABottle);
  act03.add(filterDiscA);

  const filterDiscB = new THREE.Group();
  const fBMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.05, 36), mats.glassEdge);
  fBMesh.rotation.x = Math.PI / 2;
  fBMesh.userData = { filterDiscIndex: 1 };
  const fBBottle = bottleGroup.clone();
  fBBottle.scale.setScalar(0.78);
  fBBottle.position.set(0, -0.42, -0.2);
  filterDiscB.add(fBMesh, fBBottle);
  act03.add(filterDiscB);

  // Spherical crystal orb (p=36) enclosing miniature pagoda
  const crystalOrb = new THREE.Mesh(new THREE.SphereGeometry(0.95, 48, 40), mats.heroGlass);
  act03.add(crystalOrb);

  // ==================== ACT 04: MINI PAGODA + INTERIOR SHAFT ====================
  const act04 = new THREE.Group();
  const miniPagoda = createMiniPagoda(mats.porcelain, mats.glass);
  const pagodaDiskBase = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.075, 36), mats.glassEdge);
  pagodaDiskBase.position.y = -0.038;
  act04.add(miniPagoda, pagodaDiskBase);

  const towerInterior = createTowerInteriorShaft(mats.porcelain, mats.frostedGlass);
  act04.add(towerInterior);

  // ==================== ACT 05: OUT OF CONTROL CHASE & SHARD SPLIT ====================
  const act05 = new THREE.Group();
  const trackGeo = new THREE.BoxGeometry(12, 0.22, 1.85);
  const runway = new THREE.Mesh(trackGeo, mats.darkSlate);
  runway.position.set(0, -0.85, 0);
  runway.rotation.z = 0.28; // rising lower-left to upper-right
  act05.add(runway);

  // Track glossy centerline edge highlight matching tower diagonal beam
  const trackEdge = new THREE.Mesh(new THREE.BoxGeometry(12, 0.035, 0.08), mats.glassEdge);
  trackEdge.position.set(0, -0.73, 0.88);
  trackEdge.rotation.z = 0.28;
  act05.add(trackEdge);

  const runner = createRunnerRig(mats.matteGrey);
  act05.add(runner.root);

  // Thin crimson ribbon curve (never fills screen)
  const ribbonCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-4.2, -1.4, -0.1),
    new THREE.Vector3(-2.6, -0.95, 0.06),
    new THREE.Vector3(-1.3, -0.5, -0.04),
    new THREE.Vector3(-0.2, -0.1, 0.02),
    new THREE.Vector3(1.2, 0.35, 0),
  ]);
  const ribbonMesh = new THREE.Mesh(
    new THREE.TubeGeometry(ribbonCurve, 48, 0.022, 8, false),
    mats.redRibbon
  );
  act05.add(ribbonMesh);

  // ==================== ACT 06: MEMORY 3 CURVED SHARDS ====================
  const act06 = new THREE.Group();
  const shardConfigs = [
    {
      key: 'films',
      title: '影像 · 《明天的孩子》',
      src: './assets/covers/mingtian-de-haizi.webp',
      filmStrip: true,
    },
    {
      key: 'awards',
      title: '获奖 · 荣誉与实证',
      src: './assets/awards/vacat-silver-trophy.webp',
      filmStrip: false,
    },
    {
      key: 'talks',
      title: '分享 · WaytoAGI',
      src: './assets/events/waytoagi-huanhui-talk.webp',
      filmStrip: false,
    },
  ];

  const shardMeshes = [];
  const shardGeo = createShardLensGeo(1.75, 1.12, 0.22);
  for (let i = 0; i < shardConfigs.length; i++) {
    const cfg = shardConfigs[i];
    const holder = new THREE.Group();
    const glassBody = new THREE.Mesh(shardGeo, mats.glassEdge);
    glassBody.userData = { memoryKey: cfg.key, shardIndex: i };
    holder.add(glassBody);

    const texMat = new THREE.MeshBasicMaterial({
      color: 0xd9e1ec,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    texLoader.load(cfg.src, (loaded) => {
      if (cfg.filmStrip) {
        texMat.map = createFilmFrameTexture(loaded);
      } else {
        loaded.colorSpace = THREE.SRGBColorSpace;
        texMat.map = loaded;
      }
      texMat.needsUpdate = true;
    });

    const imagePlane = new THREE.Mesh(createShardLensGeo(1.62, 1.0, 0.175), texMat);
    imagePlane.position.z = 0.015;
    imagePlane.userData = { memoryKey: cfg.key, shardIndex: i };
    holder.add(imagePlane);

    const rimCurve = new THREE.EllipseCurve(0, 0, 0.81, 0.48, 0, Math.PI * 2, false, 0);
    const rimPts = rimCurve.getPoints(48).map((p) => new THREE.Vector3(p.x, p.y * (1 - (p.x / 0.81) * (p.x / 0.81) * 0.2), 0.02));
    const rim = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(rimPts), mats.wireLine);
    holder.add(rim);

    act06.add(holder);
    shardMeshes.push(holder);
  }

  // ==================== ACT 07: STUDIO WINDOW, DESK, CREATOR ====================
  const act07 = new THREE.Group();
  // Vertical window glass partition at x = 0 with central frosted seam mullion
  const studioWindowGlass = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 6.2), mats.frostedGlass);
  studioWindowGlass.position.set(0, 1.5, -0.35);
  act07.add(studioWindowGlass);

  const windowMullion = new THREE.Mesh(new THREE.BoxGeometry(0.11, 6.2, 0.14), mats.glassEdge);
  windowMullion.position.set(0, 1.5, -0.34);
  act07.add(windowMullion);

  // Studio desk on camera side (z > -0.35, right/back view)
  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.14, 1.9), mats.darkSlate);
  deskTop.position.set(-0.95, -0.18, 0.62);
  act07.add(deskTop);

  // Identical miniature pagoda sitting on desk in Act 07 (cleanly visible right of copy)
  const deskPagoda = createMiniPagoda(mats.porcelain, mats.glass);
  deskPagoda.scale.setScalar(0.5);
  deskPagoda.position.set(-0.55, -0.11, 0.52);
  act07.add(deskPagoda);

  const deskScroll = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.64, 16), mats.porcelain);
  deskScroll.rotation.z = Math.PI / 2;
  deskScroll.rotation.y = 0.35;
  deskScroll.position.set(-1.35, -0.04, 0.78);
  act07.add(deskScroll);

  const creator = createCreatorMannequin(mats.matteGrey);
  creator.position.set(0.92, -0.78, 1.05);
  creator.rotation.y = 0.38;
  act07.add(creator);

  // Shared objects accessible by sceneController
  return {
    blueDot,
    dropletGroup,
    dropletMesh,
    glassHand,
    matteHand,
    act01,
    membrane,
    membraneGeo,
    memOrigPos,
    ripple1,
    ripple2,
    act02,
    mapPlates,
    liquidNeckMesh,
    act03,
    bottleGroup,
    mainLens,
    mainLensRim,
    filterDiscA,
    filterDiscB,
    crystalOrb,
    act04,
    miniPagoda,
    pagodaDiskBase,
    towerInterior,
    act05,
    runner,
    ribbonMesh,
    act06,
    shardMeshes,
    act07,
    deskPagoda,
    windowMullion,
    studioWindowGlass,
    discOverlayMatA,
  };
}

export function deformMembrane(act01Group, indentDepth, flattenT) {
  const { membraneGeo, memOrigPos } = act01Group;
  const pos = membraneGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const ox = memOrigPos[i * 3];
    const oy = memOrigPos[i * 3 + 1];
    const r = Math.hypot(ox, oy);
    const bowl = (1 - smoothstep(0.05, 1.8, r)) * indentDepth;
    const baseCurve = (1 - flattenT) * (ox * ox + oy * oy) * 0.025;
    pos.setZ(i, -(bowl + baseCurve));
  }
  pos.needsUpdate = true;
  membraneGeo.computeVertexNormals();
}

export function updateLiquidNeck(mesh, startVec, endVec, thickness = 1) {
  const dir = new THREE.Vector3().subVectors(endVec, startVec);
  const len = Math.max(0.01, dir.length());
  const mid = new THREE.Vector3().addVectors(startVec, endVec).multiplyScalar(0.5);
  mesh.position.copy(mid);
  mesh.scale.set(thickness, len, thickness);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
}

export function updatePresetVisuals(acts, presetIdx) {
  const p = ((presetIdx % 3) + 3) % 3;
  // Preset 0: Neutral matte clean discs, Preset 1: Vertical stripes on disc A, Preset 2: High-contrast hard light
  acts.discOverlayMatA.opacity = p === 1 ? 0.88 : p === 2 ? 0.32 : 0.14;
  acts.filterDiscA.rotation.z = p === 1 ? 0 : p === 2 ? 0.35 : -0.15;
  acts.filterDiscB.rotation.z = p === 2 ? -0.45 : 0.12;
  acts.bottleGroup.rotation.y = p * 0.55;
}
