import * as THREE from 'three';

function createUpturnedOctagonalEaveGeometry(radius) {
  const profile = [
    [0.08, 0.105],
    [0.42, 0.09],
    [0.78, 0.062],
    [1.08, 0.024],
    [1.28, -0.012],
    [1.32, -0.044],
    [1.23, -0.064],
    [1.02, -0.034],
    [0.68, 0.006],
    [0.1, 0.038],
  ];
  const sides = 8;
  const positions = [];
  const indices = [];

  profile.forEach(([radial, y], ring) => {
    for (let side = 0; side < sides; side++) {
      const angle = (side / sides) * Math.PI * 2 + Math.PI / 8;
      const raisedCorner = Math.max(0, -Math.cos(angle * 8));
      const lift = ring >= 3 && ring <= 6 ? raisedCorner * (ring === 4 || ring === 5 ? 0.045 : 0.022) : 0;
      const cornerStretch = ring >= 4 && ring <= 5 ? raisedCorner * 0.035 : 0;
      const r = radius * (radial + cornerStretch);
      positions.push(Math.sin(angle) * r, y + lift, Math.cos(angle) * r);
    }
  });

  for (let ring = 0; ring < profile.length - 1; ring++) {
    for (let side = 0; side < sides; side++) {
      const nextSide = (side + 1) % sides;
      const a = ring * sides + side;
      const b = ring * sides + nextSide;
      const c = (ring + 1) * sides + side;
      const d = (ring + 1) * sides + nextSide;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Reusable miniature 4-tier octagonal porcelain pagoda with open ground-floor doorway,
 * 8 visible perimeter columns, curved octagonal eaves and spire.
 * Used at identical proportion in Act 03 sphere, Act 04 palm, and Act 07 studio desk.
 */
export function createMiniPagoda(porcelainMat, glassMat) {
  const group = new THREE.Group();

  // Plinth base ring
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 0.09, 8), porcelainMat);
  plinth.position.y = 0.045;
  group.add(plinth);

  const tierHeights = [0.46, 0.36, 0.31, 0.27];
  const tierRadii = [0.36, 0.3, 0.24, 0.18];
  let curY = 0.09;

  for (let i = 0; i < tierHeights.length; i++) {
    const h = tierHeights[i];
    const r = tierRadii[i];

    // Ground tier leaves front doorway clear (+Z) with columns around perimeter
    if (i === 0) {
      const colGeo = new THREE.CylinderGeometry(0.022, 0.025, h, 8);
      for (let c = 0; c < 8; c++) {
        const ang = (c / 8) * Math.PI * 2 + Math.PI / 8;
        const col = new THREE.Mesh(colGeo, porcelainMat);
        col.position.set(Math.sin(ang) * r * 0.88, curY + h * 0.5, Math.cos(ang) * r * 0.88);
        group.add(col);
      }
      // Subtle translucent core inner column so ground doorway shows real depth
      const innerWall = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.45, r * 0.45, h * 0.85, 8, 1, true),
        glassMat
      );
      innerWall.position.y = curY + h * 0.45;
      group.add(innerWall);
    } else {
      const wall = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r * 0.86, h, 8), porcelainMat);
      wall.position.y = curY + h * 0.5;
      group.add(wall);
    }

    // Layered octagonal eave
    const eave = new THREE.Mesh(createUpturnedOctagonalEaveGeometry(r), porcelainMat);
    eave.position.y = curY + h + 0.03;
    group.add(eave);

    const subEave = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 1.16, r * 1.25, 0.035, 8),
      porcelainMat
    );
    subEave.position.y = curY + h - 0.01;
    group.add(subEave);

    curY += h + 0.04;
  }

  // Finial spire
  const spireBase = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.18, 8), porcelainMat);
  spireBase.position.y = curY + 0.08;
  group.add(spireBase);

  const spireNeedle = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.032, 0.24, 8), porcelainMat);
  spireNeedle.position.y = curY + 0.26;
  group.add(spireNeedle);

  return group;
}

/**
 * Full-scale hollow octagonal interior tower shaft for Act 04 p=45–54 transition:
 * stacked octagonal gallery rings, 8 vertical columns, diagonal rafters, and bright skylight oculus.
 */
export function createTowerInteriorShaft(porcelainMat, frostedMat) {
  const group = new THREE.Group();

  const floorCount = 6;
  const heightPerFloor = 1.65;
  const totalHeight = floorCount * heightPerFloor;
  const outerRadius = 2.6;

  // 8 full-height octagonal structural columns
  const colGeo = new THREE.CylinderGeometry(0.11, 0.13, totalHeight + 2.5, 10);
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const col = new THREE.Mesh(colGeo, porcelainMat);
    col.position.set(Math.sin(ang) * outerRadius, totalHeight * 0.5, Math.cos(ang) * outerRadius);
    group.add(col);
  }

  // Stacked octagonal gallery balcony rings converging inward with height
  for (let f = 0; f < floorCount; f++) {
    const y = f * heightPerFloor + 0.4;
    const innerR = THREE.MathUtils.lerp(1.55, 0.72, f / (floorCount - 1));
    const ringShape = new THREE.Shape();
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
      const x = Math.cos(a) * (outerRadius + 0.55);
      const z = Math.sin(a) * (outerRadius + 0.55);
      if (k === 0) ringShape.moveTo(x, z);
      else ringShape.lineTo(x, z);
    }
    ringShape.closePath();

    const hole = new THREE.Path();
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
      const x = Math.cos(a) * innerR;
      const z = Math.sin(a) * innerR;
      if (k === 0) hole.moveTo(x, z);
      else hole.lineTo(x, z);
    }
    hole.closePath();
    ringShape.holes.push(hole);

    const floorGeo = new THREE.ExtrudeGeometry(ringShape, { depth: 0.16, bevelEnabled: false });
    floorGeo.rotateX(Math.PI / 2);
    const floorMesh = new THREE.Mesh(floorGeo, porcelainMat);
    floorMesh.position.y = y;
    group.add(floorMesh);

    // Radial eaves / beam spokes under each gallery
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, outerRadius - innerR + 0.3), porcelainMat);
      const midR = (outerRadius + innerR) * 0.5;
      beam.position.set(Math.sin(a) * midR, y - 0.18, Math.cos(a) * midR);
      beam.rotation.y = a;
      beam.rotation.x = 0.22;
      group.add(beam);
    }
  }

  // Skylight oculus bright cap at tower apex
  const skylight = new THREE.Mesh(
    new THREE.CircleGeometry(1.35, 8),
    new THREE.MeshBasicMaterial({ color: 0xe6edf6, side: THREE.DoubleSide })
  );
  skylight.rotation.x = Math.PI / 2;
  skylight.position.y = totalHeight + 0.6;
  group.add(skylight);

  // Translucent misty cylinder enclosing interior softly
  const veil = new THREE.Mesh(
    new THREE.CylinderGeometry(outerRadius + 0.6, outerRadius + 0.6, totalHeight + 1.5, 8, 1, true),
    frostedMat
  );
  veil.position.y = totalHeight * 0.5;
  group.add(veil);

  return group;
}
