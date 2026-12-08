/** Geometry is shared by camera rendering, tracking and PNG export. */
export function geometry(w,h){
  // Keep the mirror centered and exactly 4:3 while leaving room for the wall
  // lettering and the controls below it at both desktop and narrow widths.
  const width=Math.min(w*.64,h*.68*4/3),height=width*3/4;
  return{x:(w-width)/2,y:(h-height)/2,w:width,h:height,r:Math.min(30,w*.025)};
}
export function cover(vw,vh,m){const s=Math.max(m.w/vw,m.h/vh);return{s,x:m.x+(m.w-vw*s)/2,y:m.y+(m.h-vh*s)/2}}
export function mapTip(p,vw,vh,m){const t=cover(vw,vh,m);return{x:t.x+(1-p.x)*vw*t.s,y:t.y+p.y*vh*t.s}}
export function inside(p,m){const x=p.x-m.x,y=p.y-m.y;if(x<0||y<0||x>m.w||y>m.h)return false;const cx=Math.max(m.r,Math.min(m.w-m.r,x)),cy=Math.max(m.r,Math.min(m.h-m.r,y));return Math.hypot(x-cx,y-cy)<=m.r}
export function pinchState(ratio,previous){return previous?ratio<=.38:ratio<.22}
export function random(seed){let n=seed;return()=>{n=(Math.imul(1664525,n)+1013904223)>>>0;return n/4294967296}}
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function pixels(hand,vw,vh){return hand.map(p=>({x:p.x*vw,y:p.y*vh}))}
export function pinchRatio(hand,vw,vh){
  const p=pixels(hand,vw,vh);
  // Turning the wrist can foreshorten the wrist-to-middle measurement while the
  // fingertips remain pinched. Use the visible palm width as a second ruler.
  const palm=Math.max(distance(p[0],p[9]),distance(p[5],p[17])*.95);
  return distance(p[4],p[8])/Math.max(1,palm);
}
export function openPalm(hand,vw,vh){const p=pixels(hand,vw,vh),palm=distance(p[5],p[17]);return [8,12,16,20].every((tip)=>distance(p[tip],p[0])>distance(p[tip-2],p[0])*1.16)&&distance(p[4],p[8])>palm*.55}
/** Four curled fingers; thumb may rest on either side of the fist. */
export function closedFist(hand,vw,vh){
  if(!hand||hand.length<21||vw<=0||vh<=0)return false;
  const p=hand.map(q=>({x:q.x*vw,y:q.y*vh,z:(q.z||0)*vw}));
  if(p.some(q=>!Number.isFinite(q.x)||!Number.isFinite(q.y)||!Number.isFinite(q.z)))return false;
  const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
  if(d(p[0],p[9])<6)return false;
  return [5,9,13,17].every(base=>{
    const a=p[base],joint=p[base+1],tip=p[base+3];
    const ux=a.x-joint.x,uy=a.y-joint.y,uz=a.z-joint.z;
    const vx=tip.x-joint.x,vy=tip.y-joint.y,vz=tip.z-joint.z;
    const length=Math.hypot(ux,uy,uz)*Math.hypot(vx,vy,vz);
    if(length<.001)return false;
    const cosine=(ux*vx+uy*vy+uz*vz)/length;
    const folded=d(tip,p[0])<d(joint,p[0])*1.12||d(tip,a)<d(joint,a)*1.8;
    return cosine>-.72&&folded;
  });
}
/** Fist diameter in mirrored CSS pixels, with the same cover crop as the video. */
export function fistEraserDiameter(hand,vw,vh,m){
  const fallback=m.w*.12;
  if(!hand||hand.length<21||vw<=0||vh<=0)return fallback;
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  for(const p of hand){if(!Number.isFinite(p.x)||!Number.isFinite(p.y))return fallback;minX=Math.min(minX,p.x*vw);maxX=Math.max(maxX,p.x*vw);minY=Math.min(minY,p.y*vh);maxY=Math.max(maxY,p.y*vh)}
  const span=Math.max(maxX-minX,maxY-minY)*cover(vw,vh,m).s;
  if(span<1)return fallback;
  return Math.max(32,Math.min(span*1.12,m.w*.55,m.h*.9));
}
/** Conservative two L-shaped hands, held apart; used only in explicitly armed photo mode. */
export function photoCorner(hand,vw,vh){
  if(hand?.length!==21||vw<=0||vh<=0)return null;
  const p=pixels(hand,vw,vh);if(p.some(q=>!Number.isFinite(q.x)||!Number.isFinite(q.y)))return null;
  const palm=distance(p[5],p[17]);if(palm<10)return null;
  const i={x:p[8].x-p[5].x,y:p[8].y-p[5].y},t={x:p[4].x-p[2].x,y:p[4].y-p[2].y};
  const il=Math.hypot(i.x,i.y),tl=Math.hypot(t.x,t.y);
  if(il<palm*.8||tl<palm*.5||distance(p[4],p[5])<palm*.48)return null;
  if([12,16,20].filter(k=>distance(p[k],p[0])<distance(p[k-2],p[0])*1.1).length<2)return null;
  return {p,palm,i,il,angle:Math.abs((i.x*t.x+i.y*t.y)/(il*tl))};
}
export function framePose(hands,vw,vh){
  if(hands?.length!==2||vw<=0||vh<=0)return false;
  const shapes=hands.map(hand=>photoCorner(hand,vw,vh));if(shapes.some(shape=>!shape))return false;
  const [a,b]=shapes,size=(a.palm+b.palm)/2,gap=distance(a.p[5],b.p[5]);
  if(gap<size*1.1||gap>size*6)return false;
  // The two index fingers face opposite ways, like the top and bottom of a frame.
  if((a.i.x*b.i.x+a.i.y*b.i.y)/(a.il*b.il)>-.6)return false;
  // At least one clear L. A sleeve/overlap may hide the opposite thumb, as in
  // the reference photo; its spread, curled fingers and opposing index still count.
  if(Math.min(a.angle,b.angle)>.6)return false;
  return Math.abs(a.p[5].y-b.p[5].y)>size*.65 || (a.angle<.65&&b.angle<.65);
}
/** Re-playable, normalized vector operations: paint, local erase, and clear. */
export function paintOperation(c,op,m,start=0,includeTail=true){if(op.mode==='clear'){c.clearRect(0,0,c.canvas.width,c.canvas.height);return}const pts=op.points;let last=start?{x:m.x+pts[start-1].x*m.w,y:m.y+pts[start-1].y*m.h}:null;c.save();if(op.mode==='erase'){
  c.globalCompositeOperation='destination-out';c.fillStyle='#000';
  const radius=i=>(pts[i].eraseWidth??op.width)*m.w/2;
  const disk=(p,r)=>{c.beginPath();c.arc(p.x,p.y,r,0,Math.PI*2);c.fill()};
  for(let i=start;i<pts.length;i++){
    const p={x:m.x+pts[i].x*m.w,y:m.y+pts[i].y*m.h},r=radius(i);
    if(last){
      const previousRadius=radius(i-1),length=distance(p,last);
      if(length>Math.abs(previousRadius-r)){
        // Exact common tangents of unequal disks: a smooth variable-size sweep.
        const ux=(p.x-last.x)/length,uy=(p.y-last.y)/length,slope=(previousRadius-r)/length,h=Math.sqrt(Math.max(0,1-slope*slope));
        const nx=ux*slope-uy*h,ny=uy*slope+ux*h,bx=ux*slope+uy*h,by=uy*slope-ux*h;
        c.beginPath();c.moveTo(last.x+nx*previousRadius,last.y+ny*previousRadius);c.lineTo(p.x+nx*r,p.y+ny*r);c.lineTo(p.x+bx*r,p.y+by*r);c.lineTo(last.x+bx*previousRadius,last.y+by*previousRadius);c.closePath();c.fill();
      }
      disk(last,previousRadius);
    }
    disk(p,r);last=p;
  }
  c.restore();return;
}
// Midpoint quadratics share their tangents at every join. A short temporary tail
// reaches the measured tip immediately while completed segments remain unchanged.
const stamp=lipstickStamp(c,op.color),scale=m.w/1200;
const pixel=i=>({x:m.x+pts[i].x*m.w,y:m.y+pts[i].y*m.h,w:op.width*m.w*(pts[i].weight||1)});
const mid=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2,w:(a.w+b.w)/2});
const tail=includeTail;
const limit=tail?pts.length:Math.max(0,pts.length-1);
for(let i=start;i<limit;i++){
  const control=pixel(i),a=i?mid(pixel(i-1),control):control;
  const b=i+1<pts.length?mid(control,pixel(i+1)):control;
  const length=distance(a,control)+distance(control,b),steps=Math.max(1,Math.ceil(length/Math.max(.8,control.w*.08)));
  const rnd=random(op.seed+i*7919);
  const dab=(x,y,width)=>{c.globalAlpha=.52+rnd()*.025;const variation=1+(rnd()-.5)*.012;c.drawImage(stamp,x-width*.57+(rnd()-.5)*scale*.15,y-width*.57+(rnd()-.5)*scale*.15,width*1.14*variation,width*1.14*variation)};
  // A continuous quadratic pigment core under the existing wax texture. Each
  // increment joins the preceding midpoint with the same tangent, within one op.
  c.globalAlpha=.22;c.strokeStyle=op.color;c.lineWidth=Math.min(a.w,b.w)*.58;c.lineCap='round';c.lineJoin='round';
  c.beginPath();c.moveTo(a.x,a.y);c.quadraticCurveTo(control.x,control.y,b.x,b.y);c.stroke();
  if(i===0)dab(a.x,a.y,a.w);
  for(let j=1;j<=steps;j++){const t=j/steps,u=1-t;dab(u*u*a.x+2*u*t*control.x+t*t*b.x,u*u*a.y+2*u*t*control.y+t*t*b.y,u*u*a.w+2*u*t*control.w+t*t*b.w)}
}
c.restore();}

const stamps=new Map();
function tone(hex,amount){const n=parseInt(hex.slice(1),16);return '#'+[n>>16,(n>>8)&255,n&255].map(v=>Math.round(amount<0?v*(1+amount):v+(255-v)*amount).toString(16).padStart(2,'0')).join('')}
function lipstickStamp(context,color){
  if(stamps.has(color))return stamps.get(color);
  const canvas=context.canvas.ownerDocument?context.canvas.ownerDocument.createElement('canvas'):
    typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(160,160):new context.canvas.constructor(160,160);
  canvas.width=160;canvas.height=160;const c=canvas.getContext('2d'),rnd=random(6841);
  c.translate(80,80);c.rotate(-.48);
  c.beginPath();c.ellipse(0,0,70,53,0,0,Math.PI*2);c.clip();
  const body=c.createLinearGradient(0,-53,0,53);
  for(const [p,t] of [[0,-.34],[.07,-.09],[.24,.035],[.42,0],[.75,-.055],[.94,-.20],[1,-.38]])body.addColorStop(p,tone(color,t));
  c.fillStyle=body;c.fillRect(-80,-60,160,120);
  // Fine grooves pressed into the wax, not scattered chalk particles.
  for(let i=0;i<36;i++){
    const y=-47+rnd()*94;c.strokeStyle=i%3===0?tone(color,.15):tone(color,-.21);
    c.globalAlpha=.09+rnd()*.13;c.lineWidth=.35+rnd()*.6;
    c.beginPath();c.moveTo(-75,y);c.bezierCurveTo(-25,y-1+rnd()*2,20,y+rnd()*2,76,y+.8);c.stroke();
  }
  const shine=c.createLinearGradient(0,-39,0,-12);
  shine.addColorStop(0,'#ffe9da00');shine.addColorStop(.35,'#ffe9da1b');shine.addColorStop(.58,'#ffe9da0c');shine.addColorStop(1,'#ffe9da00');
  c.globalAlpha=1;c.fillStyle=shine;c.fillRect(-65,-39,130,27);
  // Sparse microscopic translucency and a slightly ragged outer edge.
  c.globalCompositeOperation='destination-out';
  for(let i=0;i<80;i++){c.globalAlpha=.07+rnd()*.14;c.fillRect(-72+rnd()*144,-52+rnd()*104,.6+rnd()*1.5,.35+rnd()*.8)}
  for(let i=0;i<85;i++){const a=rnd()*Math.PI*2;c.globalAlpha=.2+rnd()*.35;c.beginPath();c.ellipse(Math.cos(a)*69,Math.sin(a)*52,.6+rnd()*1.3,.3+rnd()*.6,a,0,Math.PI*2);c.fill()}
  stamps.set(color,canvas);return canvas;
}
