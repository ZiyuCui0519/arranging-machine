// Procedural glazes for vases built in the Vase Lab (shared by vases.html and the Arrange stage).
// Generated from approved look-dev: Ming blue-and-white, crackle, Ru, Jun, Jian, cobalt-and-gold, bronze.
function drawPattern(ctx,W,Hh,pat,base,bd,COBALT='#1f3d8f'){
  ctx.fillStyle=base;ctx.fillRect(0,0,W,Hh);
  const Y=z=>(1-z)*Hh;
  const ring=(z,w=3)=>{ctx.fillRect(0,Y(z)-w/2,W,w)};
  if(pat==='none')return;
  if(pat==='crackle'){ctx.strokeStyle='rgba(40,40,35,.45)';ctx.lineWidth=1.4;let s=7;const R=()=>(s=(s*16807)%2147483647)/2147483647;
    for(let i=0;i<260;i++){let x=R()*W,y=R()*Hh;ctx.beginPath();ctx.moveTo(x,y);for(let j=0;j<4;j++){x+=(R()-.5)*90;y+=(R()-.5)*90;ctx.lineTo(x,y)}ctx.stroke()}
    for(const dx of[-W,W]){ctx.save();ctx.translate(dx,0);ctx.restore()}return}
  if(pat==='gilt'){ctx.fillStyle='#c9a24f';const top=1;ring(top-.008,10);ring(top-.03,3);
    if(bd.shoulder){ring(bd.shoulder[0],4);ring(bd.shoulder[0]-.012,2)}if(bd.neck)ring(bd.neck[0],4);ring(.012,10);ring(.04,3);return}
  ctx.fillStyle=COBALT;ctx.strokeStyle=COBALT;
  // boundary rings
  const zs=Object.values(bd).map(b=>b[0]).filter(z=>z>.02);
  zs.forEach(z=>{ring(z+.006,3);ring(z-.006,3)});ring(.985,4);ring(.015,4);
  if(pat==='rings'){const b=bd.belly||[.1,.5];const zm=(b[0]+b[1])/2;ring(zm+.03,6);ring(zm-.03,6);ring(zm,2);return}
  // key fret band near lip
  const fret=(z0,z1,n)=>{const y0=Y(z1),h=Y(z0)-y0,w=W/n;ctx.lineWidth=Math.max(2,h*.12);ctx.lineCap='square';
    for(let i=0;i<n;i++){const x=i*w;ctx.beginPath();ctx.moveTo(x+w*.1,y0+h*.9);ctx.lineTo(x+w*.1,y0+h*.1);ctx.lineTo(x+w*.85,y0+h*.1);ctx.lineTo(x+w*.85,y0+h*.75);ctx.lineTo(x+w*.35,y0+h*.75);ctx.lineTo(x+w*.35,y0+h*.35);ctx.lineTo(x+w*.6,y0+h*.35);ctx.stroke()}};
  const top=bd.lip?bd.lip:[.92,1];fret(top[0]+.012,Math.min(1,top[0]+.012+Math.min(.05,(top[1]-top[0])*.6)),24);
  // banana leaves on neck
  const nk=bd.neck||(bd.shoulder?[bd.shoulder[1]-.08,bd.shoulder[1]]:null);
  if(nk&&nk[1]-nk[0]>.03){const n=12,w=W/n,y1=Y(nk[0]+.01),y0=Y(nk[1]-.005);
    for(let i=0;i<n;i++){const x=i*w;ctx.beginPath();ctx.moveTo(x+w*.08,y1);ctx.quadraticCurveTo(x+w*.15,y0+(y1-y0)*.3,x+w*.5,y0);ctx.quadraticCurveTo(x+w*.85,y0+(y1-y0)*.3,x+w*.92,y1);ctx.closePath();
      ctx.globalAlpha=.85;ctx.fill();ctx.globalAlpha=1;ctx.strokeStyle=base;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x+w*.5,y1);ctx.lineTo(x+w*.5,y0+6);ctx.stroke();ctx.strokeStyle=COBALT}}
  if(pat==='fret')return;
  // ruyi collar on shoulder
  if(bd.shoulder){const[s0,s1]=bd.shoulder,n=8,w=W/n,yt=Y(s1-.01),yb=Y(s0+(s1-s0)*.25);
    for(let i=0;i<n;i++){const x=i*w;ctx.beginPath();ctx.moveTo(x,yt);ctx.lineTo(x+w,yt);ctx.lineTo(x+w,yt+4);ctx.bezierCurveTo(x+w*.8,yt+4,x+w*.75,yb,x+w*.5,yb);ctx.bezierCurveTo(x+w*.25,yb,x+w*.2,yt+4,x,yt+4);ctx.closePath();ctx.fill();
      ctx.fillStyle=base;ctx.beginPath();ctx.arc(x+w*.5,(yt+yb)/2+4,Math.min(w,yb-yt)*.16,0,7);ctx.fill();ctx.fillStyle=COBALT}}
  // scrolling lotus on belly
  const be=bd.belly||[.05,.5];const zb0=be[0]+(be[1]-be[0])*.22,zb1=be[1]-.015,yc=(Y(zb0)+Y(zb1))/2,amp=(Y(zb0)-Y(zb1))*.28,n=5,w=W/n;
  ctx.lineWidth=5;ctx.beginPath();for(let x=0;x<=W;x+=4)ctx.lineTo(x,yc+Math.sin(x/w*2*Math.PI)*amp);ctx.stroke();
  for(let i=0;i<n;i++){for(const half of[0,.5]){const x=(i+half+.25)*w,y=yc+Math.sin((half+.25)*2*Math.PI)*amp,sg=half?1:-1;
    // lotus flower
    const R=Math.min(w*.16,amp*.75);ctx.save();ctx.translate(x,y);
    for(let p=0;p<7;p++){ctx.save();ctx.rotate((p-3)*.42);ctx.beginPath();ctx.ellipse(0,-R*.6,R*.28,R*.62,0,0,7);ctx.fill();ctx.restore()}
    ctx.fillStyle=base;ctx.beginPath();ctx.arc(0,-R*.2,R*.18,0,7);ctx.fill();ctx.fillStyle=COBALT;ctx.restore();
    // leaves
    for(const d of[-1,1]){ctx.save();ctx.translate(x+d*w*.2,yc+Math.sin((half+.25+d*.2)*2*Math.PI)*amp);ctx.rotate(d*.7+sg*.3);ctx.beginPath();ctx.ellipse(0,0,R*.55,R*.2,0,0,7);ctx.fill();ctx.restore()}
    // tendril
    ctx.lineWidth=2.5;ctx.beginPath();const tx=x+w*.12,ty=y-sg*amp*.15;for(let t=0;t<9;t+=.2)ctx.lineTo(tx+Math.cos(t)*t*2.2,ty+Math.sin(t)*t*2.2*sg);ctx.stroke();ctx.lineWidth=5}}
  // lotus panels at foot
  const zf1=Math.min(be[0]+(be[1]-be[0])*.2,.22),n2=14,w2=W/n2,yb=Y(.02),yt2=Y(zf1);
  ctx.lineWidth=3;for(let i=0;i<n2;i++){const x=i*w2;ctx.beginPath();ctx.moveTo(x+w2*.08,yb);ctx.lineTo(x+w2*.08,yt2+(yb-yt2)*.35);ctx.quadraticCurveTo(x+w2*.5,yt2-(yb-yt2)*.1,x+w2*.92,yt2+(yb-yt2)*.35);ctx.lineTo(x+w2*.92,yb);ctx.stroke();
    ctx.beginPath();ctx.arc(x+w2*.5,yt2+(yb-yt2)*.55,w2*.12,0,7);ctx.fill()}
}

function noiseLayer(ctx,W,H,cells,alpha,seed,colA='#000',colB='#fff'){
  let s=seed;const R=()=>(s=(s*16807)%2147483647)/2147483647;
  const n=document.createElement('canvas');n.width=cells;n.height=cells;const x=n.getContext('2d');
  const id=x.createImageData(cells,cells);for(let i=0;i<cells*cells;i++){const v=R()*255;id.data[i*4]=id.data[i*4+1]=id.data[i*4+2]=v;id.data[i*4+3]=255}x.putImageData(id,0,0);
  ctx.save();ctx.globalAlpha=alpha;ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(n,0,0,W,H);ctx.restore();
}
function cracks(ctx,W,H,n,col,lw,seed,len=40){let s=seed;const R=()=>(s=(s*16807)%2147483647)/2147483647;
  ctx.save();ctx.strokeStyle=col;ctx.lineWidth=lw;ctx.lineJoin='round';
  for(let i=0;i<n;i++){let x=R()*W,y=R()*H,a=R()*6.28;ctx.beginPath();ctx.moveTo(x,y);const k=3+R()*5|0;for(let j=0;j<k;j++){a+=(R()-.5)*.6;const L=len*(.4+R());x+=Math.cos(a)*L;y+=Math.sin(a)*L;ctx.lineTo(x,y)}ctx.stroke()}ctx.restore()}
// build colour / height / rough canvases for a style
function makeTextures(st,bd,S=1024){
  const mk=()=>{const c=document.createElement('canvas');c.width=c.height=S;return c};
  const col=mk(),hgt=mk(),rgh=mk();const C=col.getContext('2d'),Hh=hgt.getContext('2d'),Rg=rgh.getContext('2d');
  // --- colour: body glaze with soft variation
  C.fillStyle=st.base;C.fillRect(0,0,S,S);
  if(st.mottle){noiseLayer(C,S,S,12,st.mottle,3);noiseLayer(C,S,S,48,st.mottle*.6,7)}
  if(st.tint){C.save();C.globalCompositeOperation='multiply';C.globalAlpha=st.tint[1];const g=C.createLinearGradient(0,0,0,S);g.addColorStop(0,st.tint[0]);g.addColorStop(.5,'#ffffff');g.addColorStop(1,st.tint[0]);C.fillStyle=g;C.fillRect(0,0,S,S);C.restore()}
  // --- cobalt painting layer
  if(st.pat&&st.pat!=='none'){
    const P=mk(),p=P.getContext('2d');drawPattern(p,S,S,st.pat,'rgba(0,0,0,0)',bd,st.cobalt);
    // density variation (brush loads)
    if(st.thin){const M=mk(),m=M.getContext('2d');m.fillStyle='#000';m.fillRect(0,0,S,S);noiseLayer(m,S,S,24,1,11);noiseLayer(m,S,S,90,.5,13);
      p.save();p.globalCompositeOperation='destination-out';p.globalAlpha=st.thin;p.drawImage(M,0,0);p.restore()}
    // heaping-and-piling dark specks on strokes
    if(st.specks){let s=5;const R=()=>(s=(s*16807)%2147483647)/2147483647;p.save();p.globalCompositeOperation='source-atop';p.fillStyle=st.speckCol||'#0b1030';
      for(let i=0;i<st.specks;i++){p.globalAlpha=.4+R()*.6;p.beginPath();p.arc(R()*S,R()*S,.6+R()*1.8,0,7);p.fill()}p.restore()}
    // ink bleed halo under the glaze
    if(st.bleed){C.save();C.filter='blur('+st.bleed+'px)';C.globalAlpha=.55;C.drawImage(P,0,0);C.restore()}
    C.save();C.filter=st.soft?'blur('+st.soft+'px)':'none';C.globalAlpha=st.ink??.92;C.drawImage(P,0,0);C.restore();
  }
  // crackle in colour
  if(st.crackle){cracks(C,S,S,st.crackle,st.crackCol||'rgba(60,45,25,.55)',1.1,21,34);if(st.iron)cracks(C,S,S,st.iron,'rgba(20,15,10,.7)',2,31,80)}
  // iron specks in body
  if(st.dots){let s=9;const R=()=>(s=(s*16807)%2147483647)/2147483647;for(let i=0;i<st.dots;i++){C.fillStyle='rgba(60,40,25,'+(.3+R()*.5)+')';C.beginPath();C.arc(R()*S,R()*S,.5+R()*1.6,0,7);C.fill()}}
  // glaze drip/pooling band at lip
  if(st.drip){C.save();C.fillStyle=st.drip;let s=17;const R=()=>(s=(s*16807)%2147483647)/2147483647;C.globalAlpha=.85;
    C.beginPath();C.moveTo(0,0);for(let x=0;x<=S;x+=8){C.lineTo(x,S*(.08+.05*R()+.04*Math.sin(x*.03)))}C.lineTo(S,0);C.closePath();C.fill();C.restore()}
  // --- height: throwing rings + fine noise + cracks
  Hh.fillStyle='#808080';Hh.fillRect(0,0,S,S);
  if(st.rings){for(let y=0;y<S;y++){const v=128+st.rings*(Math.sin(y*.09)*.6+Math.sin(y*.023+1)*.4)*60;Hh.fillStyle=`rgb(${v},${v},${v})`;Hh.fillRect(0,y,S,1)}}
  noiseLayer(Hh,S,S,64,st.grain??.15,41);noiseLayer(Hh,S,S,256,(st.grain??.15)*.6,43);
  if(st.crackle)cracks(Hh,S,S,st.crackle,'rgba(0,0,0,.8)',1.4,21,34);
  if(st.pat&&st.pat!=='none'&&st.raised){const P=mk(),p=P.getContext('2d');drawPattern(p,S,S,st.pat,'rgba(0,0,0,0)',bd,'#ffffff');Hh.save();Hh.globalAlpha=st.raised;Hh.drawImage(P,0,0);Hh.restore()}
  // --- roughness
  Rg.fillStyle=`rgb(${st.rough*255|0},0,0)`;Rg.fillRect(0,0,S,S);Rg.fillStyle='#000';
  const rr=mk(),r2=rr.getContext('2d');r2.fillStyle='#808080';r2.fillRect(0,0,S,S);noiseLayer(r2,S,S,20,1,51);
  Rg.save();Rg.globalCompositeOperation='overlay';Rg.globalAlpha=st.roughVar??.3;Rg.drawImage(rr,0,0);Rg.restore();
  // roughness map uses G channel in three.js
  const rd=Rg.getImageData(0,0,S,S);for(let i=0;i<rd.data.length;i+=4){rd.data[i+1]=rd.data[i]}Rg.putImageData(rd,0,0);
  // --- normal map from height
  const hd=Hh.getImageData(0,0,S,S).data,nc=mk(),N=nc.getContext('2d'),nd=N.createImageData(S,S),k=st.bump??2.0;
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){const i=(y*S+x)*4,l=hd[(y*S+((x-1+S)%S))*4],r=hd[(y*S+((x+1)%S))*4],u=hd[((Math.max(0,y-1))*S+x)*4],d=hd[((Math.min(S-1,y+1))*S+x)*4];
    let nx=(l-r)/255*k,ny=(d-u)/255*k,nz=1;const L=Math.hypot(nx,ny,nz);nd.data[i]=(nx/L*.5+.5)*255;nd.data[i+1]=(ny/L*.5+.5)*255;nd.data[i+2]=(nz/L*.5+.5)*255;nd.data[i+3]=255}
  N.putImageData(nd,0,0);
  return {col,nrm:nc,rgh};
}
const STYLES={
 flat:{n:'现在 · 平滑',d:'目前网站里的效果：纯色 + 印上去的花纹，没有釉面和胎体的细节',base:'#f3f0e8',pat:'qinghua',cobalt:'#1f3d8f',rough:.2,roughVar:0,grain:0,bump:0,cc:1},
 ming:{n:'明式青花',d:'暖白釉面，钴料晕散、浓淡不匀、带黑色铁锈斑；表面有拉坯旋纹和细微橘皮',base:'#ece6d6',mottle:.08,tint:['#e6dcc4',.18],pat:'qinghua',cobalt:'#1b2c78',thin:.35,specks:2600,bleed:5,soft:.6,ink:.9,rings:.5,grain:.25,rough:.16,roughVar:.35,bump:3,cc:1,dots:120},
 qing:{n:'清式青花',d:'冷白瓷胎，青花发色鲜亮、线条清晰，只有轻微晕散；釉面光亮细腻',base:'#f4f5f2',mottle:.04,pat:'qinghua',cobalt:'#1f42a0',thin:.15,specks:500,bleed:2.5,ink:.95,rings:.25,grain:.12,rough:.1,roughVar:.2,bump:2,cc:1},
 crackle:{n:'冰裂纹青瓷',d:'粉青釉面布满开片，细纹（金丝）加粗纹（铁线），釉层肥厚、半哑光',base:'#b9cbb4',mottle:.1,tint:['#9fb39a',.3],pat:'none',crackle:700,crackCol:'rgba(150,110,50,.5)',iron:110,rings:.2,grain:.3,rough:.32,roughVar:.4,bump:4,cc:.6},
 stone:{n:'粗陶哑光',d:'炻器胎体的颗粒和铁点，口沿一圈深色釉自然流淌，整体哑光',base:'#a98466',mottle:.22,pat:'none',dots:2500,drip:'#3b2a22',rings:.9,grain:.6,rough:.75,roughVar:.5,bump:6,cc:.05},
};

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

STYLES.white={base:'#f3f1ea',mottle:.03,pat:'none',rings:.25,grain:.1,rough:.1,roughVar:.2,bump:2};
export const GLAZES={
 white:{n:'White porcelain',cc:1,ns:.2},stone:{n:'Stoneware',cc:.05,ns:.7,rough:.75},glass:{n:'Clear glass',glass:1},
 ming:{n:'Ming blue-and-white',cc:1,ns:.3},crackle:{n:'Crackle glaze',cc:.8,ns:.6},ru:{n:'Ru sky-blue',cc:.25,ns:.35,rough:.6},
 jun:{n:'Jun flambé',cc:1,ns:.25},jian:{n:"Jian hare's-fur",cc:1,ns:.2},jilan:{n:'Cobalt and gold',cc:.9,ns:.3,metal:1},bronze:{n:'Bronze patina',cc:0,ns:.8,rough:.6,metal:1}};
const CACHE={};
function bkey(bd){return Object.entries(bd||{}).map(([k,v])=>k+v.map(x=>(+x).toFixed(2)).join('_')).join('|')}
export function glazeCanvases(key,bounds){
  const id=key==='ming'?'ming|'+bkey(bounds):key;if(CACHE[id])return CACHE[id];
  let t;if(key==='white'||key==='stone'){const r=makeTextures(STYLES[key],bounds||{},1024);t={col:r.col,nrm:r.nrm,mr:r.rgh}}else if(key==='ming'){const r=makeTextures(STYLES.ming,bounds||{belly:[0,.5],shoulder:[.5,.72],neck:[.72,.9],lip:[.9,1]},1024);t={col:r.col,nrm:r.nrm,mr:r.rgh}}else t=window.M2.T[key]();
  return CACHE[id]=t;
}
// a MeshPhysicalMaterial for three.js r160
export function glazeMaterial(THREE,key,bounds,envIntensity=.35){
  if(key==='glass')return new THREE.MeshPhysicalMaterial({color:'#f2f8f7',roughness:.02,metalness:0,transparent:true,opacity:.13,depthWrite:false,clearcoat:1,clearcoatRoughness:.03,specularIntensity:1,side:THREE.DoubleSide,envMapIntensity:3.2});
  const G=GLAZES[key]||GLAZES.ming,t=glazeCanvases(GLAZES[key]?key:'ming',bounds);
  const TX=(c,srgb)=>{const x=new THREE.CanvasTexture(c);x.anisotropy=8;x.wrapS=THREE.RepeatWrapping;if(srgb)x.colorSpace=THREE.SRGBColorSpace;return x};
  const mr=TX(t.mr);
  const m=new THREE.MeshPhysicalMaterial({map:TX(t.col,true),normalMap:TX(t.nrm),roughnessMap:mr,roughness:1.3,metalnessMap:G.metal?mr:null,metalness:G.metal?1:0,
    clearcoat:G.cc,clearcoatNormalMap:TX(t.nrm),clearcoatRoughness:Math.max(.16,(G.rough||0)>.5?.5:.05),envMapIntensity:envIntensity});
  m.normalScale.set(G.ns,G.ns);m.clearcoatNormalScale.set(G.ns*.4,G.ns*.4);m.userData.glaze=key;return m;
}
