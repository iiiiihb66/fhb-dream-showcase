import * as THREE from 'three';

// All measurements are in the animal's rest frame, with +z toward the viewer.
// Stations give x, dorsal/ventral envelopes, depth and half-beam.
const spine = [
  [-4.50,-.53,-.55, .72,.015], [-4.46,-.44,-.64,.72,.19],
  [-4.31,-.36,-.79,.71,.38], [-3.98,-.32,-.99,.67,.54],
  [-3.47,-.24,-1.20,.59,.69], [-2.90,-.075,-1.37,.49,.79],
  [-2.43,.23,-1.46,.38,.855], [-1.92,.45,-1.46,.24,.89],
  [-1.27,.59,-1.38,.08,.87], [-.52,.64,-1.205,-.08,.79],
  [.14,.62,-.97,-.26,.65], [.77,.59,-.695,-.44,.52],
  [1.16,.60,-.48,-.60,.42], [1.57,.595,-.246,-.76,.30],
  [2.08,.726,.11,-.92,.22], [2.51,.96,.42,-1.02,.18],
  [2.85,1.18,.77,-1.14,.185], [3.10,1.35,1.01,-1.18,.235],
  [3.37,1.42,1.27,-1.23,.10], [3.46,1.38,1.36,-1.25,.012],
];

// Fins are lofted from the leading to trailing edge, then tapered in depth.
// The two flukes meet at the peduncle, but rotate out of plane in opposite directions.
const fins = [
  [
    [-1.80,-.50,.73,-1.36,-.43,.54,.08],
    [-1.78,-.95,1.15,-.85,-.87,.97,.153],
    [-1.45,-1.37,1.42,-.54,-1.09,1.36,.128],
    [-1.04,-1.71,1.69,-.15,-1.35,1.63,.11],
    [-.58,-1.97,1.89,.09,-1.59,1.86,.08],
    [-.04,-2.19,2.07,.33,-1.86,2.03,.049],
    [.36,-2.30,2.19,.57,-2.11,2.17,.028],
    [.68,-2.37,2.25,.68,-2.37,2.25,.003]
  ],[
    [-1.84,-.73,-.27,-1.24,-.70,-.51,.11],
    [-2.07,-1.24,-.65,-1.51,-1.26,-.97,.113],
    [-2.28,-1.59,-1.12,-1.78,-1.66,-1.30,.09],
    [-2.58,-1.86,-1.53,-2.06,-1.90,-1.65,.07],
    [-2.86,-2,-1.75,-2.48,-2.02,-1.83,.04],
    [-3.13,-2.09,-2.11,-3.13,-2.09,-2.11,.003]
  ],[
    [2.86,1.07,-1.26,3.48,1.475,-1.245,.115],
    [3.05,1.02,-.90,3.72,1.51,-.93,.15],
    [3.27,.87,-.62,3.96,1.41,-.62,.12],
    [3.52,.63,-.32,4.13,1.21,-.32,.095],
    [3.80,.43,-.04,4.26,.95,-.04,.075],
    [4.12,.31,.29,4.43,.64,.29,.044],
    [4.43,.31,.62,4.54,.43,.62,.022],
    [4.66,.36,.84,4.66,.36,.84,.002]
  ],[
    [2.78,1.04,-1.23,3.5,1.46,-1.28,.135],
    [2.90,1.31,-1.54,3.58,1.72,-1.55,.133],
    [2.87,1.64,-1.84,3.53,1.97,-1.87,.095],
    [2.81,1.92,-2.09,3.42,2.20,-2.10,.081],
    [2.72,2.16,-2.32,3.22,2.395,-2.33,.068],
    [2.56,2.40,-2.56,2.94,2.54,-2.58,.039],
    [2.41,2.54,-2.79,2.61,2.61,-2.8,.022],
    [2.27,2.66,-2.91,2.27,2.66,-2.91,.002]
  ],[
    [.42,.51,-.37,1.61,.50,-.76,.128],
    [.79,.625,-.43,1.41,.66,-.62,.095],
    [1.04,.76,-.47,1.37,.77,-.57,.058],
    [1.26,.87,-.51,1.40,.885,-.54,.034],
    [1.49,.94,-.52,1.49,.94,-.52,.002]
  ]
];

const lerp = THREE.MathUtils.lerp;
const smooth = THREE.MathUtils.smoothstep;
function sample(stations, u) {
  const end = stations.length - 1;
  const f = u * end;
  const i = Math.min(end - 1, Math.floor(f));
  const t = f - i;
  const a = stations[Math.max(0, i - 1)], b = stations[i];
  const c = stations[i + 1], d = stations[Math.min(i + 2, end)];
  return b.map((v, k) => v + .5*t * (c[k]-a[k] + t * (2*a[k]-5*v+4*c[k]-d[k]
    + t * (3*(v-c[k])+d[k]-a[k]))));
}

function anatomy() {
  const xyz = [], data = [], idx = [];
  function loft(stations, rows, cols, part) {
    const start = xyz.length / 3;
    for (let i = 0; i <= rows; i++) {
      const u = i / rows;
      const s = sample(stations, u);
      for (let j = 0; j < cols; j++) {
        const a = j * Math.PI * 2 / cols;
        const sa = Math.sin(a), ca = Math.cos(a);
        if (!part) {
          const [x, top, bottom, depth, width] = s;
          const crown = smooth(sa, .2, .96) * smooth(x, -4.53, -4.15) * (1-smooth(x,-3.25,-2.18));
          const bump = Math.pow(.5 + .5 * Math.sin(x * 29. + 1.3 * ca), 3) * crown;
          const y = lerp(bottom,top,.5 + .5 * sa) + .026*bump;
          xyz.push(x, y, depth + width * ca);
          data.push(x,sa,part);
        } else {
          const [x0,y0,z0,x1,y1,z1,r] = s;
          const v = .5 + .5 * sa;
          const falloff = Math.sin(Math.PI*u);
          const scallop = part === 1 ? .021 * Math.sin(51*u) * (1-v) :
            (part === 3 || part === 4) ? .013 * Math.sin(64*u)*v : 0;
          xyz.push(lerp(x0,x1,v)+scallop*falloff,lerp(y0,y1,v),
            lerp(z0,z1,v) + r*ca*(1.31-.62*v));
          data.push(u,v,part);
        }
        if (i === rows) continue;
        const p = start + i * cols + j;
        const q = start + i * cols + (j+1)%cols;
        idx.push(p,p+cols,q,q,p+cols,q+cols);
      }
    }
  }
  loft(spine,158,92,0);
  fins.forEach((fin,i) => loft(fin,i===4?26:78,i===4?28:40,i+1));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  geometry.setAttribute('anatomy',new THREE.Float32BufferAttribute(data,3));
  geometry.setIndex(idx);
  geometry.computeVertexNormals();
  return geometry;
}

const vertexShader = /* glsl */ `
  attribute vec3 anatomy;
  uniform float time;
  varying vec3 N;
  varying vec3 P;
  varying vec3 param;
  void main() {
    P = position;
    param = anatomy;
    vec3 p = position;
    vec3 n = normal;
    float s = clamp((p.x + 3.75) / 7.4, 0., 1.);
    float beat = time * 1.09 - 4.7*s;
    float flex = .40 * s*s + .023;
    float dy = flex * sin(beat);
    float dx = -.23*s*s * sin(beat);
    float slope = (.8*s*sin(beat) - 4.7*flex*cos(beat)) / 7.4;
    n.x -= slope*n.y;
    if (anatomy.z > .5 && anatomy.z < 2.5) {
      float wing = time*.87 + (anatomy.z > 1.5 ? 1.4 : 0.);
      dy += .215*anatomy.x*anatomy.x*sin(wing);
      p.z += .22*anatomy.x*anatomy.x*cos(wing);
      dx += .08*anatomy.x*sin(wing);
    }
    p.xy += vec2(dx, dy + .064*sin(.75*time));
    N = normalMatrix*n;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
  }
`;

const fragmentShader = /* glsl */ `
  uniform float time;
  uniform float day;
  varying vec3 N;
  varying vec3 P;
  varying vec3 param;
  float hash(vec2 p) {
    vec3 a = fract(p.xyx*vec3(.1031,.1030,.0973));
    a += dot(a,a.yzx + 33.33);
    return fract((a.x + a.y)*a.z);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
               mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
  }
  float line(float d, float w) {
    float aa = max(fwidth(d)*.63,.0001);
    return (1. - smoothstep(max(0.,w-aa), w+aa, abs(d))) * min(1.,1.5*w/aa);
  }
  float hatch(float t, float w) {
    float freq = max(.001,fwidth(t));
    return (1.-smoothstep(max(0.,w-.5*freq),w+.5*freq,abs(fract(t+.5)-.5)))
        * min(1.,2.*w/freq) * (1.-smoothstep(.42,1.,freq));
  }
  float flakes(vec2 p, float threshold) {
    float rnd = hash(floor(p));
    vec2 d = fract(p)-.25-.5*vec2(fract(rnd*19.),fract(rnd*81.));
    float size = .06+.24*fract(rnd*71.);
    return smoothstep(threshold,1.,rnd) * (1.-smoothstep(.0,size+.1,length(d)));
  }
  void main() {
    vec3 n = normalize(N);
    if(n.z < 0.) n = -n;
    float x = P.x;
    float y = P.y;
    float u = param.x;
    float v = param.y;
    float kind = param.z;
    vec2 uv = P.xy + .23*vec2(P.z,P.z*.36);
    float grain = noise(uv*188.);
    float mottled = noise(uv*4.)*.54 + noise(uv*18.)*.31 + noise(uv*61.)*.15;
    vec3 gold = mix(vec3(.90,.49,.16),vec3(1.,.89,.58),
      clamp(mottled*1.4 + .25*sin(7.*x+time*1.7) - .13,0.,1.));
    float rim = pow(max(0.,1.-n.z),2.);
    float sun = max(0., dot(n,normalize(vec3(.23,.93,-.21))));
    float sheen = max(0., dot(n,normalize(vec3(-.25,.66,.72))));
    vec3 ink = mix(vec3(.018,.045,.076),vec3(.066,.145,.151),day);
    vec3 color = ink + vec3(.036,.138,.163)*sheen*sheen + vec3(.078,.187,.19)*pow(sheen,9.);
    color += vec3(.011,.077,.087)*max(-n.y,0.);
    color += vec3(.046,.103,.106)*(mottled-.5)*1.6;
    color *= .86+.28*grain;
    float gild = .0;
    if (kind < .5) {
      // Pleats converge under the shoulder, where the extensible throat ends.
      float jaw = .28 - .59*smoothstep(-3.81,-2.46,x) + .44*smoothstep(-2.40,-1.57,x);
      float spread = smoothstep(-2.56,-.34,x);
      float lip = jaw - 1.05*spread;
      float belly = (1.-smoothstep(lip-.045,lip+.01,v)) * (1.-smoothstep(-1.30,.03,x));
      float b = (lip-v) / max(.3,1.+lip);
      float ribs = b*12. + 1.15 * sin(1.57*x + v*.51);
      float dark = hatch(ribs,.12);
      float bright = hatch(ribs-.22,.067);
      vec3 bone = mix(vec3(.19,.34,.34),vec3(.80,.73,.53),.63*b + .38*mottled);
      bone *= .47+.43*min(1.,b*1.2+.35)+.31*(mottled-.4);
      bone *= 1.-.85*dark;
      bone += vec3(.25,.21,.16)*bright;
      color = mix(color,bone,belly);
      float mask = 1.-smoothstep(-2.55,-2.17,x);
      color *= 1. - .86*line(v-jaw,.04)*mask;
      gild += line(v-jaw-.044,.011)*mask;
      gild += .39*line(v-jaw-.12,.005)*mask;
      // Long mercury-gold currents, engraved in nested, tapering sets.
      float stream = .20 + .19*sin(1.37*x+.66)+.125*sin(2.62*x+.32);
      float delta = (v-stream) / (1.+.53*sin(2.31*x+.3));
      float field = smoothstep(-2.64,-1.79,x)*(1.-smoothstep(2.65,3.31,x));
      gild += field*(line(delta,.012) + .72*line(delta-.071,.005));
      gild += field*.63*hatch(delta*12.,.074) * (1.-smoothstep(.08,.42,abs(delta)));
      float curl = v-.27*sin(1.62*x-.99)-.18*sin(x*2.55+.51)-.24;
      gild += field*(line(curl,.008) + .6*line(curl+.035,.004) + .26*line(curl-.071,.005));
      gild += field*.30*hatch(curl*14.,.08)*(1.-smoothstep(.02,.45,abs(curl)));
      float fleck = flakes(vec2(x,v)*vec2(11.,9.),.69)+flakes(uv*32.,.82);
      gild += 1.38*fleck*smoothstep(.06,.68,v+.20*sin(3.5*x));
      gild += flakes(uv*65.,.55)*smoothstep(.2,.95,v)*.86;
      gild += .61*hatch(v*22.+x*1.6,.063)*smoothstep(.52,.95,v);
      // Eye and curved eyelids set just beyond the mouth commissure.
      vec2 q = vec2((x+2.30)*.88, (v+.206)*1.16);
      q.y -= .07*q.x;
      float eye = length(q);
      color *= 1.-.83*(1.-smoothstep(.04,.112,eye));
      gild += line(eye-.044,.010)*1.5 + line(eye-.069,.004)*.49;
      gild += 1.8*(1.-smoothstep(.004,.024,length(q-vec2(-.011,.011))));
      gild += .8*line(q.y-.075+.36*q.x*q.x,.006)*(1.-smoothstep(.04,.27,abs(q.x)));
    } else {
      float farWing = step(1.5,kind)*(1.-step(2.5,kind));
      color *= .68 + .39*v + .09*noise(uv*14.);
      float g = v + .10*sin(5.7*u+3.4*v) -.11*u;
      float threads = hatch(13.*g,.065) * smoothstep(.02,.55,u);
      gild += .37*threads + .82*line(g-.24,.011)+.72*line(g-.82,.012);
      gild += .36*line(g-.31,.005)+.42*line(g-.78,.006);
      gild += flakes(uv*19.,.68) * (.33 + .68*u);
      gild += line(v-.04,.025)*.76 + line(v-.98,.017)*.48;
      color *= 1.-.53*farWing;
      gild *= (1.-.63*farWing)*smoothstep(.03,.31,u);
    }
    color += vec3(.14,.21,.21)*rim;
    color += gold*(.14+.39*grain)*pow(sun,2.);
    float edge = smoothstep(.29,.92,1.-n.z)*smoothstep(-.5,.55,n.y);
    gild += edge*1.19 + rim*.50;
    if (kind > .5 && kind < 1.5) {
      float join = smoothstep(.09,.32,u);
      color = mix(ink*1.3,color,join);
      gild *= smoothstep(.10,.22,u);
    }
    color = mix(color,gold,clamp(gild,0.,1.));
    color += vec3(.12,.10,.08)*max(gild-.75,0.);
    gl_FragColor = vec4(color,1.);
  }
`;

export function createWhale() {
  const group = new THREE.Group();
  const uniforms = {time:{value:0},day:{value:0}};
  const skin = new THREE.ShaderMaterial({
    vertexShader, fragmentShader, uniforms, side:THREE.DoubleSide
  });
  const animal = new THREE.Mesh(anatomy(),skin);
  animal.name = 'Kun';
  group.add(animal);
  return {
    group,
    update(timeSeconds,dayMix=0) {
      uniforms.time.value = timeSeconds;
      uniforms.day.value = dayMix;
    }
  };
}
