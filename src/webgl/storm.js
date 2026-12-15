import * as THREE from 'three';
import { createDuel } from './duel.js';

// Painted sun, dry-brush skyline and radiating cuts behind the articulated actors.
function skyline() {
  const mat = new THREE.ShaderMaterial({
    uniforms:{ uTime:{value:0}, uHit:{value:0} },
    vertexShader:`
      varying vec2 p;
      void main() {
        p=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 p;
      uniform float uTime,uHit;
      float hash(vec2 v) {
        vec3 q=fract(v.xyx*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      void main(){
        vec2 q=p;
        q.y+=.043*p.x;
        float r=length(q);
        float a=atan(q.y,q.x);
        float grain=hash(floor(gl_FragCoord.xy));
        float ink=hash(vec2(floor(186.*a),floor(12.*uTime)));
        float line=hash(floor(vec2(p.x*1.4,p.y*72.-uTime*24.)));
        float col=hash(vec2(floor(p.x*6.1),11.));
        vec3 sky=mix(vec3(1.,.13,.04),vec3(1.,.72,.27),(1.-smoothstep(.1,4.8,r)));
        float sun=length(q-vec2(.34,.61));
        sky=mix(sky,vec3(1.,.96,.76),1.-smoothstep(1.97,2.+.14*line,sun));
        sky=mix(sky,vec3(1.,.87,.45),.22*step(.91,line));
        float edge=3.5-2.45*ink-.28*sin(a*12.+uTime*36.);
        sky=mix(sky,vec3(.73,.045,.018),.72*step(edge,r)*step(.52,ink));
        sky=mix(sky,vec3(.5,.075,.08),.62*step(q.y,-1.5+.55*col+.06*line));
        if(p.y < -1.64+.035*grain) {
          float water=step(.64,line)*step(-2.5,p.y);
          sky=mix(vec3(.04,.03,.072),vec3(.85,.16,.035),water*.78);
        }
        sky+=.083*(grain-.5);
        sky=mix(sky,vec3(.99,.94,.79),uHit*.85);
        gl_FragColor=vec4(sky,1.);
      }`,
    depthWrite:false,depthTest:false
  });
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(50,50),mat);
  bg.position.z=-.06;
  bg.renderOrder=-1;
  return bg;
}

// Sparks and fragments fly in front of the focal plane. All debris shares a single draw call.
function fragments(scene) {
  const count = 340, mesh=new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(1),
    new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,vertexColors:false}),
    count
  );
  mesh.frustumCulled=false;
  const ob=new THREE.Object3D();
  const seeds=Array.from({length:count},(_,i)=>{
    const kind=i<112 ? 'ash' : i<204 ? 'rain' : i<300 ? 'spark' : 'rock';
    const palette={ash:[0xff6332,0xff9864,0xfc3721], rain:[0x7797b0,0x9fb6ca], spark:[0xfff0ad,0xff5b16,0xfffef1,0x79faff],rock:[0x1b1625,0x090b11,0x392334]}[kind];
    mesh.setColorAt(i,new THREE.Color(palette[i%palette.length]));
    return {kind,u:Math.random(),v:Math.random(),speed:.4+Math.random()*.9,angle:Math.random()*6.283,depth:Math.random()};
  });
  scene.add(mesh);
  return (time,dt,origin,w,h,wind)=>{
    seeds.forEach(({kind,u,v,speed,angle,depth},i)=>{
      if(kind==='ash'||kind==='rain') {
        const rain=kind==='rain';
        const fall=(v+time*speed*(rain ? .72 : .115))%1;
        const z=.1+depth*4.3;
        const spread=1-z/7.5;
        const x=((u+.38*fall+.36)%1-.5)*1.33*w;
        const y=(rain ? .5-fall : fall-.5)*h*1.2;
        ob.position.set((x+wind*.26*depth)*spread,y*spread,z);
        ob.rotation.set(.1,time*speed,rain ? -1.11 : .82+Math.sin(time+angle)*.51);
        const size=(rain?.0016:.006)*speed*Math.sin(fall*Math.PI);
        ob.scale.set(rain ? .12*speed : size*(1+4*depth),size,size*.51);
      } else {
        const fire=kind==='spark';
        const age=(dt-.08*v)*(1.2+u);
        const alive=age>0 && age<1;
        const d=alive ? (1-(1-age)**3)*speed*4 : 0;
        const z=origin.z+d*depth*1.34;
        const f=(7.5-z)/(7.5-origin.z);
        ob.position.set(origin.x*f+d*Math.cos(angle),origin.y*f+d*Math.sin(angle)-age*age*.81,z);
        ob.rotation.set(age*speed*6,fire?.3:age*10,angle+(fire?0:age*4));
        const size=alive ? (1-age)**1.3*speed : 0;
        ob.scale.set(size*(fire?.38:.14),size*(fire?.014:.08),size*.032);
      }
      ob.updateMatrix();
      mesh.setMatrixAt(i,ob.matrix);
    });
    mesh.instanceMatrix.needsUpdate=true;
  };
}

// A jagged travelling pressure front and brief hand-drawn wedges at contact.
function bloom(scene){
  const mat=new THREE.ShaderMaterial({
    transparent:true,depthTest:false,depthWrite:false,
    uniforms:{age:{value:0},ratio:{value:1},center:{value:new THREE.Vector2()}},
    vertexShader:`varying vec2 st;
      void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      varying vec2 st;
      uniform vec2 center;
      uniform float age,ratio;
      void main(){
        vec2 p=(st-center)*vec2(ratio,1.);
        float a=atan(p.y,p.x);
        float r=length(p);
        float k=sin(17.*a+age*9.)*.009+sin(31.*a-12.*age)*.004;
        float wave=abs(r+k-(.02+.65*(1.-pow(1.-age,3.))));
        float spokes=pow(abs(sin(a*19.+sin(a*7.)*5.)),18.);
        float core=1.-smoothstep(.0,.16+.06*spokes+abs(k),r);
        float opacity=(core+spokes*(1.-smoothstep(.03,.56,r))*1.5)*(1.-age);
        opacity+=.66*(1.-smoothstep(0.,.012,wave));
        gl_FragColor=vec4(mix(vec3(1.,.96,.83),vec3(.24,.98,1.),smoothstep(.12,.40,r)),min(1.,opacity)*(1.-age));
      }`
  });
  const disc=new THREE.Mesh(new THREE.PlaneGeometry(2,2),mat);
  disc.frustumCulled=false;
  disc.renderOrder=10;
  scene.add(disc);
  return (age,aspect,x,y)=>{
    disc.visible=age>=0 && age<1;
    mat.uniforms.age.value=age;
    mat.uniforms.center.value.set(x,y);
    mat.uniforms.ratio.value=aspect;
  };
}

export function createStorm(canvas) {
  const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(39.6,1,.1,60);
  const stage=new THREE.Group();
  const sky=skyline();
  const actors=createDuel();
  stage.add(sky,actors.root);
  scene.add(stage);
  const debris=fragments(scene);
  const burst=bloom(scene);
  const origin=new THREE.Vector3();
  let w=0,h=0;
  return function draw({time,pose,age,x,y,wind,shake}){
    if (canvas.clientWidth!==w || canvas.clientHeight!==h) {
      w=canvas.clientWidth;h=canvas.clientHeight;
      renderer.setPixelRatio(Math.min(devicePixelRatio,1.65,Math.sqrt(2850000/(w*h))));
      renderer.setSize(w,h,false);
      camera.aspect=w/h;
    }
    const duel=pose!=null;
    stage.visible=duel;
    const travel=duel ? Math.sin(Math.PI*pose) : 0;
    const impact=duel && pose>=.62 && pose<=.71;
    if(duel){
      actors.update(pose);
      sky.material.uniforms.uTime.value=time;
      sky.material.uniforms.uHit.value=impact?1:0;
      stage.rotation.z=-.06+.14*travel;
    }
    const fit=duel ? Math.max(1,1.35/camera.aspect) : 1;
    const zoom=impact?1.43:1+travel*.16;
    camera.zoom=zoom/fit;
    camera.updateProjectionMatrix();
    camera.position.set(0,0,7.5);
    camera.rotation.z=shake*.025;
    const height=5.4/camera.zoom, width=height*camera.aspect;
    origin.set((x-.5)*width*.976,(y-.5)*height*.976,.18);
    debris(time,age,origin,width,height,wind);
    burst(age*1.86,camera.aspect,x,y);
    renderer.render(scene,camera);
  };
}
