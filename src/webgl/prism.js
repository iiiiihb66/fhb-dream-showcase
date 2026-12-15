import * as T from 'three';
import { satellite, coating } from './optics.js';

const clamp=T.MathUtils.clamp;
const ease=(x,a,b)=>T.MathUtils.smoothstep(x,a,b);
const tau=Math.PI*2;
function skylight(){
 const mat=new T.ShaderMaterial({
   uniforms:{time:{value:0},progress:{value:0},aspect:{value:1},center:{value:new T.Vector2()}},
   vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,1.,1.);}',
   fragmentShader:`
   uniform float progress,time,aspect;
   uniform vec2 center;
   varying vec2 v;
   float g(float x,float w){return exp(-x*x/w);}
   void main(){
     vec2 p=(v-center)*vec2(aspect,1.);
     float k=progress;
     vec3 c=mix(vec3(.84,.87,.918),vec3(.50,.683,.857),v.y*v.x+.11*v.x);
     c+=vec3(.082,.073,.041)*g(length(p),.14);
     c+=vec3(.14,.071,.018)*g(length(p+vec2(.21,.32)),.12);
     float u=p.x+.95*p.y+.3*p.y*p.y-.09*sin(time*.25)+.31*k;
     float line=u-.22+.25*cos(p.y*3.+k);
     c+=g(line,.029)*vec3(.156,.12,.095);
     c-=g(line-.17,.014)*vec3(.116,.07,.015);
     c+=vec3(.114,.10,.085)*g(line-.065,.0012);
     c+=.082*g(line+.065,.013)*cos(35.*line+vec3(.2,2.,4.));
     float arc=length((p+vec2(.46,.8))*vec2(.86,1.))-.69;
     c+=g(arc,.006)*vec3(.096,.082,.068);
     c+=g(arc-.024,.00068)*.075*cos(56.*arc+vec3(0.,2.,4.));
     // Large out-of-focus reflections on the outer surface of the lens.
     float bokeh=length(p-vec2(.51,-.47-.06*sin(time*.26)));
     c+=vec3(.08,.13,.19)*g(bokeh-.32,.00078);
     c-=vec3(.29,.21,.09)*g(bokeh-.245,.004);
     c+=.085*g(bokeh-.29,.003)*cos(36.*bokeh+vec3(.3,2.,4.));
     c+=vec3(.14,.11,.08)*g(length(p-vec2(-.03,.02)),.043);
     c+=vec3(.09,.103,.14)*g(v.x-.22,.1);
     c=mix(c,vec3(.80,.858,.947),.14);
     c+=.034*(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.54)-.5);
     gl_FragColor=vec4(c,1.);
   }`,depthWrite:false,depthTest:false});
 const sky=new T.Mesh(new T.PlaneGeometry(2,2),mat);
 sky.frustumCulled=false; sky.renderOrder=-10;
 return sky;
}
function constellation(nodes){
 const group=new T.Group();
 let seed=830;
 const random=()=>((seed=seed*16807%2147483647)/2147483647);
 const sphere=new T.SphereGeometry(1,64,40);
 function bead(x,y,z,size,hue,style){
   const orb=new T.Mesh(sphere,coating(style,hue));
   orb.position.set(x,y,z);orb.scale.setScalar(size);group.add(orb);return orb;
 }
 const heart=bead(0,0,0,.8,0x001aca,3.2);
 const crystals=[
   [-1.68,.99,.42,.39,0x2f6bff], [1.38,1.39,-.18,.37,0x8a61df],
   [1.98,-.55,.18,.46,0x0095aa],[-.94,-1.49,.36,.36,0xff966f]
 ];
 const facets=crystals.map(([x,y,z,r,h],i)=>{
   const orbit=new T.Group();
   orbit.position.set(x,y,z);
   group.add(orbit);
   const orb=bead(x,y,z,r,h,3.1+i*.18);
   const points=[],lines=[],chain=[];
   const origin=new T.Vector3(-x,-y,-z);
   lines.push(...origin.toArray(),0,0,0);
   for(let j=0;j<10;j++){
     const a=tau*j/10+random()*.39;
     const size=r+.14+random()*.34;
     const hub=new T.Vector3(Math.cos(a)*size,Math.sin(a)*size,(random()-.5)*.66);
     points.push(...hub.toArray());
     lines.push(0,0,0,...hub.toArray());
     if(j>0)lines.push(...chain.at(-1).toArray(),...hub.toArray());
     chain.push(hub);
     for(let k=0;k<12;k++){
       let b=random()*tau,dist=.08+random()*.31;
       let pt=hub.clone().add(new T.Vector3(Math.cos(b)*dist,Math.sin(b)*dist,random()*.5-.25));
       points.push(...pt.toArray());
       lines.push(...hub.toArray(),...pt.toArray());
     }
   }
   const geometry=arr=>new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(arr,3));
   const links=new T.LineSegments(geometry(lines),new T.LineBasicMaterial({color:0x3555a4,transparent:true,opacity:.24}));
   const dots=new T.Points(geometry(points),new T.PointsMaterial({color:0x3154aa,size:.067,transparent:true,opacity:.81}));
   orbit.add(links,dots);
   return {orb,r,links,dots,label:nodes[i],scale:1};
 });
 return {group,heart,facets};
}

export function mountPrism({stage,nodes,paused,active,still}){
 const canvas=stage.querySelector('canvas');
 const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'low-power'});
 let shaderFailed=false;
 renderer.debug.onShaderError=()=>{shaderFailed=true;};
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(36,1,.05,100);
 const sky=skylight(),model=satellite(),graph=constellation(nodes);
 const glass=new T.Group();
 const center=sky.material.uniforms.center.value;
 scene.add(sky,model,graph.group,glass);
 // A small family of tilted orbits, with highlights that pass behind the model.
 for(let i=0;i<3;i++){
   const ring=new T.Group();
   const radius=[3.38,3.53,4.27][i];
   const curve=new T.Mesh(new T.TorusGeometry(radius,i===0?.008:.0035,6,240),new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:i===0?.81:.55}));
   ring.rotation.set([1.17,1.13,1.38][i],.08,[.48,.46,-.41][i],'ZXY');
   ring.add(curve);
   const ball=new T.Mesh(new T.SphereGeometry([.135,.069,.205][i],36,24),coating(3+i*.19,[0x265be7,0xff956f,0xc1e1ff][i]));
   curve.add(ball);
   ring.userData={curve,ball,radius};
   glass.add(ring);
 }
 let width,height,unit,portrait,clock=0,prev=0,raf=0,lost=false,visible=false;
 let dragging=false,startX=0,startY=0,turn=0,pitch=0,yaw=0,tilt=0,mx=0,my=0,px=0,py=0;
 const aim=new T.Vector3();
 function resize(){
   width=stage.clientWidth;height=stage.clientHeight;
   portrait=width/height<=1.12;
   unit=portrait?Math.min(width/7.45,height/12.3):Math.min(width/11.5,height/6.65);
   renderer.setPixelRatio(Math.min(devicePixelRatio,1.8,2048/width));
   renderer.setSize(width,height,false);
   sky.material.uniforms.aspect.value=width/height;
   schedule();
 }
 function draw(now){
   raf=0;
   if(lost||!visible||document.hidden)return;
   const dt=clamp((now-prev)*.001,0,.05);prev=now;
   const silent=paused()||still.matches;
   if(!silent)clock+=dt;
   const rect=stage.parentElement.getBoundingClientRect();
   const p=clamp(-rect.top/(rect.height-height),0,1);
   const k=still.matches?Number(p>.49):ease(p,.07,.91);
   const focus=active();
   const reveal=ease(k,.02,.45);
   const blend=1-Math.exp(-dt*10);
   yaw+=(turn-yaw)*blend;tilt+=(pitch-tilt)*blend;
   px+=((silent?0:mx)-px)*blend;py+=((silent?0:my)-py)*blend;
   const t=clock;
   const cx=portrait?.5:.682-.012*k,cy=portrait?.645+.009*k:.507;
   center.set(cx,1-cy);
   sky.material.uniforms.progress.value=k;
   sky.material.uniforms.time.value=t;
   stage.style.setProperty('--core-size',unit*(portrait?1.75:1.87)+'px');
   const d=height/(2*unit*Math.tan(Math.PI*.1));
   cam.position.set(0,0,d);
   cam.setViewOffset(width,height,width*(.5-cx),height*(.5-cy),width,height);
   cam.updateMatrixWorld();
   const phase=still.matches?0:1-ease(t,0,1.45);
   model.visible=k<.61;
   const forming=ease(k,.43,.61);
   // Centre the lens before moving through it, including after manual rotation.
   const idleYaw=Math.atan2(Math.sin(yaw),Math.cos(yaw));
   model.rotation.set((.26+tilt+.075*Math.cos(.64*t)+py*.12)*(1-reveal),
     (-.49+idleYaw+.14*Math.sin(t*.54)+px*.16-.78*phase)*(1-reveal),
     .72+.065*Math.sin(.66*t)-.32*phase+.72*k,'ZXY');
   const scale=(1-forming)*((portrait?.96:1)+.23*phase+2.28*reveal);
   model.scale.setScalar(Math.max(.0001,scale));
   model.position.set(-.20*(1-reveal),(-.045+Math.sin(t*.85)*.079)*(1-reveal),0);
   glass.rotation.z=.09*Math.sin(t*.26)+k*1.15;
   glass.scale.setScalar(1-.18*k);
   glass.children.forEach(({userData:{curve,ball,radius}},i)=>{
     const a=[.84,3.63,2.42][i]+t*[.17,.13,-.083][i];
     ball.position.set(radius*Math.cos(a),radius*Math.sin(a),0);
   });
   const open=ease(k,.37,.94);
   graph.group.visible=open>0;
   graph.group.scale.setScalar(Math.max(.0001,open*(portrait?1.015:1.06)));
   graph.group.rotation.set(.08*Math.sin(t*.53)+py*.1,px*.16+.11*Math.sin(t*.42),-.8*(1-open)+.035*Math.sin(t*.58));
   // Bring the glass core out of the viewfinder, then pull back to the clusters.
   const emergence=ease(k,.37,.51);
   const coreScale=(.89+.03*Math.cos(t))+(1-open)*1.2;
   graph.heart.scale.setScalar(coreScale*emergence/Math.max(.0001,open));
   graph.heart.position.z=(1-open)*scale*1.11/Math.max(.0001,open);
   if(open<.4)graph.group.rotation.x=graph.group.rotation.y=0;
   graph.group.updateMatrixWorld();
   let settling=false;
   for(const [i,obj] of graph.facets.entries()){
     const bright=i===focus;
     const target=bright?1.47:1;
     obj.scale=still.matches?target:obj.scale+(target-obj.scale)*blend;
     if(Math.abs(obj.scale-target)>.01)settling=true;
     obj.orb.scale.setScalar(obj.r*obj.scale);
     obj.links.material.opacity=bright?.39:.18;
     obj.dots.material.opacity=bright?.85:.58;
     if(open>0){
       obj.orb.getWorldPosition(aim).project(cam);
       const gutter=width<540?60:80;
       obj.label.style.left=clamp((aim.x+1)*width/2,gutter,width-gutter)+'px';
       obj.label.style.top=((1-aim.y)*height/2)+'px';
       obj.label.style.setProperty('--offset',(obj.r*obj.scale+.09)*unit+'px');
     }
   }
   renderer.render(scene,cam);
   if(shaderFailed){
     lost=true;
     stage.classList.remove('live');
     canvas.hidden=true;
     return;
   }
   if(!stage.classList.contains('live'))stage.classList.add('live');
   if(!silent||settling||Math.abs(yaw-turn)+Math.abs(tilt-pitch)>.003)schedule();
 }
 function schedule(){if(!raf&&visible&&!lost&&!document.hidden)raf=requestAnimationFrame(draw);}
 const drag=stage.querySelector('.drag');
 drag.onpointerdown=e=>{
   dragging=true;startX=e.clientX;startY=e.clientY;
   drag.setPointerCapture(e.pointerId);
 };
 drag.onlostpointercapture=()=>{dragging=false};
 drag.onpointermove=e=>{
   if(!dragging)return;
   turn+=(e.clientX-startX)*.011;
   pitch=clamp(pitch+(e.clientY-startY)*.007,-1.1,1.1);
   startX=e.clientX;startY=e.clientY;schedule();
 };
 drag.onkeydown=e=>{
   if(!['ArrowLeft','ArrowRight','Home'].includes(e.key))return;
   e.preventDefault();
   if(e.key==='Home')turn=pitch=0;
   else turn+=e.key==='ArrowLeft'?-.38:.38;
   schedule();
 };
 drag.ondblclick=()=>{turn=pitch=0;schedule()};
 stage.addEventListener('pointermove',e=>{
   if(e.pointerType==='mouse'){mx=e.clientX/width-.5;my=e.clientY/height-.5;}
 });
 new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;schedule()}).observe(stage);
 new ResizeObserver(resize).observe(stage);
 document.addEventListener('visibilitychange',schedule);
 window.addEventListener('scroll',schedule,{passive:true});
 still.addEventListener('change',schedule);
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;stage.classList.remove('live')});
 canvas.addEventListener('webglcontextrestored',()=>{lost=false;schedule()});
 resize();
 return schedule;
}
