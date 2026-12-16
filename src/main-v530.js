'use strict';
(() => {

  // Application state and defaults.
  const $=id=>document.getElementById(id), A=window.Artwork,M=window.MaskEditor,V=window.VectorImport;
  const preset=(kind, w=320, h=360)=>{
    const cx = Math.round(w / 2);
    if(kind==='face') {
      return { cx, cy: Math.round(h * 0.475), rx: Math.round(w * 0.185), ry: Math.round(h * 0.153) };
    }
    return { cx, cy: Math.round(h * 0.4), rx: Math.round(w * 0.36), ry: Math.round(h * 0.333) };
  };
  const defaultTone=()=>({ brightness:100, contrast:100, saturation:100, warmth:0 });
  const initial=()=>({
    source:0,target:1,sourceMirror:false,targetMirror:false,swapKind:'head',
    mask:preset('head',320,360),
    targetMask:preset('head',320,360),
    maskTarget:'source',
    feather:0,
    targetFeather:0,
    toneTarget:'source',
    sourceTone:defaultTone(),
    targetTone:defaultTone(),
    brushMode:'erase',brushSize:18,strokes:[],targetStrokes:[],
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
    ...c,custom:false,w:320,h:360
  }));
  const dims=c=>({ w: c.w || 320, h: c.h || 360 });
  const flipItem=(markup, mirror, w)=>mirror ? `<g transform="translate(${w} 0) scale(-1 1)">${markup}</g>` : markup;
  const head=c=>c.custom?c.head:A.head(c), body=c=>c.custom?c.body:A.body(c);
  const backdrop=c=>{
    const {w,h}=dims(c);
    return c.custom?`<rect width="${w}" height="${h}" fill="#28384b"/>`:A.backdrop(c);
  };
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
      const art = isSvg ? { ...V.read(await file.text()), w: 320, h: 360 } : await V.readImage(file);
      if(version!==importVersion[id])return;
      const idx=library.push({
        ...art,name:file.name,custom:true
      })-1;
      addOptions(idx);
      state[id]=idx;
      state[id+'Mirror']=false;
      state[id+'Tone']=defaultTone();
      if(id==='source') {
        state.mask=preset(state.swapKind, art.w, art.h);
        state.strokes=[];
      } else {
        state.targetMask=preset(state.swapKind, art.w, art.h);
        state.targetStrokes=[];
      }
      const sdNow = dims(library[state.source]), tdNow = dims(library[state.target]);
      state.scale = Number(Math.max(0.05, Math.min(3, tdNow.w / sdNow.w)).toFixed(2));
      state.x = 0;
      state.y = 0;
      // Enable smooth automatic boundary fade when working with photos
      if(library[state.source].isRaster && state.feather === 0) {
        state.feather = 25;
      }
      if(library[state.target].isRaster && state.targetFeather === 0) {
        state.targetFeather = 30;
      }
      status.textContent=`Imported: ${file.name} (${art.w}×${art.h})`;
      render();
    }catch(err) {
      if(version===importVersion[id])status.textContent=err.message||'Unable to read this file on this device.';
    }
  };

  // Editing control definitions (dynamic bounds adapt to active source/target mask).
  const isMask=k=>['cx','cy','rx','ry'].includes(k);
  const isTone=k=>['brightness','contrast','saturation','warmth'].includes(k);
  function activeMaskObj() {
    if(state.maskTarget === 'target') {
      if(!state.targetMask) {
        const td = dims(library[state.target]);
        state.targetMask = preset(state.swapKind, td.w, td.h);
      }
      return state.targetMask;
    }
    return state.mask;
  }
  function activeToneObj() {
    const key = state.toneTarget === 'target' ? 'targetTone' : 'sourceTone';
    if(!state[key]) state[key] = defaultTone();
    return state[key];
  }
  function getSliderDef(k) {
    const activeChar = state.maskTarget === 'target' ? library[state.target] : library[state.source];
    const mDim = dims(activeChar);
    const s = dims(library[state.source]);
    const t = dims(library[state.target]);
    const maxDim = Math.max(s.w, s.h, t.w, t.h);
    const defs = {
      cx: ['cx','Mask X',0,mDim.w,1],
      cy: ['cy','Mask Y',0,mDim.h,1],
      rx: ['rx','Mask width',12,Math.round(mDim.w*0.65),1],
      ry: ['ry','Mask height',12,Math.round(mDim.h*0.65),1],
      scale: ['scale','Head scale',0.01,4,0.01],
      rotation: ['rotation','Rotation',-180,180,1],
      x: ['x','Placement X',-t.w,t.w,1],
      y: ['y','Placement Y',-t.h,t.h,1],
      feather: ['feather','01 Edge fade',0,100,1],
      targetFeather: ['targetFeather','02 Hair fade',0,100,1],
      brightness: ['brightness','Brightness',50,150,1],
      contrast: ['contrast','Contrast',50,150,1],
      saturation: ['saturation','Saturation',0,200,1],
      warmth: ['warmth','Warmth',-50,50,1],
      brushSize: ['brushSize','Brush size',2,Math.max(60, Math.round(maxDim*0.12)),1]
    };
    return defs[k];
  }
  function get(k) {
    if(isMask(k)) return activeMaskObj()[k];
    if(isTone(k)) return activeToneObj()[k];
    return state[k] ?? 0;
  }
  function normalizeMaskFor(m, charObj) {
    const d = dims(charObj);
    const rx = Math.max(12, Math.min(Math.round(d.w * 0.65), Math.round(m.rx)));
    const ry = Math.max(12, Math.min(Math.round(d.h * 0.65), Math.round(m.ry)));
    const cx = Math.max(0, Math.min(d.w, Math.round(m.cx)));
    const cy = Math.max(0, Math.min(d.h, Math.round(m.cy)));
    return { cx, cy, rx, ry };
  }

  // Build controls and connect UI events.
  for(const id of ['source','target']) {
    A.characters.forEach((c,i)=>$(id).add(new Option(c.name,i)));
    $(id).onchange=()=> {
      ++importVersion[id];
      state[id]=Number($(id).value);
      state[id+'Tone']=defaultTone();
      if(id==='source') {
        const s=dims(library[state.source]);
        state.mask=preset(state.swapKind, s.w, s.h);
        state.strokes=[];
      } else {
        const t=dims(library[state.target]);
        state.targetMask=preset(state.swapKind, t.w, t.h);
        state.targetStrokes=[];
      }
      $(id+'ImportStatus').textContent='';
      render();
    };
  }
  const categories= {
    mask:['cx','cy','rx','ry'],
    eraser:['brushSize'],
    placement:['scale','rotation','x','y'],
    blend:['feather','targetFeather','brightness','contrast','saturation','warmth']
  };
  let category='mask',selected='cx',rulerDrag=null;
  const glyph= {
    cx:'↔',cy:'↕',rx:'↔',ry:'↕',scale:'⊕',rotation:'↻',x:'⇆',y:'⇅',
    feather:'◐',targetFeather:'◑',brightness:'☼',contrast:'◑',saturation:'◉',warmth:'♨',
    brushSize:'●'
  };
  const definition=()=>getSliderDef(selected);
  function formatValue(k,v) {
    if(k==='scale')return Math.round(v*100)+'%';
    if(['feather','targetFeather','brightness','contrast','saturation'].includes(k))return Math.round(v)+'%';
    if(k==='rotation')return Math.round(v)+'°';
    if(k==='warmth')return (v>0?'+':'')+Math.round(v);
    if(k==='brushSize')return Math.round(v)+'px';
    return Math.round(v);
  }
  function updateRuler() {
    const [k,label,min,max,step]=definition(),v=get(k),r=$('ruler');
    let who = '';
    if(isMask(k)) who = state.maskTarget === 'target' ? ' (Target 02)' : ' (Source 01)';
    else if(isTone(k)) who = state.toneTarget === 'target' ? ' (Target 02)' : ' (Source 01)';
    $('rulerLabel').textContent=label+who;
    $('rulerValue').textContent=formatValue(k,v);
    for(const [key,value] of [['min',min],['max',max],['now',v],['text',formatValue(k,v)]])r.setAttribute('aria-value'+key,String(value));
    r.style.setProperty('--offset',(-Math.round((v-min)/step)*5)+'px');
    for(const b of $('toolStrip').children) {
      if(b.dataset.key)b.setAttribute('aria-pressed',String(b.dataset.key===selected));
      if(b.dataset.brush)b.setAttribute('aria-pressed',String(b.dataset.brush===state.brushMode));
      if(b.dataset.toneTarget)b.setAttribute('aria-pressed',String(b.dataset.toneTarget===state.toneTarget));
      if(b.dataset.maskTarget)b.setAttribute('aria-pressed',String(b.dataset.maskTarget===state.maskTarget));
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
    if(next==='mask') {
      for(const [mKey,label,sym] of [['source','01 Source','01'],['target','02 Target','02']]) {
        const b=document.createElement('button'),icon=document.createElement('span');
        b.type='button';
        b.dataset.maskTarget=mKey;
        b.className='tool-button';
        icon.className='tool-symbol';
        icon.textContent=sym;
        icon.setAttribute('aria-hidden','true');
        b.append(icon,document.createTextNode(label));
        b.onclick=()=> {
          state.maskTarget=mKey;
          updateRuler();
        };
        $('toolStrip').append(b);
      }
    }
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
      const clearSrcBtn=document.createElement('button'),icon1=document.createElement('span');
      clearSrcBtn.type='button';
      clearSrcBtn.className='tool-button';
      icon1.className='tool-symbol';
      icon1.textContent='↺';
      icon1.setAttribute('aria-hidden','true');
      clearSrcBtn.append(icon1,document.createTextNode('Clear 01'));
      clearSrcBtn.onclick=()=> {
        if(!state.strokes?.length)return;
        beginGesture();
        state.strokes=[];
        endGesture();
        render();
      };
      $('toolStrip').append(clearSrcBtn);

      const clearTgtBtn=document.createElement('button'),icon2=document.createElement('span');
      clearTgtBtn.type='button';
      clearTgtBtn.className='tool-button';
      icon2.className='tool-symbol';
      icon2.textContent='↺';
      icon2.setAttribute('aria-hidden','true');
      clearTgtBtn.append(icon2,document.createTextNode('Clear 02'));
      clearTgtBtn.onclick=()=> {
        if(!state.targetStrokes?.length)return;
        beginGesture();
        state.targetStrokes=[];
        endGesture();
        render();
      };
      $('toolStrip').append(clearTgtBtn);
    }
    if(next==='blend') {
      for(const [tKey,label,sym] of [['source','01 Source','01'],['target','02 Target','02']]) {
        const b=document.createElement('button'),icon=document.createElement('span');
        b.type='button';
        b.dataset.toneTarget=tKey;
        b.className='tool-button';
        icon.className='tool-symbol';
        icon.textContent=sym;
        icon.setAttribute('aria-hidden','true');
        b.append(icon,document.createTextNode(label));
        b.onclick=()=> {
          state.toneTarget=tKey;
          updateRuler();
        };
        $('toolStrip').append(b);
      }
      const resetToneBtn=document.createElement('button'),icon=document.createElement('span');
      resetToneBtn.type='button';
      resetToneBtn.className='tool-button';
      icon.className='tool-symbol';
      icon.textContent='↺';
      icon.setAttribute('aria-hidden','true');
      resetToneBtn.append(icon,document.createTextNode('Reset color'));
      resetToneBtn.onclick=()=> {
        beginGesture();
        const key = state.toneTarget === 'target' ? 'targetTone' : 'sourceTone';
        state[key] = defaultTone();
        endGesture();
        render();
      };
      $('toolStrip').append(resetToneBtn);
    }
    for(const key of categories[next]) {
      const b=document.createElement('button'),icon=document.createElement('span');
      b.type='button';
      b.dataset.key=key;
      b.className='tool-button';
      icon.className='tool-symbol';
      icon.textContent=glyph[key];
      icon.setAttribute('aria-hidden','true');
      b.append(icon,document.createTextNode(getSliderDef(key)[1]));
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
    const [, ,min,max,step]=getSliderDef(k);
    const v=Number(Math.max(min,Math.min(max,Math.round(value/step)*step)).toFixed(2));
    if(isMask(k)) {
      if(state.maskTarget === 'target') {
        state.targetMask = normalizeMaskFor({...activeMaskObj(), [k]: v}, library[state.target]);
      } else {
        state.mask = normalizeMaskFor({...state.mask, [k]: v}, library[state.source]);
      }
    } else if(isTone(k)) {
      const key = state.toneTarget === 'target' ? 'targetTone' : 'sourceTone';
      state[key] = { ...activeToneObj(), [k]: v };
    } else {
      state[k]=v;
    }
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
    const step=getSliderDef(rulerDrag.k)[4];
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
    const s=dims(library[state.source]), t=dims(library[state.target]);
    state.swapKind=kind;
    state.mask=preset(kind, s.w, s.h);
    state.targetMask=preset(kind, t.w, t.h);
    state.x=0;
    state.y=0;
    state.rotation=0;
    state.scale=Number(Math.max(0.05, Math.min(3, t.w / s.w)).toFixed(2));
    state.mode='composite';
    render();
  }
  $('faceMode').onclick=()=>setKind('face');
  $('headMode').onclick=()=>setKind('head');

  function buildToneFilter(filterId, tone) {
    const t = tone || defaultTone();
    const b=(t.brightness??100)/100, c=(t.contrast??100)/100, sat=(t.saturation??100)/100, w=(t.warmth??0)/100;
    if(b===1&&c===1&&sat===1&&w===0)return '';
    const rSlope=b*c*(1+w*0.35), gSlope=b*c*(1+w*0.1), bSlope=b*c*(1-w*0.4);
    const intercept=0.5*(1-c);
    return `<filter id="${filterId}" color-interpolation-filters="sRGB">`+
      `<feComponentTransfer>`+
      `<feFuncR type="linear" slope="${rSlope.toFixed(4)}" intercept="${intercept.toFixed(4)}"/>`+
      `<feFuncG type="linear" slope="${gSlope.toFixed(4)}" intercept="${intercept.toFixed(4)}"/>`+
      `<feFuncB type="linear" slope="${bSlope.toFixed(4)}" intercept="${intercept.toFixed(4)}"/>`+
      `</feComponentTransfer>`+
      `<feColorMatrix type="saturate" values="${sat.toFixed(4)}"/>`+
      `</filter>`;
  }
  function renderStrokes(list, forPreview=false) {
    if(!list||!list.length)return '';
    return list.map(st=>{
      const d=st.pts.map((p,i)=>(i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)).join(' ');
      const color=forPreview?(st.mode==='erase'?'rgba(239,68,68,0.45)':'rgba(34,197,94,0.35)'):(st.mode==='erase'?'#000':'#fff');
      return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${st.size}" stroke-linecap="round" stroke-linejoin="round"/>`;
    }).join('');
  }
  // Outward Wall-Pixel Inpainting for 02 Target: samples clean wall pixels OUTSIDE the blue mask and extends them inward
  let targetInpaintCache = { key: '', url: null };
  let inpaintTimer = null;

  function extractCharDataUrl(charObj) {
    const m = (charObj.head || '').match(/href="([^"]+)"/);
    return m ? m[1] : null;
  }

  function refreshTargetInpaint() {
    const t = library[state.target];
    const tFade = state.targetFeather ?? 0;
    const strokes = state.targetStrokes || [];
    if(!t.isRaster || (tFade <= 0 && !strokes.length)) {
      targetInpaintCache = { key: '', url: null };
      return;
    }
    const td = dims(t);
    const tm = state.targetMask || preset(state.swapKind, td.w, td.h);
    const key = JSON.stringify({ id: state.target, tm, tFade, strokes });
    if(targetInpaintCache.key === key) return;

    const url = extractCharDataUrl(t);
    if(!url) return;
    const img = new Image();
    img.onload = () => {
      // Work at fast proxy resolution (max 420px) for instant interactive updates
      const scale = Math.min(1, 420 / Math.max(td.w, td.h));
      const w = Math.max(24, Math.round(td.w * scale));
      const h = Math.max(24, Math.round(td.h * scale));
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      const imgData = ctx.getImageData(0, 0, w, h);
      const d = imgData.data;

      // Build alpha mask of region to remove (1 = erase/inpaint, 0 = keep original)
      const maskCanvas = document.createElement('canvas');
      maskCanvas.width = w; maskCanvas.height = h;
      const mCtx = maskCanvas.getContext('2d');
      const cx = tm.cx * scale, cy = tm.cy * scale;
      const rx = tm.rx * scale, ry = tm.ry * scale;
      const blurPx = Math.max(2, (tFade / 100) * Math.min(rx, ry) * 0.35);

      mCtx.filter = `blur(${blurPx.toFixed(1)}px)`;
      if(tFade > 0) {
        mCtx.fillStyle = `rgba(255,255,255,${Math.min(1, tFade / 25).toFixed(2)})`;
        mCtx.beginPath();
        mCtx.ellipse(cx, cy, rx * 0.92, ry * 0.92, 0, 0, Math.PI * 2);
        mCtx.fill();
      }
      if(strokes.length) {
        mCtx.lineCap = 'round';
        mCtx.lineJoin = 'round';
        for(const st of strokes) {
          if(st.mode !== 'erase') continue;
          mCtx.strokeStyle = 'rgba(255,255,255,1)';
          mCtx.lineWidth = Math.max(2, st.size * scale);
          mCtx.beginPath();
          st.pts.forEach((p, idx) => {
            if(idx === 0) mCtx.moveTo(p[0]*scale, p[1]*scale);
            else mCtx.lineTo(p[0]*scale, p[1]*scale);
          });
          mCtx.stroke();
        }
      }
      // Restore strokes punch holes back in the erase mask
      mCtx.filter = 'none';
      mCtx.globalCompositeOperation = 'destination-out';
      for(const st of strokes) {
        if(st.mode !== 'restore') continue;
        mCtx.strokeStyle = 'rgba(255,255,255,1)';
        mCtx.lineWidth = Math.max(2, st.size * scale);
        mCtx.beginPath();
        st.pts.forEach((p, idx) => {
          if(idx === 0) mCtx.moveTo(p[0]*scale, p[1]*scale);
          else mCtx.lineTo(p[0]*scale, p[1]*scale);
        });
        mCtx.stroke();
      }

      const mData = mCtx.getImageData(0, 0, w, h).data;
      const hole = new Uint8Array(w * h);
      for(let i = 0; i < w * h; i++) {
        if(mData[i * 4 + 3] > 20) hole[i] = 1;
      }

      // Iterative inward diffusion from clean boundary pixels (zero hair color bleeding!)
      const out = new Uint8ClampedArray(d);
      let remaining = 1, passes = 0;
      const maxPasses = Math.max(w, h);
      while(remaining > 0 && passes < maxPasses) {
        remaining = 0;
        passes++;
        const nextHole = new Uint8Array(hole);
        for(let y = 1; y < h - 1; y++) {
          for(let x = 1; x < w - 1; x++) {
            const idx = y * w + x;
            if(!hole[idx]) continue;
            let rSum = 0, gSum = 0, bSum = 0, wSum = 0;
            // Weight horizontal neighbors slightly higher to preserve vertical wall/door lines
            const dirs = [[-1,0,2],[1,0,2],[0,-1,1],[0,1,1],[-1,-1,1],[1,-1,1],[-1,1,1],[1,1,1]];
            for(const [dx, dy, wt] of dirs) {
              const nIdx = (y + dy) * w + (x + dx);
              if(!hole[nIdx]) {
                const p = nIdx * 4;
                rSum += out[p] * wt;
                gSum += out[p+1] * wt;
                bSum += out[p+2] * wt;
                wSum += wt;
              }
            }
            if(wSum > 0) {
              const p = idx * 4;
              out[p] = rSum / wSum;
              out[p+1] = gSum / wSum;
              out[p+2] = bSum / wSum;
              nextHole[idx] = 0;
            } else {
              remaining++;
            }
          }
        }
        hole.set(nextHole);
      }

      // Blend inpainted wall patch smoothly with original image using the feathered alpha mask
      for(let i = 0; i < w * h; i++) {
        const alpha = mData[i * 4 + 3] / 255;
        if(alpha > 0) {
          const p = i * 4;
          // Add subtle natural sensor grain (+/- 2) so inpainted wall isn't plasticky
          const grain = ((Math.sin(i * 12.9898) * 43758.5453) % 1 - 0.5) * 3.5;
          d[p]   = Math.max(0, Math.min(255, d[p]   * (1 - alpha) + (out[p]   + grain) * alpha));
          d[p+1] = Math.max(0, Math.min(255, d[p+1] * (1 - alpha) + (out[p+1] + grain) * alpha));
          d[p+2] = Math.max(0, Math.min(255, d[p+2] * (1 - alpha) + (out[p+2] + grain) * alpha));
        }
      }
      ctx.putImageData(imgData, 0, 0);
      targetInpaintCache = { key, url: c.toDataURL('image/png') };
      render();
    };
    img.src = url;
  }

  function scheduleInpaint() {
    clearTimeout(inpaintTimer);
    inpaintTimer = setTimeout(refreshTargetInpaint, 40);
  }

  function renderTargetLayer(prefix, showUi=false) {
    const t=library[state.target], td=dims(t);
    const fDef = buildToneFilter(prefix+'Tone', state.targetTone);
    const defs = fDef ? `<defs>${fDef}</defs>` : '';
    const keepTargetHead = state.swapKind === 'face' || t.isRaster;

    const tFade = state.targetFeather ?? 0;
    const strokes = state.targetStrokes || [];
    if(t.isRaster && (tFade > 0 || strokes.length > 0)) {
      scheduleInpaint();
    }

    let baseArt;
    if(t.isRaster && targetInpaintCache.url && (tFade > 0 || strokes.length > 0)) {
      const imgTag = `<image href="${targetInpaintCache.url}" width="${td.w}" height="${td.h}" preserveAspectRatio="xMidYMid meet"/>`;
      baseArt = backdrop(t) + flipItem(imgTag, state.targetMirror, td.w);
    } else {
      baseArt = backdrop(t) + flipItem(body(t) + (keepTargetHead ? head(t) : ''), state.targetMirror, td.w);
    }

    const graded = fDef ? `<g filter="url(#${prefix}Tone)">${baseArt}</g>` : baseArt;
    const tm = state.targetMask || preset(state.swapKind, td.w, td.h);
    const overlay = showUi && state.overlay
      ? renderStrokes(state.targetStrokes, true) + (category !== 'eraser' ? maskOverlayMarkup(tm, td, '#38bdf8', 'target') : '')
      : '';
    return defs + graded + overlay;
  }
  function maskOverlayMarkup(m, d, strokeColor='#6ee7b7', targetTag='source') {
    const pts=[['n',m.cx,m.cy-m.ry],['e',m.cx+m.rx,m.cy],['s',m.cx,m.cy+m.ry],['w',m.cx-m.rx,m.cy]];
    const isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const r = Math.max(isTouch ? 12 : 6, Math.round(Math.min(d.w, d.h) * (isTouch ? 0.036 : 0.02)));
    const hitR = r * 2.2;
    const fill = strokeColor === '#38bdf8' ? 'rgba(56,189,248,.12)' : 'rgba(110,231,183,.14)';
    return `<g data-mask-ui="${targetTag}"><ellipse cx="${m.cx}" cy="${m.cy}" rx="${m.rx}" ry="${m.ry}" fill="${fill}" stroke="${strokeColor}" stroke-width="${Math.max(2, r*0.25)}" stroke-dasharray="6 4" data-handle="move" data-mask-owner="${targetTag}" style="cursor:move"/>`+
      pts.map(([h,x,y])=>`<circle cx="${x}" cy="${y}" r="${hitR}" fill="transparent" data-handle="${h}" data-mask-owner="${targetTag}"/><circle cx="${x}" cy="${y}" r="${r}" fill="${strokeColor}" stroke="#081018" stroke-width="${Math.max(2, r*0.25)}" data-handle="${h}" data-mask-owner="${targetTag}" style="cursor:${h==='n'||h==='s'?'ns-resize':'ew-resize'}"/>`).join('')+'</g>';
  }
  function composite() {
    const s=library[state.source],t=library[state.target];
    const sd=dims(s), td=dims(t);
    const scx=sd.w/2, scy=sd.h*0.4;
    const tcx=td.w/2, tcy=td.h*0.4;
    const transform=`translate(${tcx+state.x} ${tcy+state.y}) rotate(${state.rotation}) scale(${state.scale}) translate(${-scx} ${-scy})`;
    const srcFilterDef=buildToneFilter('sourceToneComp', state.sourceTone);
    const sourceLayer='<g'+(srcFilterDef?' filter="url(#sourceToneComp)"':'')+'>'+(state.cleanup?'':backdrop(s))+flipItem(head(s),state.sourceMirror,sd.w)+'</g>';
    const m=state.mask, edge=state.feather;

    // Smooth boundary fade via Gaussian blur while keeping the inner face sharp and opaque
    const minRad = Math.min(m.rx, m.ry);
    const blurStd = edge > 0 ? Math.max(1, (edge / 100) * minRad * 0.45) : 0;
    const shrink = edge > 0 ? Math.min(0.35, (edge / 100) * 0.28) : 0;
    const outerRx = Math.max(4, m.rx * (1 - shrink));
    const outerRy = Math.max(4, m.ry * (1 - shrink));
    const innerRx = Math.max(2, m.rx * Math.max(0.45, 0.85 - (edge / 100) * 0.4));
    const innerRy = Math.max(2, m.ry * Math.max(0.45, 0.85 - (edge / 100) * 0.4));

    const blurFilter = blurStd > 0
      ? `<filter id="edgeBlur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${blurStd.toFixed(2)}"/></filter>`
      : '';
    const outerEllipse = `<ellipse cx="${m.cx}" cy="${m.cy}" rx="${outerRx.toFixed(1)}" ry="${outerRy.toFixed(1)}" fill="white"${blurStd > 0 ? ' filter="url(#edgeBlur)"' : ''}/>`;
    const coreEllipse = blurStd > 0
      ? `<ellipse cx="${m.cx}" cy="${m.cy}" rx="${innerRx.toFixed(1)}" ry="${innerRy.toFixed(1)}" fill="white"/>`
      : '';

    const mw=sd.w*3, mh=sd.h*3;
    const defs='<defs>'+srcFilterDef+blurFilter+
      `<mask id="cutoutMask" maskUnits="userSpaceOnUse" x="${-sd.w}" y="${-sd.h}" width="${mw}" height="${mh}">`+
      `<rect x="${-sd.w}" y="${-sd.h}" width="${mw}" height="${mh}" fill="black"/>`+
      outerEllipse + coreEllipse + renderStrokes(state.strokes, false)+
      '</mask></defs>';
    const targetLayer = renderTargetLayer('compTgt', false);
    return defs+targetLayer+'<g transform="'+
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
    const s=library[state.source], t=library[state.target];
    const sd=dims(s), td=dims(t);
    $('source').value=state.source;
    $('target').value=state.target;
    $('sourceView').setAttribute('viewBox', `0 0 ${sd.w} ${sd.h}`);
    $('targetView').setAttribute('viewBox', `0 0 ${td.w} ${td.h}`);
    $('resultView').setAttribute('viewBox', `0 0 ${td.w} ${td.h}`);
    const showHandles = state.overlay && category !== 'eraser';
    const sourceOverlay = state.overlay ? (renderStrokes(state.strokes, true) + (showHandles ? maskOverlayMarkup(state.mask, sd, '#6ee7b7', 'source') : '')) : '';
    const srcFilterDef = buildToneFilter('sourceTonePreview', state.sourceTone);
    const srcDefs = srcFilterDef ? `<defs>${srcFilterDef}</defs>` : '';
    const srcArt = backdrop(s)+flipItem(body(s)+head(s),state.sourceMirror,sd.w);
    $('sourceView').innerHTML = srcDefs + (srcFilterDef ? `<g filter="url(#sourceTonePreview)">${srcArt}</g>` : srcArt) + sourceOverlay;
    $('sourceView').style.cursor=category==='eraser'?'crosshair':'default';
    $('sourceView').style.touchAction='none';
    $('targetView').innerHTML=renderTargetLayer('prevTgt', true);
    $('targetView').style.cursor=category==='eraser'?'crosshair':'default';
    $('targetView').style.touchAction='none';
    $('resultView').innerHTML=state.mode==='original'?renderTargetLayer('resOrigTgt', false):state.mode==='mask'?`<rect width="${sd.w}" height="${sd.h}" fill="#101010"/><g fill="#fff">`+
    M.ellipse(state.mask)+'</g>'+renderStrokes(state.strokes, false):composite();
    if(state.mode==='mask')$('resultView').setAttribute('viewBox', `0 0 ${sd.w} ${sd.h}`);
    $('resultView').style.cursor=category==='eraser'?'crosshair':'default';
    $('resultView').style.touchAction='none';
    $('faceMode').setAttribute('aria-pressed',String(state.swapKind==='face'));
    $('headMode').setAttribute('aria-pressed',String(state.swapKind==='head'));
    $('swapDescription').textContent=state.swapKind==='face'?'Face Swap: transfer the selected facial region while retaining the target head and hair outside the selection.':'Full Head Swap: replace the target head with the selected source head, including hair.';
    $('overlay').checked=state.overlay;
    $('cleanup').checked=state.cleanup;
    $('mode').value=state.mode;
    for(const [id,key] of [['mirrorSource','sourceMirror'],['mirrorTarget','targetMirror']])$(id).setAttribute('aria-pressed',String(state[key]));
    updateRuler();
  }

  // Pointer interaction (Mask handles + Freehand Eraser brush on Source 01, Target 02, and Result 03).
  const sourceView=$('sourceView'), targetView=$('targetView'), resultView=$('resultView');
  let brushing=null, maskDrag=null;
  function svgPoint(svgEl,e) {
    const p=svgEl.createSVGPoint();
    p.x=e.clientX;
    p.y=e.clientY;
    return p.matrixTransform(svgEl.getScreenCTM().inverse());
  }
  function resultToSourcePoint(e) {
    const p=svgPoint(resultView,e);
    const sd=dims(library[state.source]), td=dims(library[state.target]);
    const scx=sd.w/2, scy=sd.h*0.4;
    const tcx=td.w/2, tcy=td.h*0.4;
    const dx=p.x-(tcx+state.x), dy=p.y-(tcy+state.y);
    const rad=-state.rotation*Math.PI/180;
    const cos=Math.cos(rad), sin=Math.sin(rad);
    const rx=(dx*cos-dy*sin)/state.scale;
    const ry=(dx*sin+dy*cos)/state.scale;
    return {x:rx+scx, y:ry+scy};
  }
  function startBrush(targetSvg, strokeKey, pointFn, scaleFactor, e) {
    beginGesture();
    const p=pointFn(e);
    const stroke={mode:state.brushMode,size:state.brushSize/scaleFactor,pts:[[p.x,p.y],[p.x+0.1,p.y]]};
    state[strokeKey]=[...(state[strokeKey]||[]),stroke];
    brushing={id:e.pointerId,svg:targetSvg,pointFn,stroke};
    targetSvg.setPointerCapture(e.pointerId);
    e.stopImmediatePropagation();
    e.preventDefault();
    render();
  }
  sourceView.addEventListener('pointerdown',e=> {
    if(category==='eraser'&&e.button===0) {
      startBrush(sourceView, 'strokes', ev=>svgPoint(sourceView,ev), 1, e);
      return;
    }
    const handle=e.target.getAttribute('data-handle');
    if(handle&&e.button===0) {
      beginGesture();
      state.maskTarget='source';
      const p=svgPoint(sourceView,e);
      maskDrag={id:e.pointerId,owner:'source',svg:sourceView,handle,x:p.x,y:p.y,orig:{...state.mask}};
      sourceView.setPointerCapture(e.pointerId);
      e.preventDefault();
    }
  },true);
  sourceView.addEventListener('pointermove',e=> {
    if(brushing&&brushing.id===e.pointerId&&brushing.svg===sourceView) {
      const p=brushing.pointFn(e);
      brushing.stroke.pts.push([p.x,p.y]);
      e.stopImmediatePropagation();
      render();
      return;
    }
    if(maskDrag&&maskDrag.id===e.pointerId&&maskDrag.owner==='source') {
      const p=svgPoint(sourceView,e);
      const dx=p.x-maskDrag.x, dy=p.y-maskDrag.y, o=maskDrag.orig;
      const next={...o};
      if(maskDrag.handle==='move'){next.cx=o.cx+dx;next.cy=o.cy+dy;}
      if(maskDrag.handle==='e')next.rx=Math.abs(o.rx+dx);
      if(maskDrag.handle==='w')next.rx=Math.abs(o.rx-dx);
      if(maskDrag.handle==='s')next.ry=Math.abs(o.ry+dy);
      if(maskDrag.handle==='n')next.ry=Math.abs(o.ry-dy);
      state.mask=normalizeMaskFor(next, library[state.source]);
      render();
    }
  },true);

  targetView.addEventListener('pointerdown',e=> {
    if(category==='eraser'&&e.button===0) {
      startBrush(targetView, 'targetStrokes', ev=>svgPoint(targetView,ev), 1, e);
      return;
    }
    const handle=e.target.getAttribute('data-handle');
    if(handle&&e.button===0) {
      beginGesture();
      state.maskTarget='target';
      const td=dims(library[state.target]);
      const cur=state.targetMask || preset(state.swapKind, td.w, td.h);
      const p=svgPoint(targetView,e);
      maskDrag={id:e.pointerId,owner:'target',svg:targetView,handle,x:p.x,y:p.y,orig:{...cur}};
      targetView.setPointerCapture(e.pointerId);
      e.preventDefault();
    }
  },true);
  targetView.addEventListener('pointermove',e=> {
    if(brushing&&brushing.id===e.pointerId&&brushing.svg===targetView) {
      const p=brushing.pointFn(e);
      brushing.stroke.pts.push([p.x,p.y]);
      e.stopImmediatePropagation();
      render();
      return;
    }
    if(maskDrag&&maskDrag.id===e.pointerId&&maskDrag.owner==='target') {
      const p=svgPoint(targetView,e);
      const dx=p.x-maskDrag.x, dy=p.y-maskDrag.y, o=maskDrag.orig;
      const next={...o};
      if(maskDrag.handle==='move'){next.cx=o.cx+dx;next.cy=o.cy+dy;}
      if(maskDrag.handle==='e')next.rx=Math.abs(o.rx+dx);
      if(maskDrag.handle==='w')next.rx=Math.abs(o.rx-dx);
      if(maskDrag.handle==='s')next.ry=Math.abs(o.ry+dy);
      if(maskDrag.handle==='n')next.ry=Math.abs(o.ry-dy);
      state.targetMask=normalizeMaskFor(next, library[state.target]);
      render();
    }
  },true);

  let placement=null;
  resultView.addEventListener('pointerdown',e=> {
    if(category==='eraser'&&state.mode==='composite'&&e.button===0) {
      startBrush(resultView, 'strokes', resultToSourcePoint, state.scale, e);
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
    const p=svgPoint(resultView,e), td=dims(library[state.target]), sd=dims(library[state.source]);
    state.x=Math.max(-td.w,Math.min(td.w,Math.round(placement.ox+p.x-placement.x)));
    state.y=Math.max(-td.h,Math.min(td.h,Math.round(placement.oy+p.y-placement.y)));
    const placedEl = resultView.querySelector('[data-placement]');
    if(placedEl) {
      const scx=sd.w/2, scy=sd.h*0.4, tcx=td.w/2, tcy=td.h*0.4;
      placedEl.setAttribute('transform', `translate(${tcx+state.x} ${tcy+state.y}) rotate(${state.rotation}) scale(${state.scale}) translate(${-scx} ${-scy})`);
    } else {
      render();
    }
  },true);
  for(const event of ['pointerup','pointercancel','lostpointercapture']) {
    resultView.addEventListener(event,e=> {
      if(placement&&placement.id===e.pointerId)placement=null;
      if(brushing&&brushing.id===e.pointerId)brushing=null;
      endGesture();
    });
    sourceView.addEventListener(event,e=> {
      if(brushing&&brushing.id===e.pointerId)brushing=null;
      if(maskDrag&&maskDrag.id===e.pointerId)maskDrag=null;
      endGesture();
    });
    targetView.addEventListener(event,e=> {
      if(brushing&&brushing.id===e.pointerId)brushing=null;
      if(maskDrag&&maskDrag.id===e.pointerId)maskDrag=null;
      endGesture();
    });
  }
  window.addEventListener('pointerup',endGesture);
  window.addEventListener('pointercancel',endGesture);

  // Toolbar actions.
  $('illUndo').onclick=()=>undoState(past,future);
  $('illRedo').onclick=()=>undoState(future,past);
  $('mirrorSource').onclick=()=> {
    const sd=dims(library[state.source]);
    state.sourceMirror=!state.sourceMirror;
    state.mask.cx=sd.w-state.mask.cx;
    if(state.strokes)state.strokes=state.strokes.map(st=>({...st,pts:st.pts.map(([x,y])=>[sd.w-x,y])}));
    render();
  };
  $('mirrorTarget').onclick=()=> {
    const td=dims(library[state.target]);
    state.targetMirror=!state.targetMirror;
    if(state.targetMask)state.targetMask.cx=td.w-state.targetMask.cx;
    if(state.targetStrokes)state.targetStrokes=state.targetStrokes.map(st=>({...st,pts:st.pts.map(([x,y])=>[td.w-x,y])}));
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
    const sd=dims(library[state.source]), td=dims(library[state.target]);
    state.mask=preset(state.swapKind, sd.w, sd.h);
    state.targetMask=preset(state.swapKind, td.w, td.h);
    state.strokes=[];
    state.targetStrokes=[];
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
    [state.sourceTone,state.targetTone]=[state.targetTone,state.sourceTone];
    [state.strokes,state.targetStrokes]=[state.targetStrokes||[],state.strokes||[]];
    const sd=dims(library[state.source]), td=dims(library[state.target]);
    state.mask=preset(state.swapKind, sd.w, sd.h);
    state.targetMask=preset(state.swapKind, td.w, td.h);
    state.scale = Number(Math.max(0.05, Math.min(3, td.w / sd.w)).toFixed(2));
    state.x = 0;
    state.y = 0;
    render();
  };

  // Export clean composite PNG at exact original target photo dimensions (no label banner).
  $('save').onclick=async()=> {
    if($('save').disabled)return;
    $('save').disabled=true;
    $('status').textContent='Exporting PNG…';
    const tObj=library[state.target], td=dims(tObj);
    const outW = tObj.exportW || td.w;
    const outH = tObj.exportH || td.h;
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${outW}" height="${outH}" viewBox="0 0 ${td.w} ${td.h}">`+composite()+`</svg>`;
    const url=URL.createObjectURL(new Blob([svg], {
      type:'image/svg+xml'
    }));
    try {
      const im=new Image();
      im.src=url;
      await im.decode();
      const c=document.createElement('canvas');
      c.width=outW;
      c.height=outH;
      c.getContext('2d').drawImage(im,0,0,outW,outH);
      const blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'));
      if(!blob)throw new Error('Export failed');
      const png=URL.createObjectURL(blob),a=document.createElement('a');
      a.href=png;
      a.download=state.swapKind==='face'?'face-composite.png':'head-composite.png';
      a.click();
      setTimeout(()=>URL.revokeObjectURL(png),1000);
      $('status').textContent=`PNG exported (${outW}×${outH})`;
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
