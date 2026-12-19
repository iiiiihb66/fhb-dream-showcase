import * as THREE from 'three';

const RADIAL_SEGMENTS = 16;
const TUBE_SEGMENTS = 28;

function makeTubeGeometry() {
  const ringSize = RADIAL_SEGMENTS + 1;
  const ringCount = TUBE_SEGMENTS + 1;
  const vertexCount = ringSize * ringCount;
  const positions = new Float32Array(vertexCount * 3);
  const indices = [];

  for (let row = 0; row < TUBE_SEGMENTS; row++) {
    for (let col = 0; col < RADIAL_SEGMENTS; col++) {
      const a = row * ringSize + col;
      const b = a + ringSize;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }

  const startCap = vertexCount;
  const endCap = vertexCount + 1;
  for (let col = 0; col < RADIAL_SEGMENTS; col++) {
    const first = col;
    const next = col + 1;
    const last = TUBE_SEGMENTS * ringSize + col;
    const lastNext = last + 1;
    indices.push(startCap, next, first, endCap, last, lastNext);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array((vertexCount + 2) * 3), 3));
  geometry.setIndex(indices);
  return { geometry, vertexCount, ringSize, startCap, endCap };
}

function updateTube(tube, points, baseRadius) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal', 0.42);
  const frames = curve.computeFrenetFrames(TUBE_SEGMENTS, false);
  const position = tube.geometry.attributes.position;
  const temp = new THREE.Vector3();

  for (let row = 0; row <= TUBE_SEGMENTS; row++) {
    const t = row / TUBE_SEGMENTS;
    const center = curve.getPointAt(t);
    const tipFalloff = 0.46 + 0.54 * Math.sin(Math.PI * t) ** 0.38;
    const jointBulge =
      1 + 0.12 * Math.exp(-(((t - 0.34) / 0.075) ** 2)) + 0.1 * Math.exp(-(((t - 0.68) / 0.075) ** 2));
    const radius = baseRadius * tipFalloff * jointBulge;

    for (let col = 0; col <= RADIAL_SEGMENTS; col++) {
      const angle = (col / RADIAL_SEGMENTS) * Math.PI * 2;
      temp
        .copy(frames.normals[row])
        .multiplyScalar(Math.cos(angle) * radius)
        .addScaledVector(frames.binormals[row], Math.sin(angle) * radius)
        .add(center);
      position.setXYZ(
        row * tube.ringSize + col,
        temp.x,
        temp.y,
        temp.z
      );
    }
  }

  const first = points[0];
  const last = points[points.length - 1];
  position.setXYZ(tube.startCap, first.x, first.y, first.z);
  position.setXYZ(tube.endCap, last.x, last.y, last.z);
  position.needsUpdate = true;
  tube.geometry.computeVertexNormals();
  tube.geometry.computeBoundingSphere();
}

function pointInPalm(palmGroup, object, localPoint = new THREE.Vector3()) {
  palmGroup.updateWorldMatrix(true, false);
  object.updateWorldMatrix(true, false);
  const worldPoint = object.localToWorld(localPoint.clone());
  return palmGroup.worldToLocal(worldPoint);
}

function createTubeMesh(parent, material, name, baseRadius) {
  const tube = makeTubeGeometry();
  const mesh = new THREE.Mesh(tube.geometry, material);
  mesh.name = name;
  mesh.frustumCulled = false;
  parent.add(mesh);
  return { ...tube, mesh, baseRadius };
}

/** Procedural glass hand with continuously skinned fingers and an opposable thumb. */
export function createHandRig(material) {
  const root = new THREE.Group();
  const wrist = new THREE.Group();
  root.add(wrist);

  const forearmGeo = new THREE.CylinderGeometry(0.32, 0.44, 1.35, 28);
  forearmGeo.translate(0, -0.78, 0);
  const forearm = new THREE.Mesh(forearmGeo, material);
  forearm.scale.set(1.15, 1, 0.68);
  wrist.add(forearm);

  const wristJoint = new THREE.Mesh(new THREE.SphereGeometry(0.28, 24, 18), material);
  wristJoint.scale.set(1.15, 0.72, 0.68);
  wrist.add(wristJoint);

  const palmGroup = new THREE.Group();
  wrist.add(palmGroup);

  const palmShape = new THREE.Shape();
  palmShape.moveTo(-0.28, 0.04);
  palmShape.quadraticCurveTo(-0.42, 0.44, -0.36, 0.86);
  palmShape.quadraticCurveTo(0, 0.98, 0.38, 0.82);
  palmShape.quadraticCurveTo(0.44, 0.42, 0.28, 0.04);
  palmShape.quadraticCurveTo(0, -0.04, -0.28, 0.04);
  const palmExtrude = new THREE.ExtrudeGeometry(palmShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelSegments: 8,
    steps: 1,
    bevelSize: 0.065,
    bevelThickness: 0.065,
  });
  palmExtrude.translate(0, 0, -0.07);
  palmGroup.add(new THREE.Mesh(palmExtrude, material));

  const fingerConfigs = [
    { name: 'index', baseX: -0.31, baseY: 0.92, baseZ: 0.02, spreadZ: 0.08, segs: [0.42, 0.28, 0.22], r: 0.092 },
    { name: 'middle', baseX: -0.1, baseY: 0.96, baseZ: 0.02, spreadZ: 0.02, segs: [0.46, 0.31, 0.24], r: 0.096 },
    { name: 'ring', baseX: 0.12, baseY: 0.93, baseZ: 0.01, spreadZ: -0.04, segs: [0.43, 0.29, 0.22], r: 0.09 },
    { name: 'pinky', baseX: 0.33, baseY: 0.85, baseZ: -0.01, spreadZ: -0.1, segs: [0.33, 0.23, 0.18], r: 0.078 },
  ];

  const fingers = {};
  const fingerTubes = {};
  for (const cfg of fingerConfigs) {
    const j1 = new THREE.Group();
    j1.position.set(cfg.baseX, cfg.baseY, cfg.baseZ);
    j1.rotation.z = cfg.spreadZ;
    palmGroup.add(j1);

    const j2 = new THREE.Group();
    j2.position.y = cfg.segs[0];
    j1.add(j2);
    const j3 = new THREE.Group();
    j3.position.y = cfg.segs[1];
    j2.add(j3);
    const tipMarker = new THREE.Object3D();
    tipMarker.position.y = cfg.segs[2];
    j3.add(tipMarker);

    fingers[cfg.name] = { j1, j2, j3, tipMarker };
    fingerTubes[cfg.name] = createTubeMesh(palmGroup, material, `${cfg.name}-continuous-skin`, cfg.r);
  }

  const thenar = new THREE.Mesh(new THREE.SphereGeometry(0.19, 24, 18), material);
  thenar.position.set(-0.35, 0.34, 0.02);
  thenar.scale.set(0.86, 1.28, 0.78);
  palmGroup.add(thenar);

  const thumbBase = new THREE.Group();
  thumbBase.position.set(-0.42, 0.28, 0.08);
  thumbBase.rotation.set(0.18, 0.45, 0.65);
  palmGroup.add(thumbBase);
  const tj1 = new THREE.Group();
  tj1.position.set(0, 0.14, 0.02);
  thumbBase.add(tj1);
  const tj2 = new THREE.Group();
  tj2.position.y = 0.32;
  tj1.add(tj2);
  const thumbTipMarker = new THREE.Object3D();
  thumbTipMarker.position.y = 0.27;
  tj2.add(thumbTipMarker);
  const thumbTube = createTubeMesh(palmGroup, material, 'thumb-continuous-skin', 0.095);

  const palmCenterMarker = new THREE.Object3D();
  palmCenterMarker.position.set(0, 0.56, 0.24);
  palmGroup.add(palmCenterMarker);

  const POSE_DEFS = {
    point: { index: [0.06, 0.05, 0.04], middle: [0.68, 0.78, 0.54], ring: [0.85, 0.92, 0.65], pinky: [0.95, 0.95, 0.72], thumb: [0.42, 0.48, 0.35] },
    press: { index: [0.12, 0.08, 0.04], middle: [0.76, 0.88, 0.62], ring: [0.92, 0.98, 0.72], pinky: [1.02, 1.04, 0.78], thumb: [0.48, 0.52, 0.42] },
    pinch: { index: [0.55, 0.58, 0.45], middle: [0.75, 0.82, 0.58], ring: [0.94, 0.95, 0.68], pinky: [1.05, 1.02, 0.75], thumb: [0.32, 0.22, 0.35] },
    cup: { index: [0.28, 0.26, 0.18], middle: [0.24, 0.24, 0.18], ring: [0.26, 0.26, 0.2], pinky: [0.32, 0.28, 0.22], thumb: [0.16, 0.22, 0.18] },
    chase: { index: [0.05, 0.06, 0.04], middle: [0.46, 0.56, 0.42], ring: [0.65, 0.74, 0.56], pinky: [0.78, 0.82, 0.62], thumb: [0.36, 0.38, 0.25] },
    touch: { index: [0.08, 0.08, 0.05], middle: [0.55, 0.64, 0.46], ring: [0.74, 0.82, 0.58], pinky: [0.85, 0.88, 0.65], thumb: [0.34, 0.34, 0.28] },
    invite: { index: [0.22, 0.22, 0.16], middle: [0.2, 0.22, 0.16], ring: [0.25, 0.26, 0.18], pinky: [0.32, 0.3, 0.22], thumb: [0.12, 0.18, 0.14] },
  };

  function refreshFinger(finger, tube) {
    const points = [finger.j1, finger.j2, finger.j3, finger.tipMarker].map((node) =>
      pointInPalm(palmGroup, node)
    );
    updateTube(tube, points, tube.baseRadius);
  }

  function setPose(poseNameOrBlend, targetName, t = 0) {
    const A = typeof poseNameOrBlend === 'string' ? POSE_DEFS[poseNameOrBlend] : poseNameOrBlend;
    const B = targetName ? POSE_DEFS[targetName] : A;
    for (const key of ['index', 'middle', 'ring', 'pinky']) {
      const f = fingers[key];
      const a = A[key];
      const b = B[key];
      f.j1.rotation.x = THREE.MathUtils.lerp(a[0], b[0], t);
      f.j2.rotation.x = THREE.MathUtils.lerp(a[1], b[1], t);
      f.j3.rotation.x = THREE.MathUtils.lerp(a[2], b[2], t);
      refreshFinger(f, fingerTubes[key]);
    }

    const ta = A.thumb;
    const tb = B.thumb;
    thumbBase.rotation.z = THREE.MathUtils.lerp(0.68 - ta[0] * 0.45, 0.68 - tb[0] * 0.45, t);
    tj1.rotation.x = THREE.MathUtils.lerp(ta[1], tb[1], t);
    tj2.rotation.x = THREE.MathUtils.lerp(ta[2], tb[2], t);
    refreshFinger({ j1: thumbBase, j2: tj1, j3: tj2, tipMarker: thumbTipMarker }, thumbTube);
  }

  setPose('point');

  return {
    root,
    wrist,
    palmGroup,
    fingers,
    thumbTipMarker,
    indexTipMarker: fingers.index.tipMarker,
    palmCenterMarker,
    setPose,
  };
}
