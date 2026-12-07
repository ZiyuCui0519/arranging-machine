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
