'use strict';
(() => {
 const $=id=>document.getElementById(id), LIMIT=20*1024*1024, MAX=2048;
 const defaults=()=>({w:100,h:100,x:50,y:50,zoom:100,brightness:100,contrast:100,saturation:100,rotation:0,mirror:false});
 const slots=[0,1].map(()=>({settings:defaults(),image:null,generation:0,busy:false,before:false,frame:0}));let active=0,mode='adjust',tool='brightness';
 const current=()=>slots[active];
 const defs=[['w','Crop width',10,100],['h','Crop height',10,100],['x','Horizontal crop position',0,100],['y','Vertical crop position',0,100],['zoom','Zoom',100,300],['brightness','Brightness',50,150],['contrast','Contrast',50,150],['saturation','Saturation',0,200]];
 const status=(i,s)=>{$('status-'+i).textContent=s;};
 const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
 const fit=(w,h,max)=>{const k=Math.min(1,max/Math.max(w,h));return [Math.max(1,Math.round(w*k)),Math.max(1,Math.round(h*k))];};
 const icons={brightness:'☀',contrast:'◐',saturation:'◉',w:'↔',h:'↕',x:'⇆',y:'⇅',zoom:'⊕',mirror:'⇋',rotation:'↻'};
 const groups={adjust:['brightness','contrast','saturation'],crop:['w','h','x','y','zoom','mirror','rotation']};
 const getDef=()=>defs.find(d=>d[0]===tool);
 function controls(){
  const q=current(), s=q.settings, def=getDef(), enabled=!!q.image&&!q.busy;
  $('photoControls').disabled=!enabled;$('photoSave').disabled=!enabled;$('photoBefore').disabled=!enabled;$('photoReset').disabled=!enabled;
  $('activeLabel').textContent='Editing photo '+(active+1);
  $('photoBefore').textContent=q.before?'Edited':'Original';$('photoBefore').setAttribute('aria-pressed',String(q.before));
  for(let i=0;i<2;i++){$('slot-'+i).classList.toggle('active',i===active);$('select-'+i).setAttribute('aria-pressed',String(i===active));}
  $('adjustTab').setAttribute('aria-pressed',String(mode==='adjust'));$('cropTab').setAttribute('aria-pressed',String(mode==='crop'));
  for(const b of $('toolStrip').children){const key=b.dataset.tool;b.setAttribute('aria-pressed',String(key===tool||(key==='mirror'&&s.mirror)));}
  if(def){$('rangeLabel').textContent=def[1];$('activeRange').min=def[2];$('activeRange').max=def[3];$('activeRange').value=s[tool];$('activeValue').value=s[tool]+'%';}
 }
 function buildTools(){
  $('toolStrip').replaceChildren();
  for(const key of groups[mode]){const b=document.createElement('button');b.type='button';b.className='tool';b.dataset.tool=key;const symbol=document.createElement('span');symbol.className='tool-icon';symbol.textContent=icons[key];symbol.setAttribute('aria-hidden','true');b.append(symbol,document.createTextNode(key==='mirror'?'Mirror':key==='rotation'?'Rotate 90°':defs.find(d=>d[0]===key)[1].replace('Horizontal crop position','Move X').replace('Vertical crop position','Move Y')));b.onclick=()=>{const q=current();if(key==='mirror'){q.settings.mirror=!q.settings.mirror;}else if(key==='rotation'){q.settings.rotation=(q.settings.rotation+90)%360;}else{tool=key;}q.before=false;schedule(active);};$('toolStrip').append(b);}
  controls();
 }
 function activate(i){active=i;controls();}
 function setMode(next){mode=next;tool=next==='adjust'?'brightness':'w';buildTools();}
 $('activeRange').oninput=e=>{const q=current();q.settings[tool]=Number(e.target.value);q.before=false;schedule(active);};
 $('adjustTab').onclick=()=>setMode('adjust');$('cropTab').onclick=()=>setMode('crop');
 for(let i=0;i<2;i++){$('select-'+i).onclick=()=>activate(i);$('preview-'+i).onclick=()=>activate(i);$('file-'+i).onchange=e=>{const f=e.target.files[0];e.target.value='';if(f){activate(i);load(i,f);}};}
 function typeOf(bytes){
  const at=(offset,s)=>Array.from(s).every((v,i)=>bytes[offset+i]===v.charCodeAt(0));
  if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';
  if([137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))return 'image/png';
  if(at(0,'RIFF')&&at(8,'WEBP'))return 'image/webp';
  if(at(4,'ftyp')&&['heic','heix','hevc','hevx','mif1','msf1'].some(s=>at(8,s)))return 'image/heic';
  return null;
 }
 async function load(i,file){
  const q=slots[i],ticket=++q.generation;q.busy=true;controls();status(i,'Opening photo…');let url;
  try{
   const ext=(file.name.split('.').pop()||'').toLowerCase(), types={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',heic:'image/heic',heif:'image/heic'};
   if(!types[ext])throw Error('Unsupported format. Choose JPEG, PNG, WebP or HEIC/HEIF.');
   if(file.size>LIMIT)throw Error('Photo exceeds the 20 MB limit. Choose a smaller file.');
   const mime=typeOf(new Uint8Array(await file.slice(0,32).arrayBuffer()));if(mime!==types[ext])throw Error('The file contents do not match its image extension.');
   if(ticket!==q.generation)return;
   url=URL.createObjectURL(new Blob([file],{type:mime}));const im=new Image();im.src=url;
   try{await im.decode();}catch{throw Error(mime==='image/heic'?'This browser cannot decode this HEIC/HEIF file. Export it as JPEG or PNG.':'The photo could not be decoded. It may be damaged.');}
   if(ticket!==q.generation)return;
   const [w,h]=fit(im.naturalWidth,im.naturalHeight,MAX), next=canvas(w,h);next.getContext('2d').drawImage(im,0,0,w,h);q.image=next;q.settings=defaults();q.before=false;
   status(i,'Opened '+file.name+(w!==im.naturalWidth||h!==im.naturalHeight?' · resized for editing':'')+'.');
  }catch(e){if(ticket===q.generation)status(i,e.message||'Could not open photo.');}
  finally{if(url)URL.revokeObjectURL(url);if(ticket===q.generation){q.busy=false;schedule(i);}}
 }
 function render(q,max,original=false){
  const image=q.image,s=original?defaults():q.settings, z=s.zoom/100, cw=Math.max(1,Math.round(image.width*s.w/100/z)),ch=Math.max(1,Math.round(image.height*s.h/100/z));
  const x=Math.round((image.width-cw)*s.x/100),y=Math.round((image.height-ch)*s.y/100),[w,h]=fit(cw,ch,max), odd=s.rotation%180!==0;
  const c=canvas(odd?h:w,odd?w:h),ctx=c.getContext('2d',{willReadFrequently:true});ctx.translate(c.width/2,c.height/2);ctx.rotate(s.rotation*Math.PI/180);ctx.scale(s.mirror?-1:1,1);ctx.drawImage(image,x,y,cw,ch,-w/2,-h/2,w,h);
  if(s.brightness!==100||s.contrast!==100||s.saturation!==100){const p=ctx.getImageData(0,0,c.width,c.height),d=p.data, b=s.brightness/100,k=s.contrast/100,t=s.saturation/100;for(let i=0;i<d.length;i+=4){const l=.2126*d[i]+.7152*d[i+1]+.0722*d[i+2];for(let j=0;j<3;j++)d[i+j]=((l+(d[i+j]-l)*t)*b-128)*k+128;}ctx.putImageData(p,0,0);}
  return c;
 }
 function schedule(i){controls();const q=slots[i];if(q.frame)return;q.frame=requestAnimationFrame(()=>{q.frame=0;const c=$('preview-'+i);c.hidden=!q.image;$('empty-'+i).hidden=!!q.image;if(!q.image)return;const p=render(q,900,q.before);c.width=p.width;c.height=p.height;c.getContext('2d').drawImage(p,0,0);});}
 $('photoReset').onclick=()=>{const q=current();q.settings=defaults();q.before=false;schedule(active);};
 $('photoBefore').onclick=()=>{const q=current();q.before=!q.before;schedule(active);};
 $('photoSave').onclick=async()=>{const i=active,q=slots[i];if(!q.image||q.busy)return;const ticket=q.generation;q.busy=true;controls();status(i,'Exporting PNG…');try{const c=render(q,MAX),blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));if(ticket!==q.generation)return;if(!blob)throw Error('PNG export failed.');const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='edited-photo-'+(i+1)+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);status(i,'PNG exported · '+c.width+' × '+c.height+' px.');}catch(e){if(ticket===q.generation)status(i,e.message);}finally{if(ticket===q.generation){q.busy=false;controls();}}};
 buildTools();
 const startup=$('startupStatus');
 if(getComputedStyle(document.querySelector('.photo-app')).getPropertyValue('--photo-ui-version').trim()==='431'){startup.hidden=true;}else{startup.textContent='Editor loaded, but the new stylesheet is missing. Reload the page.';}
})();
