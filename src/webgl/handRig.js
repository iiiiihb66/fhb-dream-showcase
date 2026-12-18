import * as THREE from 'three';

function createTaperedSegment(length, rBottom, rTop, radialSeg = 14) {
  const geo = new THREE.CylinderGeometry(rTop, rBottom, length, radialSeg);
  geo.translate(0, length * 0.5, 0);
  return geo;
}

/**
 * Procedural articulated 3D hand with palm metacarpal structure,
 * wrist forearm taper, 3-joint opposable thumb and 4 tapered 3-joint fingers.
 */
export function createHandRig(material) {
  const root = new THREE.Group();
  const wrist = new THREE.Group();
  root.add(wrist);

  // Forearm / wrist cuff tapering smoothly into palm
  const forearmGeo = new THREE.CylinderGeometry(0.32, 0.44, 1.35, 20);
  forearmGeo.translate(0, -0.78, 0);
  const forearm = new THREE.Mesh(forearmGeo, material);
  forearm.scale.set(1.15, 1, 0.68);
  wrist.add(forearm);

  const wristJoint = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), material);
  wristJoint.scale.set(1.15, 0.72, 0.68);
  wrist.add(wristJoint);

  // Palm metacarpal block (sculpted rounded extrude with smooth bevel — no sharp box corners)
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
    bevelSegments: 5,
    steps: 1,
    bevelSize: 0.065,
    bevelThickness: 0.065,
  });
  palmExtrude.translate(0, 0, -0.07);
  const palmMain = new THREE.Mesh(palmExtrude, material);
  palmGroup.add(palmMain);

  // Soft knuckle pads across top of palm
  const fingerConfigs = [
    { name: 'index', baseX: -0.31, baseY: 0.92, baseZ: 0.02, spreadZ: 0.08, segs: [0.42, 0.28, 0.22], r: 0.092 },
    { name: 'middle', baseX: -0.1, baseY: 0.96, baseZ: 0.02, spreadZ: 0.02, segs: [0.46, 0.31, 0.24], r: 0.096 },
    { name: 'ring', baseX: 0.12, baseY: 0.93, baseZ: 0.01, spreadZ: -0.04, segs: [0.43, 0.29, 0.22], r: 0.09 },
    { name: 'pinky', baseX: 0.33, baseY: 0.85, baseZ: -0.01, spreadZ: -0.1, segs: [0.33, 0.23, 0.18], r: 0.078 },
  ];

  const fingers = {};
  const sphereCache = {};
  const getJointSphere = (radius) => {
    const k = radius.toFixed(3);
    if (!sphereCache[k]) sphereCache[k] = new THREE.SphereGeometry(radius, 14, 10);
    return sphereCache[k];
  };

  for (const cfg of fingerConfigs) {
    const j1 = new THREE.Group();
    j1.position.set(cfg.baseX, cfg.baseY, cfg.baseZ);
    j1.rotation.z = cfg.spreadZ;
    palmGroup.add(j1);

    const k1 = new THREE.Mesh(getJointSphere(cfg.r * 1.02), material);
    j1.add(k1);

    const seg1 = new THREE.Mesh(
      createTaperedSegment(cfg.segs[0], cfg.r, cfg.r * 0.85),
      material
    );
    j1.add(seg1);

    const j2 = new THREE.Group();
    j2.position.set(0, cfg.segs[0], 0);
    j1.add(j2);
    j2.add(new THREE.Mesh(getJointSphere(cfg.r * 0.86), material));

    const seg2 = new THREE.Mesh(
      createTaperedSegment(cfg.segs[1], cfg.r * 0.85, cfg.r * 0.72),
      material
    );
    j2.add(seg2);

    const j3 = new THREE.Group();
    j3.position.set(0, cfg.segs[1], 0);
    j2.add(j3);
    j3.add(new THREE.Mesh(getJointSphere(cfg.r * 0.72), material));

    const seg3 = new THREE.Mesh(
      createTaperedSegment(cfg.segs[2], cfg.r * 0.72, cfg.r * 0.56),
      material
    );
    j3.add(seg3);

    const tip = new THREE.Mesh(getJointSphere(cfg.r * 0.56), material);
    tip.position.set(0, cfg.segs[2], 0);
    j3.add(tip);

    const tipMarker = new THREE.Object3D();
    tipMarker.position.set(0, cfg.segs[2] + cfg.r * 0.52, 0);
    j3.add(tipMarker);

    fingers[cfg.name] = { j1, j2, j3, tipMarker };
  }

  // Opposable thumb on -X side (index side)
  const thumbBase = new THREE.Group();
  thumbBase.position.set(-0.42, 0.28, 0.08);
  thumbBase.rotation.set(0.18, 0.45, 0.65);
  palmGroup.add(thumbBase);

  const thenar = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12), material);
  thenar.position.set(0.08, 0.1, 0.02);
  thenar.scale.set(0.9, 1.35, 0.8);
  thumbBase.add(thenar);

  const tj1 = new THREE.Group();
  tj1.position.set(0, 0.14, 0.02);
  thumbBase.add(tj1);
  tj1.add(new THREE.Mesh(getJointSphere(0.105), material));
  tj1.add(new THREE.Mesh(createTaperedSegment(0.32, 0.105, 0.088), material));

  const tj2 = new THREE.Group();
  tj2.position.set(0, 0.32, 0);
  tj1.add(tj2);
  tj2.add(new THREE.Mesh(getJointSphere(0.088), material));
  tj2.add(new THREE.Mesh(createTaperedSegment(0.27, 0.088, 0.068), material));

  const thumbTip = new THREE.Mesh(getJointSphere(0.068), material);
  thumbTip.position.set(0, 0.27, 0);
  tj2.add(thumbTip);

  const thumbTipMarker = new THREE.Object3D();
  thumbTipMarker.position.set(0, 0.33, 0);
  tj2.add(thumbTipMarker);

  const palmCenterMarker = new THREE.Object3D();
  palmCenterMarker.position.set(0, 0.56, 0.24);
  palmGroup.add(palmCenterMarker);

  const POSE_DEFS = {
    point: {
      index: [0.06, 0.05, 0.04],
      middle: [0.68, 0.78, 0.54],
      ring: [0.85, 0.92, 0.65],
      pinky: [0.95, 0.95, 0.72],
      thumb: [0.42, 0.48, 0.35], // thumb j1.x, tj1.x, tj2.x
    },
    press: {
      index: [0.12, 0.08, 0.04],
      middle: [0.76, 0.88, 0.62],
      ring: [0.92, 0.98, 0.72],
      pinky: [1.02, 1.04, 0.78],
      thumb: [0.48, 0.52, 0.42],
    },
    pinch: {
      index: [0.55, 0.58, 0.45],
      middle: [0.75, 0.82, 0.58],
      ring: [0.94, 0.95, 0.68],
      pinky: [1.05, 1.02, 0.75],
      thumb: [0.32, 0.22, 0.35],
    },
    cup: {
      index: [0.28, 0.26, 0.18],
      middle: [0.24, 0.24, 0.18],
      ring: [0.26, 0.26, 0.2],
      pinky: [0.32, 0.28, 0.22],
      thumb: [0.16, 0.22, 0.18],
    },
    chase: {
      index: [0.05, 0.06, 0.04],
      middle: [0.46, 0.56, 0.42],
      ring: [0.65, 0.74, 0.56],
      pinky: [0.78, 0.82, 0.62],
      thumb: [0.36, 0.38, 0.25],
    },
    touch: {
      index: [0.08, 0.08, 0.05],
      middle: [0.55, 0.64, 0.46],
      ring: [0.74, 0.82, 0.58],
      pinky: [0.85, 0.88, 0.65],
      thumb: [0.34, 0.34, 0.28],
    },
    invite: {
      index: [0.22, 0.22, 0.16],
      middle: [0.2, 0.22, 0.16],
      ring: [0.25, 0.26, 0.18],
      pinky: [0.32, 0.3, 0.22],
      thumb: [0.12, 0.18, 0.14],
    },
  };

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
    }
    const ta = A.thumb;
    const tb = B.thumb;
    thumbBase.rotation.z = THREE.MathUtils.lerp(0.68 - ta[0] * 0.45, 0.68 - tb[0] * 0.45, t);
    tj1.rotation.x = THREE.MathUtils.lerp(ta[1], tb[1], t);
    tj2.rotation.x = THREE.MathUtils.lerp(ta[2], tb[2], t);
  }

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
