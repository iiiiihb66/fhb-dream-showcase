// The distant landscape is painted once per viewport. Only the sea, sky
// lights and reflection run every frame. UV origin in both passes is top left.
export const vertexShader = `
  varying vec2 st;
  void main(){
    st = vec2(uv.x,1.0-uv.y);
    gl_Position = vec4(position.xy, .99, 1.);
  }
`;

const shared = `
  varying vec2 st;
  uniform float aspect, horizon, radius;
  uniform vec2 sun;
  uniform sampler2D randomField;
  float n(vec2 p){
    return texture2D(randomField, (p+.5)/256.).r;
  }
  float grit(vec2 p){
    vec3 a = fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
    a += dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
  }
  // Signed distance to a circle, measured in viewport heights
  vec2 rel(vec2 uv){return (uv-sun)*vec2(aspect,1.);}
`;

export const landscape = shared + `
  float fbm(vec2 p) {
    float f=0.;
    mat2 m=mat2(1.76,1.19,-1.19,1.76);
    float a=.493;
    for (int i=0;i<7;i++) {
      f+=a*n(p); p=m*p+17.17; a*=.513;
    }
    return f;
  }
  float ridge(float x, float id){
    float s=0.;
    float a=.5;
    for(int i=0;i<9;i++){
      s+=a*(1.-abs(n(vec2(x,id*31.31))-.5)*2.);
      a*=.527; x=x*2.11+6.1;
    }
    return s;
  }
  void main(){
    vec2 p=st;
    vec2 q=rel(p);
    float r=length(q)/radius;
    float y=p.y/horizon;
    float g=grit(gl_FragCoord.xy);
    float d=abs(p.x-sun.x);
    float wide=smoothstep(.65,1.2,aspect);
    vec2 point=vec2(q.x,p.y);
    // Ink wash and layers of long windswept cloud
    vec2 skyP = point*vec2(2.4,4.);
    float fine=fbm(skyP*5.3);
    float cloud=fbm(skyP+vec2(fine*.7,fine*.4));
    float mist=fbm(point*vec2(4.,19.)+cloud*vec2(1.,2.1));
    float veil=fbm(point*vec2(6.,100.)+vec2(1.,mist*2.));
    float air=clamp(y*.84+(.9*cloud+.3*fine-.63)*.6,0.,1.);
    vec3 col=mix(vec3(.014,.042,.067),vec3(.13,.285,.32),pow(air,1.75));
    float dusk=clamp((y-.37)*1.27+.24*(mist-.4),0.,1.);
    col+=vec3(.62,.39,.245)*dusk*dusk;
    col=mix(col,vec3(1.,.672,.358),smoothstep(.75,1.06,y+.12*(veil-.5))*.76);
    col+=vec3(.99,.36,.075)*exp(-max(0.,r-1.)*2.8)*(.31+.26*cloud);
    float light=exp(-abs(r-1.)*8.);
    col+=vec3(.85,.35,.08)*light*.23;
    // Cloud edges catch sunlight like metallic leaf.
    float billow=smoothstep(.47,.74,cloud*.42+mist*.48+fine*.10);
    col=mix(col,col*vec3(.24,.38,.48),billow*(1.-.7*dusk));
    col+=vec3(.78,.4,.19)*smoothstep(.57,.74,mist)*smoothstep(.15,.83,y)*(.18+light);
    // Celestial disk with strata and a fine incandescent rim
    vec3 disk=mix(vec3(1.,.36,.13),vec3(1.,.89,.48),clamp(.57+q.y/radius*.65,0.,1.));
    disk+=vec3(.045,.20,.12)*(cloud+mist+fine-1.43);
    disk+=vec3(.07,.24,.28)*pow(min(1.,r),6.);
    disk+=vec3(.23,.16,.13)*pow(min(1.,r),24.);
    float edge=fwidth(r);
    col=mix(col,disk,1.-smoothstep(1.-.7*edge,1.+.7*edge,r));
    col+=vec3(.55,.31,.15)*exp(-abs(r-1.)*72.);
    float streak=smoothstep(.565,.77,veil*.64+mist*.36);
    col=mix(col,vec3(.99,.63,.32),streak*smoothstep(-.8,.78,q.y/radius)*.84);
    col+=vec3(.45,.24,.12)*smoothstep(.68,.79,veil)*smoothstep(.39,1.,y);
    // Cut mountain silhouettes. The unbroken band of haze below each ridge
    // gives the eye separate planes of atmospheric perspective.
    for(int j=0;j<6;j++){
      float i=float(j);
      float z=i/5.;
      float side=smoothstep(.065,.37,d);
      float k=abs(p.x-.5)*2.;
      float t=point.x*(6.9-3.17*z)+i*17.77;
      float rr=ridge(t,i+1.);
      float mass=exp(-pow(abs((p.x-.933)/.077),2.))*.76 +
                 .63*exp(-pow(abs((p.x-.362)/.088),2.))+
                 .8*exp(-pow(abs((p.x-.102)/.105),2.));
      float silhouette = (.09+.13*side+.23*pow(k,5.))*(.22+.90*rr);
      silhouette+=.13*mass*(.35+.8*rr);
      silhouette*=mix(.58,1.,wide);
      float height= (silhouette+.04)*(1.-z*.6) - .074*z;
      height*=smoothstep(.018+.028*z,.175+z*.285,d);
      height+=.11*(rr-.52)*smoothstep(.025,.135,d)*mix(.6,1.,wide);
      float profile=horizon-height;
      float dist=p.y-profile;
      float fog=smoothstep(.0,.135-z*.055,dist);
      vec3 lit=mix(vec3(.755,.495,.321),vec3(.28,.329,.325),smoothstep(.05,.43,d));
      vec3 base=mix(lit,vec3(.008,.077,.097),smoothstep(-.14,.80,z));
      vec3 rock=mix(base,vec3(.009,.043,.067),.39+.42*z);
      float stria=fbm(point*vec2(50.,12.)+i*13.+vec2(point.y*16.,fine*.5));
      rock+=vec3(.068,.095,.104)*(.8-z*.6)*(stria-.37)*2.;
      float scarp=clamp(dFdx(profile)*170.+.15,-.4,1.);
      rock+=vec3(.117,.075,.048)*scarp*smoothstep(.4,.72,stria)*(1.-z*.6);
      rock=mix(rock,lit, (.34+.62*fog)*(1.-.96*z)*(.89+.23*mist));
      rock+=vec3(1.,.6,.21)*pow(1.-min(1.,abs(dist)*145.),4.)*.32*(1.-z)*g;
      float opacity=smoothstep(-.001,.001,dist)*smoothstep(.001,.012,height);
      col=mix(col,rock,opacity);
    }
    col+=vec3(.45,.25,.12)*smoothstep(.48,.82,veil*.55+mist*.45)*smoothstep(.42,.89,y)*(.4+.6*smoothstep(.36,.5,d));
    col+=vec3(.95,.60,.32)*exp(-abs(y-1.)*35.)*(.035+.36*exp(-d*10.));
    col+=vec3(.95,.58,.32)*exp(-d*20.)*pow(smoothstep(.77,1.,y),3.)*.5;
    // A soft pool of dark ink under the lettering.
    float shade=mix(1.-smoothstep(.28,.62,p.y),1.-smoothstep(.20,.555,p.x),wide);
    col*=1.-shade*(.25+.48*smoothstep(.26,.84,y));
    col*=1.-.32*pow(abs(p.x-.5)*2.,3.);
    gl_FragColor=vec4(col+(g-.5)*.041,1.);
  }
`;

export const tide = shared + `
  uniform sampler2D plate;
  uniform float t, night, scroll;
  uniform vec2 view, pointer;
  uniform vec3 pulse;
  vec3 sampleSky(vec2 uv) {
    return texture2D(plate,vec2(uv.x,1.-uv.y)).rgb;
  }
  vec3 shift(vec3 c, float r){
    float l=dot(c,vec3(.42,.46,.12));
    vec3 moonlight=vec3(.42,.82,1.05)*l +vec3(.0,.011,.034);
    moonlight+=vec3(.55,.22,.07)*smoothstep(.53,.97,l);
    moonlight*=.69+.55*(1.-smoothstep(.96,1.14,r));
    return mix(c,moonlight,night);
  }
  void main(){
    vec2 uv=st;
    vec2 q=rel(uv);
    float r=length(q)/radius;
    vec3 col=sampleSky(uv);
    float g=grit(gl_FragCoord.xy);
    if(uv.y<horizon){
      col=shift(col,r);
      // High cirrus shearing slowly over the sun.
      vec2 c=vec2(q.x-t*.013,q.y)*vec2(3.6,112.);
      float vapour=smoothstep(.59,.86,n(c)*.52+n(.41*c+34.)*.29+n(c*2.3)*.19);
      col+=mix(vec3(1.,.6,.3),vec3(.35,.75,1.),night)*vapour*.14*smoothstep(.27,horizon,uv.y);
      col+=mix(vec3(1.,.48,.22),vec3(.3,.75,1.),night)*.05*exp(-abs(r-1.)*3.)*sin(t*.57);
    } else {
      float z=(uv.y-horizon)/(1.-horizon);
      float x=q.x;
      // Long waves viewed at a grazing angle. Distort only the reflection.
      vec2 o=vec2(x/(.14+z)*6.,16.*log(z+.08));
      vec2 a=o*vec2(1.,2.8);
      float u=n(a*.39-vec2(.16,.28)*t);
      float fine=n(a*vec2(4.,9.)+t*.21);
      float v=n(a*vec2(1.7,3.6)+vec2(u*3.2,-t*.7));
      float w=n(a*vec2(.94,1.82)+vec2(-t*.32,t*.55)+v*.74);
      float surface=w*.49+u*.21+fine*.10+v*.20;
      float wake=length((uv-pointer)*vec2(aspect,3.7));
      float ring=length((uv-pulse.xy)*vec2(aspect,3.2)) - pulse.z*.18;
      float ripple=sin(wake*119.-t*2.4)*exp(-wake*6.);
      ripple+=sin(ring*215.)*exp(-abs(ring)*22.)*exp(-pulse.z*1.5);
      surface+=ripple*.116;
      float slope=surface-.5;
      vec2 mirror=vec2(uv.x+(v-.5)*.036*(.27+z),horizon-z*.58-slope*(.17+.94*z));
      vec3 reflection=sampleSky(vec2(mirror.x,clamp(mirror.y,.03,horizon-.002)));
      vec3 water=vec3(.014,.067,.087)+vec3(.041,.091,.108)*(1.-z);
      water*=.36+1.23*smoothstep(.23,.78,surface);
      col=mix(water,reflection, .70*exp(-z*5.)+.17*smoothstep(.48,.71,surface));
      float trace=abs(x+.047*(.18+z)*(w-.5)+.014*(u-.5));
      float scatter=exp(-trace*(8.+9.*(1.-z)));
      float glitter=smoothstep(.56-.17*scatter,.74-.20*scatter,surface);
      float gaps=pow(max(.001,.83+.15*sin(z*116.+3.*v+t)+.32*slope),2.);
      vec3 fire=mix(vec3(.98,.245,.05),vec3(1.,.78,.37),glitter);
      col+=fire*scatter*(.19+glitter*1.64*gaps);
      col+=vec3(1.,.82,.6)*pow(glitter,6.)*exp(-trace*5.)*.83;
      col+=vec3(.28,.39,.45)*smoothstep(.65,.83,surface)*.42;
      col=shift(col,1.1);
      col*=1.-.92*smoothstep(.17,1.06,z);
      col+=(g-.5)*.027;
    }
    float vignette=smoothstep(.42,.73,length(uv-.5));
    col*=1.-vignette*.32;
    col*=1.-smoothstep(.54,1.,scroll)*.68;
    gl_FragColor=vec4(max(vec3(0.),col),1.);
  }
`;
