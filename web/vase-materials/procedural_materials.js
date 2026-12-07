window.M2=(()=>{
const S=1024;
const rng=seed=>{let s=seed;return()=>(s=(s*16807)%2147483647)/2147483647};
const cnv=()=>{const c=document.createElement('canvas');c.width=c.height=S;return c};
function noise(cx,cy,seed){const R=rng(seed),g=new Float32Array(cx*cy);for(let i=0;i<g.length;i++)g[i]=R();
  return (x,y)=>{x=(x/S*cx)%cx;y=(y/S*cy)%cy;if(x<0)x+=cx;if(y<0)y+=cy;const x0=Math.floor(x),y0=Math.floor(y),fx=x-x0,fy=y-y0,x1=(x0+1)%cx,y1=(y0+1)%cy;
  const sx=fx*fx*(3-2*fx),sy=fy*fy*(3-2*fy);const a=g[y0*cx+x0],b=g[y0*cx+x1],c=g[y1*cx+x0],d=g[y1*cx+x1];return a+(b-a)*sx+(c-a)*sy+(a-b-c+d)*sx*sy}}
function fbm(seed,base=4,oct=4,sx=1,sy=1){const ns=[];for(let o=0;o<oct;o++)ns.push(noise(Math.max(1,Math.round(base*sx*2**o)),Math.max(1,Math.round(base*sy*2**o)),seed+o*101));
  return (x,y)=>{let v=0,a=.5,t=0;for(const n of ns){v+=n(x,y)*a;t+=a;a*=.5}return v/t}}
// voronoi edge distance (F2-F1), seamless
function voronoi(cell,seed,warp=0){const n=Math.round(S/cell),R=rng(seed),pts=new Float32Array(n*n*2);
  for(let i=0;i<n*n;i++){pts[i*2]=(i%n+.1+R()*.8)*cell;pts[i*2+1]=(Math.floor(i/n)+.1+R()*.8)*cell}
  const W=warp?fbm(seed+7,3,3):null,out=new Float32Array(S*S);
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){let px=x,py=y;if(W){px+=(W(x,y)-.5)*warp;py+=(W(x+333,y+77)-.5)*warp}
    const gx=Math.floor(px/cell),gy=Math.floor(py/cell);let d1=1e9,d2=1e9;
    for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const cx=((gx+i)%n+n)%n,cy=((gy+j)%n+n)%n;let qx=pts[(cy*n+cx)*2]+(gx+i-cx)*cell,qy=pts[(cy*n+cx)*2+1]+(gy+j-cy)*cell;
      const d=Math.hypot(px-qx,py-qy);if(d<d1){d2=d1;d1=d}else if(d<d2)d2=d}
    out[y*S+x]=d2-d1}
  return out}
const hex=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];
const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
const ss=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
// build maps from per-pixel functions: f(x,y)->{c:[r,g,b],h:0..1,r:0..1,m:0..1}
function build(f,bump=3){const col=cnv(),mr=cnv(),C=col.getContext('2d'),Mx=mr.getContext('2d');const ci=C.createImageData(S,S),mi=Mx.createImageData(S,S),H=new Float32Array(S*S);
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){const o=f(x,y),i=(y*S+x)*4;ci.data[i]=o.c[0];ci.data[i+1]=o.c[1];ci.data[i+2]=o.c[2];ci.data[i+3]=255;
    mi.data[i]=0;mi.data[i+1]=o.r*255;mi.data[i+2]=(o.m||0)*255;mi.data[i+3]=255;H[y*S+x]=o.h??.5}
  C.putImageData(ci,0,0);Mx.putImageData(mi,0,0);
  const nc=cnv(),N=nc.getContext('2d'),nd=N.createImageData(S,S);
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){const l=H[y*S+(x-1+S)%S],r=H[y*S+(x+1)%S],u=H[Math.max(0,y-1)*S+x],d=H[Math.min(S-1,y+1)*S+x];
    let nx=(l-r)*bump,ny=(d-u)*bump,nz=1;const L=Math.hypot(nx,ny,nz),i=(y*S+x)*4;nd.data[i]=(nx/L*.5+.5)*255;nd.data[i+1]=(ny/L*.5+.5)*255;nd.data[i+2]=(nz/L*.5+.5)*255;nd.data[i+3]=255}
  N.putImageData(nd,0,0);return {col,nrm:nc,mr}}
const rings=(y,a)=>Math.sin(y*.09)*.6*a+Math.sin(y*.023+1)*.4*a;
const T={
 crackle(){const big=voronoi(110,3,26),small=voronoi(34,9,10),mot=fbm(5,3,4),fine=fbm(15,64,2);const base=hex('#a8c7b6'),deep=hex('#86ab98'),iron=hex('#3b2a1c'),gold=hex('#b08a4a');
  return build((x,y)=>{const i=y*S+x,m=mot(x,y);let c=mix(base,deep,ss(.35,.75,m));c=mix(c,[236,240,232],.12*fine(x,y));
   const eb=1-ss(.6,2.4,big[i]),es=1-ss(.3,1.3,small[i]);c=mix(c,gold,es*.55);c=mix(c,iron,eb*.85);
   return {c,h:.5-eb*.35-es*.12+rings(y,.003)+fine(x,y)*.03,r:.22+m*.12+eb*.3}},6)},
 ru(){const v=voronoi(70,21,14),mot=fbm(25,3,4),fine=fbm(31,90,2);const a=hex('#bcd0cb'),b=hex('#a3bdb9'),line=hex('#8c7a5c');
  return build((x,y)=>{const i=y*S+x,m=mot(x,y);let c=mix(a,b,ss(.3,.8,m));const e=1-ss(.3,1.1,v[i]);c=mix(c,line,e*.35);
   return {c,h:.5-e*.08+fine(x,y)*.04,r:.42+m*.1}},4)},
 jun(){const flow=fbm(41,3,5,1,.35),spl=fbm(47,2,4,1,.5),fine=fbm(53,40,2);const blue=hex('#5c79b8'),lav=hex('#9aa6d6'),red=hex('#8d2f4f'),deep=hex('#3a1f3a');
  return build((x,y)=>{const f=flow(x,y),s=spl(x,y);const v=y/S;let c=mix(blue,lav,ss(.35,.7,f));c=mix(c,red,ss(.5,.62,s)*(.5+.5*ss(.1,.7,v)));c=mix(c,deep,ss(.85,1,v)*.6);
   const lip=ss(.06,.0,v);c=mix(c,hex('#c9b38a'),lip*.7);return {c,h:.5+f*.05+fine(x,y)*.02,r:.08+fine(x,y)*.06}},3)},
 jian(){const R=rng(61),N=2600,st=new Float32Array(S*S),fine=fbm(67,48,2),mot=fbm(71,3,3);
  for(let k=0;k<N;k++){const x0=R()*S,len=S*(.25+R()*.55),w=.6+R()*1.2,a=.25+R()*.6;for(let y=0;y<len;y++){const x=Math.round(x0+Math.sin(y*.01+k)*3);for(let dx=-1;dx<=1;dx++){const xx=((x+dx)%S+S)%S,i=(Math.round(y+S*.04))*S+xx;if(i<S*S)st[i]=Math.max(st[i],a*Math.max(0,1-Math.abs(dx)/w)*(1-y/len))}}}
  const black=hex('#15100c'),rust=hex('#8a5a2c'),silver=hex('#a99b86');
  return build((x,y)=>{const i=y*S+x,v=y/S,s=st[i];let c=mix(black,rust,s);c=mix(c,silver,ss(.7,1,s)*.4);c=mix(c,hex('#5a3a22'),ss(.05,0,v)*.9);c=mix(c,black,mot(x,y)*.15);
   return {c,h:.5+fine(x,y)*.03+s*.02,r:.07+fine(x,y)*.05}},2)},
 jilan(){const mot=fbm(81,6,5),fine=fbm(83,80,2);const a=hex('#22367a'),b=hex('#121d4a'),gold=hex('#d6ad52');
  const band=v=>[.985,.95,.72,.70,.5,.48,.06,.02].some(z=>Math.abs(v-z)<.006);
  return build((x,y)=>{const v=1-y/S,m=mot(x,y);let c=mix(a,b,ss(.4,.8,m));
   const motif=Math.abs(v-.6)<.06&&(Math.hypot(((x%128)-64),(v-.6)*S)<20)&&(Math.hypot(((x%128)-64),(v-.6)*S)>13);
   const g=band(v)||motif;if(g)c=gold;return {c,h:.5+(g?.06:0)+fine(x,y)*.02+rings(y,.004),r:g?.25:.1+m*.05,m:g?1:0}},3)},
 bronze(){const pat=fbm(91,4,5),fine=fbm(97,60,3),pit=fbm(101,120,2);const br=hex('#7a5530'),dark=hex('#3e2a18'),verd=hex('#5f9c86'),verd2=hex('#9cc7b0');
  return build((x,y)=>{const p=pat(x,y),f=fine(x,y);const vg=ss(.6,.68,p+f*.12);let c=mix(mix(br,dark,f*.6),mix(verd,verd2,pit(x,y)),vg);
   return {c,h:.5+vg*.08+f*.05-pit(x,y)*.03,r:vg?.75:.35+f*.2,m:1-vg}},5)},
};
const NAMES={crackle:['冰裂纹（改进）','两层不规则多边形开片：粗的「铁线」深褐色、细的「金丝」浅金色，裂纹微微弯曲，粉青釉面'],
 ru:['汝窑天青','天青色乳浊釉，半哑光如玉，只有稀疏的细小开片'],
 jun:['钧窑窑变','蓝、月白、紫红在烧制中自然流淌交融，口沿釉薄露出米黄，高光亮'],
 jian:['建盏兔毫','黑釉上一道道从口沿流下的褐色细丝（兔毫），光亮如漆'],
 jilan:['霁蓝描金','深蓝单色釉，浓淡斑驳，金色弦纹和圆形团纹，金是真正的金属反光'],
 bronze:['青铜铜绿','金属青铜胎体，表面一块块绿色铜锈和细小蚀坑，金属部分反光、铜锈部分哑光']};
const PARAM={crackle:{cc:.8,ns:.6},ru:{cc:.25,ns:.35,rough:.6},jun:{cc:1,ns:.25},jian:{cc:1,ns:.2},jilan:{cc:.9,ns:.3},bronze:{cc:0,ns:.8,rough:.6}};
function add(k){const t=T[k]();const TX=c=>{const x=new THREE.CanvasTexture(c);x.anisotropy=8;return x};
  cache[k]={map:TX(t.col),nrm:TX(t.nrm),rgh:TX(t.mr)};cache[k].map.colorSpace=THREE.SRGBColorSpace;cache[k].met=cache[k].rgh;
  STYLES[k]={n:NAMES[k][0],d:NAMES[k][1],rough:PARAM[k].rough??.1,...PARAM[k]};return k}
return {T,add,build,voronoi};
})();
window.show2=(k,close)=>{if(!cache[k])M2.add(k);const c=cache[k];if(c.met){vm.metalnessMap=c.met;vm.metalness=1}else{vm.metalnessMap=null;vm.metalness=0}vm.needsUpdate=true;const r=view(k,close);fit(100);return r};
'ok'
// ---- final overrides chosen 2026-12-05 (crackle v3, ru, jun, jian) ----
M2.vor2=(cell,seed,warp)=>{const S=1024,n=Math.round(S/cell);let s=seed;const R=()=>(s=(s*16807)%2147483647)/2147483647;const pts=new Float32Array(n*n*2);
 for(let i=0;i<n*n;i++){pts[i*2]=(i%n+.05+R()*.9)*cell;pts[i*2+1]=(Math.floor(i/n)+.05+R()*.9)*cell}
 const d=new Float32Array(S*S),k=new Float32Array(S*S);const TAU=Math.PI*2;
 for(let y=0;y<S;y++)for(let x=0;x<S;x++){const u=x/S*TAU,v=y/S*TAU;const px=x+warp*(Math.sin(v*3+u*2)*.6+Math.sin(u*7+v*5)*.4),py=y+warp*(Math.sin(u*3+v)*.6+Math.sin(v*6+u*4)*.4);
  const gx=Math.floor(px/cell),gy=Math.floor(py/cell);let d1=1e9,d2=1e9,i1=0,i2=0;
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){const cx=((gx+i)%n+n)%n,cy=((gy+j)%n+n)%n,id=cy*n+cx;const qx=pts[id*2]+(gx+i-cx)*cell,qy=pts[id*2+1]+(gy+j-cy)*cell;const dd=Math.hypot(px-qx,py-qy);
   if(dd<d1){d2=d1;i2=i1;d1=dd;i1=id}else if(dd<d2){d2=dd;i2=id}}
  const a=Math.min(i1,i2),b=Math.max(i1,i2);const h=Math.sin(a*12.9898+b*78.233)*43758.5453;d[y*S+x]=d2-d1;k[y*S+x]=h-Math.floor(h)}
 return {d,k}};
M2.T.crackle=()=>{const S=1024;const ss=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
 const A=M2.vor2(120,3,16),B=M2.vor2(42,9,8),C=M2.vor2(17,13,3);
 const base=[156,190,170],deep=[128,164,146],ice=[218,230,214],iron=[44,32,22],gold=[160,122,66];const TAU=Math.PI*2;
 return M2.build((x,y)=>{const i=y*S+x,u=x/S*TAU,v=y/S;
  const m=.5+.3*Math.sin(u*2+Math.sin(v*6)*1.5)+.2*Math.sin(v*11+u*3);let c=mix(base,deep,ss(.2,.9,m));
  const ia=.55+.45*A.k[i], ea=(1-ss(.0,1.8,A.d[i]))*ia, ha=(1-ss(1.5,8,A.d[i]))*ia;
  const ib=B.k[i]<.25?0:(.45+.55*B.k[i]), eb=(1-ss(0,1.2,B.d[i]))*ib, hb=(1-ss(1,5,B.d[i]))*ib;
  const ic=C.k[i]<.5?0:.7*C.k[i], ec=(1-ss(0,.8,C.d[i]))*ic;
  c=mix(c,ice,Math.max(ha*.4,hb*.3));
  c=mix(c,gold,Math.max(eb*.85,ec*.6));c=mix(c,iron,ea*.92);
  return {c,h:.5+.01*Math.sin(y*.09),r:.1}},1.5)};
M2.T.ru=()=>{const S=1024,v=M2.voronoi(70,21,14);const ss=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
const a=[150,186,196],b=[124,165,178],line=[120,100,70];
return M2.build((x,y)=>{const i=y*S+x,m=.5+.25*Math.sin(x*.012+Math.sin(y*.008)*2)+.25*Math.sin(y*.015+x*.004);let c=mix(a,b,ss(.3,.8,m));const e=1-ss(.3,1.1,v[i]);c=mix(c,line,e*.4);return {c,h:.5-e*.08,r:.4+m*.1}},4)};
M2.T.jun=()=>{const S=1024;const ss=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
const blue=[86,110,172],lav=[150,162,206],red=[150,62,96],plum=[104,58,110],cream=[205,185,140];const TAU=Math.PI*2;let s=7;const R=()=>(s=(s*16807)%2147483647)/2147483647;const jit=new Float32Array(S);for(let i=0;i<S;i++)jit[i]=R();
return M2.build((x,y)=>{const u=x/S*TAU,v=y/S;
 const w=Math.sin(u*7+Math.sin(v*9+u*2)*1.4)*.45+Math.sin(u*17+v*6+Math.sin(u*3)*2)*.3+Math.sin(u*41+v*2+jit[x]*.6)*.15+Math.sin(u*73+v*11)*.1;
 const fl=.5+.5*w;let c=mix(blue,lav,ss(.4,1,fl)*.75);
 const blob=Math.sin(u*2+1.3+Math.sin(v*5+u)*.9)*Math.sin(v*3.5+u*1.5+.5)+Math.sin(u*5+v*7)*.3+w*.25;
 c=mix(c,plum,ss(.2,.7,blob)*.55);c=mix(c,red,ss(.5,.95,blob)*.55);
 c=mix(c,cream,ss(.07,.0,v)*.75);c=mix(c,[46,36,70],ss(.82,1,v)*.45);
 return {c,h:.5+w*.025,r:.09}},3)};
M2.T.jian=()=>{const S=1024;let s=61;const R=()=>(s=(s*16807)%2147483647)/2147483647;const st=new Float32Array(S*S);const ss=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
for(let k=0;k<1100;k++){const x0=R()*S,len=S*(.15+R()*.5),a=.2+R()*.6,ph=R()*6;for(let y=0;y<len;y++){const x=((Math.round(x0+Math.sin(y*.012+ph)*2.5))%S+S)%S,yy=Math.round(y+S*.05);if(yy<S){const i=yy*S+x;st[i]=Math.max(st[i],a*(1-y/len)**.7)}}}
const black=[12,9,7],rust=[122,76,36],silver=[170,150,120];
return M2.build((x,y)=>{const i=y*S+x,v=y/S,t=st[i];let c=mix(black,rust,t*.9);c=mix(c,silver,ss(.6,1,t)*.35);c=mix(c,[92,58,30],ss(.055,0,v)*.95);
 return {c,h:.5+t*.015,r:.06}},2)};
// highlight softening used in the approved renders:
//  - vase envMap = soft equirect canvas (one big warm softbox at top, dark elsewhere), no RoomEnvironment rectangles
//  - clearcoatRoughness >= 0.16, roughness factor x1.3
// material list approved: ming (Ming blue-and-white, from rb2/tex.js STYLES.ming), crackle, ru, jun, jian, jilan, bronze
