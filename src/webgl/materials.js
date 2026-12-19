import * as THREE from 'three';

export function createStudioEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x6d7989);

  const addPanel = (width, height, color, position, target = new THREE.Vector3(0, 0, 0)) => {
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
    );
    panel.position.copy(position);
    panel.lookAt(target);
    envScene.add(panel);
  };

  // Overhead diagonal softbox + opposite fill + cool rim for crisp glass/ceramic edge readability
  const keyPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.MeshBasicMaterial({ color: 0xf4f7fb, side: THREE.DoubleSide })
  );
  keyPanel.position.set(-7, 8, 6);
  keyPanel.lookAt(0, 0, 0);
  envScene.add(keyPanel);

  const rimPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 16),
    new THREE.MeshBasicMaterial({ color: 0xd9e4f2, side: THREE.DoubleSide })
  );
  rimPanel.position.set(8, 2, -6);
  rimPanel.lookAt(0, 0, 0);
  envScene.add(rimPanel);

  const floorBounce = new THREE.Mesh(
    new THREE.PlaneGeometry(20, 20),
    new THREE.MeshBasicMaterial({ color: 0x3b4452, side: THREE.DoubleSide })
  );
  floorBounce.position.set(0, -8, 0);
  floorBounce.rotation.x = Math.PI / 2;
  envScene.add(floorBounce);

  const accentStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(2.5, 14),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
  );
  accentStrip.position.set(5, 7, 7);
  accentStrip.lookAt(0, 0, 0);
  envScene.add(accentStrip);

  // Narrow softboxes create long controlled highlights that reveal glass curvature.
  addPanel(1.1, 10, 0xffffff, new THREE.Vector3(-5.5, 1.5, 3.8));
  addPanel(1.6, 8, 0xc8dcff, new THREE.Vector3(5.2, 2.4, 1.5));
  addPanel(5.5, 1.15, 0xe7efff, new THREE.Vector3(-0.5, 5.8, -2.2));

  const target = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return target.texture;
}

export function createMaterials() {
  // Fast single-pass studio translucent materials for greybox responsiveness across laptops/phones
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xd9e3ef,
    roughness: 0.14,
    metalness: 0.06,
    transparent: true,
    opacity: 0.56,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.45,
    depthWrite: true,
  });

  const glassEdge = new THREE.MeshPhysicalMaterial({
    color: 0xe6edf6,
    roughness: 0.12,
    metalness: 0.1,
    transparent: true,
    opacity: 0.62,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.65,
    side: THREE.DoubleSide,
  });

  // Higher-quality optical material for the three hero volumes only. Keep the
  // articulated hand and thin plates on the cheaper single-pass materials.
  const heroGlass = new THREE.MeshPhysicalMaterial({
    color: 0xe8f0ff,
    roughness: 0.075,
    metalness: 0,
    transmission: 0.86,
    thickness: 0.72,
    ior: 1.38,
    clearcoat: 1,
    clearcoatRoughness: 0.035,
    iridescence: 0.22,
    iridescenceIOR: 1.28,
    iridescenceThicknessRange: [120, 360],
    attenuationColor: 0xc9d9ff,
    attenuationDistance: 2.4,
    envMapIntensity: 1.65,
  });

  const handGlass = new THREE.MeshPhysicalMaterial({
    color: 0xd8e5f5,
    roughness: 0.17,
    metalness: 0.02,
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.25,
    side: THREE.DoubleSide,
  });

  const frostedGlass = new THREE.MeshPhysicalMaterial({
    color: 0xc2ccd8,
    roughness: 0.42,
    metalness: 0.05,
    transparent: true,
    opacity: 0.52,
    clearcoat: 0.35,
    envMapIntensity: 1.0,
    side: THREE.DoubleSide,
  });

  const matteGrey = new THREE.MeshStandardMaterial({
    color: 0x9aa3ae,
    roughness: 0.68,
    metalness: 0.06,
    envMapIntensity: 0.75,
  });

  const darkSlate = new THREE.MeshStandardMaterial({
    color: 0x4b5563,
    roughness: 0.58,
    metalness: 0.15,
    envMapIntensity: 0.85,
  });

  const porcelain = new THREE.MeshStandardMaterial({
    color: 0xe8ecf1,
    roughness: 0.42,
    metalness: 0.04,
    envMapIntensity: 0.95,
    side: THREE.DoubleSide,
  });

  const silverMetal = new THREE.MeshStandardMaterial({
    color: 0xd0d7e0,
    roughness: 0.24,
    metalness: 0.76,
    envMapIntensity: 1.35,
  });

  const blueInk = new THREE.MeshPhysicalMaterial({
    color: 0x1647d6,
    emissive: 0x0a2578,
    emissiveIntensity: 0.55,
    roughness: 0.15,
    metalness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const redRibbon = new THREE.MeshStandardMaterial({
    color: 0xd83a32,
    emissive: 0x450b09,
    emissiveIntensity: 0.45,
    roughness: 0.45,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });

  const wireLine = new THREE.LineBasicMaterial({
    color: 0xf0f4fa,
    transparent: true,
    opacity: 0.72,
  });

  return {
    glass,
    glassEdge,
    heroGlass,
    handGlass,
    frostedGlass,
    matteGrey,
    darkSlate,
    porcelain,
    silverMetal,
    blueInk,
    redRibbon,
    wireLine,
  };
}

export function createBackdropCanvasTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, '#8591a0');
  grad.addColorStop(0.55, '#687484');
  grad.addColorStop(1, '#505b6a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle diagonal studio softbox shaft
  const shaft = ctx.createLinearGradient(80, 0, 400, 420);
  shaft.addColorStop(0, 'rgba(226, 234, 244, 0.28)');
  shaft.addColorStop(0.45, 'rgba(210, 222, 236, 0.08)');
  shaft.addColorStop(1, 'rgba(80, 91, 106, 0)');
  ctx.fillStyle = shaft;
  ctx.fillRect(0, 0, 512, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
