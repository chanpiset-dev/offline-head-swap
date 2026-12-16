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
    feather:0,
    neckFade:0,
    softness:0,
    toneTarget:'source',
    sourceTone:defaultTone(),
    targetTone:defaultTone(),
    brushMode:'erase',brushSize:18,strokes:[],
    scale:1,rotation:0,x:0,y:0,overlay:true,cleanup:true,mode:'composite'
  });
  let state=initial(), past=[], future=[], last=JSON.stringify(state), restoring=false, gesture=false, isFullscreen=false;
  let eyeAlignStep = 0; // 0: off, 1: tap src left eye, 2: tap src right eye, 3: tap tgt left eye, 4: tap tgt right eye
  let eyePoints = [];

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
    syncFullscreenButtons();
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
  async function handleFileImport(id, file) {
    if(!file)return;
    const version=++importVersion[id], status=$(id+'ImportStatus');
    try {
      const isSvg = /\.svg$/i.test(file.name) || file.type === 'image/svg+xml';
      const isRaster = /\.(png|jpe?g|webp)$/i.test(file.name) || /^image\/(png|jpeg|webp)$/.test(file.type);
      if(!isSvg && !isRaster) {
        throw Error('Unsupported format (.svg, .png, .jpg, .webp)');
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
      }
      const sdNow = dims(library[state.source]), tdNow = dims(library[state.target]);
      state.scale = Number(Math.max(0.05, Math.min(3, tdNow.w / sdNow.w)).toFixed(2));
      state.x = 0;
      state.y = 0;
      if(library[state.source].isRaster) {
        if(state.feather === 0) state.feather = 22;
        if(state.neckFade === 0) state.neckFade = 35;
      }
      if(status) status.textContent=`${file.name} (${art.w}×${art.h})`;
      const pill = $(id+'PickBtn');
      if(pill) pill.textContent = `+ ${file.name.slice(0, 14)}${file.name.length>14?'…':''}`;
      render();
    }catch(err) {
      if(version===importVersion[id] && status) status.textContent=err.message||'Load error';
    }
  }
  for(const id of ['source','target'])$(id+'File').onchange=async e=> {
    const file=e.target.files[0];
    e.target.value='';
    await handleFileImport(id, file);
  };

  // --- MINIMALIST UI OVERHAUL ---
  function injectMinimalStyles() {
    if($('minimalStudioStyle'))return;
    const style=document.createElement('style');
    style.id='minimalStudioStyle';
    style.textContent=`
      /* Hide verbose marketing copy, redundant subheadings, and developer helper text */
      .eyebrow,
      .hero p,
      .hero-sub,
      #swapDescription,
      .mode-bar > p,
      .ruler-help,
      .settings > h2,
      .settings > p:last-child,
      .panel-top > label,
      .panel-top > select,
      .import-box > label,
      .import-box > input[type="file"],
      .checkbox-row[for="cleanup"],
      label:has(#cleanup) {
        display: none !important;
      }

      /* Compact 1-row minimalist header */
      .hero, header {
        padding-top: 10px !important;
        padding-bottom: 8px !important;
        margin-bottom: 8px !important;
      }
      .hero h1, header h1 {
        font-size: 20px !important;
        letter-spacing: 0.08em !important;
        margin: 0 !important;
      }
      .workspace-header, .toolbar-top {
        display: flex !important;
        align-items: center !important;
        justify-content: space-between !important;
        gap: 8px !important;
        margin-bottom: 8px !important;
      }
      .workspace-header h2 {
        display: none !important;
      }

      /* Clean custom photo picker buttons instead of truncated native file input */
      .import-box {
        padding: 0 !important;
        border: none !important;
        background: transparent !important;
        margin-top: 4px !important;
      }
      .min-pick-btn {
        width: 100%;
        background: rgba(30, 41, 59, 0.85);
        color: #e2e8f0;
        border: 1px solid rgba(148, 163, 184, 0.25);
        border-radius: 10px;
        padding: 7px 10px;
        font-size: 12px;
        font-weight: 600;
        text-align: center;
        cursor: pointer;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .min-pick-btn:active {
        transform: scale(0.98);
      }
      .status-note, #sourceImportStatus, #targetImportStatus {
        font-size: 11px !important;
        opacity: 0.65 !important;
        margin-top: 3px !important;
      }

      /* Compact 03 / Result header bar */
      #resultSection .panel-top {
        display: flex !important;
        align-items: center !important;
        justify-content: space-between !important;
        gap: 8px !important;
      }
      .fs-expand-btn {
        background: #6ee7b7;
        color: #061018;
        border: none;
        border-radius: 999px;
        padding: 6px 13px;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
      }

      /* Fullscreen iPhone Photos-style studio */
      body.fs-result-mode {
        overflow: hidden !important;
        background: #000 !important;
      }
      body.fs-result-mode #resultSection {
        position: fixed !important;
        inset: 0 !important;
        z-index: 9990 !important;
        width: 100vw !important;
        height: 100dvh !important;
        margin: 0 !important;
        padding: 0 !important;
        border: none !important;
        border-radius: 0 !important;
        background: #000 !important;
        display: flex !important;
        flex-direction: column !important;
        justify-content: space-between !important;
      }
      body.fs-result-mode #resultSection .panel-top,
      body.fs-result-mode #resultSection .panel-footer {
        display: none !important;
      }
      body.fs-result-mode #resultView {
        position: absolute !important;
        inset: 0 !important;
        width: 100% !important;
        height: 100% !important;
        max-height: none !important;
        padding: 54px 6px 245px 6px !important;
        box-sizing: border-box !important;
        background: #000 !important;
        border: none !important;
        border-radius: 0 !important;
      }
      #fsTopBar {
        display: none;
      }
      body.fs-result-mode #fsTopBar {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        z-index: 10002;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        padding: max(10px, env(safe-area-inset-top)) 12px 10px 12px;
        background: linear-gradient(to bottom, rgba(0,0,0,0.9), rgba(0,0,0,0));
        color: #fff;
      }
      #fsTopBar button {
        background: rgba(30, 41, 59, 0.85);
        color: #f8fafc;
        border: 1px solid rgba(148, 163, 184, 0.28);
        border-radius: 999px;
        padding: 6px 13px;
        font-size: 13px;
        font-weight: 600;
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
      }
      #fsTopBar button.primary {
        background: #facc15;
        color: #090d16;
        border-color: #facc15;
      }

      /* Floating PiP window for 01 / Source when Mask tab is active in Full Screen */
      #fsPipBox {
        display: none;
      }
      body.fs-result-mode.fs-show-pip #fsPipBox {
        position: fixed;
        top: calc(max(10px, env(safe-area-inset-top)) + 48px);
        left: 12px;
        z-index: 10003;
        display: block;
        width: 126px;
        height: 152px;
        border-radius: 12px;
        overflow: hidden;
        background: rgba(15, 23, 42, 0.92);
        border: 1.5px solid rgba(110, 231, 183, 0.7);
        box-shadow: 0 8px 24px rgba(0,0,0,0.65);
      }
      #fsPipBox svg {
        width: 100%;
        height: 100%;
        display: block;
        touch-action: none;
      }

      /* Eye-align instruction banner */
      #eyeAlignBanner {
        display: none;
      }
      #eyeAlignBanner.active {
        position: fixed;
        top: calc(max(10px, env(safe-area-inset-top)) + 50px);
        left: 50%;
        transform: translateX(-50%);
        z-index: 10005;
        display: flex;
        align-items: center;
        gap: 10px;
        background: rgba(15, 23, 42, 0.94);
        color: #6ee7b7;
        border: 1px solid #6ee7b7;
        border-radius: 999px;
        padding: 7px 14px;
        font-size: 12px;
        font-weight: 600;
        white-space: nowrap;
        box-shadow: 0 6px 20px rgba(0,0,0,0.6);
      }
      #eyeAlignBanner button {
        background: rgba(255,255,255,0.14);
        color: #fff;
        border: none;
        border-radius: 999px;
        padding: 2px 8px;
        font-size: 11px;
      }

      /* Bottom frosted control dock in Full Screen */
      body.fs-result-mode .settings {
        position: fixed !important;
        left: 0 !important;
        right: 0 !important;
        bottom: 0 !important;
        z-index: 10000 !important;
        margin: 0 !important;
        padding: 10px 14px max(14px, env(safe-area-inset-bottom)) 14px !important;
        background: rgba(12, 16, 24, 0.88) !important;
        backdrop-filter: blur(18px) !important;
        -webkit-backdrop-filter: blur(18px) !important;
        border-top: 1px solid rgba(255,255,255,0.12) !important;
        border-radius: 18px 18px 0 0 !important;
        max-height: 45dvh !important;
        overflow-y: auto !important;
      }
      body.fs-result-mode .settings .swap-tabs {
        margin-bottom: 8px !important;
      }
      body.fs-result-mode .settings .tool-strip {
        margin-bottom: 8px !important;
        flex-wrap: nowrap !important;
        overflow-x: auto !important;
        -webkit-overflow-scrolling: touch !important;
        padding-bottom: 2px !important;
      }
      body.fs-result-mode .settings .tool-button {
        flex: 0 0 auto !important;
        padding: 6px 10px !important;
        font-size: 12px !important;
      }
      body.fs-result-mode .settings .edit-ruler {
        height: 40px !important;
      }
    `;
    document.head.appendChild(style);
  }

  function setupMinimalAndFullscreenUI() {
    injectMinimalStyles();

    // Replace truncated file inputs with clean minimalist picker buttons
    for(const [id, label] of [['source', '+ Pic 1'], ['target', '+ Pic 2']]) {
      const box = $(id+'File')?.closest('.import-box');
      if(box && !$(id+'PickBtn')) {
        const btn = document.createElement('button');
        btn.id = id+'PickBtn';
        btn.type = 'button';
        btn.className = 'min-pick-btn';
        btn.textContent = label;
        btn.onclick = () => $(id+'File').click();
        box.prepend(btn);
      }
    }

    // Simplify button labels for minimalist look
    if($('reset')) $('reset').textContent = 'Reset';
    if($('swap')) $('swap').textContent = '⇄ Swap';
    if($('resetMask')) $('resetMask').textContent = 'Reset';

    const resultSection = $('resultView')?.closest('section');
    if(resultSection) resultSection.id = 'resultSection';

    const resultTop = resultSection?.querySelector('.panel-top');
    if(resultTop && !$('enterFsBtn')) {
      const btn = document.createElement('button');
      btn.id = 'enterFsBtn';
      btn.type = 'button';
      btn.className = 'fs-expand-btn';
      btn.textContent = '⛶ Edit Full Screen';
      btn.onclick = () => toggleFullscreen(true);
      resultTop.appendChild(btn);
    }

    if(!$('fsTopBar')) {
      const bar = document.createElement('div');
      bar.id = 'fsTopBar';
      bar.innerHTML = `
        <button type="button" id="fsDoneBtn">Done</button>
        <div style="display:flex;gap:6px;align-items:center;">
          <button type="button" id="fsUndoBtn" disabled>Undo</button>
          <button type="button" id="fsRedoBtn" disabled>Redo</button>
          <button type="button" id="fsModeBtn">Hold: Before</button>
        </div>
        <button type="button" id="fsSaveBtn" class="primary">Save</button>
      `;
      document.body.appendChild(bar);
      $('fsDoneBtn').onclick = () => toggleFullscreen(false);
      $('fsUndoBtn').onclick = () => undoState(past, future);
      $('fsRedoBtn').onclick = () => undoState(future, past);
      $('fsModeBtn').onpointerdown = () => {
        if(state.mode === 'composite') {
          state.mode = 'original';
          render();
        }
      };
      const restoreComp = () => {
        if(state.mode === 'original') {
          state.mode = 'composite';
          render();
        }
      };
      $('fsModeBtn').onpointerup = restoreComp;
      $('fsModeBtn').onpointercancel = restoreComp;
      $('fsSaveBtn').onclick = () => $('save').click();
    }

    // Floating PiP container for 01 / Source mask editing inside Full Screen mode
    if(!$('fsPipBox')) {
      const pip = document.createElement('div');
      pip.id = 'fsPipBox';
      pip.innerHTML = `<svg id="pipSourceView" viewBox="0 0 320 360"></svg>`;
      document.body.appendChild(pip);
      bindSourceInteractions($('pipSourceView'));
    }

    // Eye-align guidance pill
    if(!$('eyeAlignBanner')) {
      const banner = document.createElement('div');
      banner.id = 'eyeAlignBanner';
      banner.innerHTML = `<span id="eyeAlignText">Tap Left Eye on Pic 1</span><button type="button" id="eyeAlignCancel">Cancel</button>`;
      document.body.appendChild(banner);
      $('eyeAlignCancel').onclick = () => cancelEyeAlign();
    }
  }

  function syncFullscreenButtons() {
    if($('fsUndoBtn')) $('fsUndoBtn').disabled = !past.length;
    if($('fsRedoBtn')) $('fsRedoBtn').disabled = !future.length;
    document.body.classList.toggle('fs-show-pip', isFullscreen && (category === 'mask' || eyeAlignStep === 1 || eyeAlignStep === 2));
  }

  function toggleFullscreen(force) {
    isFullscreen = typeof force === 'boolean' ? force : !isFullscreen;
    document.body.classList.toggle('fs-result-mode', isFullscreen);
    if(isFullscreen && state.mode !== 'composite') {
      state.mode = 'composite';
    }
    syncFullscreenButtons();
    render();
  }

  // --- FEATURE 1: AUTO SKIN TONE & LIGHTING MATCH ---
  function extractImageUrl(charObj) {
    const m = (charObj.head || '').match(/href="([^"]+)"/);
    return m ? m[1] : null;
  }

  function sampleRegionRgb(imgUrl, w, h, cx, cy, rx, ry, mirror=false) {
    return new Promise((resolve) => {
      if(!imgUrl) return resolve(null);
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        const scale = Math.min(1, 256 / Math.max(w, h));
        const cw = Math.max(16, Math.round(w * scale));
        const ch = Math.max(16, Math.round(h * scale));
        c.width = cw; c.height = ch;
        const ctx = c.getContext('2d');
        if(mirror) {
          ctx.translate(cw, 0);
          ctx.scale(-1, 1);
        }
        ctx.drawImage(img, 0, 0, cw, ch);
        const sx = Math.max(0, Math.min(cw - 4, Math.round((cx - rx * 0.45) * scale)));
        const sy = Math.max(0, Math.min(ch - 4, Math.round((cy - ry * 0.35) * scale)));
        const sw = Math.max(4, Math.min(cw - sx, Math.round(rx * 0.9 * scale)));
        const sh = Math.max(4, Math.min(ch - sy, Math.round(ry * 0.7 * scale)));
        const data = ctx.getImageData(sx, sy, sw, sh).data;
        let r=0, g=0, b=0, lumSq=0, count=0;
        for(let i=0; i<data.length; i+=4) {
          if(data[i+3] < 128) continue;
          const pr = data[i], pg = data[i+1], pb = data[i+2];
          r += pr; g += pg; b += pb;
          const l = 0.299*pr + 0.587*pg + 0.114*pb;
          lumSq += l*l;
          count++;
        }
        if(!count) return resolve(null);
        r /= count; g /= count; b /= count;
        const lum = 0.299*r + 0.587*g + 0.114*b;
        const std = Math.sqrt(Math.max(0, lumSq/count - lum*lum));
        resolve({ r, g, b, lum, std });
      };
      img.onerror = () => resolve(null);
      img.src = imgUrl;
    });
  }

  async function autoMatchSkinTone() {
    const sObj = library[state.source], tObj = library[state.target];
    if(!sObj.isRaster || !tObj.isRaster) return;
    const sd = dims(sObj), td = dims(tObj);
    const sUrl = extractImageUrl(sObj), tUrl = extractImageUrl(tObj);
    const tcx = td.w / 2 + state.x, tcy = td.h * 0.4 + state.y;
    const [srcStats, tgtStats] = await Promise.all([
      sampleRegionRgb(sUrl, sd.w, sd.h, state.mask.cx, state.mask.cy, state.mask.rx, state.mask.ry, state.sourceMirror),
      sampleRegionRgb(tUrl, td.w, td.h, tcx, tcy + state.mask.ry * state.scale * 0.35, state.mask.rx * state.scale, state.mask.ry * state.scale, state.targetMirror)
    ]);
    if(!srcStats || !tgtStats || srcStats.lum < 5) return;

    beginGesture();
    const lumRatio = tgtStats.lum / srcStats.lum;
    const nextBrightness = Math.max(60, Math.min(140, Math.round(100 * Math.pow(lumRatio, 0.72))));
    const srcWarm = (srcStats.r - srcStats.b);
    const tgtWarm = (tgtStats.r - tgtStats.b);
    const nextWarmth = Math.max(-45, Math.min(45, Math.round((tgtWarm - srcWarm) * 0.55)));
    const stdRatio = srcStats.std > 4 ? (tgtStats.std / srcStats.std) : 1;
    const nextContrast = Math.max(70, Math.min(130, Math.round(100 * (0.7 + 0.3 * stdRatio))));

    state.sourceTone = {
      ...state.sourceTone,
      brightness: nextBrightness,
      contrast: nextContrast,
      warmth: nextWarmth
    };
    state.toneTarget = 'source';
    endGesture();
    render();
  }

  // --- FEATURE 2: 2-POINT EYE ALIGNMENT ---
  function startEyeAlign() {
    eyeAlignStep = 1;
    eyePoints = [];
    updateEyeAlignBanner();
    syncFullscreenButtons();
  }
  function cancelEyeAlign() {
    eyeAlignStep = 0;
    eyePoints = [];
    updateEyeAlignBanner();
    syncFullscreenButtons();
  }
  function updateEyeAlignBanner() {
    const banner = $('eyeAlignBanner');
    if(!banner) return;
    const labels = [
      '',
      '1/4: Tap Left Eye on Pic 1',
      '2/4: Tap Right Eye on Pic 1',
      '3/4: Tap Left Eye on Result (Pic 2)',
      '4/4: Tap Right Eye on Result (Pic 2)'
    ];
    banner.classList.toggle('active', eyeAlignStep > 0);
    if(eyeAlignStep > 0) $('eyeAlignText').textContent = labels[eyeAlignStep];
  }
  function handleEyeTap(stage, pt) {
    if(eyeAlignStep === 0) return false;
    if((eyeAlignStep === 1 || eyeAlignStep === 2) && stage !== 'source') return false;
    if((eyeAlignStep === 3 || eyeAlignStep === 4) && stage !== 'result') return false;

    eyePoints.push(pt);
    eyeAlignStep++;
    if(eyeAlignStep > 4) {
      const [s1, s2, t1, t2] = eyePoints;
      const sdx = s2.x - s1.x, sdy = s2.y - s1.y;
      const tdx = t2.x - t1.x, tdy = t2.y - t1.y;
      const sDist = Math.hypot(sdx, sdy);
      const tDist = Math.hypot(tdx, tdy);
      if(sDist > 2 && tDist > 2) {
        beginGesture();
        const newScale = Number(Math.max(0.05, Math.min(4, tDist / sDist)).toFixed(3));
        const sAngle = Math.atan2(sdy, sdx);
        const tAngle = Math.atan2(tdy, tdx);
        const deg = Math.round(((tAngle - sAngle) * 180 / Math.PI + 540) % 360 - 180);
        const rad = deg * Math.PI / 180;

        const sd = dims(library[state.source]), td = dims(library[state.target]);
        const scx = sd.w / 2, scy = sd.h * 0.4;
        const tcx = td.w / 2, tcy = td.h * 0.4;

        // Solve for (x, y) so transformed s1 lands exactly on t1
        const vx = (s1.x - scx) * newScale;
        const vy = (s1.y - scy) * newScale;
        const rx = vx * Math.cos(rad) - vy * Math.sin(rad);
        const ry = vx * Math.sin(rad) + vy * Math.cos(rad);

        state.scale = Number(newScale.toFixed(2));
        state.rotation = deg;
        state.x = Math.round(t1.x - tcx - rx);
        state.y = Math.round(t1.y - tcy - ry);
        endGesture();
      }
      cancelEyeAlign();
      render();
    } else {
      updateEyeAlignBanner();
      syncFullscreenButtons();
    }
    return true;
  }

  // Editing control definitions.
  const isMask=k=>['cx','cy','rx','ry'].includes(k);
  const isTone=k=>['brightness','contrast','saturation','warmth'].includes(k);
  function activeToneObj() {
    const key = state.toneTarget === 'target' ? 'targetTone' : 'sourceTone';
    if(!state[key]) state[key] = defaultTone();
    return state[key];
  }
  function getSliderDef(k) {
    const s = dims(library[state.source]);
    const t = dims(library[state.target]);
    const maxDim = Math.max(s.w, s.h, t.w, t.h);
    const defs = {
      cx: ['cx','Mask X',0,s.w,1],
      cy: ['cy','Mask Y',0,s.h,1],
      rx: ['rx','Width',12,Math.round(s.w*0.65),1],
      ry: ['ry','Height',12,Math.round(s.h*0.65),1],
      scale: ['scale','Scale',0.01,4,0.01],
      rotation: ['rotation','Rotate',-180,180,1],
      x: ['x','Pos X',-t.w,t.w,1],
      y: ['y','Pos Y',-t.h,t.h,1],
      feather: ['feather','Edge fade',0,100,1],
      neckFade: ['neckFade','Neck fade',0,100,1],
      softness: ['softness','Softness',0,100,1],
      brightness: ['brightness','Brightness',50,150,1],
      contrast: ['contrast','Contrast',50,150,1],
      saturation: ['saturation','Saturation',0,200,1],
      warmth: ['warmth','Warmth',-50,50,1],
      brushSize: ['brushSize','Brush',2,Math.max(60, Math.round(maxDim*0.12)),1]
    };
    return defs[k];
  }
  function get(k) {
    if(isMask(k)) return state.mask[k];
    if(isTone(k)) return activeToneObj()[k];
    return state[k] ?? 0;
  }
  function normalizeMask(m) {
    const s = dims(library[state.source]);
    const rx = Math.max(12, Math.min(Math.round(s.w * 0.65), Math.round(m.rx)));
    const ry = Math.max(12, Math.min(Math.round(s.h * 0.65), Math.round(m.ry)));
    const cx = Math.max(0, Math.min(s.w, Math.round(m.cx)));
    const cy = Math.max(0, Math.min(s.h, Math.round(m.cy)));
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
      }
      $(id+'ImportStatus').textContent='';
      render();
    };
  }
  const categories= {
    mask:['cx','cy','rx','ry'],
    eraser:['brushSize'],
    placement:['scale','rotation','x','y'],
    blend:['feather','neckFade','softness','brightness','contrast','saturation','warmth']
  };
  let category='mask',selected='cx',rulerDrag=null;
  const glyph= {
    cx:'↔',cy:'↕',rx:'↔',ry:'↕',scale:'⊕',rotation:'↻',x:'⇆',y:'⇅',
    feather:'◐',neckFade:'⬓',softness:'◌',brightness:'☼',contrast:'◑',saturation:'◉',warmth:'♨',
    brushSize:'●'
  };
  const definition=()=>getSliderDef(selected);
  function formatValue(k,v) {
    if(k==='scale')return Math.round(v*100)+'%';
    if(['feather','neckFade','softness','brightness','contrast','saturation'].includes(k))return Math.round(v)+'%';
    if(k==='rotation')return Math.round(v)+'°';
    if(k==='warmth')return (v>0?'+':'')+Math.round(v);
    if(k==='brushSize')return Math.round(v)+'px';
    return Math.round(v);
  }
  function updateRuler() {
    const [k,label,min,max,step]=definition(),v=get(k),r=$('ruler');
    const who = isTone(k) ? (state.toneTarget === 'target' ? ' (Pic 2)' : ' (Pic 1)') : '';
    $('rulerLabel').textContent=label+who;
    $('rulerValue').textContent=formatValue(k,v);
    for(const [key,value] of [['min',min],['max',max],['now',v],['text',formatValue(k,v)]])r.setAttribute('aria-value'+key,String(value));
    r.style.setProperty('--offset',(-Math.round((v-min)/step)*5)+'px');
    for(const b of $('toolStrip').children) {
      if(b.dataset.key)b.setAttribute('aria-pressed',String(b.dataset.key===selected));
      if(b.dataset.brush)b.setAttribute('aria-pressed',String(b.dataset.brush===state.brushMode));
      if(b.dataset.toneTarget)b.setAttribute('aria-pressed',String(b.dataset.toneTarget===state.toneTarget));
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
      clearBtn.append(icon,document.createTextNode('Clear'));
      clearBtn.onclick=()=> {
        if(!state.strokes?.length)return;
        beginGesture();
        state.strokes=[];
        endGesture();
        render();
      };
      $('toolStrip').append(clearBtn);
    }
    if(next==='placement') {
      const eyeBtn=document.createElement('button'),icon=document.createElement('span');
      eyeBtn.type='button';
      eyeBtn.className='tool-button';
      icon.className='tool-symbol';
      icon.textContent='◎';
      icon.setAttribute('aria-hidden','true');
      eyeBtn.append(icon,document.createTextNode('Eye Align'));
      eyeBtn.onclick=()=>startEyeAlign();
      $('toolStrip').append(eyeBtn);
    }
    if(next==='blend') {
      const matchBtn=document.createElement('button'),mIcon=document.createElement('span');
      matchBtn.type='button';
      matchBtn.className='tool-button';
      mIcon.className='tool-symbol';
      mIcon.textContent='✦';
      mIcon.setAttribute('aria-hidden','true');
      matchBtn.append(mIcon,document.createTextNode('Auto Match'));
      matchBtn.onclick=()=>autoMatchSkinTone();
      $('toolStrip').append(matchBtn);

      for(const [tKey,label,sym] of [['source','Pic 1','01'],['target','Pic 2','02']]) {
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
      resetToneBtn.append(icon,document.createTextNode('Reset'));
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
    syncFullscreenButtons();
    render();
  }
  function setValue(k,value) {
    const [, ,min,max,step]=getSliderDef(k);
    const v=Number(Math.max(min,Math.min(max,Math.round(value/step)*step)).toFixed(2));
    if(isMask(k)) {
      state.mask = normalizeMask({...state.mask, [k]: v});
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
    state.x=0;
    state.y=0;
    state.rotation=0;
    state.scale=Number(Math.max(0.05, Math.min(3, t.w / s.w)).toFixed(2));
    state.mode='composite';
    render();
  }
  $('faceMode').onclick=()=>setKind('face');
  $('headMode').onclick=()=>setKind('head');

  function buildSourceFilter(filterId, tone, softness=0) {
    const t = tone || defaultTone();
    const b=(t.brightness??100)/100, c=(t.contrast??100)/100, sat=(t.saturation??100)/100, w=(t.warmth??0)/100;
    const hasTone = !(b===1&&c===1&&sat===1&&w===0);
    const blurPx = softness > 0 ? (softness / 100) * 1.1 : 0;
    if(!hasTone && blurPx <= 0) return '';
    const rSlope=b*c*(1+w*0.35), gSlope=b*c*(1+w*0.1), bSlope=b*c*(1-w*0.4);
    const intercept=0.5*(1-c);
    return `<filter id="${filterId}" color-interpolation-filters="sRGB">`+
      (hasTone
        ? `<feComponentTransfer>`+
          `<feFuncR type="linear" slope="${rSlope.toFixed(4)}" intercept="${intercept.toFixed(4)}"/>`+
          `<feFuncG type="linear" slope="${gSlope.toFixed(4)}" intercept="${intercept.toFixed(4)}"/>`+
          `<feFuncB type="linear" slope="${bSlope.toFixed(4)}" intercept="${intercept.toFixed(4)}"/>`+
          `</feComponentTransfer>`+
          `<feColorMatrix type="saturate" values="${sat.toFixed(4)}"/>`
        : '') +
      (blurPx > 0 ? `<feGaussianBlur stdDeviation="${blurPx.toFixed(2)}"/>` : '') +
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
  function renderTargetLayer(prefix) {
    const t=library[state.target], td=dims(t);
    const fDef = buildSourceFilter(prefix+'Tone', state.targetTone, 0);
    const defs = fDef ? `<defs>${fDef}</defs>` : '';
    const keepTargetHead = state.swapKind === 'face' || t.isRaster;
    const baseArt = backdrop(t) + flipItem(body(t) + (keepTargetHead ? head(t) : ''), state.targetMirror, td.w);
    const graded = fDef ? `<g filter="url(#${prefix}Tone)">${baseArt}</g>` : baseArt;
    return defs + graded;
  }
  function maskOverlayMarkup(m, d, strokeColor='#6ee7b7', targetTag='source') {
    const pts=[['n',m.cx,m.cy-m.ry],['e',m.cx+m.rx,m.cy],['s',m.cx,m.cy+m.ry],['w',m.cx-m.rx,m.cy]];
    const isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const r = Math.max(isTouch ? 12 : 6, Math.round(Math.min(d.w, d.h) * (isTouch ? 0.036 : 0.02)));
    const hitR = r * 2.2;
    return `<g data-mask-ui="${targetTag}"><ellipse cx="${m.cx}" cy="${m.cy}" rx="${m.rx}" ry="${m.ry}" fill="rgba(110,231,183,.14)" stroke="${strokeColor}" stroke-width="${Math.max(2, r*0.25)}" stroke-dasharray="6 4" data-handle="move" data-mask-owner="${targetTag}" style="cursor:move"/>`+
      pts.map(([h,x,y])=>`<circle cx="${x}" cy="${y}" r="${hitR}" fill="transparent" data-handle="${h}" data-mask-owner="${targetTag}"/><circle cx="${x}" cy="${y}" r="${r}" fill="${strokeColor}" stroke="#081018" stroke-width="${Math.max(2, r*0.25)}" data-handle="${h}" data-mask-owner="${targetTag}" style="cursor:${h==='n'||h==='s'?'ns-resize':'ew-resize'}"/>`).join('')+'</g>';
  }
  function composite(isDragging=false) {
    const s=library[state.source],t=library[state.target];
    const sd=dims(s), td=dims(t);
    const scx=sd.w/2, scy=sd.h*0.4;
    const tcx=td.w/2, tcy=td.h*0.4;
    const transform=`translate(${tcx+state.x} ${tcy+state.y}) rotate(${state.rotation}) scale(${state.scale}) translate(${-scx} ${-scy})`;
    const srcFilterDef=buildSourceFilter('sourceToneComp', state.sourceTone, state.softness ?? 0);
    const ghostOpacity = isDragging ? ' opacity="0.62"' : '';
    const sourceLayer='<g'+(srcFilterDef?' filter="url(#sourceToneComp)"':'')+ghostOpacity+'>'+(state.cleanup?'':backdrop(s))+flipItem(head(s),state.sourceMirror,sd.w)+'</g>';
    const m=state.mask, edge=state.feather, neck=state.neckFade ?? 0;

    // Smooth boundary fade via Gaussian blur + dedicated bottom neck gradient fade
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
    const neckGrad = neck > 0
      ? `<linearGradient id="neckFadeGrad" x1="0" y1="0" x2="0" y2="1">` +
        `<stop offset="${Math.max(45, 92 - neck * 0.45).toFixed(0)}%" stop-color="white"/>` +
        `<stop offset="100%" stop-color="black"/>` +
        `</linearGradient>`
      : '';
    const fillAttr = neck > 0 ? 'url(#neckFadeGrad)' : 'white';
    const outerEllipse = `<ellipse cx="${m.cx}" cy="${m.cy}" rx="${outerRx.toFixed(1)}" ry="${outerRy.toFixed(1)}" fill="${fillAttr}"${blurStd > 0 ? ' filter="url(#edgeBlur)"' : ''}/>`;
    const coreEllipse = blurStd > 0
      ? `<ellipse cx="${m.cx}" cy="${m.cy}" rx="${innerRx.toFixed(1)}" ry="${innerRy.toFixed(1)}" fill="${fillAttr}"/>`
      : '';

    const mw=sd.w*3, mh=sd.h*3;
    const defs='<defs>'+srcFilterDef+blurFilter+neckGrad+
      `<mask id="cutoutMask" maskUnits="userSpaceOnUse" x="${-sd.w}" y="${-sd.h}" width="${mw}" height="${mh}">`+
      `<rect x="${-sd.w}" y="${-sd.h}" width="${mw}" height="${mh}" fill="black"/>`+
      outerEllipse + coreEllipse + renderStrokes(state.strokes, false)+
      '</mask></defs>';
    const targetLayer = renderTargetLayer('compTgt');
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
    syncFullscreenButtons();
    const s=library[state.source], t=library[state.target];
    const sd=dims(s), td=dims(t);
    $('source').value=state.source;
    $('target').value=state.target;
    $('sourceView').setAttribute('viewBox', `0 0 ${sd.w} ${sd.h}`);
    $('targetView').setAttribute('viewBox', `0 0 ${td.w} ${td.h}`);
    $('resultView').setAttribute('viewBox', `0 0 ${td.w} ${td.h}`);
    const showHandles = state.overlay && category !== 'eraser';
    const sourceOverlay = state.overlay ? (renderStrokes(state.strokes, true) + (showHandles ? maskOverlayMarkup(state.mask, sd, '#6ee7b7', 'source') : '')) : '';
    const srcFilterDef = buildSourceFilter('sourceTonePreview', state.sourceTone, 0);
    const srcDefs = srcFilterDef ? `<defs>${srcFilterDef}</defs>` : '';
    const srcArt = backdrop(s)+flipItem(body(s)+head(s),state.sourceMirror,sd.w);
    const sourceMarkup = srcDefs + (srcFilterDef ? `<g filter="url(#sourceTonePreview)">${srcArt}</g>` : srcArt) + sourceOverlay;

    $('sourceView').innerHTML = sourceMarkup;
    $('sourceView').style.cursor=category==='eraser'?'crosshair':'default';
    $('sourceView').style.touchAction='none';

    if($('pipSourceView')) {
      $('pipSourceView').setAttribute('viewBox', `0 0 ${sd.w} ${sd.h}`);
      $('pipSourceView').innerHTML = sourceMarkup;
    }

    $('targetView').innerHTML=renderTargetLayer('prevTgt');
    $('targetView').style.touchAction='pan-y';

    const isDragging = Boolean(placement || activePointers.size >= 2);
    $('resultView').innerHTML=state.mode==='original'?renderTargetLayer('resOrigTgt'):state.mode==='mask'?`<rect width="${sd.w}" height="${sd.h}" fill="#101010"/><g fill="#fff">`+
    M.ellipse(state.mask)+'</g>'+renderStrokes(state.strokes, false):composite(isDragging);
    if(state.mode==='mask')$('resultView').setAttribute('viewBox', `0 0 ${sd.w} ${sd.h}`);
    $('resultView').style.cursor=category==='eraser'?'crosshair':'default';
    $('resultView').style.touchAction='none';
    $('faceMode').setAttribute('aria-pressed',String(state.swapKind==='face'));
    $('headMode').setAttribute('aria-pressed',String(state.swapKind==='head'));
    $('overlay').checked=state.overlay;
    $('cleanup').checked=state.cleanup;
    $('mode').value=state.mode;
    for(const [id,key] of [['mirrorSource','sourceMirror'],['mirrorTarget','targetMirror']])$(id).setAttribute('aria-pressed',String(state[key]));
    updateRuler();
  }

  // Pointer interaction (Source + PiP mask handles, Eraser brush, 1-finger drag + 2-finger pinch/rotate on Result).
  const sourceView=$('sourceView'), resultView=$('resultView');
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

  function bindSourceInteractions(svgEl) {
    svgEl.addEventListener('pointerdown',e=> {
      if(e.button!==0)return;
      if(eyeAlignStep === 1 || eyeAlignStep === 2) {
        const p=svgPoint(svgEl,e);
        if(handleEyeTap('source', p)) {
          e.preventDefault();
          return;
        }
      }
      if(category==='eraser') {
        startBrush(svgEl, 'strokes', ev=>svgPoint(svgEl,ev), 1, e);
        return;
      }
      const handle=e.target.getAttribute('data-handle');
      if(handle) {
        beginGesture();
        const p=svgPoint(svgEl,e);
        maskDrag={id:e.pointerId,svg:svgEl,handle,x:p.x,y:p.y,orig:{...state.mask}};
        svgEl.setPointerCapture(e.pointerId);
        e.preventDefault();
      }
    },true);
    svgEl.addEventListener('pointermove',e=> {
      if(brushing&&brushing.id===e.pointerId&&brushing.svg===svgEl) {
        const p=brushing.pointFn(e);
        brushing.stroke.pts.push([p.x,p.y]);
        e.stopImmediatePropagation();
        render();
        return;
      }
      if(maskDrag&&maskDrag.id===e.pointerId&&maskDrag.svg===svgEl) {
        const p=svgPoint(svgEl,e);
        const dx=p.x-maskDrag.x, dy=p.y-maskDrag.y, o=maskDrag.orig;
        const next={...o};
        if(maskDrag.handle==='move'){next.cx=o.cx+dx;next.cy=o.cy+dy;}
        if(maskDrag.handle==='e')next.rx=Math.abs(o.rx+dx);
        if(maskDrag.handle==='w')next.rx=Math.abs(o.rx-dx);
        if(maskDrag.handle==='s')next.ry=Math.abs(o.ry+dy);
        if(maskDrag.handle==='n')next.ry=Math.abs(o.ry-dy);
        state.mask=normalizeMask(next);
        render();
      }
    },true);
    for(const event of ['pointerup','pointercancel','lostpointercapture']) {
      svgEl.addEventListener(event,e=> {
        if(brushing&&brushing.id===e.pointerId)brushing=null;
        if(maskDrag&&maskDrag.id===e.pointerId)maskDrag=null;
        endGesture();
      });
    }
  }
  bindSourceInteractions(sourceView);

  let placement=null;
  const activePointers = new Map();
  let pinchStart = null;

  function setGhostMode(active) {
    const g = resultView.querySelector('[data-placement] > g > g');
    if(g) {
      if(active) g.setAttribute('opacity', '0.62');
      else g.removeAttribute('opacity');
    }
  }

  resultView.addEventListener('pointerdown',e=> {
    if(e.button!==0)return;
    if(eyeAlignStep === 3 || eyeAlignStep === 4) {
      const p=svgPoint(resultView,e);
      if(handleEyeTap('result', p)) {
        e.preventDefault();
        return;
      }
    }
    if(category==='eraser'&&state.mode==='composite') {
      startBrush(resultView, 'strokes', resultToSourcePoint, state.scale, e);
      return;
    }
    if(state.mode!=='composite')return;
    if(!isFullscreen && !e.target.closest('[data-placement]'))return;

    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    resultView.setPointerCapture(e.pointerId);
    beginGesture();
    setGhostMode(true);

    if(activePointers.size === 2) {
      placement = null;
      const pts = Array.from(activePointers.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const ang = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) * 180 / Math.PI;
      pinchStart = { dist: Math.max(10, dist), ang, scale: state.scale, rotation: state.rotation };
    } else if(activePointers.size === 1) {
      const p=svgPoint(resultView,e);
      placement= {
        id:e.pointerId,x:p.x,y:p.y,ox:state.x,oy:state.y
      };
    }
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
    if(activePointers.has(e.pointerId)) {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    const td=dims(library[state.target]), sd=dims(library[state.source]);
    const placedEl = resultView.querySelector('[data-placement]');

    if(activePointers.size >= 2 && pinchStart) {
      const pts = Array.from(activePointers.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const ang = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) * 180 / Math.PI;
      state.scale = Number(Math.max(0.05, Math.min(4, pinchStart.scale * (dist / pinchStart.dist))).toFixed(2));
      const rawRot = pinchStart.rotation + (ang - pinchStart.ang);
      state.rotation = Math.max(-180, Math.min(180, Math.round(((rawRot + 540) % 360) - 180)));
      if(placedEl) {
        const scx=sd.w/2, scy=sd.h*0.4, tcx=td.w/2, tcy=td.h*0.4;
        placedEl.setAttribute('transform', `translate(${tcx+state.x} ${tcy+state.y}) rotate(${state.rotation}) scale(${state.scale}) translate(${-scx} ${-scy})`);
      }
      updateRuler();
      return;
    }

    if(!placement||placement.id!==e.pointerId)return;
    const p=svgPoint(resultView,e);
    state.x=Math.max(-td.w,Math.min(td.w,Math.round(placement.ox+p.x-placement.x)));
    state.y=Math.max(-td.h,Math.min(td.h,Math.round(placement.oy+p.y-placement.y)));
    if(placedEl) {
      const scx=sd.w/2, scy=sd.h*0.4, tcx=td.w/2, tcy=td.h*0.4;
      placedEl.setAttribute('transform', `translate(${tcx+state.x} ${tcy+state.y}) rotate(${state.rotation}) scale(${state.scale}) translate(${-scx} ${-scy})`);
    } else {
      render();
    }
  },true);

  for(const event of ['pointerup','pointercancel','lostpointercapture']) {
    resultView.addEventListener(event,e=> {
      activePointers.delete(e.pointerId);
      if(activePointers.size < 2) pinchStart = null;
      if(placement&&placement.id===e.pointerId)placement=null;
      if(brushing&&brushing.id===e.pointerId)brushing=null;
      if(activePointers.size === 0) {
        setGhostMode(false);
        endGesture();
      }
    });
  }
  window.addEventListener('pointerup',()=>{ activePointers.clear(); pinchStart=null; setGhostMode(false); endGesture(); });
  window.addEventListener('pointercancel',()=>{ activePointers.clear(); pinchStart=null; setGhostMode(false); endGesture(); });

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
    const sd=dims(library[state.source]);
    state.mask=preset(state.swapKind, sd.w, sd.h);
    state.strokes=[];
    render();
  };
  $('reset').onclick=()=> {
    ++importVersion.source;
    ++importVersion.target;
    state=initial();
    if($('sourceImportStatus')) $('sourceImportStatus').textContent='';
    if($('targetImportStatus')) $('targetImportStatus').textContent='';
    if($('sourcePickBtn')) $('sourcePickBtn').textContent='+ Pic 1';
    if($('targetPickBtn')) $('targetPickBtn').textContent='+ Pic 2';
    render();
  };
  $('swap').onclick=()=> {
    ++importVersion.source;
    ++importVersion.target;
    if($('sourceImportStatus')) $('sourceImportStatus').textContent='';
    if($('targetImportStatus')) $('targetImportStatus').textContent='';
    [state.source,state.target]=[state.target,state.source];
    [state.sourceMirror,state.targetMirror]=[state.targetMirror,state.sourceMirror];
    [state.sourceTone,state.targetTone]=[state.targetTone,state.sourceTone];
    const sd=dims(library[state.source]), td=dims(library[state.target]);
    state.mask=preset(state.swapKind, sd.w, sd.h);
    state.strokes=[];
    state.scale = Number(Math.max(0.05, Math.min(3, td.w / sd.w)).toFixed(2));
    state.x = 0;
    state.y = 0;
    render();
  };

  // Export clean PNG (uses iOS Share Sheet for direct Camera Roll saving when available).
  $('save').onclick=async()=> {
    if($('save').disabled)return;
    $('save').disabled=true;
    $('status').textContent='Exporting…';
    const tObj=library[state.target], td=dims(tObj);
    const outW = tObj.exportW || td.w;
    const outH = tObj.exportH || td.h;
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${outW}" height="${outH}" viewBox="0 0 ${td.w} ${td.h}">`+composite(false)+`</svg>`;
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
      const fileName = state.swapKind==='face'?'face-composite.png':'head-composite.png';
      const file = new File([blob], fileName, { type: 'image/png' });

      if(navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file] });
        $('status').textContent=`Saved (${outW}×${outH})`;
      } else {
        const png=URL.createObjectURL(blob),a=document.createElement('a');
        a.href=png;
        a.download=fileName;
        a.click();
        setTimeout(()=>URL.revokeObjectURL(png),1000);
        $('status').textContent=`PNG exported (${outW}×${outH})`;
      }
    }catch(e) {
      if(e && e.name !== 'AbortError') $('status').textContent=e.message;
      else $('status').textContent='Ready';
    }finally {
      URL.revokeObjectURL(url);
      $('save').disabled=false;
    }
  };

  // Initialize the interface.
  setupMinimalAndFullscreenUI();
  ensureEraserTab();
  tools('mask');
  render();
})();
