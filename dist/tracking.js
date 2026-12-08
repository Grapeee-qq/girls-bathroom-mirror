/** CSS-pixel input state. Defaults are intentionally explicit for device tuning. */
export const TRACKING_DEFAULTS=Object.freeze({fingerAlpha:.45,brushAlpha:.22,pinchStart:.22,pinchEnd:.38,releaseFrames:2,lossMs:250,minMoveRatio:.0006,startMoveRatio:.002,maxReconnectRatio:.35});
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const lerp=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
export class HandwritingTracker{
  constructor(width,options={}){this.config={...TRACKING_DEFAULTS,...options};this.width=width;this.strokeId=0;this.reset()}
  reset(){this.finger=null;this.brush=null;this.acceptedRaw=null;this.lastSeen=null;this.down=false;this.missing=false;this.releaseCount=0;this.expired=false;this.startPoint=null;this.writing=false}
  get minMove(){return this.width*this.config.minMoveRatio}
  observe(point,ratio,now){
    if(!Number.isFinite(point?.x)||!Number.isFinite(point?.y)||!Number.isFinite(ratio))return this.miss(now);
    const c=this.config,gap=this.lastSeen===null?Infinity:now-this.lastSeen;
    // A timeout or implausibly distant return begins a fresh stroke, never a bridge.
    if(this.expired||gap>=c.lossMs||(this.missing&&this.acceptedRaw&&dist(point,this.acceptedRaw)>this.width*c.maxReconnectRatio))this.reset();
    if(!this.missing&&this.acceptedRaw&&dist(point,this.acceptedRaw)>this.width*c.maxReconnectRatio)return this.miss(now);
    this.lastSeen=now;this.missing=false;this.expired=false;
    // Compare against the last accepted raw location, so small intentional motion accumulates.
    if(!this.acceptedRaw||dist(point,this.acceptedRaw)>=this.minMove)this.acceptedRaw={...point};
    // Keep smoothing time roughly constant when inference slows down, rather
    // than retaining 55% of the old position for every long-delayed sample.
    const alpha=Number.isFinite(gap)&&gap>50?1-Math.pow(1-c.fingerAlpha,gap/(1000/30)):c.fingerAlpha;
    this.finger=this.finger?lerp(this.finger,this.acceptedRaw,alpha):{...this.acceptedRaw};
    if(!this.brush)this.brush={...this.finger};
    if(!this.down){this.releaseCount=0;if(ratio<c.pinchStart){
      // A new pinch must never draw the smoothing catch-up from the hover path.
      this.down=true;this.strokeId++;this.startPoint={...point};this.writing=false;
      this.acceptedRaw={...point};this.finger={...point};this.brush={...point};
    }}
    else if(ratio>c.pinchEnd){if(++this.releaseCount>=c.releaseFrames){this.down=false;this.releaseCount=0;this.writing=false}}
    else this.releaseCount=0;
    if(this.down&&!this.releaseCount&&this.startPoint&&dist(this.finger,this.startPoint)>=Math.max(2,this.width*c.startMoveRatio))this.writing=true;
    return this.state();
  }
  miss(now){this.missing=true;this.releaseCount=0;this.expire(now);return this.state()}
  expire(now){if(this.lastSeen!==null&&now-this.lastSeen>=this.config.lossMs){this.down=false;this.expired=true;this.releaseCount=0;this.writing=false}}
  tick(now){this.expire(now);if(!this.brush||this.expired)return null;
    // Freeze at the last measured position during an occlusion. No guessed trajectory.
    if(!this.missing)this.brush=lerp(this.brush,this.finger,this.config.brushAlpha);
    return this.state();
  }
  state(){return{point:this.brush?{...this.brush}:null,down:this.down,missing:this.missing,releasePending:this.releaseCount>0,expired:this.expired,writing:this.writing,startPoint:this.startPoint?{...this.startPoint}:null,strokeId:this.strokeId}}
}

// There is only one inference in flight. A slow latest result is still useful;
// reserve rejection for genuinely stalled frames, not ordinary CPU variation.
export class InferenceCadence {
  constructor(){this.last=null;this.interval=33;this.lossMs=250}
  accept(sentAt,now){
    const age=now-sentAt;
    if(!Number.isFinite(age)||age<0||age>650)return false;
    if(this.last!==null)this.interval=this.interval*.65+Math.min(400,now-this.last)*.35;
    this.last=now;
    this.lossMs=Math.min(650,Math.max(250,this.interval*2.5,age*1.5));
    return true;
  }
}
