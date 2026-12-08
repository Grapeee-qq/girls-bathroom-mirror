// CSS preview and exported photos share the exact same cover crop: left / top.
const image = typeof Image === 'undefined' ? null : new Image();
export const bathroomBackgroundReady = image ? new Promise((resolve,reject)=>{
  image.onload=()=>resolve(image);
  image.onerror=()=>reject(new Error('Bathroom background could not be loaded'));
  image.src=new URL('./assets/bathroom-wine-christmas.png',import.meta.url).href;
}) : Promise.resolve(null);
// Keep a loading error observable even before the first photo is requested.
bathroomBackgroundReady.catch(error=>console.error(error));
export function drawPhotoBackground(c,W,H){
  if(!image?.complete||!image.naturalWidth)throw new Error('Bathroom background is not ready');
  const scale=Math.max(W/image.naturalWidth,H/image.naturalHeight);
  c.drawImage(image,0,0,image.naturalWidth*scale,image.naturalHeight*scale);
  // Match the CSS farthest-corner ellipse, below the mirror, ink and controls.
  c.save();c.translate(W/2,H/2);c.scale(W/Math.SQRT2,H/Math.SQRT2);
  const shade=c.createRadialGradient(0,0,0,0,0,1);
  shade.addColorStop(.4,'rgba(8,3,6,0)');
  shade.addColorStop(.7,'rgba(8,3,6,.055)');
  shade.addColorStop(1,'rgba(8,3,6,.20)');
  c.fillStyle=shade;c.fillRect(-Math.SQRT1_2,-Math.SQRT1_2,Math.SQRT2,Math.SQRT2);c.restore();
}
