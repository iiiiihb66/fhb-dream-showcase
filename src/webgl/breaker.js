import { createStorm } from './storm.js';

const LENGTH=6.32;
const cues=[[0,0],[1.40,1],[1.98,0],[2.82,1],[3.14,2],[4.05,1],[4.58,2]];

// Editorial cuts in seconds. One continuous body action is punctuated by two close shots.
function shoot(s) {
  if(s<1.12) return {art:1,scale:1.05+.27*s*s,anchor:'70% 38%'};
  if(s<1.94) return {art:1,pose:(s-1.12)/.82*.36,scale:1.4,anchor:'71% 30%'};
  if(s<2.45) return {art:0,scale:2.6+(s-1.94)*.9,anchor:'98% 14%',eyes:true};
  if(s<3.14) return {art:0,pose:.36+(s-2.45)/.69*.26,scale:1.26,anchor:'80% 52%'};
  if(s<3.32) return {art:0,pose:.62+(s-3.14)*.5,age:s-3.14};
  if(s<4.02) return {art:0,scale:1.08+.58*Math.exp(-(s-3.32)*9),age:s-3.32,anchor:'59% 68%'};
  if(s<4.58) return {art:0,pose:.71+(s-4.02)/.56*.29,age:.19+s-4.02};
  return {art:2,scale:1+.46*Math.exp(-(s-4.58)*3),anchor:'75% 56%',age:s-4.58};
}

export function mountFight({score,t,prefersStill}) {
  const top=document.querySelector('#top');
  const canvas=top.querySelector('canvas');
  const shots=[...top.querySelectorAll('[data-shot]')];
  const plates=[...top.querySelectorAll('.keyframe')];
  const lens=top.querySelector('.lens');
  const play=top.querySelector('#play');
  const pause=document.querySelector('#pause');
  const skip=top.querySelector('#skip');
  const player=top.querySelector('.player');
  const progress=top.querySelector('.timeline i');
  const root=document.body;
  let draw, lost=false, initialized=false, active=0, shown=0, paused=prefersStill.matches;
  let playing=false, resting=paused, time=0, clock=0, age=0, cue=0;
  let x=0,y=0,mx=0,my=0, visible=false, frame=0, last;
  const portrait=matchMedia('(max-aspect-ratio:11/10)');

  function translate(){
    pause.setAttribute('aria-pressed',String(paused));
    pause.title=t(paused?'resume':'pause');
    pause.setAttribute('aria-label',pause.title);
    top.querySelector('.frame-list').setAttribute('aria-label',t('frames'));
    shots.forEach((shot,i)=>{
      shot.title=t('shot'+i);
      shot.setAttribute('aria-label',shot.title);
    });
  }
  function select(i){
    active=i;
    top.dataset.frame=String(i);
    shots.forEach((shot,n)=>shot.setAttribute('aria-pressed',String(n===i)));
    top.querySelector('.count strong').textContent='0'+(i+1);
  }
  function schedule(){
    if (!frame && visible && !document.hidden && !paused) frame=requestAnimationFrame(tick);
  }
  function setPaused(value){
    paused=value;
    if (!paused) canvas.style.opacity='';
    last=null;
    top.classList.toggle('still',paused);
    if(paused) score.cancel();
    translate();
    schedule();
  }
  function stop(finished=false){
    if(!playing) return;
    playing=false;
    root.classList.remove('screening');
    top.classList.remove('playing');
    player.hidden=true;
    if(finished) select(2);
    else score.cancel();
    age=2;
    lens.style.transform='none';
    lens.style.clipPath='';
    setPaused(resting);
    paint();
    if(document.activeElement===document.body || document.activeElement===skip)play.focus({preventScroll:true});
  }
  function start(){
    if(playing)return;
    window.scrollTo({top:0,behavior:'instant'});
    resting=paused;
    clock=cue=0;
    playing=true;
    root.classList.add('screening');
    top.classList.add('playing');
    player.hidden=false;
    skip.focus({preventScroll:true});
    setPaused(false);
    paint();
  }
  function paint(){
    const mobile=portrait.matches;
    const shot=playing?shoot(clock):{art:active,age};
    const {art,pose,age:elapsed=2}=shot;
    const cutX=mobile && playing && !shot.eyes ? [.555,.637,.686][art] : null;
    if(shown!==art)plates[shown].style.objectPosition='';
    plates[art].style.objectPosition=cutX ? cutX*100+'% 40%' : '';
    if(shown!==art){
      plates[shown].classList.remove('active');
      plates[art].classList.add('active');
      shown=art;
    }
    const still=prefersStill.matches;
    const kick=still?0:Math.exp(-elapsed*9)*Math.sin(105*elapsed);
    const intensity=playing?1:.32;
    const scale=playing ? (shot.scale||1) : 1.026+.062*Math.exp(-age*7);
    lens.style.transformOrigin=shot.eyes && mobile?'57% 14%':shot.anchor||'60% 50%';
    lens.style.transform=still?'none':
      'translate3d('+((playing?0:x*8)+kick*16*intensity)+'px,'+((playing?0:y*7)+kick*11*intensity)+'px,0) scale('+scale+')';
    lens.style.clipPath=shot.eyes && !still?'polygon(-5% 29%,105% 9%,105% 49%,-5% 69%)':'';
    if(playing)progress.style.transform='scaleX('+clock/LENGTH+')';
    if(lost || !visible || (paused&&!initialized))return;
    if (!initialized) {
      initialized=true;
      try {
        if(canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'}))draw=createStorm(canvas);
      } catch(err) { console.warn('Using the painted cuts',err); }
    }
    if(!draw)return;
    // Inverse of object-fit:cover, targeting the fist on all aspect ratios.
    const width=lens.clientWidth, height=lens.clientHeight;
    const crop=Math.max(width/1.777,height);
    const [ax,ay]=[[.55,.756],[.707,.44],[.782,.65]][art];
    const ox=cutX ?? (mobile?[.83,.75,.71][art]:art===2?.67:.68);
    const oy=mobile?art===0?.42:art===1?.4:.38:art===2?.14:.32;
    const hitX=ox+(ax-ox)*crop*1.777/width;
    const hitY=1-(oy*height+(ay-oy)*crop)/top.clientHeight;
    draw({time,pose,age:still?2:elapsed,wind:x,shake:kick,
      x:pose==null ? hitX : .5,y:pose==null ? hitY : .5});
  }
  function tick(now){
    frame=0;
    if(!visible || paused || document.hidden){last=null;return;}
    const delta=last==null?0:Math.min((now-last)*.001,.09);
    last=now;
    time+=delta;
    age+=delta;
    x+=(mx-x)*Math.min(1,delta*6);
    y+=(my-y)*Math.min(1,delta*6);
    if(playing) {
      clock+=delta;
      while(cue<cues.length && cues[cue][0]<=clock) score.strike(cues[cue++][1]);
      if(clock>=LENGTH) stop(true);
    }
    paint();
    schedule();
  }
  translate();
  shots.forEach((btn,i)=>btn.onclick=()=>{
    select(i);
    age=paused?2:0;
    if(paused)canvas.style.opacity='0';
    if(!paused) score.strike(i===0?2:1);
    paint();
  });
  play.onclick=start;
  skip.onclick=()=>stop();
  pause.onclick=()=>setPaused(!paused);
  top.addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse')return;
    mx=e.clientX/innerWidth*2-1;my=e.clientY/innerHeight*2-1;
  });
  top.onpointerleave=()=>{mx=my=0;};
  document.addEventListener('keydown',e=>{
    if(!playing)return;
    if(e.key==='Escape')stop();
    if(e.code==='Space' && e.target===document.body){e.preventDefault();setPaused(!paused);}
  });
  window.addEventListener('scroll',()=>{ if(playing && scrollY>36)stop(); },{passive:true});
  prefersStill.addEventListener('change',()=>{
    stop();setPaused(prefersStill.matches);
    if(paused){canvas.style.opacity='0';lens.style.transform='none';}
  });
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;canvas.hidden=true;});
  canvas.addEventListener('webglcontextrestored',()=>{lost=false;canvas.hidden=false;schedule();});
  new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    last=null;
    if(!visible && playing)stop();
    schedule();
  }).observe(top);
  document.addEventListener('visibilitychange',()=>{last=null;schedule();});
  return {translate,stop};
}
