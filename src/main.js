'use strict';
(() => {
 const $=id=>document.getElementById(id), A=window.Artwork,M=window.MaskEditor,V=window.VectorImport;
 const initial=()=>({source:0,target:1,sourceMirror:false,targetMirror:false,mask:M.initial(),scale:1,rotation:0,x:0,y:0,overlay:true,cleanup:true,mode:'composite'});
 let state=initial();
 const library=A.characters.map(c=>({...c,custom:false}));
 const head=c=>c.custom?c.head:A.head(c), body=c=>c.custom?c.body:A.body(c);
 const backdrop=c=>c.custom?'<rect width="320" height="360" fill="#28384b"/>':A.backdrop(c);
 function addOptions(index){for(const id of ['source','target'])$(id).add(new Option(library[index].name,index));}
 const importVersion={source:0,target:0};
 for(const id of ['source','target'])$(id+'File').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;const version=++importVersion[id], status=$(id+'ImportStatus');try{if(!/\.svg$/i.test(file.name)||file.size>200000)throw Error('Choose an SVG file under 200 KB.');const art=V.read(await file.text());if(version!==importVersion[id])return;const idx=library.push({...art,name:file.name,custom:true})-1;addOptions(idx);state[id]=idx;state[id+'Mirror']=false;if(id==='source')state.mask=M.initial();status.textContent='Imported: '+file.name;render();}catch(err){if(version===importVersion[id])status.textContent=err.message;}};
 const sliderDefs=[['cx','Mask X',0,320,1],['cy','Mask Y',0,360,1],['rx','Mask width',12,170,1],['ry','Mask height',12,180,1],['scale','Head scale',0.5,1.6,0.01],['rotation','Rotation',-45,45,1],['x','Placement X',-100,100,1],['y','Placement Y',-100,100,1]];
 const isMask=k=>['cx','cy','rx','ry'].includes(k);
 function get(k){return isMask(k)?state.mask[k]:state[k];}
 for(const id of ['source','target']){A.characters.forEach((c,i)=>$(id).add(new Option(c.name,i)));$(id).onchange=()=>{++importVersion[id];state[id]=Number($(id).value);$(id+'ImportStatus').textContent='';render();};}
 for(const [k,label,min,max,step] of sliderDefs){const box=document.createElement('div');box.innerHTML='<label for="s-'+k+'">'+label+' <output id="o-'+k+'"></output></label><input type="range" id="s-'+k+'" min="'+min+'" max="'+max+'" step="'+step+'">';$('sliders').append(box);$('s-'+k).oninput=e=>{const v=Number(e.target.value);if(isMask(k))state.mask=M.normalize({...state.mask,[k]:v});else state[k]=v;render();};}
 function targetOriginal(){const t=library[state.target];return backdrop(t)+A.flip(body(t)+head(t),state.targetMirror);}
 function composite(){
  const s=library[state.source],t=library[state.target];
  const transform='translate('+(160+state.x)+' '+(143+state.y)+') rotate('+state.rotation+') scale('+state.scale+') translate(-160 -143)';
  const sourceLayer=(state.cleanup?'':backdrop(s))+A.flip(head(s),state.sourceMirror);
  return backdrop(t)+A.flip(body(t),state.targetMirror)+'<defs><clipPath id="resultClip">'+M.ellipse(state.mask)+'</clipPath></defs><g transform="'+transform+'"><g clip-path="url(#resultClip)">'+sourceLayer+'</g></g>';
 }
 function render(){
  const s=library[state.source];$('source').value=state.source;$('target').value=state.target;
  $('sourceView').innerHTML=backdrop(s)+A.flip(body(s)+head(s),state.sourceMirror)+(state.overlay?M.overlay(state.mask):'');
  $('targetView').innerHTML=targetOriginal();
  $('resultView').innerHTML=state.mode==='original'?targetOriginal():state.mode==='mask'?'<rect width="320" height="360" fill="#101010"/><g fill="#fff">'+M.ellipse(state.mask)+'</g>':composite();
  $('overlay').checked=state.overlay;$('cleanup').checked=state.cleanup;$('mode').value=state.mode;
  for(const [id,key] of [['mirrorSource','sourceMirror'],['mirrorTarget','targetMirror']])$(id).setAttribute('aria-pressed',String(state[key]));
  for(const [k] of sliderDefs){const v=get(k);$('s-'+k).value=v;$('o-'+k).value=k==='scale'?Math.round(v*100)+'%':k==='rotation'?Math.round(v)+'°':Math.round(v);}
 }
 M.bind($('sourceView'),()=>state.mask,m=>{state.mask=m;render();});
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