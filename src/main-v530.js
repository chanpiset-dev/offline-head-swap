'use strict';
(() => {

  // Application state and defaults.
  const $=id=>document.getElementById(id), A=window.Artwork,M=window.MaskEditor,V=window.VectorImport;
  const preset=kind=>kind==='face'? {
    cx:160,cy:171,rx:59,ry:55
  }: {
    cx:160,cy:143,rx:115,ry:120
  };
  const initial=()=>({
    source:0,target:1,sourceMirror:false,targetMirror:false,swapKind:'head',mask:preset('head'),feather:0,
    brightness:100,contrast:100,saturation:100,warmth:0,
    brushMode:'erase',brushSize:18,strokes:[],
    scale:1,rotation:0,x:0,y:0,overlay:true,cleanup:true,mode:'composite'
  });
  let state=initial(), past=[], future=[], last=JSON.stringify(state), restoring=false, gesture=false;

  // Undo and redo history.
  function undoState(from,to) {
    if(!from.length)return;
    ++importVersion.source;
    ++importVersion.target;
    $('sourceImportStatus').textContent='';
    $('targetImportStatus').textContent='';
    to.push(JSON.stringify(state));
    state=JSON.parse(from.pop());
    restoring=true;
    render();
    restoring=false;
  }
  function beginGesture() {
    if(!gesture) {
      gesture=true;
      past.push(JSON.stringify(state));
      if(past.length>60)past.shift();
      future=[];
    }
  }
  function endGesture() {
    if(!gesture)return;
    gesture=false;
    if(past[past.length-1]===JSON.stringify(state))past.pop();
    last=JSON.stringify(state);
    $('illUndo').disabled=!past.length;
    $('illRedo').disabled=!future.length;
  }

  // Character library and drawing helpers.
  const library=A.characters.map(c=>({
    ...c,custom:false
  }));
  const head=c=>c.custom?c.head:A.head(c), body=c=>c.custom?c.body:A.body(c);
  const backdrop=c=>c.custom?'<rect width="320" height="360" fill="#28384b"/>':A.backdrop(c);
  function addOptions(index) {
    for(const id of ['source','target'])$(id).add(new Option(library[index].name,index));
  }
  const importVersion= {
    source:0,target:0
  };
  for(const id of ['source','target'])$(id+'File').onchange=async e=> {
    const file=e.target.files[0];
    e.target.value='';
    if(!file)return;
    const version=++importVersion[id], status=$(id+'ImportStatus');
    try {
      const isSvg = /\.svg$/i.test(file.name) || file.type === 'image/svg+xml';
      const isRaster = /\.(png|jpe?g|webp)$/i.test(file.name) || /^image\/(png|jpeg|webp)$/.test(file.type);
      if(!isSvg && !isRaster) {
        throw Error('Please choose a .svg, .png, .jpg, or .webp file.');
      }
      const art = isSvg ? V.read(await file.text()) : await V.readImage(file);
      if(version!==importVersion[id])return;
      const idx=library.push({
        ...art,name:file.name,custom:true
      })-1;
      addOptions(idx);
      state[id]=idx;
      state[id+'Mirror']=false;
      if(id==='source') {
        state.mask=preset(state.swapKind);
        state.strokes=[];
      }
      status.textContent='Imported: '+file.name;
      render();
    }catch(err) {
      if(version===importVersion[id])status.textContent=err.message||'Unable to read this file on this device.';
    }
  };

  // Editing control definitions.
  const sliderDefs=[
    ['cx','Mask X',0,320,1],
    ['cy','Mask Y',0,360,1],
    ['rx','Mask width',12,170,1],
    ['ry','Mask height',12,180,1],
    ['scale','Head scale',0.01,3,0.01],
    ['rotation','Rotation',-180,180,1],
    ['x','Placement X',-320,320,1],
    ['y','Placement Y',-360,360,1],
    ['feather','Edge feather',0,100,1],
    ['brightness','Brightness',50,150,1],
    ['contrast','Contrast',50,150,1],
    ['saturation','Saturation',0,200,1],
    ['warmth','Warmth',-50,50,1],
    ['brushSize','Brush size',2,60,1]
  ];
  const isMask=k=>['cx','cy','rx','ry'].includes(k);
  function get(k) {
    return isMask(k)?state.mask[k]:state[k];
  }

  // Build controls and connect UI events.
  for(const id of ['source','target']) {
    A.characters.forEach((c,i)=>$(id).add(new Option(c.name,i)));
    $(id).onchange=()=> {
      ++importVersion[id];
      state[id]=Number($(id).value);
      if(id==='source')state.strokes=[];
      $(id+'ImportStatus').textContent='';
      render();
    };
  }
  const categories= {
    mask:['cx','cy','rx','ry'],
    eraser:['brushSize'],
    placement:['scale','rotation','x','y'],
    blend:['feather','brightness','contrast','saturation','warmth']
  };
  let category='mask',selected='cx',rulerDrag=null;
  const glyph= {
    cx:'↔',cy:'↕',rx:'↔',ry:'↕',scale:'⊕',rotation:'↻',x:'⇆',y:'⇅',
    feather:'◐',brightness:'☼',contrast:'◑',saturation:'◉',warmth:'♨',
    brushSize:'●'
  };
  const definition=()=>sliderDefs.find(d=>d[0]===selected);
  function formatValue(k,v) {
    if(k==='scale')return Math.round(v*100)+'%';
    if(['feather','brightness','contrast','saturation'].includes(k))return Math.round(v)+'%';
    if(k==='rotation')return Math.round(v)+'°';
    if(k==='warmth')return (v>0?'+':'')+Math.round(v);
    if(k==='brushSize')return Math.round(v)+'px';
    return Math.round(v);
  }
  function updateRuler() {
    const [k,label,min,max,step]=definition(),v=get(k),r=$('ruler');
    $('rulerLabel').textContent=label;
    $('rulerValue').textContent=formatValue(k,v);
    for(const [key,value] of [['min',min],['max',max],['now',v],['text',formatValue(k,v)]])r.setAttribute('aria-value'+key,String(value));
    r.style.setProperty('--offset',(-Math.round((v-min)/step)*5)+'px');
    for(const b of $('toolStrip').children) {
      if(b.dataset.key)b.setAttribute('aria-pressed',String(b.dataset.key===selected));
      if(b.dataset.brush)b.setAttribute('aria-pressed',String(b.dataset.brush===state.brushMode));
    }
  }
  function ensureEraserTab() {
    if($('eraserTab'))return;
    const btn=document.createElement('button');
    btn.id='eraserTab';
    btn.type='button';
    btn.textContent='Eraser';
    btn.setAttribute('aria-pressed','false');
    btn.onclick=()=>tools('eraser');
    $('maskTab').after(btn);
  }
  function tools(next) {
    category=next;
    selected=categories[next][0];
    $('toolStrip').replaceChildren();
    if(next==='eraser') {
      for(const [modeKey,label,sym] of [['erase','Erase','⌫'],['restore','Restore','✎']]) {
        const b=document.createElement('button'),icon=document.createElement('span');
        b.type='button';
        b.dataset.brush=modeKey;
        b.className='tool-button';
        icon.className='tool-symbol';
        icon.textContent=sym;
        icon.setAttribute('aria-hidden','true');
        b.append(icon,document.createTextNode(label));
        b.onclick=()=> {
          state.brushMode=modeKey;
          updateRuler();
        };
        $('toolStrip').append(b);
      }
      const clearBtn=document.createElement('button'),icon=document.createElement('span');
      clearBtn.type='button';
      clearBtn.className='tool-button';
      icon.className='tool-symbol';
      icon.textContent='↺';
      icon.setAttribute('aria-hidden','true');
      clearBtn.append(icon,document.createTextNode('Clear strokes'));
      clearBtn.onclick=()=> {
        if(!state.strokes.length)return;
        state.strokes=[];
        render();
      };
      $('toolStrip').append(clearBtn);
    }
    for(const key of categories[next]) {
      const b=document.createElement('button'),icon=document.createElement('span');
      b.type='button';
      b.dataset.key=key;
      b.className='tool-button';
      icon.className='tool-symbol';
      icon.textContent=glyph[key];
      icon.setAttribute('aria-hidden','true');
      b.append(icon,document.createTextNode(sliderDefs.find(d=>d[0]===key)[1]));
      b.onclick=()=> {
        selected=key;
        updateRuler();
      };
      $('toolStrip').append(b);
    }
    for(const c of Object.keys(categories)) {
      const tab=$(c+'Tab');
      if(tab)tab.setAttribute('aria-pressed',String(c===category));
    }
    render();
  }
  function setValue(k,value) {
    const [, ,min,max,step]=sliderDefs.find(d=>d[0]===k);
    const v=Number(Math.max(min,Math.min(max,Math.round(value/step)*step)).toFixed(2));
    if(isMask(k))state.mask=M.normalize({
      ...state.mask,[k]:v
    });
    else state[k]=v;
    render();
  }
  const ruler=$('ruler');
  ruler.addEventListener('pointerdown',e=> {
    if(e.button!==0||rulerDrag)return;
    beginGesture();
    rulerDrag= {
      id:e.pointerId,x:e.clientX,k:selected,value:get(selected)
    };
    ruler.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  ruler.addEventListener('pointermove',e=> {
    if(!rulerDrag||rulerDrag.id!==e.pointerId)return;
    const step=sliderDefs.find(d=>d[0]===rulerDrag.k)[4];
    setValue(rulerDrag.k,rulerDrag.value+(rulerDrag.x-e.clientX)/5*step);
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture'])ruler.addEventListener(event,e=> {
    if(rulerDrag&&rulerDrag.id===e.pointerId) {
      rulerDrag=null;
      endGesture();
    }
  });
  ruler.addEventListener('keydown',e=> {
    const [k,,min,max,step]=definition(),v=get(k),values= {
      ArrowLeft:v-step,ArrowDown:v-step,ArrowRight:v+step,ArrowUp:v+step,PageDown:v-10*step,PageUp:v+10*step,
      Home:min,End:max
    };
    if(!(e.key in values))return;
    e.preventDefault();
    setValue(k,values[e.key]);
  });
  for(const key of Object.keys(categories)) {
    const tab=$(key+'Tab');
    if(tab)tab.onclick=()=>tools(key);
  }

  // Compositing mode and preview rendering.
  function setKind(kind) {
    if(state.swapKind===kind)return;
    state.swapKind=kind;
    state.mask=preset(kind);
    state.x=0;
    state.y=0;
    state.rotation=0;
    state.scale=1;
    state.mode='composite';
    render();
  }
  $('faceMode').onclick=()=>setKind('face');
  $('headMode').onclick=()=>setKind('head');
  function targetOriginal() {
    const t=library[state.target];
    return backdrop(t)+A.flip(body(t)+head(t),state.targetMirror);
  }
  function colorFilter() {
    const b=(state.brightness??100)/100, c=(state.contrast??100)/100, sat=(state.saturation??100)/100, w=(state.warmth??0)/100;
    if(b===1&&c===1&&sat===1&&w===0)return '';
    const rSlope=b*c*(1+w*0.35), gSlope=b*c*(1+w*0.1), bSlope=b*c*(1-w*0.4);
    const intercept=0.5*(1-c);
    return `<filter id="skinTone" color-interpolation-filters="sRGB">`+
      `<feComponentTransfer>`+
      `<feFuncR type="linear" slope="${rSlope.toFixed(4)}" intercept="${intercept.toFixed(4)}"/>`+
      `<feFuncG type="linear" slope="${gSlope.toFixed(4)}" intercept="${intercept.toFixed(4)}"/>`+
      `<feFuncB type="linear" slope="${bSlope.toFixed(4)}" intercept="${intercept.toFixed(4)}"/>`+
      `</feComponentTransfer>`+
      `<feColorMatrix type="saturate" values="${sat.toFixed(4)}"/>`+
      `</filter>`;
  }
  function strokePaths(forPreview=false) {
    if(!state.strokes||!state.strokes.length)return '';
    return state.strokes.map(st=>{
      const d=st.pts.map((p,i)=>(i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)).join(' ');
      const color=forPreview?(st.mode==='erase'?'rgba(239,68,68,0.45)':'rgba(34,197,94,0.35)'):(st.mode==='erase'?'#000':'#fff');
      return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${st.size}" stroke-linecap="round" stroke-linejoin="round"/>`;
    }).join('');
  }
  function composite() {
    const s=library[state.source],t=library[state.target];
    const transform='translate('+(160+state.x)+' '+(143+state.y)+') rotate('+state.rotation+') scale('+state.scale+') translate(-160 -143)';
    const filterDef=colorFilter();
    const sourceLayer='<g'+(filterDef?' filter="url(#skinTone)"':'')+'>'+(state.cleanup?'':backdrop(s))+A.flip(head(s),state.sourceMirror)+'</g>';
    const m=state.mask, edge=state.feather;
    const baseFill=edge?'url(#edgeFade)':'white';
    const edgeGrad=edge?'<radialGradient id="edgeFade"><stop offset="'+(100-edge)+'%" stop-color="white"/><stop offset="100%" stop-color="white" stop-opacity="0"/></radialGradient>':'';
    const defs='<defs>'+filterDef+edgeGrad+
      '<mask id="cutoutMask" maskUnits="userSpaceOnUse" x="-340" y="-360" width="1000" height="1080" mask-type="alpha">'+
      '<g fill="'+baseFill+'">'+M.ellipse(m)+'</g>'+strokePaths(false)+
      '</mask></defs>';
    const keepTargetHead = state.swapKind === 'face' || t.isRaster;
    return backdrop(t)+A.flip(body(t)+(keepTargetHead?head(t):''),state.targetMirror)+defs+'<g transform="'+
    transform+'" data-placement="true"><g mask="url(#cutoutMask)">'+sourceLayer+
    '</g></g>';
  }
  function render() {
    const now=JSON.stringify(state);
    if(now!==last&&!restoring&&!gesture) {
      past.push(last);
      if(past.length>60)past.shift();
      future=[];
    }
    last=now;
    $('illUndo').disabled=!past.length;
    $('illRedo').disabled=!future.length;
    const s=library[state.source];
    $('source').value=state.source;
    $('target').value=state.target;
    const showHandles = state.overlay && category !== 'eraser';
    const sourceOverlay = state.overlay ? (strokePaths(true) + (showHandles ? M.overlay(state.mask) : '')) : '';
    $('sourceView').innerHTML=backdrop(s)+A.flip(body(s)+head(s),state.sourceMirror)+sourceOverlay;
    $('sourceView').style.cursor=category==='eraser'?'crosshair':'default';
    $('targetView').innerHTML=targetOriginal();
    $('resultView').innerHTML=state.mode==='original'?targetOriginal():state.mode==='mask'?'<rect width="320" height="360" fill="#101010"/><g fill="#fff">'+
    M.ellipse(state.mask)+'</g>'+strokePaths(false):composite();
    $('resultView').style.cursor=category==='eraser'?'crosshair':'default';
    $('faceMode').setAttribute('aria-pressed',String(state.swapKind==='face'));
    $('headMode').setAttribute('aria-pressed',String(state.swapKind==='head'));
    $('swapDescription').textContent=state.swapKind==='face'?'Face Swap: transfer the selected facial region while retaining the target head and hair outside the selection.':'Full Head Swap: replace the target head with the selected source head, including hair.';
    $('overlay').checked=state.overlay;
    $('cleanup').checked=state.cleanup;
    $('mode').value=state.mode;
    for(const [id,key] of [['mirrorSource','sourceMirror'],['mirrorTarget','targetMirror']])$(id).setAttribute('aria-pressed',String(state[key]));
    updateRuler();
  }

  // Pointer interaction (Mask handles + Freehand Eraser brush on BOTH Source and Result).
  const sourceView=$('sourceView'), resultView=$('resultView');
  let brushing=null;
  function svgPoint(svgEl,e) {
    const p=svgEl.createSVGPoint();
    p.x=e.clientX;
    p.y=e.clientY;
    return p.matrixTransform(svgEl.getScreenCTM().inverse());
  }
  function resultToSourcePoint(e) {
    const p=svgPoint(resultView,e);
    // Invert the placement transform: translate(160+x, 143+y) rotate(rot) scale(scale) translate(-160, -143)
    const dx=p.x-(160+state.x), dy=p.y-(143+state.y);
    const rad=-state.rotation*Math.PI/180;
    const cos=Math.cos(rad), sin=Math.sin(rad);
    const rx=(dx*cos-dy*sin)/state.scale;
    const ry=(dx*sin+dy*cos)/state.scale;
    return {x:rx+160, y:ry+143};
  }
  function startBrush(targetSvg, pointFn, scaleFactor, e) {
    beginGesture();
    const p=pointFn(e);
    const stroke={mode:state.brushMode,size:state.brushSize/scaleFactor,pts:[[p.x,p.y],[p.x+0.1,p.y]]};
    state.strokes=[...(state.strokes||[]),stroke];
    brushing={id:e.pointerId,svg:targetSvg,pointFn,stroke};
    targetSvg.setPointerCapture(e.pointerId);
    e.stopImmediatePropagation();
    e.preventDefault();
    render();
  }
  sourceView.addEventListener('pointerdown',e=> {
    if(category==='eraser'&&e.button===0) {
      startBrush(sourceView, ev=>svgPoint(sourceView,ev), 1, e);
      return;
    }
    if(e.target.getAttribute('data-handle'))beginGesture();
  },true);
  sourceView.addEventListener('pointermove',e=> {
    if(!brushing||brushing.id!==e.pointerId||brushing.svg!==sourceView)return;
    const p=brushing.pointFn(e);
    brushing.stroke.pts.push([p.x,p.y]);
    e.stopImmediatePropagation();
    render();
  },true);
  M.bind(sourceView,()=>state.mask,m=> {
    if(brushing||category==='eraser')return;
    state.mask=m;
    render();
  });
  let placement=null;
  resultView.addEventListener('pointerdown',e=> {
    if(category==='eraser'&&state.mode==='composite'&&e.button===0) {
      startBrush(resultView, resultToSourcePoint, state.scale, e);
      return;
    }
    if(state.mode!=='composite'||!e.target.closest('[data-placement]')||e.button!==0)return;
    beginGesture();
    const p=svgPoint(resultView,e);
    placement= {
      id:e.pointerId,x:p.x,y:p.y,ox:state.x,oy:state.y
    };
    resultView.setPointerCapture(e.pointerId);
    e.preventDefault();
  },true);
  resultView.addEventListener('pointermove',e=> {
    if(brushing&&brushing.id===e.pointerId&&brushing.svg===resultView) {
      const p=brushing.pointFn(e);
      brushing.stroke.pts.push([p.x,p.y]);
      e.stopImmediatePropagation();
      render();
      return;
    }
    if(!placement||placement.id!==e.pointerId)return;
    const p=svgPoint(resultView,e);
    state.x=Math.max(-320,Math.min(320,Math.round(placement.ox+p.x-placement.x)));
    state.y=Math.max(-360,Math.min(360,Math.round(placement.oy+p.y-placement.y)));
    render();
  },true);
  for(const event of ['pointerup','pointercancel','lostpointercapture']) {
    resultView.addEventListener(event,e=> {
      if(placement&&placement.id===e.pointerId)placement=null;
      if(brushing&&brushing.id===e.pointerId)brushing=null;
      endGesture();
    });
    sourceView.addEventListener(event,e=> {
      if(brushing&&brushing.id===e.pointerId)brushing=null;
      endGesture();
    });
  }
  window.addEventListener('pointerup',endGesture);
  window.addEventListener('pointercancel',endGesture);

  // Toolbar actions.
  $('illUndo').onclick=()=>undoState(past,future);
  $('illRedo').onclick=()=>undoState(future,past);
  $('mirrorSource').onclick=()=> {
    state.sourceMirror=!state.sourceMirror;
    state.mask.cx=320-state.mask.cx;
    if(state.strokes)state.strokes=state.strokes.map(st=>({...st,pts:st.pts.map(([x,y])=>[320-x,y])}));
    render();
  };
  $('mirrorTarget').onclick=()=> {
    state.targetMirror=!state.targetMirror;
    render();
  };
  $('overlay').onchange=e=> {
    state.overlay=e.target.checked;
    render();
  };
  $('cleanup').onchange=e=> {
    state.cleanup=e.target.checked;
    render();
  };
  $('mode').onchange=e=> {
    state.mode=e.target.value;
    render();
  };
  $('resetMask').onclick=()=> {
    state.mask=preset(state.swapKind);
    state.strokes=[];
    render();
  };
  $('reset').onclick=()=> {
    ++importVersion.source;
    ++importVersion.target;
    state=initial();
    $('sourceImportStatus').textContent='';
    $('targetImportStatus').textContent='';
    render();
  };
  $('swap').onclick=()=> {
    ++importVersion.source;
    ++importVersion.target;
    $('sourceImportStatus').textContent='';
    $('targetImportStatus').textContent='';
    [state.source,state.target]=[state.target,state.source];
    [state.sourceMirror,state.targetMirror]=[state.targetMirror,state.sourceMirror];
    state.mask=preset(state.swapKind);
    state.strokes=[];
    render();
  };

  // Export the labeled illustration as PNG.
  $('save').onclick=async()=> {
    if($('save').disabled)return;
    $('save').disabled=true;
    $('status').textContent='Exporting PNG…';
    const label='<rect x="0" y="338" width="320" height="22" fill="#111827" opacity=".9"/><text x="160" y="353" text-anchor="middle" font-size="10" font-family="sans-serif" fill="white">ILLUSTRATED CHARACTER COMPOSITE</text>';
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="640" height="720" viewBox="0 0 320 360">'+composite()+label+
    '</svg>';
    const url=URL.createObjectURL(new Blob([svg], {
      type:'image/svg+xml'
    }));
    try {
      const im=new Image();
      im.src=url;
      await im.decode();
      const c=document.createElement('canvas');
      c.width=640;
      c.height=720;
      c.getContext('2d').drawImage(im,0,0);
      const blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));
      if(!blob)throw new Error('Export failed');
      const png=URL.createObjectURL(blob),a=document.createElement('a');
      a.href=png;
      a.download=state.swapKind==='face'?'illustrated-face-composite.png':'illustrated-head-composite.png';
      a.click();
      setTimeout(()=>URL.revokeObjectURL(png),1000);
      $('status').textContent='PNG exported';
    }catch(e) {
      $('status').textContent=e.message;
    }finally {
      URL.revokeObjectURL(url);
      $('save').disabled=false;
    }
  };

  // Initialize the interface.
  ensureEraserTab();
  tools('mask');
  render();
})();
