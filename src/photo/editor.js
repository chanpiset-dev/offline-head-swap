'use strict';
(() => {
 const $=id=>document.getElementById(id), LIMIT=20*1024*1024, MAX=2048;
 const defaults=()=>({w:100,h:100,x:50,y:50,zoom:100,brightness:100,contrast:100,saturation:100,rotation:0,mirror:false});
 let settings=defaults(), image=null, generation=0, busy=false, before=false, frame=0;
 const defs=[['w','Crop width',10,100],['h','Crop height',10,100],['x','Horizontal crop position',0,100],['y','Vertical crop position',0,100],['zoom','Zoom',100,300],['brightness','Brightness',50,150],['contrast','Contrast',50,150],['saturation','Saturation',0,200]];
 const status=s=>{$('photoStatus').textContent=s;};
 const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
 const fit=(w,h,max)=>{const k=Math.min(1,max/Math.max(w,h));return [Math.max(1,Math.round(w*k)),Math.max(1,Math.round(h*k))];};
 function controls(){
  $('photoControls').disabled=!image||busy;$('photoSave').disabled=!image||busy;$('photoBefore').disabled=!image||busy;
  $('photoBefore').textContent=before?'Show edited':'Show original';$('photoBefore').setAttribute('aria-pressed',String(before));$('photoMirror').setAttribute('aria-pressed',String(settings.mirror));
  for(const [key] of defs){$('p-'+key).value=settings[key];$('v-'+key).value=settings[key]+'%';}
 }
 for(const [i,[key,label,min,max]] of defs.entries()){
  const d=document.createElement('div');d.innerHTML='<label for="p-'+key+'">'+label+' <output id="v-'+key+'"></output></label><input id="p-'+key+'" type="range" min="'+min+'" max="'+max+'" step="1">';$(i<5?'cropControls':'colorControls').append(d);
  $('p-'+key).oninput=e=>{settings[key]=Number(e.target.value);before=false;schedule();};
 }
 function typeOf(bytes){
  const at=(offset,s)=>Array.from(s).every((v,i)=>bytes[offset+i]===v.charCodeAt(0));
  if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';
  if([137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))return 'image/png';
  if(at(0,'RIFF')&&at(8,'WEBP'))return 'image/webp';
  if(at(4,'ftyp')&&['heic','heix','hevc','hevx','mif1','msf1'].some(s=>at(8,s)))return 'image/heic';
  return null;
 }
 async function load(file){
  const ticket=++generation;busy=true;controls();status('Opening photo…');let url;
  try{
   const ext=(file.name.split('.').pop()||'').toLowerCase(), types={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',heic:'image/heic',heif:'image/heic'};
   if(!types[ext])throw Error('Unsupported format. Choose JPEG, PNG, WebP or HEIC/HEIF.');
   if(file.size>LIMIT)throw Error('Photo exceeds the 20 MB limit. Choose a smaller file.');
   const mime=typeOf(new Uint8Array(await file.slice(0,32).arrayBuffer()));if(mime!==types[ext])throw Error('The file contents do not match its image extension.');
   if(ticket!==generation)return;
   url=URL.createObjectURL(new Blob([file],{type:mime}));const im=new Image();im.src=url;
   try{await im.decode();}catch{throw Error(mime==='image/heic'?'This browser cannot decode this HEIC/HEIF file. Export it as JPEG or PNG.':'The photo could not be decoded. It may be damaged.');}
   if(ticket!==generation)return;
   const [w,h]=fit(im.naturalWidth,im.naturalHeight,MAX), next=canvas(w,h);next.getContext('2d').drawImage(im,0,0,w,h);image=next;settings=defaults();before=false;
   status('Opened '+file.name+(w!==im.naturalWidth||h!==im.naturalHeight?' · resized for editing':'')+'.');
  }catch(e){if(ticket===generation)status(e.message||'Could not open photo.');}
  finally{if(url)URL.revokeObjectURL(url);if(ticket===generation){busy=false;schedule();}}
 }
 function render(max,original=false){
  const s=original?defaults():settings, z=s.zoom/100, cw=Math.max(1,Math.round(image.width*s.w/100/z)),ch=Math.max(1,Math.round(image.height*s.h/100/z));
  const x=Math.round((image.width-cw)*s.x/100),y=Math.round((image.height-ch)*s.y/100),[w,h]=fit(cw,ch,max), odd=s.rotation%180!==0;
  const c=canvas(odd?h:w,odd?w:h),ctx=c.getContext('2d',{willReadFrequently:true});ctx.translate(c.width/2,c.height/2);ctx.rotate(s.rotation*Math.PI/180);ctx.scale(s.mirror?-1:1,1);ctx.drawImage(image,x,y,cw,ch,-w/2,-h/2,w,h);
  if(s.brightness!==100||s.contrast!==100||s.saturation!==100){const p=ctx.getImageData(0,0,c.width,c.height),d=p.data, b=s.brightness/100,k=s.contrast/100,t=s.saturation/100;for(let i=0;i<d.length;i+=4){const l=.2126*d[i]+.7152*d[i+1]+.0722*d[i+2];for(let j=0;j<3;j++)d[i+j]=((l+(d[i+j]-l)*t)*b-128)*k+128;}ctx.putImageData(p,0,0);}
  return c;
 }
 function schedule(){controls();if(frame)return;frame=requestAnimationFrame(()=>{frame=0;const c=$('photoCanvas');c.hidden=!image;if(!image)return;const p=render(900,before);c.width=p.width;c.height=p.height;c.getContext('2d').drawImage(p,0,0);$('photoDimensions').textContent=(before?'Original working image: ':'Edited preview: ')+p.width+' × '+p.height+' px';});}
 $('photoFile').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)load(f);};
 $('photoMirror').onclick=()=>{settings.mirror=!settings.mirror;before=false;schedule();};$('photoRotate').onclick=()=>{settings.rotation=(settings.rotation+90)%360;before=false;schedule();};$('photoReset').onclick=()=>{settings=defaults();before=false;schedule();};$('photoBefore').onclick=()=>{before=!before;schedule();};
 $('photoSave').onclick=async()=>{if(!image||busy)return;const ticket=generation;busy=true;controls();status('Exporting PNG…');try{const c=render(MAX),blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));if(ticket!==generation)return;if(!blob)throw Error('PNG export failed.');const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='edited-photo.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);status('PNG exported · '+c.width+' × '+c.height+' px.');}catch(e){if(ticket===generation)status(e.message);}finally{if(ticket===generation){busy=false;controls();}}};
 controls();
})();
