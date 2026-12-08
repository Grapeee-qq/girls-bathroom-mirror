import {drawPhotoBackground} from './background.js';
import {random,cover} from './engine.js';
export function rr(c,x,y,w,h,r){c.beginPath();c.roundRect(x,y,w,h,r)}
export function gradient(c,x,y,x2,y2,stops){const g=c.createLinearGradient(x,y,x2,y2);stops.forEach(([p,s])=>g.addColorStop(p,s));return g}
export function drawRoom(c,W,H,m,includeBackground=false,showFixtures=true){if(includeBackground)drawPhotoBackground(c,W,H);
// Red spill comes from behind a slim, aged chrome frame.
c.save();c.shadowColor='#ef113b';c.shadowBlur=42;rr(c,m.x-3,m.y-3,m.w+6,m.h+6,m.r+3);c.fillStyle='#d2344c';c.fill();c.shadowBlur=15;rr(c,m.x-1,m.y-1,m.w+2,m.h+2,m.r+1);c.fillStyle='#e2a3a0';c.fill();c.restore();rr(c,m.x-2,m.y-2,m.w+4,m.h+4,m.r+2);c.fillStyle=gradient(c,0,m.y,W,m.y+m.h,[[0,'#cba7a0'],[.18,'#85606a'],[.51,'#4e3b45'],[.83,'#a7767d'],[1,'#d7b7a4']]);c.fill();
if(!showFixtures)return;
// Glossy dark stone, twin basins and a muted chrome faucet.
const sy=H*.935;c.fillStyle=gradient(c,0,sy,0,H,[[0,'#2b1318'],[.12,'#60313b'],[.18,'#241116'],[1,'#10090d']]);c.fillRect(0,sy,W,H-sy);c.fillStyle='#d3868d26';c.fillRect(0,sy+1,W,1);for(const x of [W*.30,W*.71]){c.fillStyle=gradient(c,0,sy,0,H,[[0,'#1c1015'],[.45,'#60424a'],[1,'#26171d']]);c.beginPath();c.ellipse(x,H*.995,W*.15,H*.039,0,0,7);c.fill();c.strokeStyle='#bb8c9130';c.lineWidth=1;c.stroke()}
const fx=W*.28,fy=sy+2;c.save();c.strokeStyle=gradient(c,fx-15,0,fx+15,0,[[0,'#32262d'],[.3,'#a28b8d'],[.5,'#d4babc'],[.7,'#76616a'],[1,'#30272d']]);c.lineWidth=12;c.beginPath();c.moveTo(fx,fy);c.lineTo(fx,fy-27);c.quadraticCurveTo(fx,fy-47,fx+20,fy-47);c.lineTo(fx+28,fy-47);c.stroke();c.fillStyle='#72525c';c.fillRect(fx-16,fy-3,31,5);c.restore();
// A lipstick and glass perfume bottle catch the room's red reflection.
c.save();c.translate(W*.82,sy-6);c.rotate(-.08);c.fillStyle=gradient(c,0,-9,0,9,[[0,'#141015'],[.4,'#6a3e4c'],[1,'#0c090e']]);rr(c,0,-9,62,17,2);c.fill();c.fillStyle='#b99078';c.fillRect(59,-9,15,17);c.fillStyle='#a41236';rr(c,73,-8,23,14,[1,7,4,1]);c.fill();c.restore();const bx=W*.15,by=sy-37;c.fillStyle=gradient(c,bx,0,bx+31,0,[[0,'#77404b'],[.4,'#cf8c924d'],[1,'#492331']]);rr(c,bx,by,31,38,3);c.fill();c.strokeStyle='#dcbcb14d';c.stroke();c.fillStyle='#302027';c.fillRect(bx+7,by-10,17,11);c.fillStyle='#dbc2a486';c.fillRect(bx+7,by+12,17,13);
}
export function drawDecor(c,W,H,m){drawSnow(c,W,H,m);c.save();for(let i=0;i<12;i++){const x=m.x+m.w*.07+i*m.w*.075,y=m.y-5+Math.sin(i/11*Math.PI)*2;c.fillStyle='#ead6be';c.shadowColor='#ffcfb4';c.shadowBlur=6;c.beginPath();c.ellipse(x,y,1.1,1.6,0,0,7);c.fill()}c.restore()}
export const filters={normal:'none',red:'sepia(.85) saturate(3.4) hue-rotate(310deg) contrast(1.08) brightness(.94)',retro:'sepia(.32) saturate(.76) contrast(.92) brightness(1.06)',vhs:'saturate(.74) contrast(1.10)',bw:'grayscale(1) contrast(1.08)'};
export function drawReflection(c,video,stream,m,filter,now=0){c.save();rr(c,m.x,m.y,m.w,m.h,m.r);c.clip();c.fillStyle=gradient(c,m.x,m.y,m.x+m.w,m.y+m.h,[[0,'#303034'],[.4,'#1f2529'],[1,'#14191d']]);c.fillRect(m.x,m.y,m.w,m.h);if(stream&&video.readyState>=2){const t=cover(video.videoWidth,video.videoHeight,m);c.save();c.translate(t.x+video.videoWidth*t.s,t.y);c.scale(-t.s,t.s);c.filter=filters[filter];c.drawImage(video,0,0);c.restore()}else{const g=c.createRadialGradient(m.x+m.w*.4,m.y+m.h*.3,0,m.x+m.w*.5,m.y+m.h*.5,m.w*.7);g.addColorStop(0,'#78777b30');g.addColorStop(1,'#13151b90');c.fillStyle=g;c.fillRect(m.x,m.y,m.w,m.h);c.fillStyle=gradient(c,m.x,0,m.x+m.w,0,[[0,'#ccb9b109'],[.2,'#ffffff00'],[.45,'#ddc5b909'],[.6,'#ffffff00'],[1,'#d8c5bc06']]);c.fillRect(m.x,m.y,m.w,m.h)}drawVideoEffects(c,m,filter,now);c.restore()}
export function drawVideoEffects(c,m,filter,now=0){if(filter==='red'){c.fillStyle='#e8142a25';c.fillRect(m.x,m.y,m.w,m.h)}if(filter==='retro'){c.fillStyle='#b37b4412';c.fillRect(m.x,m.y,m.w,m.h)}if(filter==='vhs'){c.fillStyle='#00162515';c.fillRect(m.x,m.y,m.w,m.h);c.fillStyle='#080b1519';for(let y=m.y;y<m.y+m.h;y+=3)c.fillRect(m.x,y,m.w,.7);const rnd=random(Math.floor(now/120));c.fillStyle='#e5f1ff12';for(let i=0;i<180;i++)c.fillRect(m.x+rnd()*m.w,m.y+rnd()*m.h,rnd()*4+1,.8);c.fillStyle='#e8e2dbb8';c.font=`${Math.max(12,m.w*.012)}px monospace`;c.fillText('PLAY  ▷',m.x+28,m.y+m.h-25)}}
export function drawGlass(c,m){
  // Only the existing chrome/glass edge highlight lives above the ink.
  // All condensation now belongs to the independently masked reflection below it.
  c.save();rr(c,m.x,m.y,m.w,m.h,m.r);c.clip();c.strokeStyle='#f7e1d957';c.lineWidth=1.1;rr(c,m.x+1,m.y+1,m.w-2,m.h-2,m.r-1);c.stroke();c.restore();
}

/** Small settled snow caps on the chrome rim; center stays unobstructed. */
function drawSnow(c,W,H,m){
  function cap(x,y,width,seed,depth=1){const rnd=random(seed);c.save();c.translate(x,y);
    c.shadowColor='#fde8e32b';c.shadowBlur=5;
    c.beginPath();c.moveTo(0,0);
    const humps=11,step=width/humps;
    for(let i=0;i<humps;i++){const h=(1.2+Math.pow(rnd(),2)*5.2)*depth;c.bezierCurveTo(i*step+step*.18,-h,i*step+step*.63,-h-.7,(i+1)*step,-.7-rnd()*1.2)}
    c.quadraticCurveTo(width+4,2,width-2,3);c.lineTo(width*.80,3);
    c.quadraticCurveTo(width*.78,11,width*.75,3);c.lineTo(width*.43,3);
    c.quadraticCurveTo(width*.4,7,width*.37,3);c.lineTo(4,3);c.quadraticCurveTo(-4,2,0,0);
    c.fillStyle=gradient(c,0,-9,0,7,[[0,'#fff9f1'],[.55,'#e6e5e8'],[1,'#af9baa']]);c.fill();
    c.shadowBlur=0;c.strokeStyle='#fffaf3a6';c.lineWidth=.7;c.beginPath();c.moveTo(4,-1);c.quadraticCurveTo(width*.32,-4,width*.6,-2);c.stroke();
    c.fillStyle='#fffaf3';for(let i=0;i<16;i++){const px=rnd()*width;c.globalAlpha=.3+rnd()*.5;c.fillRect(px,-1-rnd()*4,.6+rnd()*.6,.6)}c.restore();
  }
  cap(m.x+m.w*.80,m.y-1,Math.min(m.w*.18,245),35);
  cap(m.x+2,m.y+m.h-1,Math.min(m.w*.14,175),19,1.7);
  c.save();c.strokeStyle='#f6ded9ae';c.lineCap='round';
  for(const [x,y,r] of [[m.x+m.w-47,m.y+45,15],[m.x+m.w-83,m.y+78,7]]){
    c.lineWidth=.8;for(let i=0;i<6;i++){const a=i*Math.PI/3,ex=x+Math.cos(a)*r,ey=y+Math.sin(a)*r;c.beginPath();c.moveTo(x,y);c.lineTo(ex,ey);c.stroke();for(const f of [.42,.70])for(const side of [-1,1]){const bx=x+Math.cos(a)*r*f,by=y+Math.sin(a)*r*f;c.beginPath();c.moveTo(bx,by);c.lineTo(bx+Math.cos(a+side*.85)*r*.22,by+Math.sin(a+side*.85)*r*.22);c.stroke()}}
  }c.restore();
}
