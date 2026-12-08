let photoCorner,framePose,pinchRatio;
let tracker,numHands=1,photoUntil=0,mirrorInput=false,probeAt=-Infinity,lastTimestamp=-Infinity,mirrorCanvas,mirrorContext;
function input(frame,flip){
  if(!flip)return frame;
  if(!mirrorCanvas){mirrorCanvas=new OffscreenCanvas(frame.width,frame.height);mirrorContext=mirrorCanvas.getContext('2d')}
  if(mirrorCanvas.width!==frame.width||mirrorCanvas.height!==frame.height){mirrorCanvas.width=frame.width;mirrorCanvas.height=frame.height}
  mirrorContext.setTransform(-1,0,0,1,frame.width,0);mirrorContext.drawImage(frame,0,0);return mirrorCanvas;
}
function detect(frame,flip,now){
  lastTimestamp=Math.max(now,lastTimestamp+.01);
  const result=tracker.detectForVideo(input(frame,flip),lastTimestamp);
  if(flip){
    result.landmarks=result.landmarks.map(hand=>hand.map(p=>({...p,x:1-p.x})));
    for(const hand of result.handedness||[])for(const category of hand){category.categoryName=category.categoryName==='Left'?'Right':'Left'}
  }
  return result;
}
self.onmessage=async({data})=>{
  if(data.type==='init'){
    try{
      ({photoCorner,framePose,pinchRatio}=await import('./engine.js'));
      const {FilesetResolver,HandLandmarker}=await import('./vendor/vision_bundle.mjs');
      const files=await FilesetResolver.forVisionTasks(new URL('./vendor/',self.location.href).href);
      tracker=await HandLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:new URL('./models/hand_landmarker.task',self.location.href).href,delegate:'CPU'},runningMode:'VIDEO',numHands:1,minHandDetectionConfidence:.62,minTrackingConfidence:.65,minHandPresenceConfidence:.6});
      self.postMessage({type:'ready'});
    }catch(error){self.postMessage({type:'error',message:String(error)})}
  }
  if(data.type==='frame'){
    try{
      // Drawing prioritizes a single tracked hand. Discover the second hand only
      // in an unpinched photo candidate, rather than re-running palm detection on
      // every writing frame just because a second hand is absent.
      const desired=data.numHands===2||data.now<photoUntil?2:1;
      if(desired!==numHands){numHands=desired;await tracker.setOptions({numHands})}
      let result=detect(data.frame,mirrorInput,data.now);
      const pinching=result.landmarks.some(hand=>pinchRatio(hand,data.frame.width,data.frame.height)<.38);
      if(pinching&&data.numHands!==2)photoUntil=0;
      if(!data.writing&&!pinching&&(result.landmarks.length===0||(result.landmarks.length===1&&pinchRatio(result.landmarks[0],data.frame.width,data.frame.height)>.55))&&data.now-probeAt>750){
        probeAt=data.now;photoUntil=data.now+1800;
        if(numHands!==2){numHands=2;await tracker.setOptions({numHands});result=detect(data.frame,mirrorInput,data.now)}
        if(result.landmarks.length<2){
          const alternate=detect(data.frame,!mirrorInput,data.now);
          if(alternate.landmarks.length>result.landmarks.length){mirrorInput=!mirrorInput;result=alternate}
        }
      }
      if(framePose(result.landmarks,data.frame.width,data.frame.height))photoUntil=data.now+1800;
      self.postMessage({type:'result',result,now:data.now,epoch:data.epoch});
    }catch(error){self.postMessage({type:'error',message:String(error)})}
    finally{data.frame.close()}
  }
};
