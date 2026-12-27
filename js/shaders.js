// The painted look: light in hard steps, broken up by brush hatching, violet moon against orange fire.
export const FIRES = 8

export const common = /* glsl */`
precision highp float;
uniform float uTime; uniform vec4 uFires[${FIRES}]; uniform vec3 uFireCol, uMoonDir, uMoonCol, uAmb, uFog; uniform float uFogD;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 h22(vec2 p){float n=h21(p);return vec2(n,h21(p+n+7.1));}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return vn(p)*.55+vn(p*2.1+3.)*.3+vn(p*4.3+9.)*.15;}
// The hill at the end of the walk, the same sum as hill() in world.js.
float hill(vec2 p){vec2 d=(p-vec2(136.,0.))/vec2(9.,8.);return 3.4*exp(-dot(d,d));}
`

export const lighting = /* glsl */`
float hatch(vec3 wp){
  vec2 q=vec2(dot(wp,vec3(.9,.55,.2)),dot(wp,vec3(-.35,.8,.6)));
  return (vn(q*vec2(3.,26.))-.5)*.6+(vn(q*vec2(7.,7.))-.5)*.4;
}
vec3 light(vec3 base,vec3 N,vec3 wp,float soft){
  float h=hatch(wp)*.75;
  vec3 V=normalize(cameraPosition-wp);
  float m=dot(N,uMoonDir)+h*.3;
  float e=.035;
  vec3 c=base*uAmb*(.85+.3*smoothstep(-.6,.8,N.y));
  c+=base*uMoonCol*(smoothstep(.12-e,.12+e,m)*.5+smoothstep(.55-e,.55+e,m)*.5)*(1.-soft*.55);
  for(int i=0;i<${FIRES};i++){
    vec4 f=uFires[i]; if(f.w<=.01) continue;
    vec3 L=f.xyz-wp; float d=length(L); float a=clamp(1.-d/f.w,0.,1.); a*=a;
    float a2=a+h*.10*a; float k=dot(N,L/d)+h*.34;
    float s=mix(smoothstep(.02-e,.02+e,k)*.45+smoothstep(.42-e,.42+e,k)*.55,1.,soft);
    c+=base*uFireCol*s*a2;
  }
  float r=1.-max(dot(N,V),0.);
  c+=uMoonCol*.55*smoothstep(.6,.68,r+h*.12)*smoothstep(.0,.3,dot(N,uMoonDir)+.25)*(1.-soft);
  return c;
}
vec3 fog(vec3 c,vec3 wp){
  float d=distance(cameraPosition,wp);
  float f=1.-exp(-pow(d*uFogD,2.));
  return mix(c,uFog,clamp(f,0.,1.));
}
`

// ---------- the sheep ----------
const sheepDeform = /* glsl */`
attribute float aPart,aMat; attribute vec4 iA,iB;
vec2 rot(vec2 p,float a){float c=cos(a),s=sin(a);return vec2(p.x*c-p.y*s,p.x*s+p.y*c);}
// iA: x, z, heading, scale. iB: stride phase, how much he is walking, lit, seed (head down in its sign's stead)
void deform(inout vec3 p,inout vec3 n){
  float ph=iB.x,w=iB.y,sd=iB.w;
  if(aPart>.5&&aPart<4.5){
    float o=(aPart<1.5||aPart>3.5)?0.:3.14159; float a=sin(ph+o)*.55*w;
    vec2 pv=vec2(aPart<2.5?.42:-.42,.62);
    p.xy=rot(p.xy-pv,a)+pv; n.xy=rot(n.xy,a); p.y+=max(0.,cos(ph+o))*.1*w;
  }else{
    p.y+=abs(sin(ph))*.05*w+sin(uTime*1.7+sd*40.)*.012;
    if(aPart>4.5&&aPart<5.5){
      float a=sin(ph*1.+.8)*.06*w+sin(uTime*.6+sd*60.)*.07; vec2 pv=vec2(.55,1.1);
      p.xy=rot(p.xy-pv,a)+pv; n.xy=rot(n.xy,a);
      float t=sin(uTime*.37+sd*90.)*.18*(1.-w); p.xz=rot(p.xz-vec2(.55,0.),t)+vec2(.55,0.); n.xz=rot(n.xz,t);
    }
  }
  p*=iA.w; p.xz=rot(p.xz,iA.z); n.xz=rot(n.xz,iA.z);
  p+=vec3(iA.x,hill(iA.xy),iA.y);
}
`
export const sheepVert = common + sheepDeform + /* glsl */`
varying vec3 vN,vW; varying float vM; varying vec4 vI;
void main(){ vec3 p=position,n=normal; deform(p,n); p.y+=abs(sin(clamp(iB.z,0.,1.)*3.14159))*.5*step(iB.z,.999);
  vN=n; vW=p; vM=aMat; vI=iB; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`

export const sheepFrag = common + lighting + /* glsl */`
uniform vec3 uWool,uSkin,uWoolLit,uSkinLit; uniform float uEyes;
varying vec3 vN,vW; varying float vM; varying vec4 vI;
void main(){
  float lit=smoothstep(.35,.65,vI.z); vec3 N=normalize(vN);
  vec3 wool=mix(uWool*(.8+.45*fract(vI.w*17.)),uWoolLit,lit), skin=mix(uSkin,uSkinLit,lit);
  vec3 b=vM<.5?wool:vM<1.5?skin:vM<2.5?vec3(.02,.012,.03):vM<3.5?skin*.32:vM<4.5?vec3(.60,.27,.05):vM<5.5?vec3(.16,.085,.06):vec3(.95,.86,.72);
  vec3 c=light(b,N,vW,0.);
  if(lit>.5) c+=b*vec3(.55,.26,.09)*smoothstep(.0,.05,N.y+.15+hatch(vW)*.3)*.8;
  if(vM>5.5) c=max(c,vec3(.55,.47,.40));
  if(vM>1.5&&vM<2.5){
    float blink=step(.03,fract(uTime*.13+vI.w*31.));
    c=mix(c,vec3(3.4,2.1,.62)*blink,uEyes*(1.-lit));
    if(uEyes<.5||lit>.5) c+=vec3(1.4)*step(.86,dot(N,normalize(cameraPosition-vW+vec3(-1.5,3.,0.))));
  }
  gl_FragColor=vec4(fog(c,vW),1.);
}`

// Shadows are the thing itself, flattened on the ground away from the torch or the moon.
const flatten = /* glsl */`
uniform vec4 uTorch; varying float vS;
vec3 flat_(vec3 p,vec2 at){
  float g=hill(at); float d=distance(at,uTorch.xz); vec3 q;
  float near=1.-step(uTorch.w,d);
  if(near>.5&&d>.9){ float ly=uTorch.y-g; float y=min(p.y-g,ly*.72); vec2 v=p.xz-uTorch.xz; q=vec3(uTorch.x+v.x*ly/(ly-y),0.,uTorch.z+v.y*ly/(ly-y)); vS=.62*smoothstep(uTorch.w,uTorch.w*.45,d); }
  else { vec3 l=normalize(uMoonDir); q=vec3(p.x-l.x*(p.y-g)/l.y*.9,0.,p.z-l.z*(p.y-g)/l.y*.9); vS=d>.9?.5*smoothstep(uTorch.w,uTorch.w*1.25,d):.6; }
  q.y=hill(q.xz)+.025; return q;
}`
export const shadowFrag = common + /* glsl */`varying float vS; void main(){ gl_FragColor=vec4(.028,.012,.06,vS); }`
export const sheepShadowVert = common + sheepDeform + flatten + /* glsl */`
void main(){ vec3 p=position,n=normal; deform(p,n); gl_Position=projectionMatrix*viewMatrix*vec4(flat_(p,iA.xy),1.); }`

// ---------- stone, bark, iron ----------
export const propVert = common + /* glsl */`
varying vec3 vN,vW,vC; varying float vR;
#ifdef USE_INSTANCING
#define IM instanceMatrix
#else
#define IM mat4(1.)
#endif
attribute vec3 color;
void main(){ mat4 m=modelMatrix*IM; vec4 w=m*vec4(position,1.); vN=normalize(mat3(m)*normal); vW=w.xyz; vC=color; vR=h21(m[3].xz); gl_Position=projectionMatrix*viewMatrix*w; }`
export const propFrag = common + lighting + /* glsl */`
varying vec3 vN,vW,vC; varying float vR;
void main(){ vec3 N=normalize(vN);
  float n=fbm(vW.xy*1.7+vW.z*1.3+vR*9.);
  vec3 b=vC*(.72+.5*n)*(.85+.3*vR); b=mix(b,b*vec3(.75,1.05,.6),smoothstep(.55,.7,fbm(vW.xz*.9+vW.y*.8+4.))*step(.12,vC.b));
  gl_FragColor=vec4(fog(light(b,N,vW,0.),vW),1.); }`
export const propShadowVert = common + flatten + /* glsl */`
void main(){ mat4 m=modelMatrix*instanceMatrix; gl_Position=projectionMatrix*viewMatrix*vec4(flat_((m*vec4(position,1.)).xyz,m[3].xz),1.); }`

// ---------- the ground ----------
export const groundVert = common + /* glsl */`
varying vec3 vW; void main(){ vec3 p=position; p.y=hill(p.xz); vW=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`
export const groundFrag = common + lighting + /* glsl */`
varying vec3 vW; uniform vec4 uRing;
void main(){
  vec2 p=vW.xz; float n=fbm(p*.35),f=fbm(p*vec2(2.2,3.1));
  vec3 g=mix(vec3(.085,.115,.05),vec3(.19,.205,.07),smoothstep(.3,.7,n+f*.3-.1));
  g=mix(g,vec3(.10,.07,.095),smoothstep(.55,.72,fbm(p*.22+20.)));
  g*=.91+.18*step(.5,vn(p*vec2(5.,17.)+n*6.));
  float r=length(p-uRing.xy);
  float line=abs(p.y-(vn(vec2(p.x*.16,2.))-.5)*1.6*smoothstep(8.,14.,r));
  float path=min(r<uRing.z?9.:line,abs(r-uRing.z));
  path+= (vn(p*1.6)-.5)*.9; float on=smoothstep(1.35,1.1,path);
  vec2 q=p*vec2(1.05,1.35),i=floor(q),fr=fract(q); float d1=9.,d2=9.; vec2 id;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=vec2(x,y),c=o+.15+.7*h22(i+o)-fr;float d=dot(c,c);if(d<d1){d2=d1;d1=d;id=i+o;}else if(d<d2)d2=d;}
  float edge=sqrt(d2)-sqrt(d1); float hs=h21(id);
  float slab=smoothstep(.07,.11,edge+(vn(p*9.)-.5)*.05)*on*step(.2,hs);
  vec3 st=mix(vec3(.17,.155,.20),vec3(.27,.225,.23),hs)*(.85+.3*f);
  g=mix(g,vec3(.095,.068,.075),on*.75); g=mix(g,st,slab);
  float e=.35; vec3 N=normalize(vec3(hill(p-vec2(e,0.))-hill(p+vec2(e,0.)),2.*e,hill(p-vec2(0.,e))-hill(p+vec2(0.,e)))+vec3((f-.5)*.3,0.,(n-.5)*.3));
  vec3 c=light(g,N,vW,.72); gl_FragColor=vec4(fog(c,vW),1.); }`

export const grassVert = common + /* glsl */`
attribute vec4 iG; attribute float iS; varying vec3 vW; varying float vH,vK;
void main(){ vec3 p=position; vH=p.y; vK=iS; float a=iG.w; float c=cos(a),s=sin(a); p*=iG.z; p.xz=vec2(p.x*c-p.z*s,p.x*s+p.z*c);
  p.x+=sin(uTime*1.1+iG.x*.7+iG.y)*.07*vH*iG.z+vH*vH*.12; p+=vec3(iG.x,hill(iG.xy),iG.y); vW=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`
export const grassFrag = common + lighting + /* glsl */`
varying vec3 vW; varying float vH,vK;
void main(){ vec3 b=mix(vec3(.07,.075,.05),mix(vec3(.17,.18,.07),vec3(.30,.12,.07),step(.8,vK)),vH); gl_FragColor=vec4(fog(light(b,vec3(0.,1.,0.),vW,.8),vW),1.); }`

// ---------- fire ----------
export const flameVert = common + /* glsl */`
attribute vec4 iF; attribute float iS; varying vec2 vU; varying float vS; varying vec3 vW;
void main(){ vU=position.xy; vS=iS; vec3 R=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]); vec3 U=normalize(mix(vec3(0.,1.,0.),vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]),.35));
  vec3 p=iF.xyz+R*position.x*iF.w*.62+U*(position.y+.0)*iF.w*1.25; p+=normalize(cameraPosition-p)*.12; vW=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`
export const flameFrag = common + /* glsl */`
varying vec2 vU; varying float vS; varying vec3 vW;
float tongue(vec2 u,float t,float w){ float y=u.y; u.x+=(vn(vec2(y*2.6-t*2.3,vS*30.))-.5)*.85*y*y+(vn(vec2(y*6.-t*4.,vS*9.))-.5)*.28*y; float r=w*pow(max(y,0.)*3.2,.55)*pow(max(1.-y,0.),.85)*1.35; return r-abs(u.x); }
void main(){ float t=floor((uTime+vS*7.)*11.)/11.; vec2 u=vU;
  float a=tongue(u,t,.62); if(a<0.) discard;
  float b=tongue(vec2(u.x,u.y*1.22+.0),t+.2,.45), c=tongue(vec2(u.x*1.1,u.y*1.75),t+.4,.36);
  vec3 col=vec3(1.5,.28,.05); if(b>0.) col=vec3(2.3,.92,.13); if(c>0.) col=vec3(2.9,2.1,.8);
  gl_FragColor=vec4(col,1.); }`
export const glowVert = common + /* glsl */`
attribute vec4 iF; attribute float iS; varying vec2 vU; varying float vS;
void main(){ vU=position.xy*2.; vS=iS; vec3 p=vec3(iF.x+vU.x*iS,0.,iF.z+vU.y*iS); p.y=hill(p.xz)+.03; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`
export const glowFrag = common + /* glsl */`
varying vec2 vU; varying float vS; void main(){ float r=length(vU)+(vn(vU*5.+vS*3.)-.5)*.16; float a=smoothstep(1.,.92,r)*.22+smoothstep(.68,.6,r)*.3+smoothstep(.38,.3,r)*.35; gl_FragColor=vec4(vec3(.46,.20,.06)*a,1.); }`
export const emberVert = common + /* glsl */`
attribute vec4 iF; uniform float uPx; varying float vA; void main(){ float sp=.22+.25*fract(iF.w*7.); float l=fract(uTime*sp+iF.w*13.); vec3 p=iF.xyz; float a=iF.w*50.+l*5.; p+=vec3(cos(a)*.35*l+l*.5,l*(1.6+iF.w*1.6),sin(a)*.35*l);
  vA=(1.-l)*step(.05,iF.w); vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; gl_PointSize=uPx*(.035+.03*fract(iF.w*3.))*(1.-l*.6)/-v.z; }`
export const emberFrag = `precision highp float; varying float vA; void main(){ if(length(gl_PointCoord-.5)>.5||vA<.02) discard; gl_FragColor=vec4(vec3(2.6,.95,.2)*vA,1.); }`

export const leafVert = common + /* glsl */`
attribute vec4 iF; uniform vec3 uAt; varying vec3 vN,vW; varying float vK;
void main(){ float t=uTime*(.28+.2*iF.w); vec3 o=vec3(iF.x-uTime*(.5+iF.w*.4),iF.y-t*1.3,iF.z); vec3 box=vec3(26.,8.,18.);
  o=mod(o-uAt+box*.5,box)-box*.5+uAt; o.y=mod(iF.y-t,7.); o.x+=sin(t*3.+iF.w*20.)*.5; float a=t*4.+iF.w*30.,b=t*3.;
  vec3 p=position*.15*smoothstep(4.5,8.,distance(cameraPosition,o)); p.xy=mat2(cos(a),sin(a),-sin(a),cos(a))*p.xy; p.yz=mat2(cos(b),sin(b),-sin(b),cos(b))*p.yz; vN=vec3(0.,cos(b),sin(b)); p+=o; p.y+=hill(o.xz); vW=p; vK=iF.w; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`
export const leafFrag = common + lighting + /* glsl */`varying vec3 vN,vW; varying float vK; void main(){ vec3 b=mix(vec3(.62,.10,.07),vec3(.7,.27,.08),vK); gl_FragColor=vec4(fog(min(light(b,normalize(vN),vW,.6),b*1.5),vW),1.); }`

// ---------- the night behind it all ----------
export const skyVert = `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`
export const skyFrag = common + /* glsl */`
varying vec3 vD; uniform vec3 uMoonAt; uniform float uMoonR,uRidge;
void main(){ vec3 d=normalize(vD); float y=d.y; float az=atan(d.x,-d.z);
  vec3 c=mix(uFog*1.25,vec3(.030,.018,.085),smoothstep(-.02,.42,y+(fbm(vec2(az*3.,y*9.))-.5)*.1));
  vec2 s=vec2(az*34.,y*42.); vec2 i=floor(s); vec2 o=h22(i); float st=step(.9,h21(i+3.))*smoothstep(.09,.03,length(fract(s)-.2-.6*o)); c+=vec3(.75,.68,1.)*st*(.5+.5*sin(uTime*1.5+o.x*40.))*smoothstep(.05,.2,y);
  float m=acos(clamp(dot(d,uMoonAt),-1.,1.))/uMoonR;
  c+=vec3(.30,.22,.55)*(smoothstep(2.6,1.,m)*.28+step(m,1.45)*.12);
  if(m<1.){ vec2 q=vec2(az,y)/uMoonR; float k=smoothstep(.52,.56,fbm(q*2.1+5.)); c=mix(vec3(1.02,.92,.86),vec3(.80,.68,.80),k*.75); c*=1.-.22*smoothstep(.2,1.,m-dot(q-vec2(uMoonAt.x,uMoonAt.y)/uMoonR,vec2(-.5,.5))*.5); }
  for(int k=0;k<3;k++){ float fk=float(k); float hh=.085-fk*.035+(fbm(vec2(az*(5.+fk*4.)+fk*11.,1.))-.5)*(.11-fk*.02)+.012*vn(vec2(az*90.,fk)); hh*=uRidge; c=mix(c,mix(uFog*1.05,uFog*.62,fk/2.),step(y,hh)); }
  c=mix(c,uFog,smoothstep(.075,-.01,y+(vn(vec2(az*14.,uTime*.05))-.5)*.05));
  gl_FragColor=vec4(c,1.); }`

// ---------- the frame after the scene ----------
export const quadVert = `varying vec2 vU; void main(){ vU=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`
export const blurFrag = /* glsl */`precision highp float; varying vec2 vU; uniform sampler2D tA; uniform vec2 uStep; uniform float uCut;
vec3 g(vec2 o){ vec3 c=min(texture2D(tA,vU+o).rgb,vec3(4.)); return uCut>0.?c*smoothstep(uCut,uCut*1.6,max(c.r,max(c.g,c.b))):c; }
void main(){ vec3 c=g(vec2(0.))*.196; c+=(g(uStep*1.41)+g(-uStep*1.41))*.297; c+=(g(uStep*3.29)+g(-uStep*3.29))*.0945; c+=(g(uStep*5.2)+g(-uStep*5.2))*.0105; gl_FragColor=vec4(c,1.); }`
export const finalFrag = common + /* glsl */`
varying vec2 vU; uniform sampler2D tS,tB1,tB2,tG,tD; uniform vec2 uRes; uniform float uNear,uFar,uFocus,uDof,uTilt,uFade,uPaint;
float vz(float d){ float z=d*2.-1.; return 2.*uNear*uFar/(uFar+uNear-z*(uFar-uNear)); }
vec3 tap(vec2 u){ return min(texture2D(tS,u).rgb,vec3(5.)); }
// A small Kuwahara: each pixel takes the calmest corner around it, which reads as a brush's dab.
vec3 paint(vec2 u,vec2 px){ vec3 best=vec3(0.); float bv=1e9;
  for(int q=0;q<4;q++){ vec2 s=vec2(q==0||q==3?1.:-1.,q<2?1.:-1.); vec3 m=vec3(0.),v=vec3(0.);
    for(int y=0;y<3;y++)for(int x=0;x<3;x++){ vec3 c=tap(u+vec2(x,y)*s*px); m+=c; v+=c*c; }
    m/=9.; v=abs(v/9.-m*m); float k=v.r+v.g+v.b; if(k<bv){bv=k;best=m;} } return best; }
void main(){ vec2 u=vU; vec2 px=1.15/uRes;
  float z=vz(texture2D(tD,u).r);
  float coc=clamp(abs(1./z-1./uFocus)*uFocus*uDof-.10,0.,1.); for(int i=0;i<6;i++){ float a=float(i)*1.047; float q=vz(texture2D(tD,u+vec2(cos(a),sin(a))*11./uRes).r); if(q<uFocus) coc=max(coc,clamp((1./q-1./uFocus)*uFocus*uDof-.10,0.,1.)*.9); }
  coc=max(coc,smoothstep(.30,.62,abs(u.y-.47))*uTilt);
  vec3 c=uPaint>.5?paint(u,px):tap(u);
  c=mix(c,texture2D(tB1,u).rgb,smoothstep(0.,.45,coc)); c=mix(c,texture2D(tB2,u).rgb,smoothstep(.4,1.,coc));
  c+=texture2D(tG,u).rgb*.62;
  vec2 v=(u-.5)*vec2(1.,.9); c*=1.-smoothstep(.3,.85,length(v))*.62;
  c=mix(c,vec3(dot(c,vec3(.3,.55,.15))),-.12);
  c=1.-exp(-c*1.75); c=pow(max(c,0.),vec3(1./2.2));
  float g=h21(gl_FragCoord.xy+floor(uTime*10.)*3.1)-.5; float pp=vn(gl_FragCoord.xy*vec2(.55,.5))-.5; c+=g*.035+pp*.03*(.3+c);
  c=mix(c,vec3(.035,.02,.06),uFade);
  gl_FragColor=vec4(c,1.); }`
