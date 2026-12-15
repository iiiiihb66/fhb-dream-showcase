import * as THREE from 'three';

// Coordinates in hundredths of a world unit. Each row is one drawn key pose;
// the punch and the claw share the origin for nine hundredths of the shot.
function pose(keys, t) {
  const i = keys.findIndex(k => t <= k[0]);
  if (i <= 0) return keys[i === 0 ? 0 : keys.length-1].slice(1);
  const a = keys[i-1], b = keys[i], u = (t-a[0])/(b[0]-a[0]);
  return a.slice(1).map((v,j) => v + (b[j+1]-v) * u);
}

const fighter = [
  // time, hip x,y, lean, lead ankle, rear ankle, striking knuckles, free hand
  [0,   237,-50,.47, 178,-151, 309,-151, 135, 24, 268,  -5],
  [.13, 255,-60,.36, 183,-151, 315,-151, 150, 21, 267, -14],
  [.28, 277,-94,.83, 206,-151, 316,-151, 171,-76, 272, -32],
  [.38, 274,-97,.98, 206,-151, 316,-151, 188,-82, 290, -43],
  [.49, 232,-66,1.2, 181,-120, 316,-151, 181,-57, 267, -21],
  [.56, 187,-48,1.18,131, -88, 308, -98, 109,-44, 236, -42],
  [.62, 167,-28,1.12,124, -78, 294, -62,   0,  0, 212, -51],
  [.71, 167,-28,1.12,124, -78, 294, -62,   0,  0, 212, -51],
  [.79, 132,-15,.86,  97, -74, 258, -35, -34, 28, 176, -45],
  [.91, 110,-41,.69,  50,-119, 232, -86, -23, 49, 148, -38],
  [1,   103,-82,.81,  27,-151, 220,-151,  -6,-42, 133, -60],
];
const beast = [
  // time, shoulder, weight shift, claw tip, wrist angle
  [0,   -271, 46, 0, -58,-36, -.38],
  [.14, -276, 56,-7, -83, 58,  .22],
  [.25, -193, 42,32, 156, 26, -.09],
  [.34, -185, 20,46, 187, -7, -.22],
  [.47, -223, 25,23,  21,-66, -.65],
  [.54, -239, 19,16, -28,-41, -.23],
  [.62, -221, 16,26,   0,  0,  .03],
  [.71, -221, 16,26,   0,  0,  .03],
  [.78, -286, 52,-8,-104, 66, .51],
  [1,   -409, 28,-55,-237,112, .77],
];

const ink = 0x0a0c16, shadow = 0x202237, slate = 0x393751, red = 0xf2341a;
const ice = 0x60ffff, light = 0xfff5cf, brass = 0xe48543;

export function createDuel() {
  const root = new THREE.Group();
  // All rigid pieces share a material. Triangulate the ink contours once.
  const material = new THREE.MeshBasicMaterial({vertexColors:true, side:THREE.DoubleSide});
  let layer = 0;
  function piece(...patches) {
    const pos = [], col = [], color = new THREE.Color();
    for (const [tint,...xy] of patches) {
      const loop = [];
      for (let i=0; i<xy.length; i+=2) loop.push(new THREE.Vector2(xy[i],xy[i+1]));
      color.setHex(tint);
      for (const tri of THREE.ShapeUtils.triangulateShape(loop, [])) {
        for (const k of tri) {
          pos.push(loop[k].x,loop[k].y,layer*.0004);
          col.push(color.r,color.g,color.b);
        }
      }
      layer++;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
    const obj = new THREE.Mesh(geo,material);
    root.add(obj);
    return (x,y,angle=0,s=1) => {
      obj.position.set(x*.01,y*.01,0);
      obj.rotation.z = angle;
      obj.scale.set(s*.01,.01,1);
    };
  }

  // Bone shapes point down local +X and are fitted between their two joints.
  function bone(length,...patches) {
    const put = piece(...patches);
    return (x,y,u,v) => put(x,y,Math.atan2(v-y,u-x),Math.hypot(v-y,u-x)/length);
  }
  function joint(upper,lower,length,bend) {
    return (x,y,u,v) => {
      const dx=u-x, dy=v-y, d=Math.max(Math.hypot(dx,dy),1);
      const h=bend*Math.sqrt(Math.max(0,length*length-d*d/4))/d;
      const ex=(x+u)/2-dy*h, ey=(y+v)/2+dx*h;
      upper(x,y,ex,ey);
      lower(ex,ey,u,v);
    };
  }

  const trailingLeg = bone(200,[ink,-36,32,-8,-39,70,-46,118,-12,139,-28,193,-25,215,17,120,54,107,36,40,61]);
  const bracedLeg = joint(
    bone(102,[ink,-39,-41,64,-47,122,-24,128,17,50,48,-18,55],
      [shadow,13,-33,52,-42,103,-28,69,-18]),
    bone(102,[ink,-21,28,-11,-42,19,-37,73,-20,95,-16,106,13,68,28,27,25,41,49],
      [shadow,7,-26,66,-21,37,-12,25,-4],
      [red,33,-26,52,-23,26,-17]),93,1
  );
  const talons = piece(
    [ink,-42,7,-22,47,17,36,51,30,71,0,45,12,52,0,20,5,26,0,-30,0],
    [shadow,21,25,47,26,63,6,41,18]);
  const demon = piece(
    [ink,-235,-126,-180,-49,-224,-72,-178,7,-253,-1,-155,51,-239,95,-113,79,-190,152,-65,98,-99,156,-36,109,3,98,53,69,34,30,22,-42,-38,-97,-122,-106,-150,-149,-143,-117],
    [shadow,-195,85,-75,66,-38,82,-8,42,-55,55,-124,33,-98,54],
    [shadow,-164,131,-51,93,-62,83],
    [slate,-130,118,-52,94,-74,95],
    [shadow,-117,-18,-171,-48,-111,3,-41,15],
    [red,-86,140,-39,105,-37,89],
    [ink,-23,53,3,91,48,95,103,154,76,87,120,111,93,68,99,45,112,35,102,24,75,27,99,8,84,-1,41,8,19,31],
    [shadow,4,87,56,83,95,139,68,75,38,59,67,61,56,54,19,46],
    [slate,43,73,78,106,64,78],
    [red,30,59,91,47,77,36,63,46],
    [light,61,50,86,46,80,43],
    [red,79,44,153,51,84,42],
    [red,59,28,106,26,82,24,70,19],
    [light,93,28,99,28,96,20],
    [light,79,29,88,29,86,21],
    [ink,-2,57,28,4,2,-58,-77,-93,-39,-52,-83,-65,-64,6]
  );
  const foreclaw = bone(200,
    [ink,-46,10,-83,55,-23,47,-51,82,15,47,62,13,148,47,128,26,196,27,214,8,199,-27,116,-43,83,-29,32,-57,-16,-49,-39,-36],
    [shadow,-55,44,8,29,-15,49,43,14,14,-1,-5,18],
    [slate,-33,65,9,40,28,21],
    [shadow,58,4,137,37,116,18,196,19,131,4,87,-21,103,0],
    [red,80,-34,137,-18,112,-32,157,-24,117,-39]
  );
  const claw = piece(
    [ink,-76,26,-41,36,-14,35,-32,28,-8,19,0,0,-19,11,-39,9,-12,-3,-3,-29,-22,-14,-36,-16,-24,-29,-34,-55,-42,-33,-62,-26,-86,-8],
    [shadow,-76,21,-45,30,-15,17,-42,22,-64,9],
    [red,-29,23,-7,16,0,0,-14,12],
    [red,-24,-6,-10,-7,-4,-24],
    [red,-39,-24,-28,-29,-33,-48]
  );
  const leg = () => {
    const bend = joint(
      bone(65,[ink,-14,14,23,17,60,11,71,4,69,-9,32,-16,-5,-14],
        [shadow,8,11,40,14,58,7,29,8]),
      bone(65,[ink,-7,10,13,13,37,9,55,6,67,8,69,-8,38,-10,8,-10,-8,-7],
        [shadow,6,9,23,11,49,6,30,6,18,1],
        [brass,41,9,47,9,51,-9,47,-10]),65,-1
    );
    const boot = piece([ink,9,3,11,-10,6,-14,-27,-14,-30,-10,-11,1,-8,10],
      [brass,-27,-12,-14,-10,6,-12,-26,-14]);
    return (x,y,u,v,lift) => {
      bend(x,y,u,v);
      boot(u,v,Math.min(1.9,(v+151)*lift));
    };
  };
  const rear = leg();
  const offArm = joint(
    bone(46,[ink,-9,9,18,13,50,7,49,-10,18,-14,-9,-8]),
    bone(46,[ink,-7,9,14,11,39,6,46,9,57,4,58,-6,49,-8,39,-5,9,-10,-6,-7],
      [brass,33,9,37,8,41,-6,37,-7]),46,1
  );
  const body = piece(
    [ink,-15,-8,-20,18,-15,31,-25,52,-21,77,-29,94,14,81,36,78,26,46,19,30,53,4,30,6,46,-9,5,-5],
    [shadow,12,71,25,74,13,36,-1,18,3,36],
    [slate,15,63,24,69,19,53],
    [brass,19,42,16,25,32,18,13,24],
    [red,-18,14,24,19,26,13,-19,10]
  );
  const front = leg();
  const scarf = piece([red,-17,8,-6,14,34,9,23,2,35,-7,-13,-6],[brass,-12,7,4,11,22,6]);
  const head = piece(
    [ink,-20,13,-8,23,9,22,24,14,32,-3,22,2,27,-9,45,-15,31,-18,43,-28,13,-22,-4,-16,-17,-19,-19,-10,-25,-7,-22,-1,-29,-3],
    [brass,-20,8,-11,3,-9,-3,-1,-6,-9,-13,-16,-16,-21,-6],
    [ink,-22,1,-10,-2,-16,-6],
    [light,-14,-2,-21,0,-17,-3],
    [light,-23,6,-17,16,-7,20,6,20,-5,16,-12,9,-12,13],
    [brass,-4,-5,0,-4,1,-14,-2,-16]
  );
  const strike = joint(
    bone(47,[ink,-13,-10,6,-16,34,-13,53,-8,54,10,26,13,3,17,-12,9],
      [shadow,0,-12,18,-12,33,-8,9,-9],
      [brass,-5,-13,5,-16,21,-11,6,-11]),
    bone(47,[ink,-6,-9,7,-14,24,-13,45,-9,50,9,11,14,-9,10],
      [shadow,5,-11,23,-11,45,-6,15,-3],
      [ice,5,-12,29,-12,13,-9]),47,1
  );
  const glove = piece(
    [ink,0,8,7,15,21,15,25,10,38,10,45,-12,23,-13,17,-17,2,-12],
    [brass,2,8,9,13,20,13,14,8,17,-10,7,-12],
    [slate,22,7,36,9,40,-7,26,-9],
    [ice,-2,10,5,16,26,14,46,21,26,10,5,11,1,-9,12,-15,57,-20,13,-18,-3,-12],
    [ice,13,9,19,6,18,1,21,-3,17,-12]
  );

  function ribbon(tint) {
    const n=28, v = new THREE.BufferAttribute(new Float32Array((n+1)*6),3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position',v);
    const indices=[];
    for(let i=0;i<2*n;i+=2) indices.push(i,i+1,i+2,i+2,i+1,i+3);
    geo.setIndex(indices);
    const obj = new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:tint,side:THREE.DoubleSide}));
    obj.position.z = layer++*.0004;
    obj.frustumCulled=false;
    root.add(obj);
    return (x,y,len,amp,slope,width,time) => {
      for(let i=0;i<=n;i++) {
        const u = i/n;
        const w = width*(1-u)*(1+.32*Math.sin(13*u-time));
        const h = y + u*slope + Math.sin(8*u-time)*amp*Math.sqrt(u);
        v.setXYZ(2*i,(x+len*u)*.01,(h+w)*.01,0);
        v.setXYZ(2*i+1,(x+len*u)*.01,(h-w)*.01,0);
      }
      v.needsUpdate=true;
    };
  }
  const silk=ribbon(red), edge=ribbon(0xff6336), streak=ribbon(ice), fringe=ribbon(ice);
  function update(t) {
    const [sx,sy,shift,tx,ty,a] = pose(beast,t);
    const foot = -364 + Math.min(0,sx+280)*.68;
    trailingLeg(sx-117,sy-48,-539,-135);
    bracedLeg(sx-118,sy-59,foot,-137);
    talons(foot,-165);
    demon(sx,sy,-shift*.004);
    claw(tx,ty,a);
    foreclaw(sx,sy,tx-68*Math.cos(a),ty-68*Math.sin(a));
    const [x,y,lean,lx,ly,rx,ry,kx,ky,fx,fy] = pose(fighter,t);
    const s=Math.sin(lean), c=Math.cos(lean);
    const ax=x-68*s, ay=y+68*c, nx=x-84*s, ny=y+84*c;
    rear(x+7,y,rx,ry,.021);
    offArm(ax,ay,fx,fy);
    body(x,y,lean);
    front(x-5,y,lx,ly,.004);
    scarf(nx,ny,lean*.38);
    head(nx-18*s,ny+18*c,lean*.38);
    const phase=t*12;
    silk(nx+10,ny,319,23,55,10,phase);
    edge(nx+10,ny+7,257,27,55,3,phase+.11);
    const aim=Math.atan2(ay-ky,ax-kx || .01);
    const angle=Math.min(.8,Math.max(-.45,aim));
    strike(ax,ay,kx+27*Math.cos(angle),ky+27*Math.sin(angle));
    glove(kx,ky,angle);
    const power=Math.min(1,Math.max(0,t-.48)*9,Math.max(0,.96-t)*6);
    streak(kx,ky-12,184*power,8*power,-27*power,power*4,phase*2);
    fringe(kx+5,ky-13,263*power,11*power,-32*power,power*2,phase*2+.1);
  }
  update(0);
  return {root,update};
}
