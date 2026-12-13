import * as THREE from 'three';

const TAU = Math.PI * 2;

// A single strip with a rounded, asymmetric cross section. Its narrow edges
// twist through the three crossings without a seam in either direction.
function makeRibbon(compact = false) {
  const steps = compact ? 200 : 384;
  const sides = compact ? 40 : 72;
  const points = [];
  const profile = [];
  const triangles = [];

  function path(t) {
    return new THREE.Vector3(
      Math.sin(t) + 2 * Math.sin(2 * t),
      Math.cos(t) - 2 * Math.cos(2 * t),
      -1.04 * Math.sin(3 * t)
    );
  }

  const axis = new THREE.Vector3(0, 0, 1);
  const vertex = new THREE.Vector3();
  for (let i = 0; i < steps; i++) {
    const t = TAU * i / steps;
    const center = path(t);
    const tangent = path(t + 0.001).sub(path(t - 0.001)).normalize();
    const twist = 2 * t + 0.38 * Math.sin(3 * t + 1.15) + 0.45;
    const across = tangent.clone().cross(axis).normalize().applyAxisAngle(tangent, twist);
    const rise = tangent.clone().cross(across);
    const width = 0.67 + 0.09 * Math.sin(3 * t + 0.6);
    const thickness = 0.39 + 0.06 * Math.sin(2 * t);
    for (let j = 0; j < sides; j++) {
      const a = TAU * j / sides;
      const x = Math.cos(a);
      const y = Math.sin(a);
      const radius = Math.pow(Math.pow(Math.abs(x), 3.1) + Math.pow(Math.abs(y), 3.1), -1 / 3.1);
      vertex.copy(center).addScaledVector(across, x * width * radius)
        .addScaledVector(rise, y * thickness * radius);
      points.push(vertex.x, vertex.y, vertex.z);
      profile.push(x, y, Math.cos(3 * t + 0.9));
      const next = (j + 1) % sides;
      const row = i * sides;
      const nextRow = ((i + 1) % steps) * sides;
      triangles.push(row + j, row + next, nextRow + j, nextRow + j, row + next, nextRow + next);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('profile', new THREE.Float32BufferAttribute(profile, 3));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();

  // Other parts of the knot block the soft boxes at each crossing. Bake
  // this diffuse visibility once, independent of the viewing angle.
  const samples = Array.from({ length: 48 }, (_, i) => path(TAU * i / 48));
  const normals = geometry.getAttribute('normal');
  const positions = geometry.getAttribute('position');
  const occlusion = new Float32Array(positions.count);
  const normal = new THREE.Vector3();
  const ray = new THREE.Vector3();
  for (let i = 0; i < positions.count; i++) {
    vertex.fromBufferAttribute(positions, i);
    normal.fromBufferAttribute(normals, i);
    let covered = 0;
    for (const sample of samples) {
      ray.subVectors(sample, vertex);
      const facing = normal.dot(ray);
      if (facing <= 0) continue;
      const d2 = ray.lengthSq();
      covered += facing / (d2 * Math.sqrt(d2) + 0.01);
    }
    occlusion[i] = Math.max(0.22, Math.exp(-covered * 0.26));
  }
  geometry.setAttribute('visibility', new THREE.BufferAttribute(occlusion, 1));
  return geometry;
}

const vertexShader = /* glsl */ `
  attribute vec3 profile;
  attribute float visibility;
  varying vec3 vView;
  varying vec3 vNormal;
  varying vec3 vProfile;
  varying float vVisibility;
  void main() {
    vec4 vertex = modelViewMatrix * vec4(position, 1.);
    vView = vertex.xyz;
    vNormal = normalMatrix * normal;
    vProfile = profile;
    vVisibility = visibility;
    gl_Position = projectionMatrix * vertex;
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vView;
  varying vec3 vNormal;
  varying vec3 vProfile;
  varying float vVisibility;
  uniform float lightAngle;

  float softStrip(float value, float center, float width, float feather) {
    return 1. - smoothstep(width, width + feather, abs(value - center));
  }

  // A panoramic studio with bright overhead silks, black flags and a
  // saturated blue floor. The surface is shaded directly in display RGB.
  vec3 studio(vec3 r) {
    float vertical = r.y + r.x * 0.18 + 0.12 * r.z;
    vec3 ink = vec3(0.020, 0.021, 0.068);
    vec3 blue = vec3(0.137, 0.068, 0.76);
    vec3 indigo = mix(ink, blue, smoothstep(-0.65, 0.31, r.x - 0.58 * r.z));
    vec3 sky = mix(vec3(0.46, 0.49, 0.66), vec3(1.0, 0.998, 0.987),
                   smoothstep(-0.17, 0.87, vertical));
    vec3 color = mix(indigo, sky, smoothstep(-0.01, 0.32, vertical));
    color = mix(color, vec3(0.90, 0.89, 0.99),
                smoothstep(0.38, 0.93, -vertical));
    color = mix(color, ink * 0.78, softStrip(vertical, -0.165, 0.035, 0.105));
    color = mix(color, vec3(0.045, 0.034, 0.144),
                softStrip(r.x + 0.32 * r.z, -0.52, 0.13, 0.055) * smoothstep(-0.25, 0.3, r.y));
    color = mix(color, vec3(0.42, 0.26, 1.0),
                softStrip(r.y - 0.34 * r.x, -0.52, 0.075, 0.26) * smoothstep(-0.82, 0.44, r.z));
    color += vec3(0.84, 0.88, 1.0) * softStrip(vertical, 0.39, 0.064, 0.028);
    color += vec3(0.78, 0.89, 1.0) * softStrip(vertical, -0.29, 0.009, 0.021);
    color += vec3(0.93, 0.96, 1.0) * softStrip(r.z - 0.42 * r.y, -0.56, 0.042, 0.04);
    color += vec3(0.50, 0.74, 1.0) * softStrip(r.x + 0.16 * r.y, 0.83, 0.022, 0.055);
    return color;
  }

  void main() {
    vec3 n = normalize(vNormal);
    vec3 eye = normalize(vec3(-vView.xy * 0.032, 1.0));
    vec2 profile = normalize(vProfile.xy);
    float groove = profile.x * 127.;
    float edge = smoothstep(0.30, 0.85, abs(profile.x));
    float flutes = smoothstep(-0.56, 0.6, vProfile.z) * (1. - edge);
    float frequency = fwidth(groove);
    float detail = flutes * (1. - smoothstep(1.7, 3.15, frequency));
    vec3 crossAxis = dFdx(vView) * dFdx(groove) + dFdy(vView) * dFdy(groove);
    crossAxis /= max(0.000001, length(crossAxis));
    n = normalize(n + crossAxis * (0.035 * sin(groove) + 0.011 * sin(groove * 2.)) * detail);
    vec3 r = reflect(-eye, n);
    float c = cos(lightAngle);
    float s = sin(lightAngle);
    r.xz = mat2(c, s, -s, c) * r.xz;
    float facing = clamp(dot(n, eye), 0., 1.);
    float fresnel = pow(1. - facing, 3.);
    float body = 0.5 + 0.5 * vProfile.z;
    vec3 reflected = studio(r);
    // Split the reflected soft-box edges into a narrow interference fringe.
    float split = 0.012 + 0.045 * fresnel + 0.014 * edge;
    vec3 offset = vec3(0.32, 0.94, -0.22) * split;
    reflected.r = studio(r + offset).r;
    reflected.b = studio(r - offset).b;
    vec3 glaze = 0.51 + 0.49 * cos(vec3(0., 2.09, 4.19) +
                   facing * 10.5 + r.x * 2.6 + vProfile.z * 1.8);
    vec3 refracted = refract(-eye, n, 0.66);
    vec3 inner = studio(normalize(vec3(refracted.xy * 2.8, refracted.z + 0.66)));
    vec3 color = mix(reflected, inner * vec3(0.69, 0.70, 1.), 0.20 * (1. - fresnel));
    color *= mix(vec3(0.76, 0.69, 1.0), vec3(0.98, 0.99, 1.0), body);
    color += glaze * (0.13 + 0.32 * edge) * (0.20 + 0.8 * (1. - facing));
    color += vec3(0.78, 0.82, 1.0) * fresnel * 0.9;
    color *= mix(0.18, 1.08, vVisibility);
    color += vec3(0.34, 0.18, 0.92) * (1.0 - vVisibility) * 0.23;
    color += 0.038 * cos(groove) * detail;
    color = mix(color, vec3(0.045, 0.031, 0.155), 1. - smoothstep(0.0, 0.16, facing));
    gl_FragColor = vec4(color, 1.);
  }
`;

export class ShardPortal {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    this.renderer.setClearColor(0x000000, 0);
    const gl = this.renderer.getContext();
    if (!this.renderer.capabilities.isWebGL2 && !gl.getExtension('OES_standard_derivatives')) {
      throw new Error('OES_standard_derivatives unsupported');
    }
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-4, 4, 4, -4, 0.1, 30);
    this.camera.position.z = 12;
    const material = new THREE.ShaderMaterial({
      vertexShader, fragmentShader, uniforms: { lightAngle: { value: 0 } },
    });
    this.ribbon = new THREE.Mesh(makeRibbon(window.innerWidth <= 760), material);
    this.scene.add(this.ribbon);
    this.target = new THREE.Vector2();
    this.pointer = new THREE.Vector2();
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.isTouch = window.matchMedia('(hover: none)').matches || window.innerWidth <= 960;
    this.time = 0;
    this.scroll = 0;
    this.visible = true;
    this.paused = false;
    this.dive = false;
    this.entered = false;
    this.lastFrame = 0;
    this.resize();
    this.sizeObserver = new ResizeObserver(() => this.resize());
    this.sizeObserver.observe(canvas);
    this.visibilityObserver = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.lastFrame = 0;
    });
    this.visibilityObserver.observe(canvas);
  }

  resize() {
    this.isTouch = window.matchMedia('(hover: none)').matches || window.innerWidth <= 960;
    const { width, height } = this.canvas.getBoundingClientRect();
    if (width < 1 || height < 1) return;
    const aspect = width / height;
    const half = 3.88;
    this.renderer.setPixelRatio(Math.min(Math.max(window.devicePixelRatio || 1, 1.25), 1.75, 1500 / Math.max(width, height)));
    this.renderer.setSize(Math.round(width), Math.round(height), false);
    this.camera.left = -half * Math.max(1, aspect);
    this.camera.right = -this.camera.left;
    this.camera.top = half * Math.max(1, 1 / aspect);
    this.camera.bottom = -this.camera.top;
    this.camera.updateProjectionMatrix();
    this.lastFrame = 0;
  }

  setPointer(x, y) { this.target.set(x, y); }
  setEntered(value) { this.entered = value; }
  setDive(active) { this.dive = active; }
  setPaused(paused) {
    this.paused = paused;
    this.lastFrame = 0;
  }
  setScrollChoreography({ heroFrac }) { this.scroll = heroFrac; }

  update() {
    if (!this.entered || this.paused || !this.visible || document.hidden) return;
    const still = this.reduced.matches;
    if (still && this.wasStill && this.lastFrame) return;
    const now = performance.now();
    const dt = this.lastFrame ? Math.min(0.05, (now - this.lastFrame) / 1000) : 0;
    this.lastFrame = now;
    this.wasStill = still;
    this.time += dt;
    this.pointer.lerp(this.target, 1 - Math.exp(-dt * 4.6));
    const t = still ? 0 : this.time;
    const x = still ? 0 : this.pointer.x;
    const y = still ? 0 : this.pointer.y;
    const travel = still ? 0 : this.scroll;
    const intro = still ? 0 : Math.exp(-t * 3.35);
    const rxAmp = this.isTouch ? 0.28 : 0.18;
    const rxFreq = this.isTouch ? 0.72 : 0.52;
    const ryAmp = this.isTouch ? 0.42 : 0.23;
    const ryFreq = this.isTouch ? 0.56 : 0.38;
    const rySpin = this.isTouch ? 0.28 : 0.08;
    const rzSpin = this.isTouch ? 0.22 : 0.12;
    this.ribbon.rotation.set(
      0.18 + Math.sin(t * rxFreq) * rxAmp - y * 0.32 + travel * 0.4,
      -0.23 + Math.sin(t * ryFreq) * ryAmp + t * rySpin + x * 0.38,
      0.24 + t * rzSpin - intro * 0.28 - travel * 0.56
    );
    this.ribbon.position.y = 0.1 + 0.055 * Math.sin(t * 1.08);
    const scale = 1 - intro * 0.065 + 0.012 * Math.sin(t * 0.91);
    this.ribbon.scale.setScalar(this.dive && !still ? scale * 1.035 : scale);
    this.ribbon.material.uniforms.lightAngle.value =
      (this.isTouch ? 0.68 : 0.44) * Math.sin(t * (this.isTouch ? 0.85 : 0.6)) + 0.44 * x;
    this.renderer.render(this.scene, this.camera);
  }
}
