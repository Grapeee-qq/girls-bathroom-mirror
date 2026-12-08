// A held pose triggers once. Release for 500 ms before another photo is possible.
export class PhotoPoseGate {
  constructor(){this.clear()}
  clear(){this.since=null;this.lastGood=null;this.samples=0;this.latched=false;this.released=null;this.pending=false}
  observe(good,now,eligible=true){
    if(this.latched){
      if(good)this.released=null;
      else if(this.released===null)this.released=now;
      else if(now-this.released>=500)this.clear();
      return {pending:false,trigger:false,progress:0};
    }
    if(!eligible){this.since=null;this.lastGood=null;this.samples=0;this.pending=false;return {pending:false,trigger:false,progress:0}}
    if(good){
      if(this.since===null||this.lastGood===null||now-this.lastGood>180){this.since=now;this.samples=0}
      this.lastGood=now;this.samples++;this.pending=true;
      const progress=Math.min(1,(now-this.since)/850);
      if(progress>=1&&this.samples>=4){this.latched=true;this.pending=false;return {pending:false,trigger:true,progress:1}}
      return {pending:true,trigger:false,progress};
    }
    if(this.lastGood!==null&&now-this.lastGood<=180)return {pending:true,trigger:false,progress:Math.min(1,(this.lastGood-this.since)/850)};
    this.since=null;this.lastGood=null;this.samples=0;this.pending=false;
    return {pending:false,trigger:false,progress:0};
  }
}
