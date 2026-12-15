'use strict';
(() => {
 const $=id=>document.getElementById(id), A=window.Artwork,M=window.MaskEditor,V=window.VectorImport;
 const initial=()=>({source:0,target:1,sourceMirror:false,targetMirror:false,mask:M.initial(),feather:0,scale:1,rotation:0,x:0,y:0,overlay:true,cleanup:true,mode:'composite'});
 let state=initial(), past=[], future=[], last=JSON.stringify(state), restoring=false, gesture=false;
 function undoState(from,to){if(!from.length)return;++importVersion.source;++importVersion.target;$('sourceImportStatus').textContent='';$('targetImportStatus').textContent='';to.push(JSON.stringify(state));state=JSON.parse(from.pop());restoring=true;render();restoring=false;}
 function beginGesture(){if(!gesture){gesture=true;past.push(JSON.stringify(state));if(past.length>60)past.shift();future=[];}}
 function endGesture(){if(!gesture)return;gesture=false;if(past[past.length-1]===JSON.stringify(state))past.pop();last=JSON.stringify(state);$('illUndo').disabled=!past.length;$('illRedo').disabled=!future.length;}
 const library=A.characters.map(c=>({...c,custom:false}));
 const head=c=>c.custom?c.head:A.head(c), body=c=>c.custom?c.body:A.body(c);
 const backdrop=c=>c.custom?'<rect width="320" height="360" fill="#28384b"/>':A.backdrop(c);
 function addOptions(index){for(const id of ['source','target'])$(id).add(new Option(library[index].name,index));}
 const importVersion={source:0,target:0};
 for(const id of ['source','target'])$(id+'File').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;const version=++importVersion[id], status=$(id+'ImportStatus');try{if(!/\.svg$/i.test(file.name)||file.size>200000)throw Error('Choose an SVG file under 200 KB.');const art=V.read(await file.text());if(version!==importVersion[id])return;const idx=library.push({...art,name:file.name,custom:true})-1;addOptions(idx);state[id]=idx;state[id+'Mirror']=false;if(id==='source')state.mask=M.initial();status.textContent='Imported: '+file.name;render();}catch(err){if(version===importVersion[id])status.textContent=err.message;}};
 const sliderDefs=[['cx','Mask X',0,320,1],['cy','Mask Y',0,360,1],['rx','Mask width',12,170,1],['ry','Mask height',12,180,1],['scale','Head scale',0.5,1.6,0.01],['rotation','Rotation',-45,45,1],['x','Placement X',-100,100,1],['y','Placement Y',-100,100,1],['feather','Edge feather',0,40,1]];
 const isMask=k=>['cx','cy','rx','ry'].includes(k);
 function get(k){return isMask(k)?state.mask[k]:state[k];}
 for(const id of ['source','target']){A.characters.forEach((c,i)=>$(id).add(new Option(c.name,i)));$(id).onchange=()=>{++importVersion[id];state[id]=Number($(id).value);$(id+'ImportStatus').textContent='';render();};}
 for(const [k,label,min,max,step] of sliderDefs){const box=document.createElement('div');box.innerHTML='<label for="s-'+k+'">'+label+' <output id="o-'+k+'"></output></label><input type="range" id="s-'+k+'" min="'+min+'" max="'+max+'" step="'+step+'">';$('sliders').append(box);$('s-'+k).addEventListener('pointerdown',beginGesture);$('s-'+k).oninput=e=>{const v=Number(e.target.value);if(isMask(k))state.mask=M.normalize({...state.mask,[k]:v});else state[k]=v;render();};}
 function targetOriginal(){const t=library[state.target];return backdrop(t)+A.flip(body(t)+head(t),state.targetMirror);}
 function composite(){
  const s=library[state.source],t=library[state.target];
  const transform='translate('+(160+state.x)+' '+(143+state.y)+') rotate('+state.rotation+') scale('+state.scale+') translate(-160 -143)';
  const sourceLayer=(state.cleanup?'':backdrop(s))+A.flip(head(s),state.sourceMirror);
  const m=state.mask, edge=state.feather;const defs='<defs><clipPath id="resultClip">'+M.ellipse(m)+'</clipPath>'+(edge?'<radialGradient id="edgeFade"><stop offset="'+(100-edge)+'%" stop-color="white"/><stop offset="100%" stop-color="white" stop-opacity="0"/></radialGradient><mask id="edgeMask" maskUnits="userSpaceOnUse" x="-340" y="-360" width="1000" height="1080" mask-type="alpha"><g fill="url(#edgeFade)">'+M.ellipse(m)+'</g></mask>':'')+'</defs>';return backdrop(t)+A.flip(body(t),state.targetMirror)+defs+'<g transform="'+transform+'" data-placement="true"><g '+(edge?'mask="url(#edgeMask)"':'clip-path="url(#resultClip)"')+'>'+sourceLayer+'</g></g>';
 }
 function render(){
  const now=JSON.stringify(state);if(now!==last&&!restoring&&!gesture){past.push(last);if(past.length>60)past.shift();future=[];}last=now;$('illUndo').disabled=!past.length;$('illRedo').disabled=!future.length;
  const s=library[state.source];$('source').value=state.source;$('target').value=state.target;
  $('sourceView').innerHTML=backdrop(s)+A.flip(body(s)+head(s),state.sourceMirror)+(state.overlay?M.overlay(state.mask):'');
  $('targetView').innerHTML=targetOriginal();
  $('resultView').innerHTML=state.mode==='original'?targetOriginal():state.mode==='mask'?'<rect width="320" height="360" fill="#101010"/><g fill="#fff">'+M.ellipse(state.mask)+'</g>':composite();
  $('overlay').checked=state.overlay;$('cleanup').checked=state.cleanup;$('mode').value=state.mode;
  for(const [id,key] of [['mirrorSource','sourceMirror'],['mirrorTarget','targetMirror']])$(id).setAttribute('aria-pressed',String(state[key]));
  for(const [k] of sliderDefs){const v=get(k);$('s-'+k).value=v;$('o-'+k).value=k==='scale'?Math.round(v*100)+'%':k==='rotation'?Math.round(v)+'°':k==='feather'?Math.round(v)+'%':Math.round(v);}
 }
 const sourceView=$('sourceView'), resultView=$('resultView');sourceView.addEventListener('pointerdown',e=>{if(e.target.getAttribute('data-handle'))beginGesture();});M.bind(sourceView,()=>state.mask,m=>{state.mask=m;render();});
 let placement=null;function position(e){const p=resultView.createSVGPoint();p.x=e.clientX;p.y=e.clientY;return p.matrixTransform(resultView.getScreenCTM().inverse());}
 resultView.addEventListener('pointerdown',e=>{if(state.mode!=='composite'||!e.target.closest('[data-placement]')||e.button!==0)return;beginGesture();const p=position(e);placement={id:e.pointerId,x:p.x,y:p.y,ox:state.x,oy:state.y};resultView.setPointerCapture(e.pointerId);e.preventDefault();});
 resultView.addEventListener('pointermove',e=>{if(!placement||placement.id!==e.pointerId)return;const p=position(e);state.x=Math.max(-100,Math.min(100,Math.round(placement.ox+p.x-placement.x)));state.y=Math.max(-100,Math.min(100,Math.round(placement.oy+p.y-placement.y)));render();});
 for(const event of ['pointerup','pointercancel','lostpointercapture']){resultView.addEventListener(event,e=>{if(placement&&placement.id===e.pointerId)placement=null;endGesture();});sourceView.addEventListener(event,endGesture);}
 window.addEventListener('pointerup',endGesture);window.addEventListener('pointercancel',endGesture);
 $('illUndo').onclick=()=>undoState(past,future);$('illRedo').onclick=()=>undoState(future,past);
 $('mirrorSource').onclick=()=>{state.sourceMirror=!state.sourceMirror;state.mask.cx=320-state.mask.cx;render();};
 $('mirrorTarget').onclick=()=>{state.targetMirror=!state.targetMirror;render();};
 $('overlay').onchange=e=>{state.overlay=e.target.checked;render();};$('cleanup').onchange=e=>{state.cleanup=e.target.checked;render();};
 $('mode').onchange=e=>{state.mode=e.target.value;render();};
 $('resetMask').onclick=()=>{state.mask=M.initial();render();};
 $('reset').onclick=()=>{++importVersion.source;++importVersion.target;state=initial();$('sourceImportStatus').textContent='';$('targetImportStatus').textContent='';render();};
 $('swap').onclick=()=>{++importVersion.source;++importVersion.target;$('sourceImportStatus').textContent='';$('targetImportStatus').textContent='';[state.source,state.target]=[state.target,state.source];[state.sourceMirror,state.targetMirror]=[state.targetMirror,state.sourceMirror];state.mask=M.initial();render();};
 $('save').onclick=async()=>{
  if($('save').disabled)return;$('save').disabled=true;$('status').textContent='Exporting PNG…';
  const label='<rect x="0" y="338" width="320" height="22" fill="#111827" opacity=".9"/><text x="160" y="353" text-anchor="middle" font-size="10" font-family="sans-serif" fill="white">ILLUSTRATED CHARACTER COMPOSITE</text>';
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="640" height="720" viewBox="0 0 320 360">'+composite()+label+'</svg>';
  const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));try{const im=new Image();im.src=url;await im.decode();const c=document.createElement('canvas');c.width=640;c.height=720;c.getContext('2d').drawImage(im,0,0);const blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));if(!blob)throw new Error('Export failed');const png=URL.createObjectURL(blob),a=document.createElement('a');a.href=png;a.download='character-composite.png';a.click();setTimeout(()=>URL.revokeObjectURL(png),1000);$('status').textContent='PNG exported';}catch(e){$('status').textContent=e.message;}finally{URL.revokeObjectURL(url);$('save').disabled=false;}
 };
 render();
})();