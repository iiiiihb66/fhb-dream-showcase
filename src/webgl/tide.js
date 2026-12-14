import * as THREE from 'three';
import { createWhale } from './whale.js';
import { vertexShader, landscape, tide } from './sea.js';

function rng(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function noiseMap() {
  const next = rng(1729);
  const bytes = Uint8Array.from({length:256*256}, () => next()*256);
  const map = new THREE.DataTexture(bytes, 256, 256, THREE.RedFormat);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

const mix = (a, b, f) => a + f * (b - a);
const clamp = x => Math.min(1, Math.max(0, x));
const tau = 2 * Math.PI;
function stars() {
  const next = rng(1703);
  return Array.from({length:510}, () => ({
    x:next(),y:next(),r:next()**4,phi:next()*tau,speed:next()*.8+.22
  }));
}

// A single lantern on a fishing skiff provides a human scale for the scene.
function skiff(c,x,y,k,t,ink) {
  c.save();
  c.translate(x,y);
  c.scale(k,k);
  c.rotate(.019*Math.sin(t*.83));
  c.fillStyle=ink;
  c.beginPath();
  c.moveTo(-40,-5); c.quadraticCurveTo(-27,3,40,-6);
  c.lineTo(30,1);c.quadraticCurveTo(9,4,-32,2); c.closePath();c.fill();
  c.lineWidth=1.2;c.strokeStyle=ink;
  c.beginPath();
  c.moveTo(-11,-12); c.lineTo(-40,5);c.moveTo(20,-4);c.lineTo(28,-25);c.lineTo(34,-23);
  c.stroke();
  c.beginPath();
  c.arc(-10,-22,2.5,0,tau);
  c.moveTo(-17,-21);c.lineTo(-10,-26);c.lineTo(-4,-21);
  c.moveTo(-12,-20);c.lineTo(-7,-18);c.lineTo(-4,0);c.lineTo(-16,0);
  c.closePath();c.fill();
  c.fillStyle='#ffc977'; c.shadowColor='#ff8c1e'; c.shadowBlur=7;
  c.fillRect(31,-22,4,6); c.fillRect(31,-22,4,6);
  c.shadowBlur=0;
  for(let i=0;i<15;i++){
    c.globalAlpha=.49*(1-i/16);
    c.fillStyle=ink;
    const off=Math.sin(i*4+t*3)*3;
    c.fillRect(-29+i*1.6+off,4+i*1.5,56-i*3,.9);
    c.fillStyle='#ffb546';c.fillRect(31+off,4+i*1.7,6,.85);
  }
  c.restore();
}

export class Ocean {
  constructor(canvas, overlay) {
    this.canvas=canvas;
    this.overlay=overlay;
    this.ctx=overlay.getContext('2d');
    this.stars=stars();
    this.pointer=new THREE.Vector2(.5,.5);
    this.aim=this.pointer.clone();
    this.clock=0;
    this.last=0;
    this.night=0;
    this.dark=false;
    this.wide=false;
    this.drift=0;
    this.paused=false;
    this.scroll=0;
    this.still=matchMedia('(prefers-reduced-motion: reduce)');
    this.sparks=[];
    this.visible=false;
    this.dirty=true;
    this.renderer=new THREE.WebGLRenderer({canvas, antialias:true, alpha:false,powerPreference:'low-power'});
    this.scene=new THREE.Scene();
    this.camera=new THREE.OrthographicCamera(-1,1,1,-1,.01,100);
    this.camera.position.z=20;
    this.target=new THREE.WebGLRenderTarget(1,1,{depthBuffer:false});
    this.u={
      aspect:{value:1}, sun:{value:new THREE.Vector2()},radius:{value:0},horizon:{value:0},
      t:{value:0},night:{value:0},scroll:{value:0},pointer:{value:this.pointer},
      randomField:{value:noiseMap()}, pulse:{value:new THREE.Vector3(0,0,9)},
      plate:{value:this.target.texture}
    };
    const sheet = new THREE.PlaneGeometry(2,2);
    const pass = fragmentShader => {
      const mesh=new THREE.Mesh(sheet,new THREE.ShaderMaterial({
        uniforms:this.u, vertexShader, fragmentShader, depthWrite:false, depthTest:false
      }));
      mesh.renderOrder=-10;
      mesh.frustumCulled=false;
      return mesh;
    };
    this.land=new THREE.Scene();
    this.land.add(pass(landscape));
    this.scene.add(pass(tide));
    this.whale=createWhale();
    this.scene.add(this.whale.group);
    const hero=canvas.parentElement;
    this.resize();
    new ResizeObserver(()=>this.resize()).observe(hero);
    new IntersectionObserver(([entry])=>{
      this.visible=entry.isIntersecting; this.last=0; this.dirty=true;
    },{rootMargin:'-74px 0px 0px 0px'}).observe(hero);
    hero.addEventListener('pointermove',e=>{
      if(this.still.matches) return;
      this.aim.set(e.clientX/this.w,(e.clientY+window.scrollY)/this.h);
      if(this.sparks.length<68 && e.pointerType==='mouse'){
        this.sparks.push({x:e.clientX,y:e.clientY+window.scrollY,t:this.clock,dx:Math.random()-.5});
      }
    },{passive:true});
    hero.addEventListener('pointerleave',()=>this.aim.set(.5,.5));
    hero.addEventListener('pointerdown',e=>{
      if(this.still.matches || e.target.closest('a,button'))return;
      this.u.pulse.value.set(e.clientX/this.w,(e.clientY+window.scrollY)/this.h,0);
    });
    this.still.addEventListener('change',()=>{this.dirty=true;});
    // A backgrounded mobile tab can lose its GL surfaces. Keep the still visible
    // until Three.js has restored the context and a fresh scene is painted.
    this.contextLost=false;
    canvas.addEventListener('webglcontextlost',event=>{
      event.preventDefault();
      this.contextLost=true;
      canvas.classList.remove('ready');
      this.ctx.clearRect(0,0,this.w,this.h);
    });
    canvas.addEventListener('webglcontextrestored',()=>{
      this.contextLost=false;
      this.last=0;
      this.bake=true;
      this.dirty=true;
    });
  }

  resize(){
    const w=this.canvas.clientWidth,h=this.canvas.clientHeight;
    if(!w||!h||this.w===w&&this.h===h)return;
    this.w=w;this.h=h;
    const dpr=Math.min(devicePixelRatio||1,1.8,Math.sqrt(2500000/(w*h)));
    this.renderer.setSize(Math.round(w*dpr),Math.round(h*dpr),false);
    this.target.setSize(this.canvas.width,this.canvas.height);
    this.overlay.width=this.canvas.width;this.overlay.height=this.canvas.height;
    this.ctx.setTransform(dpr,0,0,dpr,0,0);
    Object.assign(this.camera,{left:-w*.5,right:w*.5,top:h*.5,bottom:-h*.5,far:Math.max(w,h)*4});
    this.camera.position.z=Math.max(w,h);
    this.camera.updateProjectionMatrix();
    const narrow=w<=760||w/h<.96;
    this.mobile=narrow;
    this.u.aspect.value=w/h;
    this.u.horizon.value=narrow?.817:.749;
    this.u.radius.value=narrow?Math.min(.328*w/h,.198):Math.min(.162*w/h,.261);
    this.u.sun.value.set(narrow?.511:.699,narrow?.608:.423);
    this.span=narrow?Math.min(.885*w,.65*h):Math.min(.529*w,.98*h);
    this.bake=true;
    this.dirty=true;
  }

  setImmersive(value){this.wide=value;this.dirty=true;}
  setNight(value){this.dark=value;this.dirty=true;}
  setPaused(value){this.paused=value;this.last=0;this.dirty=true;}
  setScrollChoreography({heroFrac}){this.scroll=heroFrac;}
  update(){
    if(!this.visible||this.paused||this.contextLost||document.hidden)return;
    const still=this.still.matches, now=performance.now();
    if(!this.dirty && (still||now-this.last<(this.mobile?30:15)))return;
    const dt=still||!this.last?0:Math.min(.055,(now-this.last)/1000);
    this.last=now;this.dirty=false;
    this.clock+=dt;
    this.night=mix(this.night,+this.dark,still?1:1-Math.exp(-dt*3.3));
    this.drift=mix(this.drift,+this.wide,still?1:1-Math.exp(-dt*1.84));
    this.pointer.lerp(this.aim,1-Math.exp(-dt*3.8));
    const t=this.clock, u=this.u, v=still?0:this.scroll;
    u.night.value=this.night;
    u.scroll.value=v;
    u.t.value=t; u.pulse.value.z+=dt;
    const approach = this.mobile?0:this.drift;
    const scale=this.span/9.6*(1+approach*.21);
    const dx=this.pointer.x-.5,dy=this.pointer.y-.5;
    const g=this.whale.group;
    g.scale.setScalar(scale*(1+.19*v));
    g.position.set((u.sun.value.x-.5-approach*(.185-dx*.068))*this.w+this.span*(.002+.014*Math.cos(t*.32)+dx*.031),
      (.5-u.sun.value.y)*this.h+this.span*(.01+.018*Math.sin(t*.52)-.056*dy)-.24*v*this.h,0);
    g.rotation.set(.07*dy+.032*Math.cos(t*.7),(.18+.65*this.drift)*dx+.065*Math.sin(t*.5),.055*Math.sin(.43*t)+.07*dy-.18*v-.13*approach);
    this.whale.update(t,1-this.night);
    if(this.bake){
      this.renderer.setRenderTarget(this.target);
      this.renderer.render(this.land,this.camera);
      this.renderer.setRenderTarget(null);
      this.bake=false;
    }
    this.renderer.render(this.scene,this.camera);
    this.drawDetails();
    if(!this.canvas.classList.contains('ready')) this.canvas.classList.add('ready');
  }

  drawDetails(){
    const {ctx:c,w,h,clock:t,mobile,night}=this;
    const horizon=h*this.u.horizon.value;
    const sx=w*this.u.sun.value.x;
    const sy=h*this.u.sun.value.y;
    const r=h*this.u.radius.value;
    const light=night>.5?'#c4ebff':'#ffdb93';
    c.clearRect(0,0,w,h);
    c.fillStyle=light;
    for(const s of this.stars){
      const x=(s.x*w+Math.sin(s.phi+t*.15)*7);
      const y=(s.y*h-t*s.speed*2+h*5000)%h;
      const m=Math.hypot(x-sx,y-sy)/r;
      if(m<.86 || y>horizon) continue;
      c.globalAlpha=(.25+.68*s.r)*(.73+.26*Math.sin(t*s.speed+s.phi))*clamp(m*2-1.7);
      const k=(.45+s.r*.97)*(mobile?.75:1);
      c.fillRect(x,y,k,k);
      if(s.r>.925){
        c.globalAlpha*=.28;
        c.fillRect(x-3*k,y,7*k,.7);
        c.fillRect(x,y-3*k,.7,7*k);
      }
    }
    // Sparkling plankton follows a loose helix behind the tail.
    const tail = this.whale.group.position;
    for (let i=0;i<155;i++) {
      const s=this.stars[i], f=(s.x+t*.08*s.speed)%1;
      const x=w/2+tail.x+(.19+f*.41)*this.span;
      const y=h/2-tail.y+this.span*(-.075-.052*Math.sin(f*4.4-t*.7+s.y*.8)+(s.y-.5)*(.078+.19*f));
      c.globalAlpha=Math.sin(f*3.14)*(.25+.67*s.r)*(.71+.29*Math.sin(t*2+s.phi));
      const size=(.8+s.r*1.5)*(mobile?.72:1);
      c.fillRect(x,y,size,size);
    }
    // A migrating flock against the distant orange sky
    c.strokeStyle='#142022';c.lineCap='round';
    for(let i=0;i<13;i++){
      const s=this.stars[i], phase=t*(1.63+s.speed)+s.phi;
      const x=sx-r*(1.04+s.x*.67)+.16*r*Math.cos(t*.16+s.phi*.21);
      const y=sy+r*(.56+s.y*.44-.23*s.x)+Math.sin(phase*.31)*r*.042;
      const b=(.011+.026*s.speed)*r;
      c.globalAlpha=.93-.37*s.r;c.lineWidth=Math.max(1,b*.21);
      const a=Math.sin(phase)*b*.65;
      c.beginPath();c.moveTo(x-b,y-a);c.quadraticCurveTo(x-b*.47,y-b*.42-a*.43,x,y);
      c.quadraticCurveTo(x+b*.33,y-b*.43-a*.47,x+b,y-a*.86);
      c.stroke();
    }
    c.globalAlpha=1;
    skiff(c,sx-.51*r+.1*r*Math.sin(t*.11),horizon+h*.046+Math.sin(t*1.4)*1.4,
      Math.min(w/1080,h/700)*(mobile?1.4:.85),t,'#080f14');
    c.fillStyle=light;
    this.sparks=this.sparks.filter(s=>t-s.t<1.25);
    for(const s of this.sparks){
      const a=t-s.t;c.globalAlpha=(1-a/1.25)**2;
      const k=1.9*(1-a/1.28);
      c.fillRect(s.x+35*a*s.dx,s.y-a*21+14*a*s.dx,k,k);
    }
    c.globalAlpha=1;
  }
}
