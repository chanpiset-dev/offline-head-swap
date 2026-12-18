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
    hairTintStrokes:[],
    hairTintColor:'#1a1718',
    hairTintOpacity:85,
    scale:1,rotation:0,x:0,y:0,overlay:true,cleanup:true,mode:'composite'
  });
  let state=initial(), past=[], future=[], last=JSON.stringify(state), restoring=false, gesture=false, isFullscreen=false;
  let eyeAlignStep = 0;
  let eyePoints = [];

  // Undo and redo history.
  function undoState(from,to) {
    if(!from.length)return;
    ++importVersion.source;
    ++importVersion.target;
    if($('sourceImportStatus')) $('sourceImportStatus').textContent='';
    if($('targetImportStatus')) $('targetImportStatus').textContent='';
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
        sampleSourceHairColor();
      }
      if(id==='target') {
        state.hairTintStrokes=[];
      }
      const sdNow = dims(library[state.source]), tdNow = dims(library[state.target]);
      state.scale = Number(Math.max(0.05, Math.min(3, tdNow.w / sdNow.w)).toFixed(2));
      state.x = 0;
      state.y = 0;
      if(library[state.source].isRaster) {
        if(state.feather === 0) state.feather = 22;
        if(state.neckFade === 0) state.neckFade = 35;
      }
      if(status) status.textContent=`${art.w}×${art.h}`;
      const pill = $(id+'PickBtn');
      if(pill) pill.textContent = `✓ ${file.name.slice(0, 12)}${file.name.length>12?'…':''}`;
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
      #sourceFile,
      #targetFile,
      label[for="sourceFile"],
      label[for="targetFile"],
      .checkbox-row[for="cleanup"],
      label:has(#cleanup) {
        display: none !important;
      }

      .hero, header {
        padding-top: 8px !important;
        padding-bottom: 6px !important;
        margin-bottom: 6px !important;
      }
      .hero h1, header h1 {
        font-size: 19px !important;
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

      .min-pick-btn {
        display: block;
        width: 100%;
        margin: 6px 0 8px 0;
        background: rgba(110, 231, 183, 0.14);
        color: #6ee7b7;
        border: 1px solid rgba(110, 231, 183, 0.45);
        border-radius: 10px;
        padding: 8px 10px;
        font-size: 12px;
        font-weight: 700;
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
        margin: 0 0 6px 0 !important;
      }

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
        white-space: nowrap;
      }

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
        padding: 6px 12px;
        font-size: 13px;
        font-weight: 600;
        white-space: nowrap;
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
      }
      #fsTopBar button.primary {
        background: #facc15;
        color: #090d16;
        border-color: #facc15;
      }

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
        flex-wrap: nowrap !important;
        overflow-x: auto !important;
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
      .hair-swatch {
        display: inline-block;
        width: 12px;
        height: 12px;
        border-radius: 999px;
        border: 1.5px solid #fff;
        margin-right: 4px;
        vertical-align: middle;
      }
    `;
    document.head.appendChild(style);
  }

  function setupMinimalAndFullscreenUI() {
    injectMinimalStyles();

    for(const [id, svgId, label] of [['source', 'sourceView', '+ Pic 1'], ['target', 'targetView', '+ Pic 2']]) {
      const svgEl = $(svgId);
      if(svgEl && !$(id+'PickBtn')) {
        const btn = document.createElement('button');
        btn.id = id+'PickBtn';
        btn.type = 'button';
        btn.className = 'min-pick-btn';
        btn.textContent = label;
        btn.onclick = () => $(id+'File').click();
        svgEl.parentElement.querySelector('.panel-top').appendChild(btn);
      }
    }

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
          <button type="button" id="fsModeBtn">Before</button>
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

    if(!$('fsPipBox')) {
      const pip = document.createElement('div');
      pip.id = 'fsPipBox';
      pip.innerHTML = `<svg id="pipSourceView" viewBox="0 0 320 360"></svg>`;
      document.body.appendChild(pip);
      bindSourceInteractions($('pipSourceView'));
    }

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

  // Full-screen keyboard lifecycle. Keep the existing distributed layout intact.
  let fullscreenReturnFocus=null, fullscreenBackground=[];
  function fullscreenFocusRoots() {
    return [$('fsTopBar'),$('eyeAlignBanner'),document.querySelector('.settings'),
      $('resultSection'),$('fsPipBox')].filter(Boolean);
  }
  function fullscreenTabStops() {
    const selector='button, a[href], input, select, textarea, [tabindex], [contenteditable="true"]';
    return fullscreenFocusRoots().flatMap(root=>Array.from(root.querySelectorAll(selector)))
      .filter(el=>el.tabIndex>=0&&!el.matches(':disabled')&&!el.closest('[inert], [aria-hidden="true"]')
        &&el.getClientRects().length>0&&getComputedStyle(el).visibility==='visible');
  }
  function keepFullscreenTab(e) {
    if(!isFullscreen || e.key!=='Tab' || e.ctrlKey || e.altKey || e.metaKey || e.defaultPrevented)return;
    const stops=fullscreenTabStops();
    if(!stops.length)return;
    const current=stops.indexOf(document.activeElement);
    const next=current<0?(e.shiftKey?stops.length-1:0):
      (current+(e.shiftKey?-1:1)+stops.length)%stops.length;
    e.preventDefault();
    stops[next].focus();
  }
  function keepFullscreenFocus(e) {
    if(isFullscreen&&!fullscreenFocusRoots().some(root=>root.contains(e.target))) {
      fullscreenTabStops()[0]?.focus();
    }
  }
  function enterFullscreenFocus() {
    fullscreenReturnFocus=$('enterFsBtn') || document.activeElement;
    const regions=[
      document.querySelector('main > header'),
      document.querySelector('#illustrationsWorkspace > .illustration-heading'),
      document.querySelector('#illustrationsWorkspace > .mode-intro'),
      $('sourceView')?.closest('section'),$('targetView')?.closest('section')
    ].filter(Boolean);
    // Do not inert the shared main/grid/workspace or the active settings/result.
    fullscreenBackground=regions.map(el=>({el,inert:el.inert}));
    for(const {el} of fullscreenBackground)el.inert=true;
    document.addEventListener('keydown',keepFullscreenTab,true);
    document.addEventListener('focusin',keepFullscreenFocus,true);
    $('fsDoneBtn')?.focus();
  }
  function exitFullscreenFocus() {
    document.removeEventListener('keydown',keepFullscreenTab,true);
    document.removeEventListener('focusin',keepFullscreenFocus,true);
    for(const {el,inert} of fullscreenBackground)el.inert=inert;
    fullscreenBackground=[];
    const opener=fullscreenReturnFocus;
    fullscreenReturnFocus=null;
    const destination=opener?.isConnected?opener:($('enterFsBtn') || $('maskTab'));
    destination?.focus();
  }

  function toggleFullscreen(force) {
    const wasFullscreen=isFullscreen;
    isFullscreen = typeof force === 'boolean' ? force : !isFullscreen;
    document.body.classList.toggle('fs-result-mode', isFullscreen);
    if(isFullscreen && state.mode !== 'composite') {
      state.mode = 'composite';
    }
    syncFullscreenButtons();
    render();
    if(isFullscreen&&!wasFullscreen)enterFullscreenFocus();
    else if(!isFullscreen&&wasFullscreen)exitFullscreenFocus();
  }

  // --- IMAGE SAMPLING & AUTO SKIN / HAIR SHADE PICKER ---
  function extractImageUrl(charObj) {
    const m = (charObj.head || '').match(/href="([^"]+)"/);
    return m ? m[1] : null;
  }

  function loadImageElement(url) {
    return new Promise((resolve) => {
      if(!url) return resolve(null);
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
  }

  function rgbToHex(r, g, b) {
    const toHex = n => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  async function sampleSourceHairColor() {
    const sObj = library[state.source];
    if(!sObj || !sObj.isRaster) return;
    const sd = dims(sObj);
    const sImg = await loadImageElement(extractImageUrl(sObj));
    if(!sImg) return;

    const sc = document.createElement('canvas');
    const sScale = Math.min(1, 256 / Math.max(sd.w, sd.h));
    sc.width = Math.max(16, Math.round(sd.w * sScale));
    sc.height = Math.max(16, Math.round(sd.h * sScale));
    const sCtx = sc.getContext('2d');
    if(state.sourceMirror) {
      sCtx.translate(sc.width, 0);
      sCtx.scale(-1, 1);
    }
    sCtx.drawImage(sImg, 0, 0, sc.width, sc.height);

    const m = state.mask;
    const hx0 = Math.max(0, Math.round((m.cx - m.rx * 0.65) * sScale));
    const hy0 = Math.max(0, Math.round((m.cy - m.ry * 0.92) * sScale));
    const hw = Math.max(4, Math.min(sc.width - hx0, Math.round(m.rx * 1.3 * sScale)));
    const hh = Math.max(4, Math.min(sc.height - hy0, Math.round(m.ry * 0.48 * sScale)));
    const sData = sCtx.getImageData(hx0, hy0, hw, hh).data;

    const hairSamples = [];
    for(let i=0; i<sData.length; i+=4) {
      if(sData[i+3] < 128) continue;
      const r = sData[i], g = sData[i+1], b = sData[i+2];
      const lum = 0.299*r + 0.587*g + 0.114*b;
      hairSamples.push({ r, g, b, lum });
    }
    if(!hairSamples.length) return;
    hairSamples.sort((a, b) => a.lum - b.lum);
    const qStart = Math.floor(hairSamples.length * 0.15);
    const qEnd = Math.max(qStart + 1, Math.floor(hairSamples.length * 0.45));
    let sr=0, sg=0, sb=0, sCnt=0;
    for(let i=qStart; i<qEnd; i++) {
      sr += hairSamples[i].r; sg += hairSamples[i].g; sb += hairSamples[i].b; sCnt++;
    }
    state.hairTintColor = rgbToHex(sr/sCnt, sg/sCnt, sb/sCnt);
    const swatch = $('hairSwatch');
    if(swatch) swatch.style.background = state.hairTintColor;
    render();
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
      brushSize: ['brushSize','Brush',2,Math.max(60, Math.round(maxDim*0.12)),1],
      hairTintOpacity: ['hairTintOpacity','Tint strength',0,100,1]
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
      if(id==='target') {
        state.hairTintStrokes=[];
      }
      if($(id+'ImportStatus')) $(id+'ImportStatus').textContent='';
      render();
    };
  }
  const categories= {
    mask:['cx','cy','rx','ry'],
    eraser:['brushSize'],
    hair:['brushSize','hairTintOpacity'],
    placement:['scale','rotation','x','y'],
    blend:['feather','neckFade','softness','brightness','contrast','saturation','warmth']
  };
  let category='mask',selected='cx',rulerDrag=null;
  const glyph= {
    cx:'↔',cy:'↕',rx:'↔',ry:'↕',scale:'⊕',rotation:'↻',x:'⇆',y:'⇅',
    feather:'◐',neckFade:'⬓',softness:'◌',brightness:'☼',contrast:'◑',saturation:'◉',warmth:'♨',
    brushSize:'●',hairTintOpacity:'💧'
  };
  const definition=()=>getSliderDef(selected);
  function formatValue(k,v) {
    if(k==='scale')return Math.round(v*100)+'%';
    if(['feather','neckFade','softness','brightness','contrast','saturation','hairTintOpacity'].includes(k))return Math.round(v)+'%';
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
  function ensureExtraTabs() {
    if(!$('eraserTab')) {
      const btn=document.createElement('button');
      btn.id='eraserTab';
      btn.type='button';
      btn.textContent='Eraser';
      btn.setAttribute('aria-pressed','false');
      btn.onclick=()=>tools('eraser');
      $('maskTab').after(btn);
    }
    if(!$('hairTab')) {
      const hBtn=document.createElement('button');
      hBtn.id='hairTab';
      hBtn.type='button';
      hBtn.textContent='Hair';
      hBtn.setAttribute('aria-pressed','false');
      hBtn.onclick=()=>tools('hair');
      $('eraserTab').after(hBtn);
    }
  }
  function tools(next) {
    category=next;
    selected=categories[next][0];
    $('toolStrip').replaceChildren();
    if(next==='eraser') {
      if(state.brushMode !== 'erase' && state.brushMode !== 'restore') state.brushMode = 'erase';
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
    if(next==='hair') {
      if(state.brushMode !== 'tint' && state.brushMode !== 'untint') state.brushMode = 'tint';
      sampleSourceHairColor();

      const pickShadeBtn=document.createElement('button');
      pickShadeBtn.type='button';
      pickShadeBtn.className='tool-button';
      const swatch=document.createElement('span');
      swatch.id='hairSwatch';
      swatch.className='hair-swatch';
      swatch.style.background=state.hairTintColor || '#1a1718';
      pickShadeBtn.append(swatch, document.createTextNode('Sample Hair'));
      pickShadeBtn.onclick=()=>sampleSourceHairColor();
      $('toolStrip').append(pickShadeBtn);

      for(const [modeKey,label,sym] of [['tint','Tint Brush','🖌'],['untint','Erase Tint','⌫']]) {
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

      const clearHairBtn=document.createElement('button'),cIcon=document.createElement('span');
      clearHairBtn.type='button';
      clearHairBtn.className='tool-button';
      cIcon.className='tool-symbol';
      cIcon.textContent='↺';
      cIcon.setAttribute('aria-hidden','true');
      clearHairBtn.append(cIcon,document.createTextNode('Reset Hair'));
      clearHairBtn.onclick=()=> {
        if(!state.hairTintStrokes?.length)return;
        beginGesture();
        state.hairTintStrokes=[];
        endGesture();
        render();
      };
      $('toolStrip').append(clearHairBtn);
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
  function renderHairTintStrokes(list) {
    if(!list||!list.length)return '';
    return list.map(st=>{
      const d=st.pts.map((p,i)=>(i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)).join(' ');
      const color=st.mode==='untint'?'#000':'#fff';
      return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${st.size}" stroke-linecap="round" stroke-linejoin="round"/>`;
    }).join('');
  }
  function renderTargetLayer(prefix) {
    const t=library[state.target], td=dims(t);
    const fDef = buildSourceFilter(prefix+'Tone', state.targetTone, 0);
    const hasHairTint = Boolean(state.hairTintStrokes && state.hairTintStrokes.length);
    const hairMaskId = prefix + 'HairTintMask';
    const hairBlurId = prefix + 'HairBlur';
    let defsContent = fDef;
    if(hasHairTint) {
      const featherStd = Math.max(4, Math.round(Math.min(td.w, td.h) * 0.006));
      defsContent += `<filter id="${hairBlurId}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${featherStd}"/></filter>` +
        `<mask id="${hairMaskId}" maskUnits="userSpaceOnUse" x="0" y="0" width="${td.w}" height="${td.h}">` +
        `<rect width="${td.w}" height="${td.h}" fill="black"/>` +
        `<g filter="url(#${hairBlurId})">${renderHairTintStrokes(state.hairTintStrokes)}</g>` +
        `</mask>`;
    }
    const defs = defsContent ? `<defs>${defsContent}</defs>` : '';
    const keepTargetHead = state.swapKind === 'face' || t.isRaster;
    const baseArt = backdrop(t) + flipItem(body(t) + (keepTargetHead ? head(t) : ''), state.targetMirror, td.w);
    const graded = fDef ? `<g filter="url(#${prefix}Tone)">${baseArt}</g>` : baseArt;
    const tintOpacity = Math.max(0, Math.min(1, (state.hairTintOpacity ?? 85) / 100));
    const hairTintOverlay = hasHairTint && tintOpacity > 0
      ? `<g mask="url(#${hairMaskId})" style="mix-blend-mode:multiply">` +
        `<rect width="${td.w}" height="${td.h}" fill="${state.hairTintColor || '#1a1718'}" opacity="${tintOpacity.toFixed(2)}"/>` +
        `</g>`
      : '';
    return defs + graded + hairTintOverlay;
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
    const showHandles = state.overlay && category !== 'eraser' && category !== 'hair';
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
    $('resultView').style.cursor=(category==='eraser'||category==='hair')?'crosshair':'default';
    $('resultView').style.touchAction='none';
    $('faceMode').setAttribute('aria-pressed',String(state.swapKind==='face'));
    $('headMode').setAttribute('aria-pressed',String(state.swapKind==='head'));
    $('overlay').checked=state.overlay;
    $('cleanup').checked=state.cleanup;
    $('mode').value=state.mode;
    for(const [id,key] of [['mirrorSource','sourceMirror'],['mirrorTarget','targetMirror']])$(id).setAttribute('aria-pressed',String(state[key]));
    updateRuler();
  }

  // Pointer interaction.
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
    if(category==='hair'&&state.mode==='composite') {
      startBrush(resultView, 'hairTintStrokes', ev=>svgPoint(resultView,ev), 1, e);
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
    state.hairTintStrokes=[];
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
    state.hairTintStrokes=[];
    state.scale = Number(Math.max(0.05, Math.min(3, td.w / sd.w)).toFixed(2));
    state.x = 0;
    state.y = 0;
    sampleSourceHairColor();
    render();
  };

  // --- PIXEL-EXACT 2D CANVAS COLOR GRADING & PNG EXPORTER (iOS Safari Compatible) ---
  function applyPixelToneAndSoftness(canvas, tone, softness=0) {
    const t = tone || defaultTone();
    const b = (t.brightness ?? 100) / 100;
    const c = (t.contrast ?? 100) / 100;
    const sat = (t.saturation ?? 100) / 100;
    const w = (t.warmth ?? 0) / 100;
    const hasTone = !(b === 1 && c === 1 && sat === 1 && w === 0);

    if(hasTone) {
      const ctx = canvas.getContext('2d');
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const d = imgData.data;
      const rSlope = b * c * (1 + w * 0.35);
      const gSlope = b * c * (1 + w * 0.1);
      const bSlope = b * c * (1 - w * 0.4);
      const intercept = 255 * 0.5 * (1 - c);

      for(let i = 0; i < d.length; i += 4) {
        if(d[i + 3] === 0) continue;
        let r = d[i] * rSlope + intercept;
        let g = d[i + 1] * gSlope + intercept;
        let bl = d[i + 2] * bSlope + intercept;

        if(sat !== 1) {
          const lum = 0.2126 * r + 0.7152 * g + 0.0722 * bl;
          r = lum + (r - lum) * sat;
          g = lum + (g - lum) * sat;
          bl = lum + (bl - lum) * sat;
        }
        d[i] = r < 0 ? 0 : r > 255 ? 255 : r;
        d[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
        d[i + 2] = bl < 0 ? 0 : bl > 255 ? 255 : bl;
      }
      ctx.putImageData(imgData, 0, 0);
    }

    if(softness > 0) {
      const factor = Math.max(0.35, 1 - (softness / 100) * 0.45);
      const sw = Math.max(8, Math.round(canvas.width * factor));
      const sh = Math.max(8, Math.round(canvas.height * factor));
      const tmp = document.createElement('canvas');
      tmp.width = sw;
      tmp.height = sh;
      const tCtx = tmp.getContext('2d');
      tCtx.drawImage(canvas, 0, 0, sw, sh);
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(tmp, 0, 0, canvas.width, canvas.height);
    }
  }

  async function renderCharacterToCanvas(charObj, w, h, mirror, tone, softness, includeBody) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');

    if(charObj.isRaster) {
      const img = await loadImageElement(extractImageUrl(charObj));
      if(img) {
        ctx.save();
        if(mirror) {
          ctx.translate(w, 0);
          ctx.scale(-1, 1);
        }
        ctx.drawImage(img, 0, 0, w, h);
        ctx.restore();
      }
      applyPixelToneAndSoftness(c, tone, softness);
      return c;
    }

    const d = dims(charObj);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${d.w} ${d.h}">` +
      (includeBody ? backdrop(charObj) : '') +
      flipItem((includeBody ? body(charObj) : '') + head(charObj), mirror, d.w) +
      `</svg>`;
    const dataUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    const im = await loadImageElement(dataUrl);
    if(im) ctx.drawImage(im, 0, 0, w, h);
    applyPixelToneAndSoftness(c, tone, softness);
    return c;
  }

  $('save').onclick=async()=> {
    if($('save').disabled)return;
    $('save').disabled=true;
    $('status').textContent='Exporting…';
    const sObj=library[state.source], tObj=library[state.target];
    const sd=dims(sObj), td=dims(tObj);
    const outW = tObj.exportW || td.w;
    const outH = tObj.exportH || td.h;
    const scaleX = outW / td.w;
    const scaleY = outH / td.h;

    try {
      const outCanvas = document.createElement('canvas');
      outCanvas.width = outW;
      outCanvas.height = outH;
      const ctx = outCanvas.getContext('2d');

      // 1. Draw Target (Pic 2) with pixel-accurate tone grading
      const tgtCanvas = await renderCharacterToCanvas(tObj, outW, outH, state.targetMirror, state.targetTone, 0, true);
      ctx.drawImage(tgtCanvas, 0, 0, outW, outH);

      // 2. Apply Hair Tint strokes on Target if present
      if(state.hairTintStrokes && state.hairTintStrokes.length) {
        const tintMask = document.createElement('canvas');
        tintMask.width = outW;
        tintMask.height = outH;
        const mCtx = tintMask.getContext('2d');
        mCtx.lineCap = 'round';
        mCtx.lineJoin = 'round';
        for(const st of state.hairTintStrokes) {
          if(!st.pts || !st.pts.length) continue;
          mCtx.globalCompositeOperation = st.mode === 'untint' ? 'destination-out' : 'source-over';
          mCtx.strokeStyle = 'rgba(255,255,255,0.85)';
          mCtx.lineWidth = st.size * scaleX;
          mCtx.beginPath();
          st.pts.forEach((p, i) => {
            if(i === 0) mCtx.moveTo(p[0] * scaleX, p[1] * scaleY);
            else mCtx.lineTo(p[0] * scaleX, p[1] * scaleY);
          });
          mCtx.stroke();
        }
        applyPixelToneAndSoftness(tintMask, null, 35);

        const tintLayer = document.createElement('canvas');
        tintLayer.width = outW;
        tintLayer.height = outH;
        const tlCtx = tintLayer.getContext('2d');
        tlCtx.fillStyle = state.hairTintColor || '#1a1718';
        tlCtx.fillRect(0, 0, outW, outH);
        tlCtx.globalCompositeOperation = 'destination-in';
        tlCtx.drawImage(tintMask, 0, 0);

        ctx.save();
        ctx.globalCompositeOperation = 'multiply';
        ctx.globalAlpha = Math.max(0, Math.min(1, (state.hairTintOpacity ?? 85) / 100));
        ctx.drawImage(tintLayer, 0, 0);
        ctx.restore();
      }

      // 3. Build Cutout Source Head (Pic 1) with pixel-accurate skin tone, softness, feather, neck fade, and eraser
      const srcCanvas = await renderCharacterToCanvas(sObj, sd.w, sd.h, state.sourceMirror, state.sourceTone, state.softness ?? 0, !state.cleanup);
      const cutCanvas = document.createElement('canvas');
      cutCanvas.width = sd.w;
      cutCanvas.height = sd.h;
      const cCtx = cutCanvas.getContext('2d');
      cCtx.drawImage(srcCanvas, 0, 0);

      const maskCanvas = document.createElement('canvas');
      maskCanvas.width = sd.w;
      maskCanvas.height = sd.h;
      const mkCtx = maskCanvas.getContext('2d');
      const m = state.mask, edge = state.feather, neck = state.neckFade ?? 0;
      const minRad = Math.min(m.rx, m.ry);
      const shrink = edge > 0 ? Math.min(0.35, (edge / 100) * 0.28) : 0;
      const outerRx = Math.max(4, m.rx * (1 - shrink));
      const outerRy = Math.max(4, m.ry * (1 - shrink));
      const innerRx = Math.max(2, m.rx * Math.max(0.45, 0.85 - (edge / 100) * 0.4));
      const innerRy = Math.max(2, m.ry * Math.max(0.45, 0.85 - (edge / 100) * 0.4));

      // Multi-ring radial feather that works identically on iOS Safari without ctx.filter
      const rings = edge > 0 ? 18 : 1;
      for(let r = rings; r >= 1; r--) {
        const t = r / rings;
        const rx = innerRx + (outerRx - innerRx) * t;
        const ry = innerRy + (outerRy - innerRy) * t;
        const alpha = edge > 0 ? Math.pow(1 - t, 1.35) * 0.28 : 1;
        mkCtx.fillStyle = `rgba(255,255,255,${alpha.toFixed(4)})`;
        mkCtx.beginPath();
        mkCtx.ellipse(m.cx, m.cy, rx, ry, 0, 0, Math.PI * 2);
        mkCtx.fill();
      }
      mkCtx.fillStyle = '#ffffff';
      mkCtx.beginPath();
      mkCtx.ellipse(m.cx, m.cy, innerRx, innerRy, 0, 0, Math.PI * 2);
      mkCtx.fill();

      // Apply Neck Fade gradient on mask
      if(neck > 0) {
        const nGrad = mkCtx.createLinearGradient(0, m.cy - outerRy, 0, m.cy + outerRy);
        nGrad.addColorStop(Math.max(0.45, 0.92 - (neck / 100) * 0.45), 'rgba(255,255,255,1)');
        nGrad.addColorStop(1, 'rgba(255,255,255,0)');
        mkCtx.globalCompositeOperation = 'destination-in';
        mkCtx.fillStyle = nGrad;
        mkCtx.fillRect(0, 0, sd.w, sd.h);
        mkCtx.globalCompositeOperation = 'source-over';
      }

      if(state.strokes && state.strokes.length) {
        mkCtx.lineCap = 'round';
        mkCtx.lineJoin = 'round';
        for(const st of state.strokes) {
          if(!st.pts || !st.pts.length) continue;
          mkCtx.globalCompositeOperation = st.mode === 'erase' ? 'destination-out' : 'source-over';
          mkCtx.strokeStyle = '#ffffff';
          mkCtx.lineWidth = st.size;
          mkCtx.beginPath();
          st.pts.forEach((p, i) => {
            if(i === 0) mkCtx.moveTo(p[0], p[1]);
            else mkCtx.lineTo(p[0], p[1]);
          });
          mkCtx.stroke();
        }
      }

      cCtx.globalCompositeOperation = 'destination-in';
      cCtx.drawImage(maskCanvas, 0, 0);

      // 4. Composite Source Head onto Target Canvas
      const scx = sd.w / 2, scy = sd.h * 0.4;
      const tcx = td.w / 2, tcy = td.h * 0.4;
      ctx.save();
      ctx.scale(scaleX, scaleY);
      ctx.translate(tcx + state.x, tcy + state.y);
      ctx.rotate(state.rotation * Math.PI / 180);
      ctx.scale(state.scale, state.scale);
      ctx.translate(-scx, -scy);
      ctx.drawImage(cutCanvas, 0, 0);
      ctx.restore();

      const blob = await new Promise(resolve => outCanvas.toBlob(resolve, 'image/png'));
      if(!blob) throw new Error('Export failed');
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
      $('save').disabled=false;
    }
  };

  // Initialize the interface.
  setupMinimalAndFullscreenUI();
  ensureExtraTabs();
  tools('mask');
  render();
})();
