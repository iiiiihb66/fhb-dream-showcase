const branches=[
  {
    zh:['交互设计','卫星何时经过，影像能覆盖哪里？我用地图展示轨迹和覆盖范围，让调度人员对照任务列表查看。','卫星遥感平台','冷链设计系统'],
    en:['Interaction design','When does a satellite pass overhead? What does it see? I brought its schedule, path and coverage into one map.','Satellite GIS','Cold chain'],
    ids:['satellite-gis','cold-chain']
  },
  {
    zh:['AI 产品','商家给出一张商品图，接下来要选卖点、定画面、改细节。我在幻绘里把这些选择拆成可以逐步调整的操作。','幻绘 AI','选车有据'],
    en:['AI products','In HuanHui, merchants start with a product photo. They can choose a selling point, set the scene and refine individual images.','HuanHui AI','Used car A2A'],
    ids:['huanhui-ai','used-car-a2a']
  },
  {
    zh:['创意编程','父亲画了一座塔。我用 Three.js 把它搭成一个立体空间，让人可以走近、绕行，再飞到塔顶。','青瓷云塔','游戏实验室'],
    en:['Creative code','My father drew a tower in ink. I rebuilt it in Three.js so you can walk around it and fly to the top.','Celadon Tower','Game arcade'],
    ids:['celadon-cloud-tower','game-arcade']
  },
  {
    zh:['影像与声音','在《明天的孩子》里，我借助 AI 制作了全片音乐，也参与了视频制作。这是为 WaytoAGI 三周年音乐会创作的作品。','明天的孩子','我，机器人'],
    en:['Film & sound','For Children of Tomorrow, I created the full score with AI assistance and co-produced the video for the WaytoAGI anniversary concert.','Children of Tomorrow','Robot JIA'],
    ids:['tomorrow-children','films-3']
  }
];
export function setupJourney({t,language,still,mountFloe,dive,show,items}){
  const $=q=>document.querySelector(q);
  const stage=$('.stage'),nodes=[...document.querySelectorAll('.nodes button')];
  let active=0,paused=false,inMap=false,redraw;
  let phase=0,open=false,diving=0,openedAt=0;
  function select(index){
    active=(index+branches.length)%branches.length;
    const branch=branches[active],lang=language();
    const [name,example,...links]=branch[lang];
    $('#skill-name').textContent=name;
    $('#example').textContent=example;
    $('#number').textContent='0'+(active+1)+' / 04';
    const feature=items.find(item=>item.id===branch.ids[0]);
    const core=$('#core');
    core.setAttribute('aria-label',links[0]);
    core.href=feature.primaryUrl;
    core.target='_blank';
    core.rel='noopener';
    core.onclick=e=>{
      if(feature.workIndex<0||e.metaKey||e.ctrlKey||e.shiftKey)return;
      e.preventDefault();
      show(feature.id);
    };
    $('#core img').src=feature.cover;
    $('#evidence').replaceChildren(...links.map((text,i)=>{
      const id=branch.ids[i],item=items.find(entry=>entry.id===id);
      const link=document.createElement(item.workIndex>=0?'button':'a');
      if(item.workIndex>=0)link.onclick=()=>show(id);
      else if(id==='cold-chain')link.href='#cold-chain';
      else {link.href=item.primaryUrl;link.target='_blank';link.rel='noopener';}
      link.textContent=text+' ↗';
      return link;
    }));
    nodes.forEach((el,i)=>{
      el.textContent=lang==='en'?['UX design','AI products','Creative code','Film & sound'][i]:branches[i][lang][0];
      el.setAttribute('aria-pressed',String(i===active));
    });
    if(!still.matches&&!paused)$('#story').animate([{opacity:.3,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:320});
    redraw?.();
  }
  function translate(){
    $('#pause').setAttribute('aria-label',t(paused?'resume':'pause'));
    $('#pause').setAttribute('aria-pressed',String(paused));
    const zh=language()==='zh';
    const hint=zh?'打开冰晶':'Open the ice';
    $('#crack').setAttribute('aria-label',hint);
    $('#hint').textContent=hint;
    $('#dive span').textContent=zh?'入梦':'Dream';
    $('#seal').textContent=zh?'收起 ×':'Close ×';
    chips.forEach((el,i)=>{
      const span=document.createElement('span');
      span.textContent=branches[i][language()][2]+' ↗';
      el.replaceChildren(span);
    });
    $('#previous').setAttribute('aria-label',language()==='zh'?'上一个能力':'Previous skill');
    $('#next').setAttribute('aria-label',language()==='zh'?'下一个能力':'Next skill');
    select(active);
  }
  const chips=[...document.querySelectorAll('.chip')];
  function split(on){
    if(diving||on===open||on&&phase>.18)return;
    open=on;
    openedAt=performance.now();
    stage.classList.toggle('split',on);
    $('#inside').inert=!on;
    $('#crack').setAttribute('aria-expanded',String(on));
    $('#hint').setAttribute('aria-expanded',String(on));
    redraw?.();
  }
  $('#crack').onpointerenter=e=>{if(e.pointerType==='mouse'&&!still.matches&&!paused)split(true)};
  $('#inside').onpointerleave=e=>{if(e.pointerType==='mouse'&&!$('#inside').contains(document.activeElement))split(false)};
  $('#hint').onclick=$('#crack').onclick=e=>{
    split(true);
    if(e.detail===0)chips[0].focus({preventScroll:true});
  };
  chips.forEach((el,i)=>el.onclick=()=>{split(false);show(branches[i].ids[0])});
  $('#seal').onclick=()=>{split(false);$('#hint').focus({preventScroll:true})};
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&open)$('#seal').click()});
  document.addEventListener('pointerdown',e=>{
    if(!e.target.closest('#inside,#crack,#hint'))split(false);
  });
  function wake(){
    diving=0;
    stage.classList.remove('diving');
    split(false);
  }
  $('#dive').onclick=e=>{
    if(diving||(e.detail&&performance.now()-openedAt<220&&!paused&&!still.matches))return;
    const start=performance.now();
    stage.classList.add('diving');
    function tick(now){
      diving=paused||still.matches?1:Math.min(1,(now-start)/800)**2;
      redraw?.();
      if(diving<1)requestAnimationFrame(tick);
      else {
        dive();
        setTimeout(wake,350);
      }
    }
    tick(start+1);
  };
  const stops=[1,1.58,2.16,2.74];
  function update(){
    const bounds=stage.parentElement.getBoundingClientRect();
    const progress=Math.max(0,-bounds.top/stage.offsetHeight);
    inMap=progress>=.65;
    phase=still.matches||!stage.classList.contains('live')?Number(inMap):Math.min(1,progress);
    if(progress>.12)split(false);
    stage.classList.toggle('map',inMap);
    $('.network').inert=!inMap;
    $('.opening').inert=inMap;
    $('#crack').inert=$('#hint').inert=inMap;
    stage.style.setProperty('--phase',phase);
    const next=Math.max(0,Math.min(3,Math.round((progress-1)/.58)));
    if(active!==next)select(next);
    redraw?.();
  }
  function go(i){
    const index=(i+4)%4;
    window.scrollTo({top:stage.parentElement.offsetTop+stage.offsetHeight*stops[index],behavior:'instant'});
    update();
  }
  $('#pause').onclick=()=>{paused=!paused;translate()};
  $('#previous').onclick=()=>go(active-1);
  $('#next').onclick=()=>go(active+1);
  nodes.forEach((node,i)=>node.onclick=()=>go(i));
  for(const a of document.querySelectorAll('a[href="#skills"],a[href="#top"]')){
    a.addEventListener('click',e=>{
      if(e.metaKey||e.ctrlKey||e.altKey||e.shiftKey)return;
      e.preventDefault();
      if(location.hash!==a.hash)history.pushState(null,'',a.hash);
      $(a.hash).scrollIntoView({behavior:still.matches||paused?'instant':'smooth'});
      if(a.hash==='#skills')$('#skills').focus({preventScroll:true});
    });
  }
  window.addEventListener('scroll',update,{passive:true});
  window.addEventListener('resize',update);
  still.addEventListener('change',update);
  translate();update();
  new MutationObserver(update).observe(stage,{attributes:true,attributeFilter:['class']});
  $('.still-art').style.setProperty('--still','url("./assets/floe.webp")');
  try{
    redraw=mountFloe({stage,paused:()=>paused,still,getState:()=>({phase,active,open,dive:diving})});
  }catch(e){console.warn('Using still rendering',e)}
  return {translate,wake};
}
