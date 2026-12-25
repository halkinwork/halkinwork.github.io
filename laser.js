// Лазерный станок: контур режется непрерывной линией, буква за буквой, головка движется плавно (скорость в px/с), холостые перебросы быстрее и без луча.
const V=850,RAPID=3200,LEAD=.5,EXIT=1.8;
const BURN=4,SETTLE=1.2;
let cuts=[],letters=[],key='',done,mask,grid,sparks=[],t0=null,hs=null,iDot=[0,0,10,10],lastT=0,curEl=0,pal=[],PM=380;
function build(W,H,d){const c=document.createElement('canvas');c.width=W*d;c.height=H*d;const g=c.getContext('2d'),m=W<700;g.scale(d,d);g.font='800 100px "Segoe UI",system-ui,sans-serif';const ww=Math.max(g.measureText('Roman').width,g.measureText('Halkin').width),fs=Math.min(W*(m?.25:.17),H*.37,W*.88*100/ww);
g.font=`800 ${fs}px "Segoe UI",system-ui,sans-serif`;g.textBaseline='alphabetic';g.fillStyle='#000';
const words=['Roman','Halkin'],base=[H*(W<700?.56:.47),H*(W<700?.56:.47)+fs*1.02];
const bl=Math.min(...words.map(w=>g.measureText(w).actualBoundingBoxLeft)),x0=Math.max(20,Math.min(72,W*.05),(W-1280)/2+72)+bl;
words.forEach((w,r)=>g.fillText(w,x0,base[r]));
// диапазоны букв (css px)
letters=[];const split=H*(W<700?.56:.47)+fs*.16;
words.forEach((w,r)=>{for(let k=0;k<w.length;k++){const a=k?g.measureText(w.slice(0,k)).width:-12,b=k<w.length-1?g.measureText(w.slice(0,k+1)).width:g.measureText(w).width+20;letters.push({r,xa:x0+a,xb:x0+b,end:0,rect:[x0+a,r?split:0,b-a,r?H-split:split]})}});
const w=c.width,h=c.height,data=g.getImageData(0,0,w,h).data,on=(x,y)=>x>=0&&y>=0&&x<w&&y<h&&data[(y*w+x)*4+3]>128,s=Math.max(1,Math.round(d));
// краевые пиксели
const st=new Uint8Array(w*h),list=[];
for(let y=0;y<h;y+=s)for(let x=0;x<w;x+=s)if(on(x,y)){if(!(on(x-s,y)&&on(x+s,y)&&on(x,y-s)&&on(x,y+s))){st[y*w+x]=1;list.push(y*w+x)}}

// обход контуров жадно по ближайшему соседу
const offs=[];for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++)if(a||b)offs.push([a*s,b*s,a*a+b*b]);offs.sort((p,q)=>p[2]-q[2]);
const strokes=[];
for(const start of list){if(st[start]!==1)continue;const path=[];let cx=start%w,cy=(start/w)|0;
 for(;;){st[cy*w+cx]=2;path.push([cx,cy]);let nx=-1,ny=-1;
  for(const [ox,oy] of offs){const X=cx+ox,Y=cy+oy;if(X>=0&&Y>=0&&X<w&&Y<h&&st[Y*w+X]===1){nx=X;ny=Y;break}}
  if(nx<0)break;cx=nx;cy=ny}
 strokes.push(path)}
// принадлежность букве, порядок: буква → длинные контуры раньше
const own=p=>{const x=p[0][0]/d,y=p[0][1]/d,r=y<split?0:1;let best=0,bd=1e9;letters.forEach((L,k)=>{if(L.r!==r)return;const dx=x<L.xa?L.xa-x:x>L.xb?x-L.xb:0;if(dx<bd){bd=dx;best=k}});return best};
strokes.forEach(p=>{p.L=own(p);p.r=letters[p.L].r});
// точка над «i» (буква №9): самый верхний контур
{iDot=[(letters[9].xa+letters[9].xb)/2,base[1]-fs*.75,fs*.07,fs*.06];let bestY=1e9,bp=null;for(const p of strokes.filter(p=>p.L===9)){const my=p.reduce((a,q)=>a+q[1],0)/p.length;if(my<bestY){bestY=my;bp=p}}
 if(bp){const xs=bp.map(q=>q[0]),ys=bp.map(q=>q[1]);iDot=[(Math.min(...xs)+Math.max(...xs))/2/d,(Math.min(...ys)+Math.max(...ys))/2/d,(Math.max(...xs)-Math.min(...xs))/2/d,(Math.max(...ys)-Math.min(...ys))/2/d];if(iDot[2]>fs*.2||iDot[3]>fs*.2)iDot=[(letters[9].xa+letters[9].xb)/2,base[1]-fs*.75,fs*.07,fs*.06]}}
// два лазера: Roman режется слева направо, Halkin — справа налево (с конца слова)
letters.forEach(L=>L.end=-1);
cuts=[0,1].map(r=>{const ss=strokes.filter(p=>p.r===r).sort((a,b)=>(r?b.L-a.L:a.L-b.L)||b.length-a.length),P=[];
 for(const p of ss){for(const q of p)P.push(q);letters[p.L].end=P.length-1}
 const T=new Float32Array(P.length),R=new Uint8Array(P.length);let tt=LEAD;
 for(let k=0;k<P.length;k++){if(k){const dist=Math.hypot(P[k][0]-P[k-1][0],P[k][1]-P[k-1][1])/d;if(dist>3){R[k]=1;tt+=dist/RAPID+.03}else tt+=dist/V}T[k]=tt}
 return{pts:P,times:T,rapid:R,i:0,n:P.length}});
// заливка вырезанных букв
mask=document.createElement('canvas');mask.width=w;mask.height=h;const mg=mask.getContext('2d');mg.scale(d,d);mg.font=g.font;mg.textBaseline='alphabetic';mg.fillStyle='#342b24';words.forEach((wd,r)=>mg.fillText(wd,x0,base[r]));
done=document.createElement('canvas');done.width=w;done.height=h;
// станина
grid=document.createElement('canvas');grid.width=W*d;grid.height=H*d;const q=grid.getContext('2d');q.scale(d,d);
for(let x=0;x<=W;x+=40){q.strokeStyle=x%200?'rgba(235,227,215,.035)':'rgba(235,227,215,.08)';q.beginPath();q.moveTo(x+.5,0);q.lineTo(x+.5,H);q.stroke()}
for(let y=0;y<=H;y+=40){q.strokeStyle=y%200?'rgba(235,227,215,.035)':'rgba(235,227,215,.08)';q.beginPath();q.moveTo(0,y+.5);q.lineTo(W,y+.5);q.stroke()}
q.strokeStyle='rgba(235,227,215,.22)';q.fillStyle='rgba(172,161,150,.6)';q.font='10px ui-monospace,Consolas,monospace';
for(let x=0;x<=W;x+=200){q.beginPath();q.moveTo(x+.5,H);q.lineTo(x+.5,H-9);q.stroke();q.fillText(String(x/4|0),x+4,H-12)}
for(let y=0;y<=H;y+=200){q.beginPath();q.moveTo(W,y+.5);q.lineTo(W-9,y+.5);q.stroke();q.fillText(String(y/4|0),W-34,y-4)}
PM=Math.round(380*d/(d>1?1.4:1));pal=[];for(let k=0;k<PM;k++){const age=(k+1)/PM;pal.push(`rgb(${age<.18?mix(HOT,ORG,age/.18):mix(ORG,INK,Math.min(1,(age-.18)/.82))})`)}
t0=null;hs=null;sparks=[]}
const mix=(a,b,f)=>a.map((v,k)=>Math.round(v+(b[k]-v)*f)),HOT=[255,250,235],ORG=[255,122,69],INK=[235,227,215];
scene((x,W,H,p,t)=>{const d=Math.min(devicePixelRatio,2);W=W|0;H=H|0;let rebuilt=false;if(key!==W+'x'+H+'x'+d){key=W+'x'+H+'x'+d;build(W,H,d);rebuilt=true}
const still=t===0,g=done.getContext('2d');g.fillStyle='#ebe3d7';
if(t0===null)t0=t-(rebuilt?curEl:0);const el=t-t0+SEEK;curEl=el-SEEK;const px=Math.max(1.3,1.2*d);
for(const c of cuts)while(c.i<c.n&&(still||c.times[c.i]<=el)){g.fillRect(c.pts[c.i][0],c.pts[c.i][1],px,px);c.i++}
x.clearRect(0,0,W,H);x.drawImage(grid,0,0,W,H);
for(const L of letters)if(L.end>=0&&L.end<cuts[L.r].i){const [a,b,c,e]=L.rect;x.drawImage(mask,a*d,b*d,c*d,e*d,a,b,c,e)}
x.drawImage(done,0,0,W,H);
if(still)return true;
const dt=Math.min(.1,Math.max(0,t-lastT)),k60=dt*60;lastT=t;
const cutPos=c=>{const i=c.i;if(i===0)return{x:c.pts[0][0]/d,y:c.pts[0][1]/d,beam:false};const a=c.pts[i-1],b=c.pts[i],f=Math.min(1,Math.max(0,(el-c.times[i-1])/Math.max(1e-4,c.times[i]-c.times[i-1])));return{x:(a[0]+(b[0]-a[0])*f)/d,y:(a[1]+(b[1]-a[1])*f)/d,beam:!c.rapid[i]}};
// реальный рез: свежий кромочный шов раскалён (белый → оранжевый → остывает до цвета линии), острая точка луча, искры-штрихи
let fin=1;
const fx=(hx,hy,beam,c,axA)=>{
 if(axA>.01){x.strokeStyle=`rgba(255,122,69,${.16*axA})`;x.lineWidth=1;x.beginPath();x.moveTo(hx+.5,0);x.lineTo(hx+.5,H);x.moveTo(0,hy+.5);x.lineTo(W,hy+.5);x.stroke()}
 if(c&&beam){for(let k=Math.max(0,c.i-PM);k<c.i;k++){const q=c.pts[k];x.fillStyle=pal[c.i-k-1];x.fillRect(q[0]/d-.4,q[1]/d-.4,1.9,1.9)}
  if(Math.random()<.7*Math.min(2,k60)){const an=-Math.PI/2+(Math.random()-.5)*2.6,sp=2+Math.random()*4;sparks.push([hx,hy,Math.cos(an)*sp,Math.sin(an)*sp,1])}}
 head(x,hx,hy,beam)};
const hud=[];
{const c=cuts[0];if(c.i<c.n){fin=0;const P=cutPos(c);fx(P.x,P.y,P.beam,c,1);hud.push(['L1',P.x,P.y,(P.beam?'CUT ':'MOVE ')+Math.round(c.i/c.n*100)+'%'])}
 else{const te=el-c.times[c.n-1],e0=c.pts[c.n-1];if(te<EXIT){fin=0;const f=te/EXIT,ex=e0[0]/d+(W+80-e0[0]/d)*f*f,ey=e0[1]/d-(e0[1]/d+30)*f*f*.35;
  x.strokeStyle=`rgba(255,122,69,${.16*(1-f)})`;x.lineWidth=1;x.beginPath();x.moveTo(ex+.5,0);x.lineTo(ex+.5,H);x.moveTo(0,ey+.5);x.lineTo(W,ey+.5);x.stroke();
  x.globalAlpha=1-f;head(x,ex,ey,false);x.globalAlpha=1}}}
{const c=cuts[1];if(c.i<c.n){fin=0;const P=cutPos(c);hs={x:P.x,y:P.y};fx(P.x,P.y,P.beam,c,1);hud.push(['L2',P.x,P.y,(P.beam?'CUT ':'MOVE ')+Math.round(c.i/c.n*100)+'%'])}
 else{ // возврат на точку «i» и прожиг на месте (курсор не учитывается)
  const tx=iDot[0],ty=iDot[1];if(!hs)hs={x:tx,y:ty};const kk=1-Math.exp(-dt*2.2);hs.x+=(tx-hs.x)*kk;hs.y+=(ty-hs.y)*kk;
  const dist=Math.hypot(tx-hs.x,ty-hs.y),far=dist>1.5,burn=Math.min(1,Math.max(0,(el-c.times[c.n-1]-SETTLE)/BURN));if(burn<1)fin=0;
  const axA=Math.min(1,dist/80);
  if(!far){ // точка «i» раскаляется изнутри: заливка по контуру, без размытых пятен
   const rx=Math.max(3,iDot[2]),ry=Math.max(3,iDot[3]),fl=burn>=1?1:.94+.06*Math.sin(t*23)*Math.sin(t*7.3);
   x.save();x.beginPath();x.ellipse(tx,ty,rx,ry,0,0,6.3);x.clip();
   const gg=x.createRadialGradient(tx,ty,0,tx,ty,Math.max(rx,ry));gg.addColorStop(0,`rgba(255,244,226,${Math.min(1,burn*1.1)*fl})`);gg.addColorStop(.55,`rgba(255,140,70,${burn*.9*fl})`);gg.addColorStop(1,`rgba(160,50,20,${burn*.8})`);
   x.fillStyle=gg;x.fillRect(tx-rx-1,ty-ry-1,rx*2+2,ry*2+2);x.restore();
   x.strokeStyle=`rgb(${mix(INK,HOT,burn)})`;x.lineWidth=1.4;x.beginPath();x.ellipse(tx,ty,rx,ry,0,0,6.3);x.stroke();
   if(burn<1&&Math.random()<(.06+.12*burn)*Math.min(2,k60))sparks.push([tx+(Math.random()-.5)*rx,ty,(Math.random()-.5)*1.2,-1.2-Math.random()*2,1])}
  fx(hs.x,hs.y,!far,null,axA);
  hud.push(['L2',hs.x,hs.y,far?'MOVE':(burn>=1?'DONE':'BURN '+Math.round(burn*100)+'%')])}}
sparks=sparks.filter(s=>s[4]>0);x.lineWidth=1;for(const s of sparks){const nx=s[0]+s[2]*k60,ny=s[1]+s[3]*k60;x.strokeStyle=`rgba(255,${190+Math.round(s[4]*50)},${130+Math.round(s[4]*70)},${Math.min(1,s[4]*1.3)})`;x.beginPath();x.moveTo(s[0],s[1]);x.lineTo(nx-s[2]*.3,ny-s[3]*.3);x.stroke();s[0]=nx;s[1]=ny;s[3]+=.16*k60;s[4]-=.045*k60}
x.fillStyle='rgba(172,161,150,.85)';x.font='11px ui-monospace,Consolas,monospace';x.textAlign='right';
if(W>=700)hud.forEach((h,k)=>x.fillText(`${h[0]}  X ${(h[1]/4).toFixed(1).padStart(6)}   Y ${(h[2]/4).toFixed(1).padStart(6)}   ${h[3]}`,W-44,H-30-(hud.length-1-k)*15));x.textAlign='left';return fin&&!sparks.length});
// головка: острая белая точка и узкий ореол; без размытых пятен
function head(x,hx,hy,beam){if(beam){const gr=x.createRadialGradient(hx,hy,0,hx,hy,9);gr.addColorStop(0,'rgba(255,214,170,.55)');gr.addColorStop(1,'rgba(255,122,69,0)');x.fillStyle=gr;x.beginPath();x.arc(hx,hy,9,0,6.3);x.fill();
 x.fillStyle='#fffaf0';x.beginPath();x.arc(hx,hy,1.7,0,6.3);x.fill()}else{x.fillStyle='rgba(172,161,150,.9)';x.beginPath();x.arc(hx,hy,1.4,0,6.3);x.fill()}}
