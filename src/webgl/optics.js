import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const vertexShader = `
varying vec3 vN,vP,local;
void main(){
 vec4 p=modelViewMatrix*vec4(position,1.);
 vP=p.xyz;
 vN=normalMatrix*normal;
 local=position;
 gl_Position=projectionMatrix*p;
}`;
const fragmentShader = `
varying vec3 vN,vP,local;
uniform float style,opacity;
uniform vec3 hue;
float bell(float x,float w){return exp(-x*x/w);}
vec3 spectrum(float x){return .56+.44*cos(x+vec3(0.,2.094,4.188));}
// Large white softboxes, two dark flags and a strip light, in view space.
vec3 room(vec3 d){
 float a=d.y-.32*d.x+.17*d.z;
 float x=d.x+.32*d.z-.2*d.y;
 vec3 c=mix(vec3(.19,.28,.5),vec3(.83,.90,1.),smoothstep(-.7,.95,a));
 c+=vec3(.68,.7,.82)*bell(a+.58,.035);
 c*=1.-.84*smoothstep(.07,.09,a)*(1.-smoothstep(.35,.42,a));
 c+=.95*bell(a-.45,.001)+.65*bell(a+.42,.0003);
 c+=vec3(1.,.72,.52)*bell(x+.52,.04)*.57;
 c+=1.7*bell(x-.51,.003)+.8*bell(x-.61,.0006);
 c*=1.-.66*bell(x+.15,.008);
 return c;
}
void main(){
 vec3 n=normalize(vN),v=normalize(-vP);
 vec3 r=reflect(-v,n);
 float f=1.-max(dot(n,v),0.);
 float rim=pow(f,2.);
 vec3 e=room(r);
 float light=dot(n,normalize(vec3(-.5,.8,.45)));
 vec3 c;
 if(style<.5){
   c=hue*(.64+.265*light+.17*n.y)+min(e,1.)*.095+rim*.19;
   c+=vec3(.005,.027,.081)*(1.-light);
   if(hue.r>.7 && local.z>.7){
     c*=.65+.35*smoothstep(.65,.80,length(local.xy));
   }
 }else if(style<1.5){
   c=hue*e*.83+vec3(.04,.05,.075);
 }else if(style<2.5){
   // Thin film coating on the solar cells and crystal housing.
   float phase=9.*f+vP.x*1.45-vP.y*.92;
   c=hue*(.56+.34*light)+spectrum(phase)*vec3(.19,.22,.27)+e*.125;
   c+=.13*cos(phase+vec3(.25,.75,.60));
   c*=.5+.5*smoothstep(.8,1.6,abs(local.x));
   c+=vec3(.18,.32,.35)*bell(vP.x+vP.y-1.5,.55);
   c+=bell(r.y+.35*r.x-.1,.032)*vec3(.06,.24,.46);
   c=mix(c,e*.93+.4*spectrum(f*20.),rim);
 }else{
   // Multiple internal images of the studio with chromatic separation.
   vec3 refr=refract(-v,n,.658);
   vec3 t=room(reflect(refr,normalize(n+refr*1.65)));
   float band=n.y+.47*n.x+.25*r.z;
   vec3 dye=spectrum(7.*band+4.*n.x+9.*rim+style*2.);
   float ring=bell(f-.59,.004)+bell(f-.79,.001);
   float luminance=smoothstep(-.58,1.,n.y-.58*n.x);
   c=hue*(.30+.71*luminance)+.035*t+.13*e;
   c+=.48*vec3(1.,.93,.85)*bell(band-.28,.21)*luminance;
   c+=vec3(.02,.33,.48)*bell(band+.72,.095);
   c+=smoothstep(.15,.85,f)*(.22*dye+.075*t);
   c+=ring*(.1+.32*spectrum(24.*f+n.x*4.));
   if(style>4.8){
     float radius=length(local.xy)/.46;
     c*=.39+.46*smoothstep(.38,.56,radius);
     c+=vec3(.12,.26,.6)*bell(radius-.71,.0025);
     c+=vec3(.31,.16,.53)*bell(radius-.83,.001);
     c+=vec3(.05,.2,.31)*bell(radius-.49,.0005);
   }else{
     float shine=bell(n.y+.51*n.x+.3,.115);
     c+=shine*vec3(.13,.16,.22)+.06*dye;
     float dots=fract(sin(dot(floor(local.xy*180.),vec2(13.18,7.11)))*37713.);
     c+=step(.985,dots)*.33;
   }
   c+=vec3(1.,.99,.96)*bell(r.y+.38*r.x-.63,.002)*smoothstep(.4,1.,-r.x+.3)*.81;
   c+=vec3(1.,.86,.68)*bell(1.-dot(n,normalize(vec3(-.39,.48,.78))),.00063);
   c+=.51*bell(f-.92,.002);
 }
 c=1.-exp(-max(c,vec3(0.))*1.13)+.16*c;
 gl_FragColor=vec4(c,opacity);
}`;
export function coating(style,color,opacity=1){
 return new T.ShaderMaterial({vertexShader,fragmentShader,
   uniforms:{style:{value:style},hue:{value:new T.Color(color).convertLinearToSRGB()},opacity:{value:opacity}},
   transparent:opacity<1,depthWrite:opacity===1});
}
export function satellite(){
 const frame=new T.Group();
 const pearl=coating(0,0xffffff),silver=coating(1,0xf3f5ff),titanium=coating(1,0x535f8b),
 ink=coating(0,0x17224a),clear=coating(3,0xc0e4ff,.31),violet=coating(2,0x2e38c4),
 iris=coating(5,0x00117a), light=new T.MeshBasicMaterial({color:0xe0ffff}),
 cells=[0x0319ae,0x0829ca,0x0324ad,0x0c1dbd].map(h=>coating(2,h));
 // Batch rigid parts by material to keep the entire model under 20 draws.
 const parts=new Map();
 function part(geo,m,x,y,z,rx=0,ry=0,rz=0){
   if(!parts.has(m))parts.set(m,[]);
   const g=geo.index?geo.toNonIndexed():geo;
   g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz)));
   parts.get(m).push(g.translate(x,y,z));
 }
 const box=(m,w,h,d,b,...pose)=>part(new RoundedBoxGeometry(w,h,d,2,b),m,...pose);
 const barrel=(m,r,h,z,x=0,y=0)=>part(new T.CylinderGeometry(r,r,h,80),m,x,y,z,Math.PI/2);
 const rim=(m,r,w,z,x=0,y=0)=>part(new T.TorusGeometry(r,w,10,100),m,x,y,z);
 // Ceramic bus in a chamfered transparent pressure case.
 box(titanium,1.43,1.43,1.34,.20,0,0,0);
 box(pearl,1.50,1.50,1.07,.205,0,0,-.01);
 box(clear,1.62,1.62,1.52,.25,0,0,0);
 for(const s of [-1,1]){
   box(silver,1.53,1.53,.069,.032,0,0,s*.548);
   box(violet,1.49,1.49,.038,.018,0,0,s*.604);
   box(pearl,1.50,1.50,.135,.065,0,0,s*.68);
   for(const k of [-1,1]){
     barrel(titanium,.037,.015,.749,s*.565,k*.565);
     barrel(silver,.023,.019,.75,s*.565,k*.565);
   }
   // Side hubs and divided photovoltaic arrays.
   for(const [x,r,w,m] of [[.82,.239,.16,silver],[.94,.164,.14,titanium],[1.06,.118,.26,silver],[1.14,.14,.07,violet]]){
     part(new T.CylinderGeometry(r,r,w,38),m,x*s,0,0,0,0,Math.PI/2);
   }
   for(let a=0;a<2;a++){
     const x=s*(1.75+a*1.17);
     box(titanium,1.145,1.36,.088,.042,x,0,0);
     box(clear,1.17,1.398,.166,.079,x,0,0);
     for(let i=0;i<6;i++)for(let j=0;j<8;j++){
       const u=x+(i-2.5)*.179,v=(j-3.5)*.16;
       const m=cells[(i*i+5*j+a)%4];
       part(new T.BoxGeometry(.17,.152,.021),m,u,v,.051);
       part(new T.BoxGeometry(.17,.152,.021),m,u,v,-.051);
     }
     for(let i=0;i<12;i++)part(new T.BoxGeometry(.002,1.276,.002),light,x+(i-5.5)*.0895,0,.063);
     for(const j of [-1,1])box(silver,.035,.26,.12,.015,x+s*.576,j*.395,0);
   }
 }
 for(let i=0;i<15;i++)box(titanium,.037,.014,.6,.006,(i-7)*.056,.751,0);
 barrel(silver,.50,.13,-.79);
 barrel(violet,.43,.07,-.87);
 barrel(pearl,.385,.05,-.91);
 // Optical barrel with focus marks and nested polished lenses.
 barrel(silver,.666,.15,.792);
 barrel(ink,.61,.30,.915);
 barrel(violet,.613,.138,.963);
 barrel(clear,.647,.234,.976);
 for(let i=0;i<96;i++){
   const a=i*Math.PI/48;
   part(new T.BoxGeometry(.012,.029,i%4?.087:.142),silver,.616*Math.cos(a),.616*Math.sin(a),.988,0,0,a);
 }
 rim(silver,.613,.036,1.081);
 barrel(titanium,.602,.04,1.105);
 rim(light,.553,.009,1.134);
 barrel(ink,.532,.05,1.129);
 rim(silver,.512,.014,1.16);
 rim(violet,.473,.032,1.16);
 part(new T.SphereGeometry(.46,80,48).scale(1,1,.56),iris,0,0,1.14);
 rim(clear,.428,.024,1.224);
 for(const [m,geos] of parts){
   const mesh=new T.Mesh(mergeGeometries(geos),m);
   frame.add(mesh);
   for(const g of geos)g.dispose();
 }
 return frame;
}
