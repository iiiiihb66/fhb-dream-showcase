import * as THREE from 'three';

const SKY_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uOverdrive;
  varying vec3 vDir;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  // Seamless 3D tri-planar nebula FBM — zero atan() seam!
  float fbm3(vec3 p) {
    float a = noise(p.xy * 2.4 + vec2(uTime * 0.04, -uTime * 0.03));
    float b = noise(p.yz * 2.8 - vec2(uTime * 0.03, uTime * 0.04));
    float c = noise(p.zx * 2.2 + vec2(-uTime * 0.025, uTime * 0.035));
    return (a + b + c) / 3.0;
  }

  void main() {
    vec3 d = normalize(vDir);
    float y = d.y * 0.5 + 0.5;

    float n1 = fbm3(d * 1.45);
    float n2 = fbm3(d * 2.9 + vec3(n1 * 0.85, -n1 * 0.65, 0.35));

    vec3 deep = vec3(0.022, 0.026, 0.09);
    vec3 mid = vec3(0.10, 0.07, 0.27);
    vec3 violet = vec3(0.38, 0.22, 0.82);
    vec3 cyan = vec3(0.28, 0.88, 0.98);
    vec3 rose = vec3(0.9, 0.31, 0.68);

    vec3 col = mix(deep, mid, smoothstep(0.12, 0.88, y));
    float band = exp(-abs(d.y - sin(d.x * 2.8 + d.z * 1.4 + uTime * 0.28) * 0.26) * 3.8);
    col += mix(violet, rose, smoothstep(0.32, 0.72, n1)) * band * 0.44;
    col += cyan * smoothstep(0.46, 0.78, n2) * (0.28 + band * 0.25);
    col += vec3(0.14, 0.9, 0.6) * uOverdrive * (0.35 + band * 0.55);

    gl_FragColor = vec4(col, 1.0);
  }
`;

function createGlowSpriteTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(255,255,255,0.82)');
  g.addColorStop(0.65, 'rgba(185,140,255,0.22)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

export class DreamWorld {
  constructor(canvas, memories, sound, callbacks) {
    this.canvas = canvas;
    this.memories = memories; // 3 dream-held works
    this.sound = sound;
    this.cb = callbacks || {};

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setClearColor(0x07081a, 1);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x090820, 0.014);

    this.camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.1, 220);
    this.camera.position.set(0, 0.4, 15.5);

    this.clock = new THREE.Clock();
    this.texLoader = new THREE.TextureLoader();
    this.glowTex = createGlowSpriteTexture();

    // Gameplay state
    this.active = false;
    this.playing = false;
    this.elapsed = 0;
    this.hearts = 3;
    this.maxHearts = 3;
    this.overdrive = 0; // 0..100
    this.overdriveFlash = 0;
    this.invuln = 0;
    this.shake = 0;
    this.combo = 0;
    this.reclaimed = [false, false, false];

    // Steering
    this.keys = { left: false, right: false, up: false, down: false };
    this.usingKeys = false;
    this.targetPlayer = new THREE.Vector2(0, 0);
    this.playerPos = new THREE.Vector2(0, 0);
    this.playBounds = { x: 8.4, y: 4.8 };

    // Entity pools
    this.shards = [];
    this.nightmares = [];
    this.heartPickups = [];
    this.bursts = [];
    this.shockwaves = [];
    this.activeMonolith = null;

    this.shardTimer = 0;
    this.nightmareTimer = 0;
    this.heartTimer = 0;
    this.monolithTimer = 0; // First memory appears quickly so player sees the magic early!

    this._buildLights();
    this._buildSky();
    this._buildStarfield();
    this._buildTunnelRings();
    this._buildPlayer();
    this._preloadMemoryTextures();
    this.resize();
  }

  _buildLights() {
    const amb = new THREE.AmbientLight(0xc4b5fd, 0.85);
    this.scene.add(amb);

    const key = new THREE.PointLight(0x7df9ff, 3.2, 60);
    key.position.set(6, 8, 12);
    this.scene.add(key);

    const rim = new THREE.PointLight(0xff7cd6, 2.8, 60);
    rim.position.set(-8, -5, 8);
    this.scene.add(rim);
  }

  _buildSky() {
    this.skyUniforms = {
      uTime: { value: 0 },
      uOverdrive: { value: 0 },
    };
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(130, 32, 24),
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
        uniforms: this.skyUniforms,
        side: THREE.BackSide,
        depthWrite: false,
      })
    );
    this.scene.add(sky);
  }

  _buildStarfield() {
    const count = 1800;
    const pos = new Float32Array(count * 3);
    const cols = new Float32Array(count * 3);
    const palette = [
      new THREE.Color(0xf3f0ff),
      new THREE.Color(0xb98cff),
      new THREE.Color(0x7df9ff),
      new THREE.Color(0xff9ee8),
      new THREE.Color(0xffe38f),
    ];

    for (let i = 0; i < count; i++) {
      const r = 4 + Math.random() * 44;
      const a = Math.random() * Math.PI * 2;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = Math.sin(a) * r * 0.72;
      pos[i * 3 + 2] = -Math.random() * 140 + 15;

      const c = palette[i % palette.length];
      cols[i * 3] = c.r;
      cols[i * 3 + 1] = c.g;
      cols[i * 3 + 2] = c.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.42,
      map: this.glowTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.stars = new THREE.Points(geo, mat);
    this.scene.add(this.stars);
  }

  _buildTunnelRings() {
    this.rings = [];
    const geo = new THREE.TorusGeometry(13.5, 0.045, 8, 72);
    for (let i = 0; i < 9; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x6c48e8 : 0x7df9ff,
        transparent: true,
        opacity: 0.2,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(geo, mat);
      ring.position.z = -i * 15 - 5;
      ring.rotation.z = i * 0.4;
      this.scene.add(ring);
      this.rings.push(ring);
    }
  }

  _buildPlayer() {
    this.playerGroup = new THREE.Group();
    this.scene.add(this.playerGroup);

    // Core crystalline spirit
    const coreGeo = new THREE.OctahedronGeometry(0.46, 1);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x7df9ff,
      emissiveIntensity: 1.15,
      roughness: 0.15,
      metalness: 0.35,
    });
    this.playerCore = new THREE.Mesh(coreGeo, coreMat);
    this.playerGroup.add(this.playerCore);

    // Inner & outer halos
    const h1 = new THREE.Mesh(
      new THREE.TorusGeometry(0.8, 0.028, 8, 48),
      new THREE.MeshBasicMaterial({
        color: 0xb98cff,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
      })
    );
    const h2 = new THREE.Mesh(
      new THREE.TorusGeometry(1.06, 0.02, 8, 48),
      new THREE.MeshBasicMaterial({
        color: 0x7df9ff,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
      })
    );
    h2.rotation.x = Math.PI * 0.35;
    this.playerHalo1 = h1;
    this.playerHalo2 = h2;
    this.playerGroup.add(h1, h2);

    this.playerLight = new THREE.PointLight(0x7df9ff, 2.5, 16);
    this.playerGroup.add(this.playerLight);

    // Flowing luminous trail behind the spirit
    this.trailCount = 26;
    this.trailPoints = Array.from({ length: this.trailCount }, () => new THREE.Vector3(0, 0, 0));
    const tPos = new Float32Array(this.trailCount * 3);
    const tGeo = new THREE.BufferGeometry();
    tGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3));
    const tMat = new THREE.PointsMaterial({
      color: 0x7df9ff,
      size: 0.56,
      map: this.glowTex,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.trailMesh = new THREE.Points(tGeo, tMat);
    this.scene.add(this.trailMesh);
  }

  _preloadMemoryTextures() {
    this.memoryTextures = this.memories.map((m) => {
      const tex = this.texLoader.load(m.cover);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    });
  }

  setReclaimedState(arr) {
    this.reclaimed = arr.map(Boolean);
  }

  start(showActivePlay = true) {
    this.active = true;
    this.playing = showActivePlay;
    this.clock.getDelta();
    this._emitHud();
  }

  setPlaying(p) {
    this.playing = p;
  }

  stop() {
    this.active = false;
    this.playing = false;
  }

  setPointerNDC(nx, ny) {
    this.usingKeys = false;
    this.targetPlayer.set(
      THREE.MathUtils.clamp(nx * this.playBounds.x * 1.12, -this.playBounds.x, this.playBounds.x),
      THREE.MathUtils.clamp(ny * this.playBounds.y * 1.12, -this.playBounds.y, this.playBounds.y)
    );
  }

  setKey(code, down) {
    const map = {
      ArrowLeft: 'left',
      KeyA: 'left',
      ArrowRight: 'right',
      KeyD: 'right',
      ArrowUp: 'up',
      KeyW: 'up',
      ArrowDown: 'down',
      KeyS: 'down',
    };
    if (map[code]) {
      this.keys[map[code]] = down;
      if (down) this.usingKeys = true;
    }
  }

  triggerOverdrive() {
    if (!this.active || !this.playing) return false;
    if (this.overdrive < 100) return false;

    this.overdrive = 0;
    this.overdriveFlash = 1.0;
    this.shake = 0.55;
    this.sound?.playOverdriveBurst();

    // Expanding 3D shockwave ring
    const sw = new THREE.Mesh(
      new THREE.RingGeometry(0.5, 1.0, 64),
      new THREE.MeshBasicMaterial({
        color: 0x36ff9c,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    sw.position.set(this.playerPos.x, this.playerPos.y, 0.2);
    this.scene.add(sw);
    this.shockwaves.push({ mesh: sw, life: 0 });

    // Vaporize all nightmares into glowing celebratory particles
    for (let i = this.nightmares.length - 1; i >= 0; i--) {
      const nm = this.nightmares[i];
      this._spawnBurst(nm.mesh.position, 0x36ff9c, 18);
      this.scene.remove(nm.mesh);
      this.nightmares.splice(i, 1);
    }

    // Immediately summon the next unclaimed Memory Monolith!
    const nextIdx = this.reclaimed.findIndex((r) => !r);
    if (nextIdx !== -1 && !this.activeMonolith) {
      this._spawnMemoryMonolith(nextIdx);
      this.cb.onToast?.('OVERDRIVE · SUMMONING HELD MEMORY ✦');
    } else {
      this.cb.onToast?.('OVERDRIVE · NIGHTMARES SHATTERED ✦');
    }

    this._emitHud();
    return true;
  }

  _spawnShard() {
    const isGold = Math.random() < 0.24;
    const geo = new THREE.OctahedronGeometry(isGold ? 0.42 : 0.32, 0);
    geo.scale(0.75, 1.35, 0.75);
    const mat = new THREE.MeshStandardMaterial({
      color: isGold ? 0xffe38f : 0x7df9ff,
      emissive: isGold ? 0xff9a3c : 0x6c48e8,
      emissiveIntensity: 0.9,
      roughness: 0.15,
      metalness: 0.5,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(
      (Math.random() * 2 - 1) * (this.playBounds.x * 0.92),
      (Math.random() * 2 - 1) * (this.playBounds.y * 0.88),
      -52 - Math.random() * 16
    );
    this.scene.add(mesh);
    this.shards.push({
      mesh,
      speed: 15 + Math.random() * 7,
      value: isGold ? 24 : 14,
      color: isGold ? 0xffc76a : 0x7df9ff,
      phase: Math.random() * Math.PI * 2,
    });
  }

  _spawnNightmare() {
    const geo = new THREE.IcosahedronGeometry(0.62, 0);
    // Spike out vertices slightly for ominous dark crystal look
    const pos = geo.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      v.multiplyScalar(i % 2 === 0 ? 1.24 : 0.78);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      color: 0x160a24,
      emissive: 0xff2b6a,
      emissiveIntensity: 0.75,
      roughness: 0.35,
      metalness: 0.6,
      flatShading: true,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(
      (Math.random() * 2 - 1) * (this.playBounds.x * 0.96),
      (Math.random() * 2 - 1) * (this.playBounds.y * 0.9),
      -58 - Math.random() * 14
    );
    this.scene.add(mesh);
    this.nightmares.push({
      mesh,
      speed: 17 + Math.random() * 8,
      rot: new THREE.Vector3(Math.random() * 2.5, Math.random() * 2.5, Math.random() * 2),
    });
  }

  _spawnHeart() {
    const geo = new THREE.OctahedronGeometry(0.38, 1);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xff9ee8,
      emissive: 0xff4fa3,
      emissiveIntensity: 1.1,
      roughness: 0.2,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(
      (Math.random() * 2 - 1) * (this.playBounds.x * 0.75),
      (Math.random() * 2 - 1) * (this.playBounds.y * 0.75),
      -52
    );
    this.scene.add(mesh);
    this.heartPickups.push({ mesh, speed: 14.5, phase: Math.random() * 6 });
  }

  _spawnMemoryMonolith(memIndex) {
    const mem = this.memories[memIndex];
    if (!mem) return;

    const group = new THREE.Group();
    const accent = mem.dreamColorHex || 0x7df9ff;

    // Holographic framed cover plate
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 2.0),
      new THREE.MeshBasicMaterial({
        map: this.memoryTextures[memIndex],
        side: THREE.DoubleSide,
      })
    );
    group.add(plate);

    // Beveled glowing crystal border
    const borderGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(3.38, 2.18, 0.22));
    const border = new THREE.LineSegments(
      borderGeo,
      new THREE.LineBasicMaterial({ color: accent, transparent: true, opacity: 0.95 })
    );
    group.add(border);

    // Orbiting beacon halo
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(2.3, 0.045, 10, 64),
      new THREE.MeshBasicMaterial({
        color: accent,
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
      })
    );
    group.add(halo);

    const light = new THREE.PointLight(accent, 3.5, 18);
    group.add(light);

    group.position.set(
      (Math.random() * 2 - 1) * (this.playBounds.x * 0.45),
      (Math.random() * 2 - 1) * (this.playBounds.y * 0.42),
      -56
    );
    this.scene.add(group);

    this.activeMonolith = {
      group,
      halo,
      index: memIndex,
      mem,
      speed: 11.2,
    };
    this.cb.onToast?.(document.documentElement.lang === 'zh-CN'
      ? `飞向发光封面 · ${mem.titleZh}`
      : `Fly through the glowing cover · ${mem.title}`);
  }

  _spawnBurst(origin, colorHex, count = 16) {
    const pos = new Float32Array(count * 3);
    const vels = [];
    for (let i = 0; i < count; i++) {
      pos[i * 3] = origin.x;
      pos[i * 3 + 1] = origin.y;
      pos[i * 3 + 2] = origin.z;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const sp = 3.5 + Math.random() * 7.5;
      vels.push(new THREE.Vector3(Math.sin(phi) * Math.cos(theta) * sp, Math.cos(phi) * sp, Math.sin(phi) * Math.sin(theta) * sp));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: colorHex,
      size: 0.52,
      map: this.glowTex,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const pts = new THREE.Points(geo, mat);
    this.scene.add(pts);
    this.bursts.push({ pts, vels, life: 0, dur: 0.72 });
  }

  _emitHud() {
    this.cb.onHudUpdate?.({
      elapsed: this.elapsed,
      hearts: this.hearts,
      maxHearts: this.maxHearts,
      overdrive: Math.round(this.overdrive),
      reclaimed: [...this.reclaimed],
    });
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.playBounds.x = Math.min(9.2, Math.max(4.6, 5.2 * (w / h)));
    this.playBounds.y = 4.6;
  }

  update() {
    if (!this.active) return;
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.elapsedTime;

    if (this.playing) this.elapsed += dt;
    if (this.invuln > 0) this.invuln = Math.max(0, this.invuln - dt);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 1.8);
    if (this.overdriveFlash > 0) this.overdriveFlash = Math.max(0, this.overdriveFlash - dt * 1.4);

    // Sky & Starfield drift
    this.skyUniforms.uTime.value = t;
    this.skyUniforms.uOverdrive.value = this.overdriveFlash;

    const starSpeed = (this.playing ? 22 : 9) + this.overdriveFlash * 36;
    const sPos = this.stars.geometry.attributes.position;
    for (let i = 0; i < sPos.count; i++) {
      let z = sPos.getZ(i) + starSpeed * dt;
      if (z > 18) z -= 155;
      sPos.setZ(i, z);
    }
    sPos.needsUpdate = true;

    for (const r of this.rings) {
      r.position.z += starSpeed * 0.55 * dt;
      r.rotation.z += dt * 0.14;
      if (r.position.z > 14) r.position.z -= 135;
    }

    // Player movement
    if (this.playing && this.usingKeys) {
      const kSpeed = 10.5 * dt;
      if (this.keys.left) this.targetPlayer.x -= kSpeed;
      if (this.keys.right) this.targetPlayer.x += kSpeed;
      if (this.keys.up) this.targetPlayer.y += kSpeed;
      if (this.keys.down) this.targetPlayer.y -= kSpeed;
      this.targetPlayer.x = THREE.MathUtils.clamp(this.targetPlayer.x, -this.playBounds.x, this.playBounds.x);
      this.targetPlayer.y = THREE.MathUtils.clamp(this.targetPlayer.y, -this.playBounds.y, this.playBounds.y);
    }

    const prevX = this.playerPos.x;
    this.playerPos.lerp(this.targetPlayer, 0.15);
    const vx = this.playerPos.x - prevX;

    this.playerGroup.position.set(this.playerPos.x, this.playerPos.y, 0);
    this.playerGroup.rotation.z = -vx * 0.45;
    this.playerCore.rotation.y = t * 1.9;
    this.playerCore.rotation.x = t * 1.2;
    this.playerHalo1.rotation.z = t * 1.6;
    this.playerHalo1.rotation.x = Math.sin(t * 1.2) * 0.5;
    this.playerHalo2.rotation.y = -t * 2.1;

    // Color feedback when overdrive is ready
    const ready = this.overdrive >= 100;
    this.playerCore.material.emissive.setHex(ready ? 0x36ff9c : this.invuln > 0 ? 0xff4fa3 : 0x7df9ff);
    this.playerLight.color.setHex(ready ? 0x36ff9c : 0x7df9ff);

    // Update ribbon trail
    this.trailPoints.pop();
    this.trailPoints.unshift(new THREE.Vector3(this.playerPos.x, this.playerPos.y, 0));
    const tp = this.trailMesh.geometry.attributes.position;
    for (let i = 0; i < this.trailCount; i++) {
      const p = this.trailPoints[i];
      tp.setXYZ(i, p.x, p.y, -i * 0.28);
    }
    tp.needsUpdate = true;

    // Subtle camera follow & shake
    const sx = (Math.random() - 0.5) * this.shake * 0.9;
    const sy = (Math.random() - 0.5) * this.shake * 0.9;
    this.camera.position.x = THREE.MathUtils.lerp(this.camera.position.x, this.playerPos.x * 0.24, 0.08) + sx;
    this.camera.position.y = THREE.MathUtils.lerp(this.camera.position.y, this.playerPos.y * 0.22 + 0.35, 0.08) + sy;
    this.camera.lookAt(this.playerPos.x * 0.12, this.playerPos.y * 0.12, -12);

    // Active gameplay spawns & collisions
    if (this.playing) {
      this.shardTimer -= dt;
      if (this.shardTimer <= 0) {
        this._spawnShard();
        this.shardTimer = 0.62;
      }

      this.nightmareTimer -= dt;
      if (this.nightmareTimer <= 0) {
        this._spawnNightmare();
        this.nightmareTimer = 1.25;
      }

      this.heartTimer -= dt;
      if (this.heartTimer <= 0 && this.hearts < this.maxHearts) {
        this._spawnHeart();
        this.heartTimer = 7.5;
      }

      // Periodically summon next unclaimed Memory Monolith
      const nextUnclaimed = this.reclaimed.findIndex((r) => !r);
      if (nextUnclaimed !== -1 && !this.activeMonolith) {
        this.monolithTimer -= dt;
        if (this.monolithTimer <= 0) {
          this._spawnMemoryMonolith(nextUnclaimed);
          this.monolithTimer = 11.0;
        }
      }

      // Update Star Shards
      for (let i = this.shards.length - 1; i >= 0; i--) {
        const s = this.shards[i];
        s.mesh.position.z += s.speed * dt;
        s.mesh.rotation.y += dt * 2.6;
        s.mesh.position.y += Math.sin(t * 2.4 + s.phase) * dt * 0.9;

        // Gentle magnetic pull near the player
        const dx = this.playerPos.x - s.mesh.position.x;
        const dy = this.playerPos.y - s.mesh.position.y;
        const dz = s.mesh.position.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist < 4.5 && dz < 2.2) {
          s.mesh.position.x += dx * dt * 4.5;
          s.mesh.position.y += dy * dt * 4.5;
        }

        if (dist < 1.35) {
          const wasReady = this.overdrive >= 100;
          this.overdrive = Math.min(100, this.overdrive + s.value);
          this.combo++;
          this.sound?.playShardCollect(this.combo);
          if (!wasReady && this.overdrive >= 100) {
            this.sound?.playOverdriveReady();
            this.cb.onToast?.('OVERDRIVE READY · CLICK OR PRESS SPACE ✦');
          }
          this._spawnBurst(s.mesh.position, s.color, 14);
          this.scene.remove(s.mesh);
          this.shards.splice(i, 1);
          continue;
        }

        if (s.mesh.position.z > 14) {
          this.scene.remove(s.mesh);
          this.shards.splice(i, 1);
        }
      }

      // Update Hearts
      for (let i = this.heartPickups.length - 1; i >= 0; i--) {
        const h = this.heartPickups[i];
        h.mesh.position.z += h.speed * dt;
        h.mesh.rotation.y += dt * 3.0;
        const dist = Math.hypot(
          this.playerPos.x - h.mesh.position.x,
          this.playerPos.y - h.mesh.position.y,
          h.mesh.position.z
        );
        if (dist < 1.45) {
          this.hearts = Math.min(this.maxHearts, this.hearts + 1);
          this.sound?.playHeart();
          this._spawnBurst(h.mesh.position, 0xff7cd6, 18);
          this.scene.remove(h.mesh);
          this.heartPickups.splice(i, 1);
          continue;
        }
        if (h.mesh.position.z > 14) {
          this.scene.remove(h.mesh);
          this.heartPickups.splice(i, 1);
        }
      }

      // Update Nightmares
      for (let i = this.nightmares.length - 1; i >= 0; i--) {
        const nm = this.nightmares[i];
        nm.mesh.position.z += nm.speed * dt;
        nm.mesh.rotation.x += nm.rot.x * dt;
        nm.mesh.rotation.y += nm.rot.y * dt;

        const dist = Math.hypot(
          this.playerPos.x - nm.mesh.position.x,
          this.playerPos.y - nm.mesh.position.y,
          nm.mesh.position.z
        );
        if (dist < 1.25 && this.invuln <= 0) {
          this.hearts = Math.max(0, this.hearts - 1);
          this.invuln = 1.4;
          this.shake = 0.65;
          this.combo = 0;
          this.sound?.playHit();
          this._spawnBurst(nm.mesh.position, 0xff2b6a, 22);
          this.scene.remove(nm.mesh);
          this.nightmares.splice(i, 1);

          if (this.hearts === 0) {
            this.hearts = this.maxHearts;
            this.overdrive = Math.max(0, this.overdrive - 25);
            this.cb.onToast?.('DREAM STABILIZED · KEEP FLOATING');
          }
          continue;
        }

        if (nm.mesh.position.z > 14) {
          this.scene.remove(nm.mesh);
          this.nightmares.splice(i, 1);
        }
      }

      // Update Active Memory Monolith
      if (this.activeMonolith) {
        const m = this.activeMonolith;
        m.group.position.z += m.speed * dt;
        m.group.rotation.y = Math.sin(t * 1.4) * 0.28;
        m.halo.rotation.z = t * 1.3;

        const dist = Math.hypot(
          this.playerPos.x - m.group.position.x,
          this.playerPos.y - m.group.position.y,
          m.group.position.z
        );

        if (dist < 2.65) {
          const idx = m.index;
          this.reclaimed[idx] = true;
          this.sound?.playMemoryReclaimed();
          this.shake = 0.35;
          this._spawnBurst(m.group.position, m.mem.dreamColorHex || 0x36ff9c, 42);
          this.scene.remove(m.group);
          this.activeMonolith = null;
          this.monolithTimer = 2.0;
          this.cb.onMemoryReclaimed?.(idx, m.mem, [...this.reclaimed]);
        } else if (m.group.position.z > 12) {
          // Missed — will gently re-appear shortly
          this.scene.remove(m.group);
          this.activeMonolith = null;
          this.monolithTimer = 1.5;
        }
      }

      this._emitHud();
    }

    // Update Shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life += dt;
      const p = sw.life / 0.7;
      sw.mesh.scale.setScalar(1 + p * 26);
      sw.mesh.material.opacity = Math.max(0, (1 - p) * 0.9);
      if (p >= 1) {
        this.scene.remove(sw.mesh);
        this.shockwaves.splice(i, 1);
      }
    }

    // Update Particle Bursts
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.life += dt;
      const p = b.life / b.dur;
      const attr = b.pts.geometry.attributes.position;
      for (let j = 0; j < b.vels.length; j++) {
        const v = b.vels[j];
        attr.setXYZ(j, attr.getX(j) + v.x * dt, attr.getY(j) + v.y * dt, attr.getZ(j) + v.z * dt);
        v.multiplyScalar(0.95);
      }
      attr.needsUpdate = true;
      b.pts.material.opacity = Math.max(0, 1 - p);
      if (p >= 1) {
        this.scene.remove(b.pts);
        b.pts.geometry.dispose();
        this.bursts.splice(i, 1);
      }
    }

    this.renderer.render(this.scene, this.camera);
  }
}
