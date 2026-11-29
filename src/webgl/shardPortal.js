import * as THREE from 'three';

const SHARD_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uCharge;
  varying vec3 vNormalW;
  varying vec3 vPosW;
  varying vec3 vLocal;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vLocal = position;
    vec3 pos = position;

    // Subtle organic crystal breathing + charge vibration
    float breath = sin(uTime * 1.4 + pos.y * 2.2) * 0.018;
    float tremor = sin(uTime * 34.0 + pos.x * 9.0) * 0.012 * uCharge * uCharge;
    pos += normal * (breath + tremor);

    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    vPosW = worldPos.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const SHARD_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uCharge;
  uniform float uNight;
  uniform float uHover;
  uniform vec2 uPointer;

  varying vec3 vNormalW;
  varying vec3 vPosW;
  varying vec3 vLocal;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.52;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.05 + vec2(0.17, -0.23);
      a *= 0.5;
    }
    return v;
  }

  // Render the living Dream World visible INSIDE the crystal portal window
  vec3 dreamPortalColor(vec2 uv, float t) {
    vec2 p = uv * 2.4 + uPointer * 0.45;
    float n1 = fbm(p + vec2(t * 0.14, -t * 0.09));
    float n2 = fbm(p * 1.65 - vec2(t * 0.11, t * 0.16) + n1 * 1.4);

    vec3 deepIndigo = vec3(0.035, 0.04, 0.14);
    vec3 royalViolet = vec3(0.42, 0.28, 0.91);
    vec3 cyanAura = vec3(0.49, 0.97, 1.0);
    vec3 rosePlasma = vec3(1.0, 0.48, 0.84);
    vec3 warmGold = vec3(1.0, 0.82, 0.46);

    vec3 col = mix(deepIndigo, royalViolet, smoothstep(0.24, 0.78, n1));
    col = mix(col, cyanAura, smoothstep(0.56, 0.88, n2) * 0.72);
    col = mix(col, rosePlasma, smoothstep(0.62, 0.94, n1 * n2 * 1.65) * 0.65);

    // Swirling aurora ribbon inside the prism
    float ribbon = exp(-abs(uv.y * 2.2 + sin(uv.x * 3.8 + t * 0.9) * 0.42) * 5.2);
    col += mix(cyanAura, warmGold, 0.35 + 0.35 * sin(t + uv.x * 2.0)) * ribbon * (0.45 + uCharge * 0.65);

    // Tiny glittering stars inside the portal
    vec2 starGrid = floor((uv + vec2(t * 0.02, -t * 0.015)) * 18.0);
    vec2 starCell = fract((uv + vec2(t * 0.02, -t * 0.015)) * 18.0) - 0.5;
    float starRnd = hash(starGrid);
    if (starRnd > 0.82) {
      float twinkle = 0.55 + 0.45 * sin(t * 4.5 + starRnd * 50.0);
      float d = length(starCell);
      float star = smoothstep(0.18, 0.0, d) * twinkle;
      col += vec3(0.95, 0.96, 1.0) * star * 1.5;
    }

    return col;
  }

  void main() {
    vec3 N = normalize(vNormalW);
    vec3 V = normalize(cameraPosition - vPosW);

    // Sharp faceted normals using screen-space derivatives for genuine cut-crystal facets
    vec3 dpdx = dFdx(vPosW);
    vec3 dpdy = dFdy(vPosW);
    vec3 flatN = normalize(cross(dpdx, dpdy));
    N = normalize(mix(N, flatN, 0.72));

    float ndv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = pow(1.0 - ndv, 2.7);

    // Chromatic dispersion refracted UVs peering into the dream world
    vec3 refrR = refract(-V, N, 0.68);
    vec3 refrG = refract(-V, N, 0.73);
    vec3 refrB = refract(-V, N, 0.79);

    vec2 uvR = refrR.xy * 0.9 + vLocal.xy * 0.38;
    vec2 uvG = refrG.xy * 0.9 + vLocal.xy * 0.38;
    vec2 uvB = refrB.xy * 0.9 + vLocal.xy * 0.38;

    float t = uTime * (1.0 + uCharge * 1.6);
    vec3 colR = dreamPortalColor(uvR, t);
    vec3 colG = dreamPortalColor(uvG, t);
    vec3 colB = dreamPortalColor(uvB, t);

    vec3 interior = vec3(colR.r, colG.g, colB.b);

    // Specular facet highlights
    vec3 L1 = normalize(vec3(2.4, 3.2, 4.0));
    vec3 L2 = normalize(vec3(-3.0, -1.6, 2.4));
    vec3 H1 = normalize(L1 + V);
    vec3 H2 = normalize(L2 + V);
    float spec1 = pow(max(dot(N, H1), 0.0), 46.0);
    float spec2 = pow(max(dot(N, H2), 0.0), 22.0);

    // Iridescent glass rim
    vec3 irid = mix(vec3(0.49, 0.97, 1.0), vec3(1.0, 0.52, 0.86), 0.5 + 0.5 * sin(ndv * 9.0 + uTime * 1.4));
    vec3 rimCol = mix(vec3(0.75, 0.62, 1.0), irid, 0.65 + uHover * 0.25);

    vec3 col = interior * (0.94 + uCharge * 0.55);
    col += rimCol * fresnel * (0.82 + uHover * 0.35 + uCharge * 0.75);
    col += vec3(1.0, 0.98, 1.0) * spec1 * 0.92;
    col += vec3(0.55, 0.92, 1.0) * spec2 * 0.45;

    // Slight paper-mode contrast rim so crystal feels razor-crisp on #ECEAE4 alabaster
    float edgeDark = smoothstep(0.08, 0.36, ndv);
    col = mix(col * (0.78 + 0.22 * uNight), col, edgeDark);

    // Charge bloom
    col += mix(vec3(0.42, 0.28, 0.95), vec3(0.49, 0.97, 1.0), uCharge) * (uCharge * uCharge * 0.55);

    float alpha = clamp(0.88 + fresnel * 0.12, 0.0, 1.0);
    gl_FragColor = vec4(col, alpha);
  }
`;

export class ShardPortal {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.1, 100);
    this.camera.position.set(0, 0, 7.6);

    this.clock = new THREE.Clock();
    this.pointer = new THREE.Vector2(0, 0);
    this.smoothPointer = new THREE.Vector2(0, 0);
    this.targetPos = new THREE.Vector3(1.35, 0.06, 0);
    this.currentPos = new THREE.Vector3(1.35, 0.06, 0);
    this.targetScale = 1.0;
    this.currentScale = 0.01;
    this.targetOpacity = 1.0;

    this.charge = 0;
    this.nightMix = 0;
    this.hoverAmount = 0;
    this.isHovered = false;
    this.diving = false;
    this.diveProgress = 0;
    this.paused = false;
    this.entered = false;

    this._buildCrystal();
    this._buildOrbitals();
    this._buildChargeRing();
    this.resize();
  }

  _buildCrystal() {
    this.root = new THREE.Group();
    this.scene.add(this.root);

    // Sculptural elongated crystal prism with faceted geometry
    const geo = new THREE.OctahedronGeometry(1.18, 1);
    const pos = geo.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      // Sculpt into an asymmetric tall dream crystal shard
      v.y *= 1.56;
      v.x *= 0.78 + 0.14 * Math.sin(v.y * 1.9 + v.z * 2.1);
      v.z *= 0.62 + 0.12 * Math.cos(v.y * 2.3 - v.x * 1.8);
      if (v.y > 0.6) {
        v.x *= 0.82;
        v.z *= 0.82;
      }
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();

    this.uniforms = {
      uTime: { value: 0 },
      uCharge: { value: 0 },
      uNight: { value: 0 },
      uHover: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
    };

    const mat = new THREE.ShaderMaterial({
      vertexShader: SHARD_VERT,
      fragmentShader: SHARD_FRAG,
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: true,
    });

    this.crystal = new THREE.Mesh(geo, mat);
    this.root.add(this.crystal);

    // Razor-thin luminous wireframe edge overlay for architectural craft
    const wireGeo = new THREE.EdgesGeometry(geo, 16);
    const wireMat = new THREE.LineBasicMaterial({
      color: 0xd8ccff,
      transparent: true,
      opacity: 0.36,
    });
    this.wire = new THREE.LineSegments(wireGeo, wireMat);
    this.wire.scale.setScalar(1.006);
    this.crystal.add(this.wire);
  }

  _buildOrbitals() {
    // 5 miniature companion shards orbiting the main prism
    this.satellites = [];
    const miniGeo = new THREE.OctahedronGeometry(0.11, 0);
    miniGeo.scale(0.65, 1.5, 0.65);

    const colors = [0x7df9ff, 0xb98cff, 0xff7cd6, 0xffc76a, 0x6c48e8];
    for (let i = 0; i < 5; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i],
        transparent: true,
        opacity: 0.78,
      });
      const mesh = new THREE.Mesh(miniGeo, mat);
      this.root.add(mesh);
      this.satellites.push({
        mesh,
        radius: 1.55 + i * 0.22,
        speed: 0.35 + i * 0.14,
        phase: (i / 5) * Math.PI * 2,
        tilt: (i - 2) * 0.34,
      });
    }

    // Fine luminous stardust cloud
    const count = 90;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 1.4 + Math.random() * 1.9;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi) * 1.25;
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0xb98cff,
      size: 0.045,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.dust = new THREE.Points(pGeo, pMat);
    this.root.add(this.dust);
  }

  _buildChargeRing() {
    const ringGeo = new THREE.RingGeometry(1.48, 1.53, 96);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x7df9ff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.chargeRing = new THREE.Mesh(ringGeo, ringMat);
    this.root.add(this.chargeRing);
  }

  setPointer(nx, ny) {
    this.pointer.set(nx, ny);
    // Project shard center to NDC to detect hover
    const proj = this.currentPos.clone().project(this.camera);
    const dist = Math.hypot(nx - proj.x, (ny - proj.y) * (window.innerHeight / window.innerWidth));
    this.isHovered = dist < 0.16 * Math.max(0.7, this.currentScale);
  }

  setEntered(val) {
    this.entered = val;
  }

  setCharge(c) {
    this.charge = Math.max(0, Math.min(1, c));
  }

  setDive(active) {
    this.diving = active;
    if (!active) this.diveProgress = 0;
  }

  setPaused(p) {
    this.paused = p;
  }

  // Smooth scroll choreography across sections
  setScrollChoreography({ heroFrac, worksFrac, dreamFrac, awardsFrac, nightMix }) {
    this.nightMix = nightMix;
    const isMobile = window.innerWidth < 960;

    if (awardsFrac > 0.05) {
      // Soft distant nocturnal beacon in Awards & Contact
      this.targetPos.set(isMobile ? 1.0 : 2.75, -0.25, -1.2);
      this.targetScale = isMobile ? 0.36 : 0.48;
      this.targetOpacity = 0.55;
    } else if (dreamFrac > 0.05) {
      // Majestic centered cosmic prism softly behind (04) Dream mode portal
      const k = Math.min(1, dreamFrac * 1.4);
      this.targetPos.set(THREE.MathUtils.lerp(1.6, 0.0, k), THREE.MathUtils.lerp(0.2, 0.1, k), -0.6);
      this.targetScale = THREE.MathUtils.lerp(0.65, isMobile ? 0.78 : 1.05, k);
      this.targetOpacity = 0.82;
    } else if (worksFrac > 0.02) {
      // Tuck delicately into upper-right corner during Selected Works
      this.targetPos.set(isMobile ? 1.25 : 3.25, 1.55, -1.1);
      this.targetScale = isMobile ? 0.24 : 0.32;
      this.targetOpacity = 0.45;
    } else {
      // Hero -> About -> Disciplines glide
      const xStart = isMobile ? 0.55 : 1.52;
      const xEnd = isMobile ? 1.1 : 2.65;
      this.targetPos.set(
        THREE.MathUtils.lerp(xStart, xEnd, heroFrac),
        THREE.MathUtils.lerp(0.08, -0.1, heroFrac),
        THREE.MathUtils.lerp(0.0, -0.7, heroFrac)
      );
      this.targetScale = THREE.MathUtils.lerp(isMobile ? 0.72 : 1.02, isMobile ? 0.45 : 0.62, heroFrac);
      this.targetOpacity = THREE.MathUtils.lerp(1.0, 0.7, heroFrac);
    }
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  update() {
    if (this.paused) return;
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.elapsedTime;

    this.smoothPointer.lerp(this.pointer, 0.08);
    this.hoverAmount += ((this.isHovered ? 1 : 0) - this.hoverAmount) * 0.1;

    // Dive expansion when transitioning into Dream Mode
    if (this.diving) {
      this.diveProgress = Math.min(1, this.diveProgress + dt * 1.65);
      const ease = this.diveProgress * this.diveProgress * (3 - 2 * this.diveProgress);
      this.currentPos.lerp(new THREE.Vector3(0, 0, 2.5), 0.14);
      this.currentScale = THREE.MathUtils.lerp(this.currentScale, 6.2, ease * 0.25 + 0.06);
    } else {
      const enterScale = this.entered ? this.targetScale : 0.01;
      const chargeBoost = 1 + this.charge * 0.55;
      this.currentPos.lerp(this.targetPos, 0.075);
      this.currentScale += (enterScale * chargeBoost - this.currentScale) * 0.08;
    }

    // Center crystal slightly when charging
    if (this.charge > 0.01 && !this.diving) {
      this.currentPos.lerp(new THREE.Vector3(0, 0, 0.6), this.charge * 0.12);
    }

    this.root.position.copy(this.currentPos);
    this.root.position.y += Math.sin(t * 1.25) * 0.09;
    this.root.scale.setScalar(Math.max(0.001, this.currentScale));

    // Crystal rotation + pointer parallax tilt
    const spinSpeed = 0.28 + this.charge * 3.8 + this.hoverAmount * 0.45;
    this.crystal.rotation.y += dt * spinSpeed;
    this.crystal.rotation.x = THREE.MathUtils.lerp(
      this.crystal.rotation.x,
      -this.smoothPointer.y * 0.42 + Math.sin(t * 0.7) * 0.12,
      0.08
    );
    this.crystal.rotation.z = THREE.MathUtils.lerp(
      this.crystal.rotation.z,
      -this.smoothPointer.x * 0.28 + Math.cos(t * 0.55) * 0.08,
      0.08
    );

    // Orbit satellites
    for (const s of this.satellites) {
      const a = t * (s.speed + this.charge * 2.4) + s.phase;
      const r = s.radius * (1 - this.charge * 0.28);
      s.mesh.position.set(
        Math.cos(a) * r,
        Math.sin(a * 1.3 + s.tilt) * r * 0.52,
        Math.sin(a) * r * 0.65
      );
      s.mesh.rotation.y = a * 2.1;
      s.mesh.rotation.x = a * 1.4;
      s.mesh.material.opacity = (0.55 + 0.35 * this.nightMix) * this.targetOpacity;
    }

    this.dust.rotation.y = t * 0.14;
    this.dust.rotation.x = Math.sin(t * 0.2) * 0.15;
    this.dust.material.opacity = (0.35 + 0.45 * this.nightMix + this.charge * 0.4) * this.targetOpacity;

    // Charge ring
    this.chargeRing.material.opacity = Math.max(0, this.charge * 0.85 + this.hoverAmount * 0.18);
    this.chargeRing.scale.setScalar(1.25 - this.charge * 0.35 + Math.sin(t * 6) * 0.03 * this.charge);
    this.chargeRing.rotation.z = -t * (0.8 + this.charge * 4.5);

    this.wire.material.opacity = (0.28 + this.hoverAmount * 0.35 + this.charge * 0.5) * this.targetOpacity;

    // Update shader uniforms
    this.uniforms.uTime.value = t;
    this.uniforms.uCharge.value = this.charge;
    this.uniforms.uNight.value += (this.nightMix - this.uniforms.uNight.value) * 0.08;
    this.uniforms.uHover.value = this.hoverAmount;
    this.uniforms.uPointer.value.copy(this.smoothPointer);

    this.renderer.render(this.scene, this.camera);
  }
}
