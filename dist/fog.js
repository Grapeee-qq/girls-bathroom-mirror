/** Mirror-local condensation. No camera ownership, DOM events, or animation loop. */
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
function hash(x,y,seed){let n=Math.imul(x,374761393)^Math.imul(y,668265263)^seed;n=Math.imul(n^(n>>>13),1274126177);return((n^(n>>>16))>>>0)/4294967295}
function noise(x,y,seed){const i=Math.floor(x),j=Math.floor(y),u=smooth(x-i),v=smooth(y-j);return(hash(i,j,seed)*(1-u)+hash(i+1,j,seed)*u)*(1-v)+(hash(i,j+1,seed)*(1-u)+hash(i+1,j+1,seed)*u)*v}
function fbm(x,y,seed){return noise(x,y,seed)*.55+noise(x*2.13,y*2.13,seed+3)*.29+noise(x*4.7,y*4.7,seed+7)*.16}
const corners=[
  {x:-.015,y:.006,rx:.245,ry:.31,a:.235,seed:31},
  {x:1.013,y:-.008,rx:.285,ry:.35,a:.34,seed:59},
  {x:-.005,y:1.015,rx:.265,ry:.30,a:.26,seed:83},
  {x:1.018,y:1.008,rx:.30,ry:.37,a:.35,seed:109}
];
/** Deterministic concentration; asymmetric warped envelopes + multi-scale vapor. */
export function fogDensity(u,v){
  const coarse=fbm(u*9.5,v*8.2,19),fine=noise(u*54,v*46,271);
  const wx=(noise(u*7,v*6,47)-.5)*.04,wy=(noise(u*6,v*8,73)-.5)*.045;
  let alpha=0;
  for(const q of corners){
    const x=(u+wx-q.x)/q.rx,y=(v+wy-q.y)/q.ry;
    const d=Math.hypot(x,y),base=1-smooth((d-.04)/1.03);
    // Two diffuse vapor patches modulate the boundary, not four circular disks.
    const cloud=noise(u*18+q.seed,v*15-q.seed,q.seed);
    const value=q.a*Math.pow(base,1.15)*(.69+coarse*.42+cloud*.17);
    alpha=1-(1-alpha)*(1-value);
  }
  const edge=Math.min(u,1-u,v*.85,(1-v)*.85);
  alpha+=Math.exp(-Math.max(0,edge)/.009)*.018*(.65+coarse*.35);
  alpha*=.94+fine*.06;
  return alpha<.012?0:Math.min(.35,alpha);
}
export class MirrorFog{
  constructor(makeCanvas){
    this.makeCanvas=makeCanvas;
    for(const key of ['map','variant','mask','raw','padded','blurred','canvas','details'])this[key]=makeCanvas();
    this.contexts={};for(const key of ['map','variant','mask','raw','padded','blurred','canvas','details'])this.contexts[key]=this[key].getContext('2d');
    this.nativeBlur=typeof this.contexts.blurred.filter==='string';
    this.lastSource=-Infinity;this.lastMask=-Infinity;this.sourceKey=null;this.lastCost=0;this.adaptiveInterval=100;this.frames=0;
  }
  resize(m,dpr){
    this.m={...m};this.dpr=Math.min(2,Math.max(1,dpr),Math.sqrt(4_000_000/(m.w*m.h)));
    this.workScale=Math.min(this.dpr*.5,(this.nativeBlur?768:320)/m.w);
    this.workScale=Math.max(.12,this.workScale);this.blurCss=14;this.nativeFilter=`blur(${this.blurCss*this.workScale}px) brightness(1.09) contrast(.87)`;this.pad=Math.ceil(this.blurCss*this.workScale*3);
    const w=Math.max(1,Math.ceil(m.w*this.workScale)),h=Math.max(1,Math.ceil(m.h*this.workScale));
    for(const key of ['raw','blurred']){this[key].width=w;this[key].height=h}
    this.padded.width=w+this.pad*2;this.padded.height=h+this.pad*2;
    for(const key of ['canvas','details']){this[key].width=Math.ceil(m.w*this.dpr);this[key].height=Math.ceil(m.h*this.dpr)}
    const mapScale=Math.min(.55,640/m.w,640/m.h),mw=Math.max(1,Math.ceil(m.w*mapScale)),mh=Math.max(1,Math.ceil(m.h*mapScale));
    for(const key of ['map','variant','mask']){this[key].width=mw;this[key].height=mh}
    const base=this.contexts.map.createImageData(mw,mh),other=this.contexts.variant.createImageData(mw,mh);
    let visible=0,centerMax=0;const quadrants=[0,0,0,0],counts=[0,0,0,0];
    for(let y=0;y<mh;y++)for(let x=0;x<mw;x++){
      const u=(x+.5)/mw,v=(y+.5)/mh,a=fogDensity(u,v),i=(y*mw+x)*4;
      const nearX=Math.max(m.r*mapScale,Math.min(mw-m.r*mapScale,x)),nearY=Math.max(m.r*mapScale,Math.min(mh-m.r*mapScale,y));
      const inRim=Math.hypot(x-nearX,y-nearY)<=m.r*mapScale;
      const alpha=inRim?a:0;for(const data of [base.data,other.data]){data[i]=255;data[i+1]=255;data[i+2]=255}
      base.data[i+3]=Math.round(alpha*255);other.data[i+3]=Math.round(alpha*(.975+.025*noise(u*16,v*14,417))*255);
      if(alpha>.015)visible++;if(u>.25&&u<.75&&v>.2&&v<.8)centerMax=Math.max(centerMax,alpha);
      if((u<.1||u>.9)&&(v<.1||v>.9)){const q=(v>.5?2:0)+(u>.5?1:0);quadrants[q]+=alpha;counts[q]++}
    }
    this.contexts.map.putImageData(base,0,0);this.contexts.variant.putImageData(other,0,0);
    this.stats={clearFraction:1-visible/(mw*mh),centerMax,cornerMeans:quadrants.map((a,i)=>a/counts[i]),mapWidth:mw,mapHeight:mh};
    this.lastSource=-Infinity;this.lastMask=-Infinity;this.sourceKey=null;
    this.buildDetails();this.buildKernel();
    for(const element of [this.canvas,this.details])if(element.style)Object.assign(element.style,{position:'absolute',left:m.x+'px',top:m.y+'px',width:m.w+'px',height:m.h+'px',pointerEvents:'none',zIndex:'2'});
  }
  buildKernel(){
    if(this.nativeBlur){this.kernel=null;this.gaussianBuffer=null;return}
    const sigma=this.blurCss*this.workScale,r=Math.ceil(sigma*2.5);this.radius=r;this.kernel=new Float32Array(r*2+1);let sum=0;
    for(let i=-r;i<=r;i++){const n=Math.exp(-(i*i)/(2*sigma*sigma));this.kernel[i+r]=n;sum+=n}for(let i=0;i<this.kernel.length;i++)this.kernel[i]/=sum;
    const length=this.raw.width*this.raw.height*4;this.gaussianBuffer=new Float32Array(length);
  }
  buildDetails(){
    const c=this.contexts.details,m=this.m,d=this.dpr;c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,m.w,m.h);c.save();c.beginPath();c.roundRect(0,0,m.w,m.h,m.r);c.clip();
    let seed=7381;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
    for(let i=0;i<380;i++){
      const u=rnd(),v=rnd(),a=fogDensity(u,v);if(a<.035||rnd()>a*2.2)continue;
      const x=u*m.w,y=v*m.h,r=.35+rnd()*1.25,stretch=1.1+rnd()*.45;
      c.fillStyle='#171d2524';c.beginPath();c.ellipse(x,y,r,r*stretch,0,0,Math.PI*2);c.fill();
      c.strokeStyle='#f2e6de65';c.lineWidth=.4;c.beginPath();c.ellipse(x-.1,y-.2,r*.85,r*stretch,0,Math.PI*.85,Math.PI*1.75);c.stroke();
      c.fillStyle='#fff2e687';c.fillRect(x-r*.28,y-r*.55,.35,.55);
      if(r>1.05&&rnd()>.72){const length=3+rnd()*15;c.strokeStyle='#e9dfd626';c.lineWidth=.65;c.beginPath();c.moveTo(x,y);c.bezierCurveTo(x-.7,y+length*.3,x+1,y+length*.6,x+.3,y+length);c.stroke()}
    }
    for(let i=0;i<2800;i++){
      const u=rnd(),v=rnd(),a=fogDensity(u,v);if(a<.045||rnd()>a)continue;
      c.fillStyle=rnd()>.5?'#dce2df1a':'#1d242619';c.fillRect(u*m.w,v*m.h,.35+rnd()*.4,.3+rnd()*.35);
    }c.restore();
  }
  updateMask(now){
    const c=this.contexts.mask,t=(Math.sin(now/22000)+1)*.5;c.clearRect(0,0,this.mask.width,this.mask.height);
    c.globalCompositeOperation='source-over';c.globalAlpha=1-t;c.drawImage(this.map,0,0);c.globalCompositeOperation='lighter';c.globalAlpha=t;c.drawImage(this.variant,0,0);c.globalCompositeOperation='source-over';c.globalAlpha=1;this.lastMask=now;
  }
  blurSource(paintSource){
    const w=this.raw.width,h=this.raw.height,p=this.pad,c=this.contexts.raw;
    c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,w,h);paintSource(c,this.workScale);
    const pc=this.contexts.padded;pc.clearRect(0,0,this.padded.width,this.padded.height);pc.drawImage(this.raw,p,p);
    // Clamp samples outside the mirror to its edge before Gaussian blur.
    pc.drawImage(this.raw,0,0,w,1,p,0,w,p);pc.drawImage(this.raw,0,h-1,w,1,p,p+h,w,p);
    pc.drawImage(this.raw,0,0,1,h,0,p,p,h);pc.drawImage(this.raw,w-1,0,1,h,p+w,p,p,h);
    for(const [sx,sy,dx,dy] of [[0,0,0,0],[w-1,0,p+w,0],[0,h-1,0,p+h],[w-1,h-1,p+w,p+h]])pc.drawImage(this.raw,sx,sy,1,1,dx,dy,p,p);
    const b=this.contexts.blurred;b.clearRect(0,0,w,h);
    if(this.nativeBlur){b.filter=this.nativeFilter;b.drawImage(this.padded,-p,-p);b.filter='none'}
    else this.gaussianFallback();
    b.globalAlpha=.2;b.fillStyle='#eee6d9';b.fillRect(0,0,w,h);b.globalAlpha=1;
  }
  gaussianFallback(){
    const w=this.raw.width,h=this.raw.height,image=this.contexts.raw.getImageData(0,0,w,h),data=image.data,tmp=this.gaussianBuffer,r=this.radius,k=this.kernel;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++)for(let ch=0;ch<3;ch++){let value=0;for(let t=-r;t<=r;t++)value+=data[(y*w+clamp(x+t,0,w-1))*4+ch]*k[t+r];tmp[(y*w+x)*4+ch]=value}
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;for(let ch=0;ch<3;ch++){let value=0;for(let t=-r;t<=r;t++)value+=tmp[(clamp(y+t,0,h-1)*w+x)*4+ch]*k[t+r];data[i+ch]=clamp((value*1.09-127.5)*.87+127.5,0,255)}data[i+3]=255}
    this.contexts.blurred.putImageData(image,0,0);
  }
  update(now,paintSource,key,{force=false,writing=false}={}){
    if(!this.m)return false;
    const interval=writing?Math.max(160,this.adaptiveInterval):this.adaptiveInterval;
    const sourceChanged=force||(key!==this.sourceKey&&now-this.lastSource>=interval),maskChanged=force||now-this.lastMask>=500;
    if(!sourceChanged&&!maskChanged)return false;
    const start=performance.now();if(maskChanged)this.updateMask(now);
    if(sourceChanged){this.blurSource(paintSource);this.sourceKey=key;this.lastSource=now;this.frames++}
    const c=this.contexts.canvas;c.clearRect(0,0,this.canvas.width,this.canvas.height);c.drawImage(this.blurred,0,0,this.canvas.width,this.canvas.height);
    c.globalCompositeOperation='destination-in';c.drawImage(this.mask,0,0,this.canvas.width,this.canvas.height);c.globalCompositeOperation='source-over';
    this.lastCost=performance.now()-start;
    if(this.lastCost>8)this.adaptiveInterval=Math.min(220,this.adaptiveInterval+20);
    else if(this.lastCost<4)this.adaptiveInterval=Math.max(100,this.adaptiveInterval-1);
    return true;
  }
  drawTo(c){const m=this.m;c.drawImage(this.canvas,m.x,m.y,m.w,m.h);c.drawImage(this.details,m.x,m.y,m.w,m.h)}
}
