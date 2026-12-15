import * as T from 'three';

// A single convex volume, shared by the triangulator and the exit-ray solver.
// Each plane stores its outward unit normal and distance from the origin.
const facets=[
  [-.15,.988,.12,.771],[.09,-.985,.09,.79],[-.976,.06,.12,.708],
  [.972,.11,-.18,.72],[.01,.138,.99,.586],[-.06,-.16,-.98,.565],
  [-.77,-.43,.47,.793],[.78,-.25,.58,.734],[-.58,.63,.55,.855],
  [.23,.81,.54,.805],[.16,-.78,.61,.799],[-.56,.19,-.8,.707],
  [.51,-.45,-.78,.798]
].map(([x,y,z,d])=>new T.Vector4(...new T.Vector3(x,y,z).normalize(),d));
export const seeds=[[-.51,.26,.06],[.49,.29,-.11],[.06,-.51,.04]].map(v=>new T.Vector3(...v));
const sphereRadius=1;
const vertexShader=`
  varying vec3 hit;
  void main(){
    hit=position;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`;
const fragmentShader=`
  varying vec3 hit;
  uniform vec4 faces[COUNT];
  uniform mat3 orient;
  uniform vec2 viewport;
  uniform sampler2D paper;
  uniform float radius;
  uniform float reveal;
  uniform float artwork;

  // A rounded transition between the cast skin and the planar saw cuts.
  float hash(vec3 p){
    p=fract(p*.1031);
    p+=dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
  }
  float frost(vec3 p){
    vec3 i=floor(p),u=fract(p);
    u=u*u*(3.-2.*u);
    vec3 s=vec3(1,0,0);
    return mix(mix(mix(hash(i),hash(i+s),u.x),mix(hash(i+s.yxy),hash(i+s.xxy),u.x),u.y),
               mix(mix(hash(i+s.yyx),hash(i+s.xyx),u.x),mix(hash(i+s.yxx),hash(i+1.),u.x),u.y),u.z);
  }
  vec3 normalAt(vec3 p){
    vec3 n=normalize(p);
    float d=length(p)-1.;
    for(int i=0;i<COUNT;i++){
      vec4 f=faces[i];
      float h=dot(f.xyz,p)-f.w;
      float a=smoothstep(-.045,.045,h-d);
      n=mix(n,f.xyz,a);
      d=max(h,d);
    }
    vec3 wave=sin(9.*p.yzx+sin(6.*p.zxy))+0.29*sin(29.*p.zxy+sin(19.*p));
    wave+=.105*sin(73.*p+sin(57.*p.yzx))+.035*sin(172.*p.zxy);
    float edge=smoothstep(.61,.965,length(p));
    float crystal=frost(p*32.)-.5;
    float chips=frost(p*116.)-.5;
    vec3 etched=vec3(crystal,chips,chips-crystal);
    return normalize(n+(.012+.035*edge)*wave+(.018+.175*edge*edge)*etched);
  }
  float travel(vec3 p,vec3 dir){
    float a=dot(p,dir);
    float dist=sqrt(max(0.,a*a+1.-dot(p,p)))-a;
    for(int i=0;i<COUNT;i++){
      vec4 f=faces[i];
      float k=dot(dir,f.xyz);
      if(k>.0001)dist=min(dist,(f.w-dot(p,f.xyz))/k);
    }
    return max(.001,dist);
  }
  // Reflected softboxes and dark studio flags, without an external HDR file.
  vec3 studio(vec3 r){
    float x=r.y+.24*r.x;
    float light=.87-.81*smoothstep(.06,.09,abs(x+.16))*(1.-smoothstep(.32,.45,abs(x+.16)));
    light*=.2+.8*smoothstep(-.9,-.45,r.x);
    light+=.68*smoothstep(.88,.93,dot(r,normalize(vec3(-.62,.65,.44))));
    light+=.98*(1.-smoothstep(.015,.052,abs(r.x+.34*r.y-.63)));
    light+=.32*smoothstep(.6,.87,r.y);
    return vec3(.95,.986,1.)*light;
  }
  vec3 through(vec2 uv,vec2 drift){
    vec2 c=uv+drift;
    vec2 fringe=drift*.029;
    return vec3(texture2D(paper,c+fringe).r,texture2D(paper,c).g,texture2D(paper,c-fringe).b);
  }
  void main(){
    vec3 view=normalize(vec3(-(orient*hit).xy*.126,1.));
    vec3 n=normalAt(hit);
    vec3 surf=orient*n;
    float facing=clamp(dot(view,surf),0.,1.);
    vec3 ray=refract(-view*orient,n,1./1.33);
    vec3 p=hit;
    vec2 uv=gl_FragCoord.xy/viewport;
    vec3 transmitted=vec3(0.);
    float left=1.;
    // Follow two possible total internal reflections before exiting the ice.
    for(int i=0;i<3;i++){
      float depth=travel(p,ray);
      p+=depth*ray;
      vec3 back=normalAt(p);
      vec3 exitDir=refract(ray,-back,1.33);
      if(dot(exitDir,exitDir)>.01){
        vec3 outRay=orient*exitDir;
        vec2 delta=(orient*(p-hit)).xy*.52+outRay.xy*.43;
        vec3 sampleColor=through(uv,delta*radius/viewport);
        float glint=pow(1.-abs(dot(exitDir,back)),4.);
        transmitted+=left*mix(sampleColor,studio(outRay),.065+.54*glint);
        left=0.;
        break;
      }
      ray=reflect(ray,back);
      transmitted+=left*.095*studio(orient*ray);
      left*=.735;
    }
    transmitted+=left*studio(orient*ray);
    vec3 ref=reflect(-view,surf);
    float fresnel=pow(1.-facing,3.);
    vec3 col=mix(transmitted*vec3(.88,.943,.984),studio(ref),.12+.83*fresnel);
    col+=max(studio(ref)-1.,0.)*.96;
    col+=.13*pow(max(dot(ref,normalize(vec3(.15,.53,.84))),0.),35.);
    col+=.16*vec3(.54,.79,1.)*smoothstep(.65,.99,1.-facing);
    float edge=smoothstep(.64,.98,length(hit));
    float snow=frost(hit*96.);
    float flake=smoothstep(.69,.87,snow);
    float crack=smoothstep(.43,.5,abs(frost(hit*17.)-.5));
    float mist=.105+.09*frost(hit*13.);
    col=mix(col,vec3(.87,.926,.93),mist*(1.-.76*edge));
    col+=edge*((snow-.5)*.22+flake*.26+crack*.45);
    // Let a diffuse image inside the ice remain visible at glancing angles.
    vec3 core=texture2D(paper,uv+surf.xy*radius*.22/viewport).rgb;
    col=mix(col,core,artwork*(.27+.51*facing)*(1.-edge*.65));
    col+=.023*(hash(floor(hit*540.))-.5);
    gl_FragColor=vec4(col,reveal);
  }`;

export function createIce(seed,paper,viewport){
  const planes=facets.slice();
  const center=seed||new T.Vector3();
  if(seed)for(const peer of seeds){
    if(seed===peer)continue;
    const normal=peer.clone().sub(center).normalize();
    planes.push(new T.Vector4(...normal,normal.dot(peer.clone().add(center).multiplyScalar(.5))));
  }
  const geometry=new T.IcosahedronGeometry(sphereRadius,seed?28:45);
  const pos=geometry.attributes.position;
  const dir=new T.Vector3();
  for(let i=0;i<pos.count;i++){
    dir.fromBufferAttribute(pos,i).normalize();
    const a=dir.dot(center);
    let t=Math.sqrt(1-center.lengthSq()+a*a)-a;
    for(const f of planes){
      const k=dir.dot(f);
      if(k>0)t=Math.min(t,(f.w-center.dot(f))/k);
    }
    dir.multiplyScalar(t).add(center);
    // Slightly melt the outer silhouette. The same field is used for every cell.
    const {x,y,z}=dir;
    const rough=Math.sin(11*y+3*z)*Math.sin(9*x-4*z)+.45*Math.sin(28*z+8*x)*Math.sin(22*y+13*x);
    dir.multiplyScalar(1+.013*rough);
    pos.setXYZ(i,...dir);
  }
  const material=new T.ShaderMaterial({
    vertexShader,fragmentShader,defines:{COUNT:planes.length},
    uniforms:{paper:{value:paper},faces:{value:planes},viewport:{value:viewport},
      orient:{value:new T.Matrix3()},radius:{value:1},artwork:{value:0},reveal:{value:1}},
    transparent:true
  });
  return new T.Mesh(geometry,material);
}
