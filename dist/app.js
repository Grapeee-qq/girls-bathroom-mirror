import {PhotoPoseGate} from './photo-pose.js';
import {bathroomBackgroundReady} from './background.js';
import {MirrorFog} from './fog.js';
import {HandwritingTracker,InferenceCadence} from './tracking.js';
const inferenceCadence=new InferenceCadence();
import {geometry,cover,mapTip,inside,pinchRatio,closedFist,fistEraserDiameter,framePose,distance,paintOperation} from './engine.js';
import {rr,drawRoom,drawDecor,drawReflection,drawGlass,drawVideoEffects,filters} from './scene.js';
const $=s=>document.querySelector(s),scene=$('#scene'),ctx=scene.getContext('2d'),video=$('#video');
const ink=document.createElement('canvas'),ic=ink.getContext('2d'),room=document.createElement('canvas'),rc=room.getContext('2d'),overlay=document.createElement('canvas'),oc=overlay.getContext('2d'),effects=document.createElement('canvas'),ec=effects.getContext('2d'),tailInk=document.createElement('canvas'),tc=tailInk.getContext('2d');
for(const [layer,name] of [[ink,'ink-layer'],[tailInk,'tail-layer'],[effects,'effect-layer'],[overlay,'frame-layer']]){layer.className=name;layer.setAttribute('aria-hidden','true');scene.parentElement.append(layer)}
const fog=new MirrorFog(()=>document.createElement('canvas'));
for(const layer of [fog.canvas,fog.details]){layer.setAttribute('aria-hidden','true');scene.parentElement.append(layer)}
let W=innerWidth,H=innerHeight,D=1,m,operations=[],active=null,mode='paint',color='#b71935',sizeIndex=1,filter='normal';
let roomFullscreen=false;
let stream=null,tracker=null,loadingTracker=false,openingCamera=false,epoch=0,lastVideo=-1,lastDetect=0,trackingBusy=false,workerReady=false,trackerTimer=null,lastResult=0,lastEffects=0;
const motion=new HandwritingTracker(innerWidth);
let handEraseDiameter=null;
let pointer=null,lockedHand=null,gestureDown=false,tip=null,lastPointTime=0,paletteTarget=null,paletteSince=0,paletteLatched=false,swatchRects=[];
const photoPose=new PhotoPoseGate();
let photoArmed=false,holdStarted=0,photoCooldown=0,counting=false,capturing=false,countTimer=null,photoURL=null,captured=null,hintStep=0,hintTimer=null,messageTimer=null,started=false;
const hints=[['挑选你的口红颜色。','指尖移到右侧色块，停留半秒即可选色；鼠标点击也可以。'],['捏合手指，在镜子上画画。','拇指与食指捏合落笔，松开抬笔。鼠标按下拖动也可以。'],['写错了，轻轻擦掉。','切换擦除后握拳移动，或按住鼠标局部擦拭。'],['选择滤镜，拍下这一刻。','点击红色快门，或双手比出 L 形取景框，保持片刻自动倒计时拍照。']];
const brushWidths=[.009,.018,.027];
function status(s,ready=false){const label=$('#status span');if(label.textContent!==s)label.textContent=s;$('#status').classList.toggle('ready',ready)}
function message(s,duration=6500){$('#message').textContent=s;$('#message').hidden=false;clearTimeout(messageTimer);messageTimer=setTimeout(()=>$('#message').hidden=true,duration)}
function end(){if(active?.mode==='paint'&&active.points.length){ic.save();rr(ic,m.x,m.y,m.w,m.h,m.r);ic.clip();paintOperation(ic,active,m,active.points.length-1);ic.restore()}if(m){tc.clearRect(0,0,W,H)}active=null;gestureDown=false;lastPointTime=0}
function resetTracking(){end();motion.reset();handEraseDiameter=null;tip=null;lockedHand=null;resetPalette()}
function paused(){return photoArmed||photoPose.pending||counting||capturing||$('#preview').open||!$('#welcome').hidden}
function updateUndo(){$('#undo').disabled=!operations.length;$('#clear').disabled=!operations.length||operations.at(-1)?.mode==='clear'}
function renderOperations(c,scale=1){c.setTransform(scale,0,0,scale,0,0);c.clearRect(0,0,W,H);c.save();rr(c,m.x,m.y,m.w,m.h,m.r);c.clip();for(const op of operations)paintOperation(c,op,m);c.restore()}
function rebuild(){renderOperations(ic,D);updateUndo()}
function repaintRoom(){
  rc.clearRect(0,0,W,H);
  drawRoom(rc,W,H,m,false,!roomFullscreen);
  ctx.clearRect(0,0,W,H);
  ctx.drawImage(room,0,0,W,H);
  drawReflection(ctx,video,null,m,'normal');
}
function resize(){
  const bounds=scene.getBoundingClientRect(),nextW=bounds.width||innerWidth,nextH=bounds.height||innerHeight,nextD=Math.min(devicePixelRatio||1,2);
  const nextFullscreen=!!document.fullscreenElement;
  if(m&&Math.abs(W-nextW)<.1&&Math.abs(H-nextH)<.1&&D===nextD){
    if(roomFullscreen!==nextFullscreen){roomFullscreen=nextFullscreen;repaintRoom()}
    return;
  }
  resetTracking();W=nextW;motion.width=W;H=nextH;D=nextD;roomFullscreen=nextFullscreen;m=geometry(W,H);
  const root=document.documentElement.style;
  for(const [key,value] of Object.entries({left:m.x,top:m.y,width:m.w,height:m.h,center:m.x+m.w/2,middle:m.y+m.h/2,right:W-m.x-m.w}))root.setProperty('--mirror-'+key,value+'px');
  for(const c of [scene,ink,room,overlay,effects,tailInk]){c.width=Math.round(W*D);c.height=Math.round(H*D)}
  ctx.setTransform(D,0,0,D,0,0);rc.setTransform(D,0,0,D,0,0);repaintRoom();
  Object.assign(video.style,{left:m.x+'px',top:m.y+'px',width:m.w+'px',height:m.h+'px',borderRadius:m.r+'px'});
  tc.setTransform(D,0,0,D,0,0);ec.setTransform(D,0,0,D,0,0);updateLiveFilter();oc.setTransform(D,0,0,D,0,0);drawGlass(oc,m);drawDecor(oc,W,H,m);
  fog.resize(m,D);fog.update(performance.now(),drawFogSource,filter+':'+(stream?video.currentTime:0),{force:true});rebuild();
  swatchRects=[...document.querySelectorAll('.swatch')].map(button=>({button,rect:button.getBoundingClientRect()}));
}
function render(c=ctx,now=performance.now(),inkSource=ink){c.clearRect(0,0,W,H);if(inkSource===ink)c.drawImage(room,0,0,W,H);else drawRoom(c,W,H,m,true,!roomFullscreen);drawReflection(c,video,stream,m,filter,now);fog.update(now,drawFogSource,filter+':'+(stream?video.currentTime:0),{force:true});fog.drawTo(c);c.save();rr(c,m.x,m.y,m.w,m.h,m.r);c.clip();c.drawImage(inkSource,0,0,W,H);c.restore();if(inkSource===ink)c.drawImage(overlay,0,0,W,H);else{drawGlass(c,m);drawDecor(c,W,H,m)}}
// Reuse the same video stream and the shared mirrored cover transform. No gradients per fog frame.
function drawFogSource(c,scale){
  c.save();c.setTransform(scale,0,0,scale,0,0);
  if(stream&&video.readyState>=2){const t=cover(video.videoWidth,video.videoHeight,m);c.save();c.translate(t.x-m.x+video.videoWidth*t.s,t.y-m.y);c.scale(-t.s,t.s);c.filter=filters[filter];c.drawImage(video,0,0);c.restore();c.drawImage(effects,m.x*D,m.y*D,m.w*D,m.h*D,0,0,m.w,m.h)}
  else c.drawImage(scene,m.x*D,m.y*D,m.w*D,m.h*D,0,0,m.w,m.h);
  c.restore();
}
function updateLiveFilter(now=performance.now()){video.style.filter=filters[filter];ec.clearRect(0,0,W,H);ec.save();rr(ec,m.x,m.y,m.w,m.h,m.r);ec.clip();drawVideoEffects(ec,m,filter,now);ec.restore();lastEffects=now}
function dismissHint(){clearTimeout(hintTimer);$('#hint').hidden=true}
function showHint(step=hintStep){hintStep=step%hints.length;$('#hint-step').textContent=`0${hintStep+1} / 04`;$('#hint-text').textContent=hints[hintStep][0];$('#hint-detail').textContent=hints[hintStep][1];$('#hint-next').textContent=hintStep===3?'开始吧':'下一步';$('#hint').hidden=false;clearTimeout(hintTimer);hintTimer=setTimeout(dismissHint,12000)}
function eraserDiameter(source='hand'){return source==='hand'&&handEraseDiameter?handEraseDiameter:m.w*.12}
function begin(p,source){end();active={mode,color,width:mode==='erase'?eraserDiameter(source)/m.w:brushWidths[sizeIndex],seed:Math.floor(Math.random()*1e8),source,points:[]};operations.push(active);append(p,performance.now());started=true;dismissHint()}
function append(p,now){if(!active)return;const prev=active.points.at(-1),point={x:(p.x-m.x)/m.w,y:(p.y-m.y)/m.h,weight:1};if(active.mode==='erase')point.eraseWidth=eraserDiameter(active.source)/m.w;if(prev){const d=Math.hypot((point.x-prev.x)*m.w,(point.y-prev.y)*m.h);if(d<W*.0006&&(active.mode!=='erase'||Math.abs((point.eraseWidth??active.width)-(prev.eraseWidth??active.width))*m.w<1))return;const dt=Math.max(8,now-lastPointTime);point.weight=(prev.weight||1)*.72+Math.max(.88,1.02-Math.min(d/dt,2)*.065)*.28}lastPointTime=now;active.points.push(point);ic.save();rr(ic,m.x,m.y,m.w,m.h,m.r);ic.clip();if(mode==='erase')paintOperation(ic,active,m,active.points.length-1);else if(active.points.length>1)paintOperation(ic,active,m,active.points.length-2,false);ic.restore();if(mode==='paint'){tc.clearRect(0,0,W,H);tc.save();rr(tc,m.x,m.y,m.w,m.h,m.r);tc.clip();paintOperation(tc,active,m,active.points.length-1);tc.restore()}updateUndo()}
function setMode(next){resetTracking();mode=next;for(const id of ['paint','erase']){$('#'+id).classList.toggle('active',id===mode);$('#'+id).setAttribute('aria-pressed',id===mode?'true':'false')}scene.style.cursor=mode==='erase'?'cell':'crosshair';if(!photoArmed)message(mode==='erase'?'擦除模式：握拳移动，或按住鼠标局部擦拭。':'口红模式：捏合落笔，松开抬笔。',3500);dismissHint()}
function updatePhotoUI(){document.body.classList.toggle('photo-mode',photoArmed||counting);$('#photo-guide').hidden=!photoArmed;$('#gesture-photo').setAttribute('aria-pressed',photoArmed?'true':'false');$('#gesture-photo').textContent=photoArmed?'退出手势拍照':'手势拍照';$('#shutter').disabled=counting;$('#hold-progress').style.width='0%'}
function armPhoto(){if(counting||$('#preview').open)return;photoArmed=!photoArmed;resetTracking();holdStarted=0;photoCooldown=performance.now()+700;updatePhotoUI();dismissHint();if(photoArmed&&!stream)message('手势拍照需要摄像头。请打开摄像头；红色快门仍可直接拍照。');else if(photoArmed&&!tracker){message('正在准备手势识别，也可直接点击红色快门。');loadTracker()}}
function cancelCountdown(){clearInterval(countTimer);countTimer=null;counting=false;$('#countdown').hidden=true;photoArmed=false;holdStarted=0;updatePhotoUI();resetTracking()}
function startCountdown(){if(counting||$('#preview').open)return;resetTracking();dismissHint();photoArmed=false;holdStarted=0;counting=true;let left=3;$('#countdown').textContent=left;$('#countdown').hidden=false;updatePhotoUI();countTimer=setInterval(()=>{left--;if(left>0){$('#countdown').textContent=left;return}clearInterval(countTimer);countTimer=null;capture();counting=false;$('#countdown').hidden=true;updatePhotoUI()},1000)}
async function capture(){capturing=true;try{await bathroomBackgroundReady}catch(error){console.error(error);capturing=false;message('背景图片加载失败，请刷新后重试。');return}const photo=document.createElement('canvas');const scale=Math.max(2,Math.min(3,2560/W));photo.width=Math.round(W*scale);photo.height=Math.round(H*scale);const exportInk=document.createElement('canvas');exportInk.width=photo.width;exportInk.height=photo.height;renderOperations(exportInk.getContext('2d'),scale);const c=photo.getContext('2d');c.scale(scale,scale);render(c,performance.now(),exportInk);captured=photo;photo.toBlob(blob=>{if(!blob){capturing=false;message('照片生成失败，请重试。');return}if(photoURL)URL.revokeObjectURL(photoURL);photoURL=URL.createObjectURL(blob);$('#photo-result').src=photoURL;$('#preview').showModal();capturing=false;$('#download').focus();document.body.classList.add('flash');setTimeout(()=>document.body.classList.remove('flash'),350)},'image/png')}
function closePreview(){$('#preview').close();resetTracking();photoCooldown=performance.now()+1000;$('#shutter').focus()}
function handSelection(result){
  const entries=(result.landmarks||[]).map((hand,i)=>({hand,label:result.handedness?.[i]?.[0]?.categoryName||'',wrist:hand[0]}));
  if(!entries.length)return null;
  if(lockedHand){entries.sort((a,b)=>distance(a.wrist,lockedHand.wrist)-distance(b.wrist,lockedHand.wrist));return distance(entries[0].wrist,lockedHand.wrist)<=.35?entries[0]:null}
  return entries.find(e=>mode==='erase'?closedFist(e.hand,video.videoWidth,video.videoHeight):pinchRatio(e.hand,video.videoWidth,video.videoHeight)<.22)||entries[0];
}
function trackHands(result,now){
  if(counting||capturing||$('#preview').open||!$('#welcome').hidden){resetTracking();return}
  const good=framePose(result.landmarks||[],video.videoWidth,video.videoHeight);
  const pose=photoPose.observe(good,now,now>photoCooldown&&pointer===null);
  if(photoArmed||pose.pending||pose.trigger){
    end();motion.reset();tip=null;lockedHand=null;resetPalette();
    $('#hold-progress').style.width=(pose.progress*100)+'%';
    status(pose.pending?'保持取景框姿势，即将拍照…':'等待双手 L 形取景框',pose.pending);
    if(pose.trigger)startCountdown();
    return;
  }
  if(pointer!==null)return;
  const chosen=handSelection(result);
  if(!chosen){const state=motion.miss(now);if(state.expired){if(active?.source==='hand')end();lockedHand=null;tip=null}resetPalette();status(mode==='erase'?'擦除模式 · 正在寻找拳头':'正在寻找手指');return}
  const hand=chosen.hand;lockedHand={label:chosen.label,wrist:hand[0]};
  const fist=mode==='erase'&&closedFist(hand,video.videoWidth,video.videoHeight);if(fist){resetPalette();const measured=fistEraserDiameter(hand,video.videoWidth,video.videoHeight,m);handEraseDiameter=handEraseDiameter===null?measured:handEraseDiameter+(measured-handEraseDiameter)*.35;}
  const ratio=mode==='erase'?(fist?0:1):pinchRatio(hand,video.videoWidth,video.videoHeight);
  const index=mapTip(hand[8],video.videoWidth,video.videoHeight,m);
  if(!fist&&!motion.down&&ratio>.38&&gesturePalette(index,now)){end();motion.reset();tip={...index,down:false,erase:false};return}
  const source=mode==='erase'?{x:(hand[0].x+hand[5].x+hand[9].x+hand[13].x+hand[17].x)/5,y:(hand[0].y+hand[5].y+hand[9].y+hand[13].y+hand[17].y)/5}:hand[8];
  const p=mapTip(source,video.videoWidth,video.videoHeight,m);
  if(!Number.isFinite(p.x)||!Number.isFinite(p.y)){motion.miss(now);return}
  if(!inside(p,m)){resetTracking();status('回到镜面内继续');return}
  if(motion.down||ratio<=.38)resetPalette();
  const state=motion.observe(p,ratio,now);
  if(active?.source==='hand'&&(!state.down||active.handStrokeId!==state.strokeId))end();
  gestureDown=state.down;
  status(mode==='erase'?(state.down?'正在擦拭':'握拳移动擦除'):(state.down?'正在写字':'可以写字'),true);
}
function trackerFailure(error){clearTimeout(trackerTimer);tracker?.terminate();tracker=null;workerReady=false;trackingBusy=false;loadingTracker=false;resetTracking();status('手势识别未就绪 · 鼠标可用');message('手势识别暂未加载成功，请重试识别。鼠标书写、擦除和拍照仍然可用。');$('#retry').hidden=false;console.error('Hand tracking failed',error)}
async function loadTracker(){if(loadingTracker||workerReady)return;loadingTracker=true;status('正在准备手势识别…');$('#retry').hidden=true;try{tracker=new Worker(new URL('./tracker-worker.js',import.meta.url));trackerTimer=setTimeout(()=>trackerFailure('initialization timeout'),45000);tracker.onerror=trackerFailure;tracker.onmessage=({data})=>{if(data.type==='ready'){clearTimeout(trackerTimer);workerReady=true;loadingTracker=false;status(stream?'正在寻找手指':'识别已就绪 · 鼠标可用')}else if(data.type==='result'){trackingBusy=false;if(data.epoch!==epoch||!stream||document.hidden)return;lastResult=performance.now();if(!inferenceCadence.accept(data.now,lastResult)){motion.miss(lastResult);return}motion.config.lossMs=inferenceCadence.lossMs;trackHands(data.result,lastResult)}else if(data.type==='error')trackerFailure(data.message)};tracker.postMessage({type:'init'})}catch(error){trackerFailure(error)}}
// One frame in flight: never queue camera frames or block the animation thread.
async function submitFrame(now){trackingBusy=true;lastVideo=video.currentTime;lastDetect=now;const token=epoch,worker=tracker;try{const frame=await createImageBitmap(video,{resizeWidth:Math.min(640,video.videoWidth),resizeQuality:'low'});if(token!==epoch||worker!==tracker||!stream){frame.close();trackingBusy=false;return}worker.postMessage({type:'frame',frame,now,epoch:token,numHands:photoArmed||photoPose.pending?2:1,writing:motion.down},[frame])}catch(error){trackingBusy=false;if(worker===tracker)trackerFailure(error)}}
function enterMirror(){const first=!$('#welcome').hidden;$('#welcome').hidden=true;if(first&&!started)showHint(0)}
async function openCamera(){if(openingCamera)return;openingCamera=true;const token=++epoch;$('#open').disabled=true;$('#camera').disabled=true;status('正在打开摄像头…');try{if(!navigator.mediaDevices?.getUserMedia)throw new Error('unsupported');const request=navigator.mediaDevices.getUserMedia({video:{width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30,max:30},facingMode:'user'},audio:false});let timer;request.then(media=>{if(token!==epoch)media.getTracks().forEach(t=>t.stop())}).catch(()=>{});const media=await Promise.race([request,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('timeout')),25000)})]).finally(()=>clearTimeout(timer));if(token!==epoch){media.getTracks().forEach(t=>t.stop());return}stream=media;video.srcObject=media;video.hidden=false;await video.play();if(token!==epoch){media.getTracks().forEach(t=>t.stop());return}enterMirror();$('#camera span').textContent='ON';$('#camera').classList.add('on');$('#camera').setAttribute('aria-label','关闭摄像头');media.getVideoTracks()[0].addEventListener('ended',()=>{if(stream===media)stopCamera()},{once:true});lastVideo=-1;lastDetect=0;resetTracking();if(tracker)status('正在寻找手指');else loadTracker()}catch(e){if(token===epoch)++epoch;if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;video.hidden=true}status('摄像头未开启 · 鼠标可用');message(e.name==='NotAllowedError'?'摄像头权限被拒绝。请在浏览器地址栏允许摄像头后重试；也可以先用鼠标体验。':e.name==='NotFoundError'?'没有找到摄像头。连接后重试，或先用鼠标书写、擦除与拍照。':e.message==='timeout'?'摄像头等待超时。请检查浏览器或系统的摄像头权限，再点击摄像头重试。':'无法打开摄像头。请使用 HTTPS 或 localhost，检查摄像头是否被其他程序占用；鼠标体验仍然可用。',10000)}finally{openingCamera=false;$('#open').disabled=false;$('#camera').disabled=false}}
function stopCamera(){++epoch;const old=stream;stream=null;old?.getTracks().forEach(t=>t.stop());video.srcObject=null;video.hidden=true;resetTracking();cancelCountdown();$('#camera span').textContent='OFF';$('#camera').classList.remove('on');$('#camera').setAttribute('aria-label','打开摄像头');status('摄像头已关闭 · 鼠标可用')}
// Exactly one display loop; inference has one frame in flight in the Worker.
function animateHand(now){
  if(pointer!==null||paused())return;
  const state=motion.tick(now);
  if(!state){if(active?.source==='hand')end();tip=null;gestureDown=false;if(motion.expired)lockedHand=null;return}
  tip={...state.point,down:state.down,erase:mode==='erase',diameter:mode==='erase'?eraserDiameter():undefined};gestureDown=state.down;
  if(!state.down){if(active?.source==='hand')end();return}
  if(state.missing||state.releasePending||(mode==='paint'&&!state.writing))return;
  if(!active||active.source!=='hand'||active.handStrokeId!==state.strokeId){begin(mode==='paint'?state.startPoint:state.point,'hand');active.handStrokeId=state.strokeId;if(mode==='paint')append(state.point,now)}
  else append(state.point,now);
}
function loop(now){
  if(roomFullscreen!==!!document.fullscreenElement)resize();
  if(trackingBusy&&now-lastDetect>4000)trackerFailure('frame timeout');
  if(stream&&workerReady&&!trackingBusy&&!document.hidden&&!$('#preview').open&&video.readyState>=2&&video.currentTime!==lastVideo)submitFrame(now);
  if(!counting&&!capturing&&!$('#preview').open&&!photoPose.latched&&lastResult&&now-lastResult>250){photoPose.observe(false,now);holdStarted=0;$('#hold-progress').style.width='0%'}
  animateHand(now);if(filter==='vhs'&&now-lastEffects>83)updateLiveFilter(now);
  if(!document.hidden&&!$('#preview').open)fog.update(now,drawFogSource,filter+':'+(stream?video.currentTime:0),{writing:!!active});
  const el=$('#tip');el.hidden=!tip||paused();if(tip){el.style.left=tip.x+'px';el.style.top=tip.y+'px';el.style.setProperty('--lip-color',color);el.classList.toggle('down',tip.down);el.classList.toggle('eraser',tip.erase);if(tip.erase){el.style.width=(tip.diameter||eraserDiameter('mouse'))+'px';el.style.height=(tip.diameter||eraserDiameter('mouse'))+'px'}else{el.style.width='0';el.style.height='0'}}
  requestAnimationFrame(loop);
}
// Pointer input remains available even without a camera or model.
scene.addEventListener('pointerdown',e=>{if(e.button!==0||photoArmed||counting||capturing||$('#preview').open)return;const p={x:e.clientX,y:e.clientY};if(!inside(p,m))return;enterMirror();pointer=e.pointerId;scene.setPointerCapture(pointer);resetTracking();begin(p,'mouse');e.preventDefault()});
scene.addEventListener('pointermove',e=>{const p={x:e.clientX,y:e.clientY};if(pointer===e.pointerId){if(!inside(p,m)){end();tip=null;return}if(!active)begin(p,'mouse');else for(const sample of (e.getCoalescedEvents?.().length?e.getCoalescedEvents():[e])){const q={x:sample.clientX,y:sample.clientY};if(inside(q,m))append(q,sample.timeStamp)}if(mode==='erase')tip={...p,down:true,erase:true};e.preventDefault()}else if(e.pointerType==='mouse'&&mode==='erase'&&inside(p,m)&&!paused()){tip={...p,down:false,erase:true}}});
function pointerUp(){pointer=null;resetTracking()}scene.addEventListener('pointerup',pointerUp);scene.addEventListener('pointercancel',pointerUp);scene.addEventListener('lostpointercapture',pointerUp);scene.addEventListener('pointerleave',()=>{if(pointer===null)tip=null});window.addEventListener('blur',pointerUp);
$('#open').onclick=openCamera;$('#camera').onclick=()=>stream?stopCamera():openCamera();$('#mouse').onclick=()=>{enterMirror();status('鼠标书写可用');loadTracker()};$('#retry').onclick=loadTracker;$('#paint').onclick=()=>setMode('paint');$('#erase').onclick=()=>setMode('erase');$('#help').onclick=()=>$('#hint').hidden?showHint(0):dismissHint();$('#dismiss').onclick=dismissHint;$('#hint-next').onclick=()=>hintStep===3?dismissHint():showHint(hintStep+1);$('#undo').onclick=()=>{resetTracking();operations.pop();rebuild();dismissHint()};$('#clear').onclick=()=>{resetTracking();operations.push({mode:'clear',points:[]});rebuild();dismissHint();message('已清空镜面，撤销可以找回。',2500)};
function selectColor(b){end();color=b.dataset.color;document.querySelectorAll('.swatch').forEach(s=>{s.classList.toggle('selected',s===b);s.setAttribute('aria-pressed',s===b?'true':'false')});$('#color-name').textContent=b.getAttribute('aria-label');if(mode==='erase')setMode('paint');dismissHint()}
function resetPalette(){if(paletteTarget){paletteTarget.classList.remove('gesture-hover');paletteTarget.style.removeProperty('--dwell')}paletteTarget=null;paletteSince=0;paletteLatched=false}
function gesturePalette(p,now){
  const hit=swatchRects.find(({rect:r})=>p.x>=r.left-8&&p.x<=r.right+8&&p.y>=r.top-3&&p.y<=r.bottom+3)?.button;
  if(!hit){resetPalette();return false}
  if(hit!==paletteTarget){resetPalette();paletteTarget=hit;paletteSince=now;hit.classList.add('gesture-hover')}
  const progress=Math.min(1,(now-paletteSince)/520);hit.style.setProperty('--dwell',progress*360+'deg');
  status(paletteLatched?'已选 '+hit.getAttribute('aria-label'):'停留选色…',true);
  if(progress===1&&!paletteLatched){selectColor(hit);paletteTarget=hit;paletteSince=now-520;paletteLatched=true;hit.classList.add('gesture-hover');hit.style.setProperty('--dwell','360deg');status('已选 '+hit.getAttribute('aria-label'),true)}
  return true;
}
document.querySelectorAll('.swatch').forEach(b=>b.onclick=()=>{resetTracking();selectColor(b)});
$('#size').onclick=()=>{resetTracking();sizeIndex=(sizeIndex+1)%3;const label=['细','中','粗'][sizeIndex];$('#size span:last-child').textContent=label;$('#size').setAttribute('aria-label','笔触粗细：'+label);$('.brush-dot').style.width=[5,9,13][sizeIndex]+'px';$('.brush-dot').style.height=[5,9,13][sizeIndex]+'px';dismissHint()};
document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;updateLiveFilter();document.querySelectorAll('[data-filter]').forEach(s=>{s.classList.toggle('active',s===b);s.setAttribute('aria-pressed',s===b?'true':'false')});dismissHint()});
$('#full').onclick=async()=>{try{document.fullscreenElement?await document.exitFullscreen():await document.documentElement.requestFullscreen()}catch{message('浏览器暂不支持页面全屏，请使用系统的全屏功能。')}};$('#gesture-photo').onclick=armPhoto;$('#shutter').onclick=startCountdown;$('#close-preview').onclick=closePreview;$('#edit').onclick=closePreview;$('#retake').onclick=()=>{closePreview();startCountdown()};$('#preview').addEventListener('cancel',()=>{resetTracking();photoCooldown=performance.now()+1000});$('#download').onclick=()=>{if(!photoURL)return;const a=document.createElement('a');a.href=photoURL;a.download='Girls-Bathroom-'+new Date().toISOString().replace(/[:.]/g,'-')+'.png';a.click()};window.addEventListener('keydown',e=>{if(e.key==='Escape'){if(counting||photoArmed)cancelCountdown();dismissHint()}if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'&&!paused()){e.preventDefault();$('#undo').click()}});let resizeRequest=0;function queueResize(){if(!resizeRequest)resizeRequest=requestAnimationFrame(()=>{resizeRequest=0;resize()})}window.addEventListener('resize',queueResize);document.addEventListener('fullscreenchange',queueResize);window.visualViewport?.addEventListener('resize',queueResize);new ResizeObserver(queueResize).observe(scene.parentElement);document.addEventListener('visibilitychange',()=>{if(document.hidden)stopCamera()});window.addEventListener('pagehide',()=>{stopCamera();tracker?.terminate();if(photoURL)URL.revokeObjectURL(photoURL)});resize();requestAnimationFrame(loop);
