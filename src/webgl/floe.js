import * as T from 'three';
import {createIce,seeds} from './ice.js';
import gis from '../prints/satellite-gis.webp?inline';
import ai from '../prints/huanhui-ai.webp?inline';
import tower from '../prints/celadon-cloud-tower.webp?inline';
import film from '../prints/mingtian-de-haizi.webp?inline';

const clamp=v=>Math.max(0,Math.min(1,v));
const smooth=v=>clamp(v)**2*(3-2*clamp(v));
const mix=(a,b,t)=>a+(b-a)*t;
const tau=Math.PI*2;
const labels=['SATELLITE GIS   ✦   INTERACTION   ','HUANHUI AI   ✦   PRODUCT DESIGN   ','CELADON TOWER   ✦   CREATIVE CODE   ','CHILDREN OF TOMORROW   ✦   FILM   '];

export function mountFloe({stage,paused,still,getState}){
  const $=s=>stage.querySelector(s);
  const renderer=new T.WebGLRenderer({canvas:$('#floe'),alpha:true,antialias:true});
  const scene=new T.Scene(),camera=new T.OrthographicCamera(0,1,1,0,.1,8000);
  camera.position.z=3800;
  const viewport=new T.Vector2();
  const sheet=document.createElement('canvas').getContext('2d');
  const back=$('#back').getContext('2d'),front=$('#front').getContext('2d');
  const paper=new T.CanvasTexture(sheet.canvas);
  paper.generateMipmaps=false;
  paper.minFilter=T.LinearFilter;
  const meshes=[null,...seeds].map(seed=>createIce(seed,paper,viewport));
  scene.add(...meshes);
  let width,height,r,margin,dpr,mobile,textSize,dirty=true,visible=true,elapsed=0,split=0;
  let px=0,py=0,dx=0,dy=0,prev=0;
  const covers=[gis,ai,tower,film].map(url=>{
    const img=new Image();
    img.onload=()=>dirty=true;
    img.src=url;
    return img;
  });
  function resize(){
    width=stage.clientWidth;
    height=stage.clientHeight;
    mobile=matchMedia('(max-aspect-ratio:1/1),(max-width:760px)').matches;
    r=mobile?Math.min(.32*width,.21*height):Math.min(.17*width,.272*height);
    stage.style.setProperty('--r',r+'px');
    margin=$(".paper").offsetLeft;
    textSize=parseFloat(getComputedStyle($('#headline')).fontSize);
    dpr=Math.min(devicePixelRatio,1.65,2200/Math.max(width,height));
    for(const c of [sheet,back,front]){
      const scale=c===sheet?Math.min(1,dpr):dpr;
      c.canvas.width=Math.round(width*scale);
      c.canvas.height=Math.round(height*scale);
      c.setTransform(scale,0,0,scale,0,0);
    }
    renderer.setPixelRatio(dpr);
    renderer.setSize(width,height,false);
    renderer.getDrawingBufferSize(viewport);
    Object.assign(camera,{right:width,top:height});
    camera.updateProjectionMatrix();
    dirty=true;
  }
  function print(c,x,y,opacity){
    c.save();
    c.globalAlpha=opacity;
    c.fillStyle='#131312';
    c.textBaseline='alphabetic';
    let start=x;
    for(const [line,font,spacing] of [
      ['Design by day.','580 '+textSize+'px "Inter Tight", sans-serif',-.045],
      ['Dream by night.','italic '+textSize*1.1+'px "Instrument Serif", serif',-.035]
    ]){
      c.font=font;
      c.letterSpacing=spacing*textSize+'px';
      c.fillText(line,start,y);
      start+=c.measureText(line).width+.22*textSize;
    }
    c.restore();
    return start-x;
  }
  function drawPaper(p,fade,x,y){
    sheet.fillStyle='#eceae4';
    sheet.fillRect(0,0,width,height);
    const m=margin;
    const count=mobile?6:12;
    sheet.fillStyle='#25241c0e';
    for(let i=0;i<=count;i++)sheet.fillRect(m+(width-2*m)*i/count,0,1,height);
    if(fade<=0)return;
    const baseline=height*(.48-.24*p)+textSize*.34;
    const cycle=print(sheet,-10000,0,0);
    const start=width/2-textSize*2.82-(elapsed*textSize*.162)%cycle;
    for(let off=start;off<width;off+=cycle){
      print(sheet,off,baseline,fade);
      print(back,off,baseline,fade);
    }
    if(start>0){
      print(sheet,start-cycle,baseline,fade);
      print(back,start-cycle,baseline,fade);
    }
    // Slightly dispersed pool of light under the ice.
    back.save();
    back.translate(x+r*.14,y+r*1.07);
    back.rotate(-.67);
    back.scale(1,.4);
    back.globalAlpha=fade;
    for(const [k,tone] of [[-.12,'#b6e4f969'],[.12,'#ffdbb58c'],[0,'#ffffffed']]){
      const g=back.createRadialGradient(0,k*r,0,0,k*r,r*.83);
      g.addColorStop(0,tone);g.addColorStop(1,'#ffffff00');
      back.fillStyle=g;back.fillRect(-r,-r,2*r,2*r);
    }
    back.restore();
  }
  function orbit(x,y,size,index,opacity){
    if(opacity<=.01)return;
    const label=(labels[index]+' ·   ').repeat(mobile?2:3);
    const a=size*(mobile?1.43:1.6);
    const b=size*.47;
    const slope=-.38+.045*Math.sin(elapsed*.51);
    for(let i=0;i<label.length;i++){
      const angle=elapsed*.176+tau*i/label.length;
      const depth=Math.sin(angle);
      const scale=1+depth*.18;
      const t=depth<0?back:front;
      t.save();
      t.translate(x,y);
      t.rotate(slope);
      t.translate(a*Math.cos(angle)*scale,b*depth*scale);
      t.rotate(Math.atan2(-b*Math.cos(angle),a*depth));
      t.scale(scale*(.31+.69*Math.abs(depth)),Math.sign(depth)*Math.pow(Math.abs(depth),.42));
      t.font='500 '+Math.max(10,size*.067)+'px "Inter Tight", sans-serif';
      t.globalAlpha=opacity*(depth<0?.56:.96);
      t.fillStyle='#141418';
      t.shadowBlur=2;
      t.shadowColor='#eceae4';
      t.fillText(label[label.length-1-i],0,0);
      t.restore();
    }
  }
  function project(index,x,y,size){
    const img=covers[index];
    if(!img.naturalWidth)return;
    const w=size*2.24,h=size*2.55;
    const ratio=Math.max(w/img.width,h/img.height);
    sheet.save();
    sheet.beginPath();sheet.rect(x-w/2,y-h/2,w,h);sheet.clip();
    sheet.translate(x,y);sheet.scale(ratio,ratio);
    sheet.drawImage(img,-img.width/2,-img.height/2);
    sheet.restore();
  }
  // Embedded marks drawn for the three studies – orbit, aperture and pagoda.
  function mark(index,x,y,alpha){
    if(alpha<.01)return;
    front.save();
    front.translate(x,y);
    const s=r*.409;
    front.scale(s*(.86+.14*Math.cos(elapsed*1.2)),s);
    front.rotate(.08*Math.sin(elapsed));
    front.globalAlpha=alpha*.9;
    const chrome=front.createLinearGradient(-.8,-1,.8,1);
    chrome.addColorStop(0,'#717c90');
    chrome.addColorStop(.23,'#ffffff');
    chrome.addColorStop(.52,'#a0b1c4');
    chrome.addColorStop(.75,'#e3edf6');
    chrome.addColorStop(1,'#9ba5b6');
    front.strokeStyle=front.fillStyle=chrome;
    front.shadowColor='#11213ae6';front.shadowBlur=.065*r;front.shadowOffsetY=.034*r;
    front.lineWidth=.145;
    if(index===0){
      front.rotate(-.6);
      for(let i=0;i<3;i++){
        front.beginPath();front.ellipse(0,0,1,.31,i*Math.PI/3,0,tau);front.stroke();
      }
      front.beginPath();front.arc(0,0,.17,0,tau);front.fill();
    }else if(index===1){
      for(let i=0;i<8;i++){front.rotate(Math.PI/4);front.fillRect(.18,-.085,.76,.17)}
    }else{
      for(let i=-2;i<=2;i++){
        const w=.6+i*.135;
        front.beginPath();front.moveTo(-w,i*.36+.14);front.lineTo(0,i*.36-.13);front.lineTo(w,i*.36+.14);front.stroke();
      }
    }
    front.restore();
  }
  const rot=new T.Matrix4();
  const trail=[];
  function drawTrail(now){
    while(trail.length&&now-trail[0].t>640)trail.shift();
    for(const point of trail){
      const life=(now-point.t)/640;
      const size=(1-life)**2*(point.big?13:5);
      front.save();
      front.translate(point.x,point.y-life*17);
      front.rotate(life*2.2);
      front.fillStyle=point.big?'#6d50d9':'#1a1733';
      front.globalAlpha=.63*(1-life);
      front.beginPath();
      front.moveTo(0,-size);
      for(let i=0;i<4;i++){
        front.quadraticCurveTo(0,0,size,0);
        front.rotate(Math.PI/2);
      }
      front.fill();
      front.restore();
    }
  }
  function render(){
    const {phase:p,active,dive}=getState();
    const a=smooth(split),zoom=1+dive*2;
    const x=width*(.5+(mobile?0:.22)*p),y=height*(.48-(mobile?.18:0)*p)+Math.sin(elapsed*.94)*r*.043*(1-a);
    const fade=(1-smooth(p*1.25))*(1-a*.978);
    const index=p>.55?active:Math.floor(elapsed/6)%3;
    const size=r*(1-.05*p)*zoom;
    if(stage.style.getPropertyValue('--text')!==String(fade))stage.style.setProperty('--text',fade);
    back.clearRect(0,0,width,height);
    front.clearRect(0,0,width,height);
    back.save();
    back.translate(x+r*.18,y+r*.27);
    back.scale(.8,1.12);
    const shade=back.createRadialGradient(0,0,0,0,0,r*1.56);
    shade.addColorStop(0,'#18172250');
    shade.addColorStop(.55,'#342e301f');
    shade.addColorStop(1,'#453c3000');
    back.globalAlpha=1-a;
    back.fillStyle=shade;back.fillRect(-2*r,-2*r,4*r,4*r);
    back.restore();
    drawPaper(p,fade,x,y);
    const phase=elapsed%6;
    const turnover=still.matches?1:smooth((phase+.17)*3)*smooth((6-phase)*3);
    orbit(x,y,size,index,(p>.55?p:fade)*mix(turnover,1,p));
    const separation=a*zoom;
    const tilt=.12*Math.sin(elapsed*.64)+py*.42;
    const twist=.13+.45*Math.sin(elapsed*.43)+dx*.68+p*1.27;
    const roll=-.045+.12*Math.cos(elapsed*.63)+.19*dx;
    const positions=mobile?[[-.86,-1.15],[.86,-1.05],[-.04,1.31]]:[[-1.27,-.49],[1.27,-.53],[.02,.91]];
    if(p>.48){sheet.globalAlpha=smooth((p-.48)/.52);project(active,x,y,size);sheet.globalAlpha=1}
    meshes.forEach((mesh,i)=>{
      mesh.visible=i?a>.001:a<=.001;
      if(!mesh.visible)return;
      const j=i-1;
      const [u,v]=positions[j]||[0,0];
      const shrink=1-a*(mobile?.4:.29);
      const scale=size*shrink;
      mesh.rotation.set(tilt+a*.26*Math.sin(j+elapsed*.6),twist*(1-a)+a*((j-1)*.34+.15*Math.sin(elapsed*.87+j)),roll+a*(j-1)*.32);
      rot.makeRotationFromEuler(mesh.rotation);
      mesh.scale.set(.88*scale,1.16*scale,.96*scale);
      const center=seeds[j]?.clone().multiply(mesh.scale).applyMatrix4(rot).multiplyScalar(a)||new T.Vector3();
      const mx=x+u*size*separation,my=y+v*size*separation;
      mesh.position.set(mx-center.x,height-my-center.y,-center.z);
      const un=mesh.material.uniforms;
      un.orient.value.setFromMatrix4(rot);
      un.radius.value=scale*dpr*(1-.7*Math.max(a,p));
      un.reveal.value=1-dive;
      un.artwork.value=Math.max(a,smooth((p-.54)/.46));
      if(i){
        const chip=chips[j];
        chip.style.setProperty('--cx','calc(50% + '+(mx-width/2)+'px)');
        chip.style.setProperty('--cy','calc(50% + '+(my-height*.48)+'px)');
        sheet.globalAlpha=a;project(j,mx,my,.73*scale);sheet.globalAlpha=1;
      }
    });
    mark(index,x,y,turnover*(1-a)*(1-smooth(p*1.6)));
    if(!still.matches&&!paused()&&!a&&!p)drawTrail(performance.now());
    if(dive>0&&dive<1){
      // Accelerating points in perspective as the portal approaches.
      front.save();
      front.translate(width*.5,height*.48);
      front.globalAlpha=Math.sin(Math.PI*dive);
      front.strokeStyle='#8362ca';
      for(let i=0;i<72;i++){
        const z=(i*.618+1-dive)%1+.04;
        front.rotate(2.4);
        front.beginPath();
        front.moveTo(r*.44/z,0);front.lineTo(r*.44/(z+.046),0);front.stroke();
      }
      front.restore();
    }
    paper.needsUpdate=true;
    renderer.render(scene,camera);
  }
  const chips=[...stage.querySelectorAll('.chip')];
  function frame(now){
    requestAnimationFrame(frame);
    const dt=Math.min(.09,(now-prev)*.001);prev=now;
    const {open}=getState();
    const frozen=paused()||still.matches;
    if(!visible||document.body.classList.contains('in-dream')||document.hidden||document.body.classList.contains('is-locked'))return;
    if(frozen&&!dirty&&split===+open)return;
    if(!frozen)elapsed+=dt;
    split=frozen?+open:clamp(split+(open?1:-1)*dt*1.95);
    dx+=(frozen?0:px-dx)*(1-Math.exp(-dt*5));
    py+=(frozen?0:dy-py)*(1-Math.exp(-dt*5));
    render();dirty=false;
  }
  stage.addEventListener('pointermove',e=>{
    px=e.clientX/width-.5;dy=e.clientY/height-.5;
    const last=trail.at(-1);
    if(e.pointerType==='mouse'&&(!last||Math.hypot(last.x-e.clientX,last.y-e.clientY)>24)){
      if(trail.length>20)trail.shift();
      trail.push({x:e.clientX,y:e.clientY,t:performance.now(),big:Math.random()>.73});
    }
  });
  new IntersectionObserver(([e])=>{visible=e.isIntersecting;dirty=true}).observe(stage);
  new ResizeObserver(resize).observe(stage);
  document.fonts.ready.then(()=>dirty=true);
  $('#floe').addEventListener('webglcontextlost',e=>{e.preventDefault();stage.classList.remove('live');visible=false});
  $('#floe').addEventListener('webglcontextrestored',()=>{visible=dirty=true;stage.classList.add('live')});
  resize();render();stage.classList.add('live');
  requestAnimationFrame(frame);
  return ()=>dirty=true;
}
