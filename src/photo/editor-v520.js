'use strict';
(() => {
 const $=id=>document.getElementById(id), MAX=2048;
 const defaults=()=>({w:100,h:100,x:50,y:50,zoom:100,brightness:100,contrast:100,saturation:100,rotation:0,angle:0,mirror:false,mirrorY:false});
 const slots=[0,1].map(()=>({settings:defaults(),image:null,generation:0,busy:false,before:false,frame:0,undo:[],redo:[]}));let active=0,mode='adjust',tool='brightness';
 const current=()=>slots[active];
 const defs=[['w','Crop width',10,100],['h','Crop height',10,100],['x','Horizontal crop position',0,100],['y','Vertical crop position',0,100],['zoom','Zoom',100,300],['brightness','Brightness',50,150],['contrast','Contrast',50,150],['saturation','Saturation',0,200],['angle','Fine rotation',-45,45]];
 const status=(i,s)=>{$('status-'+i).textContent=s;};
 const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
 const fit=(w,h,max)=>{const k=Math.min(1,max/Math.max(w,h));return [Math.max(1,Math.round(w*k)),Math.max(1,Math.round(h*k))];};
 const icons={brightness:'☼',contrast:'◐',saturation:'◉',w:'↔',h:'↕',x:'⇆',y:'⇅',zoom:'⊕',angle:'∠'};
 const groups={adjust:['brightness','contrast','saturation'],crop:['w','h','x','y','zoom'],transform:['angle']};
 const record=q=>{q.undo.push({...q.settings});if(q.undo.length>60)q.undo.shift();q.redo=[];};
 function change(i,patch){const q=slots[i];if(!q.image||q.busy)return;const next={...q.settings,...patch};if(JSON.stringify(next)===JSON.stringify(q.settings))return;record(q);q.settings=next;q.before=false;schedule(i);}
 function history(i,from,to){const q=slots[i];if(!q.image||q.busy||!q[from].length)return;q[to].push({...q.settings});q.settings=q[from].pop();q.before=false;schedule(i);}
 function format(key,v){return v+(key==='angle'?'°':'%');}
 const getDef=()=>defs.find(d=>d[0]===tool);
 function controls(){
  const q=current(), s=q.settings, def=getDef(), enabled=!!q.image&&!q.busy;
  $('photoControls').disabled=!enabled;$('photoSave').disabled=!enabled;$('photoBefore').disabled=!enabled;$('photoReset').disabled=!enabled;$('photoUndo').disabled=!enabled||!q.undo.length;$('photoRedo').disabled=!enabled||!q.redo.length;
  $('activeLabel').textContent='Editing photo '+(active+1);
  $('photoBefore').textContent=q.before?'Edited':'Original';$('photoBefore').setAttribute('aria-pressed',String(q.before));
  for(let i=0;i<2;i++){const p=slots[i];$('slot-'+i).classList.toggle('active',i===active);$('select-'+i).setAttribute('aria-pressed',String(i===active));for(const id of ['flip-x-','flip-y-','rotate-'])$(id+i).disabled=!p.image||p.busy;$('flip-x-'+i).setAttribute('aria-pressed',String(p.settings.mirror));$('flip-y-'+i).setAttribute('aria-pressed',String(p.settings.mirrorY));}
  $('adjustTab').setAttribute('aria-pressed',String(mode==='adjust'));$('cropTab').setAttribute('aria-pressed',String(mode==='crop'));$('transformTab').setAttribute('aria-pressed',String(mode==='transform'));
  for(const b of $('photoToolStrip').children){const key=b.dataset.tool;b.setAttribute('aria-pressed',String(key===tool));}
  if(def){const r=$('activeRange');$('rangeLabel').textContent=def[1];for(const [k,v] of [['min',def[2]],['max',def[3]],['now',s[tool]],['text',format(tool,s[tool])],['disabled',!enabled]])r.setAttribute('aria-value'+k,String(v));r.removeAttribute('aria-valuedisabled');r.setAttribute('aria-disabled',String(!enabled));r.tabIndex=enabled?0:-1;r.style.setProperty('--tick-offset',(-s[tool]*5)+'px');$('activeValue').textContent=format(tool,s[tool]);}
 }
 function buildTools(){
  $('photoToolStrip').replaceChildren();
  for(const key of groups[mode]){const b=document.createElement('button');b.type='button';b.className='tool';b.dataset.tool=key;const symbol=document.createElement('span');symbol.className='tool-icon';symbol.textContent=icons[key];symbol.setAttribute('aria-hidden','true');b.append(symbol,document.createTextNode(key==='mirror'?'Mirror':key==='rotation'?'Rotate 90°':defs.find(d=>d[0]===key)[1].replace('Horizontal crop position','Move X').replace('Vertical crop position','Move Y')));b.onclick=()=>{const q=current();tool=key;q.before=false;schedule(active);};$('photoToolStrip').append(b);}
  controls();
 }
 function activate(i){active=i;controls();schedule(i);}
 function setMode(next){mode=next;tool=next==='adjust'?'brightness':next==='crop'?'w':'angle';buildTools();}
 const ruler=$('activeRange');let drag=null;
 function rulerValue(v){const d=getDef();return Math.max(d[2],Math.min(d[3],Math.round(v)));}
 ruler.addEventListener('pointerdown',e=>{const q=current();if(!q.image||q.busy||drag||e.button!==0)return;drag={id:e.pointerId,i:active,key:tool,start:e.clientX,value:q.settings[tool],recorded:false};ruler.setPointerCapture(e.pointerId);e.preventDefault();});
 ruler.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id||drag.i!==active||drag.key!==tool)return;const q=current();if(q.busy)return;const v=rulerValue(drag.value+(drag.start-e.clientX)/5);if(v===q.settings[tool])return;if(!drag.recorded){record(q);drag.recorded=true;}q.settings[tool]=v;q.before=false;schedule(active);});
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])ruler.addEventListener(ev,e=>{if(drag&&drag.id===e.pointerId)drag=null;});
 ruler.addEventListener('keydown',e=>{const q=current(),d=getDef();if(!q.image||q.busy)return;const v=q.settings[tool],map={ArrowLeft:v-1,ArrowDown:v-1,ArrowRight:v+1,ArrowUp:v+1,PageDown:v-10,PageUp:v+10,Home:d[2],End:d[3]};if(!(e.key in map))return;e.preventDefault();change(active,{[tool]:rulerValue(map[e.key])});});
 $('adjustTab').onclick=()=>setMode('adjust');$('cropTab').onclick=()=>setMode('crop');$('transformTab').onclick=()=>setMode('transform');
 for(let i=0;i<2;i++){const q=slots[i];$('flip-x-'+i).onclick=()=>{activate(i);change(i,{mirror:!q.settings.mirror});};$('flip-y-'+i).onclick=()=>{activate(i);change(i,{mirrorY:!q.settings.mirrorY});};$('rotate-'+i).onclick=()=>{activate(i);change(i,{rotation:(q.settings.rotation+90)%360});};$('select-'+i).onclick=()=>activate(i);$('preview-'+i).onclick=()=>activate(i);$('file-'+i).onchange=e=>{const f=e.target.files[0];e.target.value='';if(f){activate(i);load(i,f);}};}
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
   const mime=typeOf(new Uint8Array(await file.slice(0,32).arrayBuffer()));if(mime!==types[ext])throw Error('The file contents do not match its image extension.');
   if(ticket!==q.generation)return;
   url=URL.createObjectURL(new Blob([file],{type:mime}));const im=new Image();im.src=url;
   try{await im.decode();}catch{throw Error(mime==='image/heic'?'This browser cannot decode this HEIC/HEIF file. Export it as JPEG or PNG.':'The photo could not be decoded. It may be damaged or exceed available browser memory.');}
   if(ticket!==q.generation)return;
   const [w,h]=fit(im.naturalWidth,im.naturalHeight,MAX), next=canvas(w,h);next.getContext('2d').drawImage(im,0,0,w,h);q.image=next;q.settings=defaults();q.undo=[];q.redo=[];q.before=false;
   status(i,'Opened '+file.name+(w!==im.naturalWidth||h!==im.naturalHeight?' · resized for editing':'')+'.');
  }catch(e){if(ticket===q.generation)status(i,e.message||'Could not open photo.');}
  finally{if(url)URL.revokeObjectURL(url);if(ticket===q.generation){q.busy=false;schedule(i);}}
 }
 function render(q,max,original=false){
  const image=q.image,s=original?defaults():q.settings, z=s.zoom/100, cw=Math.max(1,Math.round(image.width*s.w/100/z)),ch=Math.max(1,Math.round(image.height*s.h/100/z));
  const x=Math.round((image.width-cw)*s.x/100),y=Math.round((image.height-ch)*s.y/100),theta=(s.rotation+s.angle)*Math.PI/180,cos=Math.abs(Math.cos(theta)),sin=Math.abs(Math.sin(theta)),bw=cw*cos+ch*sin,bh=cw*sin+ch*cos,k=Math.min(1,max/Math.max(bw,bh)),w=cw*k,h=ch*k;
  const c=canvas(Math.max(1,Math.ceil(bw*k-1e-7)),Math.max(1,Math.ceil(bh*k-1e-7))),ctx=c.getContext('2d',{willReadFrequently:true});ctx.translate(c.width/2,c.height/2);ctx.scale(s.mirror?-1:1,s.mirrorY?-1:1);ctx.rotate(theta);ctx.drawImage(image,x,y,cw,ch,-w/2,-h/2,w,h);
  if(s.brightness!==100||s.contrast!==100||s.saturation!==100){const p=ctx.getImageData(0,0,c.width,c.height),d=p.data, b=s.brightness/100,k=s.contrast/100,t=s.saturation/100;for(let i=0;i<d.length;i+=4){const l=.2126*d[i]+.7152*d[i+1]+.0722*d[i+2];for(let j=0;j<3;j++)d[i+j]=((l+(d[i+j]-l)*t)*b-128)*k+128;}ctx.putImageData(p,0,0);}
  return c;
 }
 function paint(c,img){c.width=img.width;c.height=img.height;c.getContext('2d').drawImage(img,0,0);}
 function result(){const q=current(),c=$('photoResult');c.hidden=!q.image;$('photoResultEmpty').hidden=!!q.image;$('photoResultLabel').textContent='Photo '+(active+1)+' · '+(q.before?'Original':'Edited');if(q.image)paint(c,render(q,900,q.before));else{c.width=1;c.height=1;}}
 function schedule(i){controls();const q=slots[i];if(q.frame)return;q.frame=requestAnimationFrame(()=>{q.frame=0;const c=$('preview-'+i);c.hidden=!q.image;$('empty-'+i).hidden=!!q.image;if(q.image)paint(c,render(q,900,true));if(i===active)result();});}
 $('photoReset').onclick=()=>change(active,defaults());$('photoUndo').onclick=()=>history(active,'undo','redo');$('photoRedo').onclick=()=>history(active,'redo','undo');
 $('photoBefore').onclick=()=>{const q=current();q.before=!q.before;schedule(active);};
 $('photoSave').onclick=async()=>{const i=active,q=slots[i];if(!q.image||q.busy)return;const ticket=q.generation;q.busy=true;controls();status(i,'Exporting PNG…');try{const c=render(q,MAX),blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));if(ticket!==q.generation)return;if(!blob)throw Error('PNG export failed.');const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='edited-photo-'+(i+1)+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);status(i,'PNG exported · '+c.width+' × '+c.height+' px.');}catch(e){if(ticket===q.generation)status(i,e.message);}finally{if(ticket===q.generation){q.busy=false;controls();}}};
 buildTools();
 const startup=$('startupStatus');
 if(getComputedStyle(document.querySelector('.photo-app')).getPropertyValue('--photo-ui-version').trim()==='440'){startup.hidden=true;}else{startup.textContent='Editor loaded, but the new stylesheet is missing. Reload the page.';}
})();
