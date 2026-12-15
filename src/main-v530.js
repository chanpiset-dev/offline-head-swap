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
  const initial=()=>({
    source:0,target:1,sourceMirror:false,targetMirror:false,swapKind:'head',mask:preset('head',320,360),feather:0,
    brightness:100,contrast:100,saturation:100,warmth:0,bgCutout:0,autoCutoutUrl:null,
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

  // --- AUTOMATION ENGINE: Face Detection, Auto-Align, Background Cutout & Skin Tone Match ---
  function extractDataUrl(charObj) {
    const m = (charObj.head || '').match(/href="([^"]+)"/);
    return m ? m[1] : null;
  }
  function loadImageFromChar(charObj) {
    return new Promise((resolve, reject) => {
      const url = extractDataUrl(charObj);
      if(!url) return reject(Error('Not a raster image'));
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });
  }
  // Connected-component skin cluster detector: isolates the topmost face cluster and ignores bare chest/arms
  function detectSkinRegion(img) {
    const maxS = 220;
    const scale = Math.min(1, maxS / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(16, Math.round(img.naturalWidth * scale));
    const h = Math.max(16, Math.round(img.naturalHeight * scale));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;

    const mask = new Uint8Array(w * h);
    for(let y = 0; y < h; y++) {
      for(let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const r = data[i], g = data[i+1], b = data[i+2];
        const cb = 128 - 0.168736*r - 0.331264*g + 0.5*b;
        const cr = 128 + 0.5*r - 0.418688*g - 0.081312*b;
        if(r > 65 && g > 40 && b > 22 && r > g && r > b && Math.abs(r - g) > 10 && cr >= 133 && cr <= 178 && cb >= 75 && cb <= 128) {
          mask[y * w + x] = 1;
        }
      }
    }

    // Scan row-by-row from top to find the first substantial skin band (the face, above the neck/chest)
    const rowCounts = new Int32Array(h);
    const rowMeanX = new Float32Array(h);
    for(let y = 0; y < h; y++) {
      let cnt = 0, sx = 0;
      for(let x = Math.floor(w * 0.1); x < Math.ceil(w * 0.9); x++) {
        if(mask[y * w + x]) { cnt++; sx += x; }
      }
      rowCounts[y] = cnt;
      rowMeanX[y] = cnt ? sx / cnt : w / 2;
    }

    const minRowWidth = Math.max(5, Math.round(w * 0.09));
    let faceTop = -1, faceBottom = -1, peakWidth = 0, narrowStreak = 0;
    for(let y = 0; y < Math.floor(h * 0.75); y++) {
      if(rowCounts[y] >= minRowWidth) {
        if(faceTop === -1) faceTop = y;
        if(rowCounts[y] > peakWidth) peakWidth = rowCounts[y];
        // Allow up to 4 consecutive narrow rows (bridges across dark sunglasses or bangs)
        if(faceBottom - faceTop > h * 0.09 && rowCounts[y] < peakWidth * 0.52) {
          narrowStreak++;
          if(narrowStreak >= 4) break;
        } else {
          narrowStreak = 0;
          faceBottom = y;
        }
        if(faceBottom - faceTop > h * 0.35) {
          break;
        }
      } else if(faceTop !== -1 && (faceBottom - faceTop) > h * 0.09) {
        narrowStreak++;
        if(narrowStreak >= 4) break;
      } else if(faceTop !== -1) {
        narrowStreak++;
        if(narrowStreak >= 3) {
          faceTop = -1;
          peakWidth = 0;
          narrowStreak = 0;
        }
      }
    }

    if(faceTop === -1 || (faceBottom - faceTop) < h * 0.08) {
      return {
        x: img.naturalWidth * 0.30,
        y: img.naturalHeight * 0.18,
        width: img.naturalWidth * 0.40,
        height: img.naturalHeight * 0.34
      };
    }

    // Measure horizontal center and width strictly within [faceTop, faceBottom]
    let sumX = 0, count = 0;
    const xs = [];
    for(let y = faceTop; y <= faceBottom; y++) {
      for(let x = Math.floor(w * 0.1); x < Math.ceil(w * 0.9); x++) {
        if(mask[y * w + x]) {
          sumX += x;
          count++;
          xs.push(x);
        }
      }
    }
    xs.sort((a,b) => a - b);
    const p10 = xs[Math.floor(xs.length * 0.06)] ?? w * 0.3;
    const p90 = xs[Math.floor(xs.length * 0.94)] ?? w * 0.7;
    const cx = count ? sumX / count : (p10 + p90) / 2;
    const fh = Math.max(h * 0.12, faceBottom - faceTop);
    // Enforce realistic human face aspect ratio (width ~ 0.78 to 0.96 of height)
    const rawW = Math.max(p90 - p10, fh * 0.78);
    const fw = Math.min(rawW, fh * 0.96);

    return {
      x: Math.max(0, (cx - fw / 2) / scale),
      y: Math.max(0, faceTop / scale),
      width: fw / scale,
      height: fh / scale
    };
  }
  async function locateFaceBox(charObj) {
    const {w, h} = dims(charObj);
    if(!charObj.isRaster) {
      return { x: w * 0.28, y: h * 0.18, width: w * 0.44, height: h * 0.44 };
    }
    const img = await loadImageFromChar(charObj);
    if('FaceDetector' in window) {
      try {
        const detector = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 3 });
        const faces = await detector.detect(img);
        if(faces && faces.length) {
          // Pick largest detected face
          faces.sort((a,b) => (b.boundingBox.width * b.boundingBox.height) - (a.boundingBox.width * a.boundingBox.height));
          return faces[0].boundingBox;
        }
      } catch(_) {}
    }
    return detectSkinRegion(img);
  }
  function sampleBoxStats(img, box) {
    const c = document.createElement('canvas');
    const sw = Math.max(8, Math.round(box.width * 0.5));
    const sh = Math.max(8, Math.round(box.height * 0.5));
    c.width = sw; c.height = sh;
    const ctx = c.getContext('2d');
    ctx.drawImage(
      img,
      Math.max(0, box.x + box.width * 0.25),
      Math.max(0, box.y + box.height * 0.25),
      Math.max(4, box.width * 0.5),
      Math.max(4, box.height * 0.5),
      0, 0, sw, sh
    );
    const d = ctx.getImageData(0, 0, sw, sh).data;
    let rSum=0, gSum=0, bSum=0, lumSq=0, n=0;
    for(let i=0; i<d.length; i+=4) {
      const r=d[i], g=d[i+1], b=d[i+2];
      const lum = 0.299*r + 0.587*g + 0.114*b;
      rSum+=r; gSum+=g; bSum+=b; lumSq+=lum*lum; n++;
    }
    const rAvg=rSum/n, gAvg=gSum/n, bAvg=bSum/n;
    const lumAvg = 0.299*rAvg + 0.587*gAvg + 0.114*bAvg;
    const lumStd = Math.sqrt(Math.max(1, lumSq/n - lumAvg*lumAvg));
    const warmth = (rAvg - bAvg);
    return { lumAvg, lumStd, warmth };
  }
  // Smart flood-fill background remover starting from the outer perimeter of the mask ellipse
  async function generateAutoCutout(charObj, mask, tolerance) {
    if(!charObj.isRaster || tolerance <= 0) return null;
    const img = await loadImageFromChar(charObj);
    const w = img.naturalWidth, h = img.naturalHeight;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;

    // Bounding box around the mask ellipse with small padding
    const x0 = Math.max(0, Math.floor(mask.cx - mask.rx - 4));
    const y0 = Math.max(0, Math.floor(mask.cy - mask.ry - 4));
    const x1 = Math.min(w - 1, Math.ceil(mask.cx + mask.rx + 4));
    const y1 = Math.min(h - 1, Math.ceil(mask.cy + mask.ry + 4));
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    if(bw <= 4 || bh <= 4) return null;

    // Core protected face area (inner 55% of mask ellipse won't be erased)
    const protRx = mask.rx * 0.55, protRy = mask.ry * 0.55;
    const visited = new Uint8Array(bw * bh);
    const queue = new Int32Array(bw * bh);
    let headIdx = 0, tailIdx = 0;

    // Seed flood-fill from pixels right on the outer boundary of the ellipse
    for(let y = y0; y <= y1; y++) {
      for(let x = x0; x <= x1; x++) {
        const nx = (x - mask.cx) / mask.rx;
        const ny = (y - mask.cy) / mask.ry;
        const distSq = nx*nx + ny*ny;
        if(distSq >= 0.88 && distSq <= 1.15) {
          const lx = x - x0, ly = y - y0;
          const idx = ly * bw + lx;
          if(!visited[idx]) {
            visited[idx] = 1;
            queue[tailIdx++] = idx;
          }
        }
      }
    }

    const maxDiffSq = (tolerance * 2.4) ** 2;
    while(headIdx < tailIdx) {
      const cur = queue[headIdx++];
      const lx = cur % bw, ly = (cur / bw) | 0;
      const gx = lx + x0, gy = ly + y0;
      const pIdx = (gy * w + gx) * 4;
      const r = d[pIdx], g = d[pIdx+1], b = d[pIdx+2];

      // Erase pixel (soften alpha slightly at edge)
      d[pIdx + 3] = 0;

      const neighbors = [[lx-1,ly],[lx+1,ly],[lx,ly-1],[lx,ly+1]];
      for(const [nx, ny] of neighbors) {
        if(nx < 0 || ny < 0 || nx >= bw || ny >= bh) continue;
        const nIdx = ny * bw + nx;
        if(visited[nIdx]) continue;
        const ngx = nx + x0, ngy = ny + y0;
        // Stop if outside mask or inside protected central face
        const ex = (ngx - mask.cx) / mask.rx, ey = (ngy - mask.cy) / mask.ry;
        if(ex*ex + ey*ey > 1.15) continue;
        const px = (ngx - mask.cx) / protRx, py = (ngy - mask.cy) / protRy;
        if(px*px + py*py < 1.0) continue;

        const npIdx = (ngy * w + ngx) * 4;
        const dr = d[npIdx] - r, dg = d[npIdx+1] - g, db = d[npIdx+2] - b;
        if(dr*dr + dg*dg + db*db <= maxDiffSq) {
          visited[nIdx] = 1;
          queue[tailIdx++] = nIdx;
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return c.toDataURL('image/png');
  }

  async function runAutoMagic(silent=false) {
    const s = library[state.source], t = library[state.target];
    if(!s.isRaster && !t.isRaster) {
      if(!silent) $('status').textContent = 'Auto-Align works best with imported photos.';
      return;
    }
    if(!silent) $('status').textContent = 'Auto-aligning & matching skin tone…';
    beginGesture();
    try {
      const sBox = await locateFaceBox(s);
      const tBox = await locateFaceBox(t);

      // 1. Fit source mask around detected face (slightly larger in Full Head mode to include hair)
      const padX = state.swapKind === 'head' ? 0.72 : 0.52;
      const padY = state.swapKind === 'head' ? 0.85 : 0.62;
      const maskCx = state.sourceMirror ? (dims(s).w - (sBox.x + sBox.width / 2)) : (sBox.x + sBox.width / 2);
      const maskCy = state.swapKind === 'head' ? (sBox.y + sBox.height * 0.42) : (sBox.y + sBox.height * 0.5);
      state.mask = normalizeMask({
        cx: maskCx,
        cy: maskCy,
        rx: sBox.width * padX,
        ry: sBox.height * padY
      });

      // 2. Calculate scale & placement so source face lands directly over target face
      const desiredScale = Math.max(0.05, Math.min(3.5, Number((tBox.width / Math.max(10, sBox.width)).toFixed(2))));
      state.scale = desiredScale;
      state.rotation = 0;

      const sd = dims(s), td = dims(t);
      const scx = sd.w / 2, scy = sd.h * 0.4;
      const tcx = td.w / 2, tcy = td.h * 0.4;
      const tFaceCx = state.targetMirror ? (td.w - (tBox.x + tBox.width / 2)) : (tBox.x + tBox.width / 2);
      const tFaceCy = state.swapKind === 'head' ? (tBox.y + tBox.height * 0.42) : (tBox.y + tBox.height * 0.5);

      // In composite(): screenPos = (tcx + state.x) + (srcPt - scx) * scale
      state.x = Math.round(tFaceCx - tcx - (state.mask.cx - scx) * desiredScale);
      state.y = Math.round(tFaceCy - tcy - (state.mask.cy - scy) * desiredScale);

      // 3. Auto-match skin brightness, contrast, and warmth when both are photos
      if(s.isRaster && t.isRaster) {
        const sImg = await loadImageFromChar(s);
        const tImg = await loadImageFromChar(t);
        const sStats = sampleBoxStats(sImg, sBox);
        const tStats = sampleBoxStats(tImg, tBox);

        const lumRatio = tStats.lumAvg / Math.max(25, sStats.lumAvg);
        state.brightness = Math.max(65, Math.min(135, Math.round(100 * (0.35 + 0.65 * lumRatio))));
        const stdRatio = tStats.lumStd / Math.max(10, sStats.lumStd);
        state.contrast = Math.max(75, Math.min(125, Math.round(100 * (0.5 + 0.5 * stdRatio))));
        const warmDiff = (tStats.warmth - sStats.warmth) * 0.65;
        state.warmth = Math.max(-45, Math.min(45, Math.round(warmDiff)));
        state.feather = 18;
        state.bgCutout = 28;
        state.autoCutoutUrl = await generateAutoCutout(s, state.mask, state.bgCutout);
      } else if(s.isRaster) {
        state.feather = 14;
        state.bgCutout = 25;
        state.autoCutoutUrl = await generateAutoCutout(s, state.mask, state.bgCutout);
      }
      state.strokes = [];
      render();
      $('status').textContent = 'Auto-aligned & matched';
    } catch(e) {
      if(!silent) $('status').textContent = 'Auto-align finished';
    } finally {
      endGesture();
    }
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
      if(id==='source') {
        state.mask=preset(state.swapKind, art.w, art.h);
        state.strokes=[];
        state.autoCutoutUrl=null;
      }
      status.textContent=`Imported: ${file.name} (${art.w}×${art.h})`;
      render();
      if(art.isRaster) {
        await runAutoMagic(true);
      }
    }catch(err) {
      if(version===importVersion[id])status.textContent=err.message||'Unable to read this file on this device.';
    }
  };

  // Editing control definitions (dynamic bounds adapt to source/target image dimensions).
  const isMask=k=>['cx','cy','rx','ry'].includes(k);
  function getSliderDef(k) {
    const s = dims(library[state.source]);
    const t = dims(library[state.target]);
    const maxDim = Math.max(s.w, s.h, t.w, t.h);
    const defs = {
      cx: ['cx','Mask X',0,s.w,1],
      cy: ['cy','Mask Y',0,s.h,1],
      rx: ['rx','Mask width',12,Math.round(s.w*0.6),1],
      ry: ['ry','Mask height',12,Math.round(s.h*0.6),1],
      scale: ['scale','Head scale',0.01,4,0.01],
      rotation: ['rotation','Rotation',-180,180,1],
      x: ['x','Placement X',-t.w,t.w,1],
      y: ['y','Placement Y',-t.h,t.h,1],
      feather: ['feather','Edge feather',0,100,1],
      bgCutout: ['bgCutout','Auto BG remove',0,80,1],
      brightness: ['brightness','Brightness',50,150,1],
      contrast: ['contrast','Contrast',50,150,1],
      saturation: ['saturation','Saturation',0,200,1],
      warmth: ['warmth','Warmth',-50,50,1],
      brushSize: ['brushSize','Brush size',2,Math.max(60, Math.round(maxDim*0.12)),1]
    };
    return defs[k];
  }
  function get(k) {
    return isMask(k)?state.mask[k]:(state[k]??0);
  }
  function normalizeMask(m) {
    const s = dims(library[state.source]);
    const rx = Math.max(12, Math.min(Math.round(s.w * 0.6), Math.round(m.rx)));
    const ry = Math.max(12, Math.min(Math.round(s.h * 0.6), Math.round(m.ry)));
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
      if(id==='source') {
        const s=dims(library[state.source]);
        state.mask=preset(state.swapKind, s.w, s.h);
        state.strokes=[];
        state.autoCutoutUrl=null;
      }
      $(id+'ImportStatus').textContent='';
      render();
    };
  }
  const categories= {
    mask:['cx','cy','rx','ry'],
    eraser:['brushSize'],
    placement:['scale','rotation','x','y'],
    blend:['feather','bgCutout','brightness','contrast','saturation','warmth']
  };
  let category='mask',selected='cx',rulerDrag=null;
  const glyph= {
    cx:'↔',cy:'↕',rx:'↔',ry:'↕',scale:'⊕',rotation:'↻',x:'⇆',y:'⇅',
    feather:'◐',bgCutout:'✂',brightness:'☼',contrast:'◑',saturation:'◉',warmth:'♨',
    brushSize:'●'
  };
  const definition=()=>getSliderDef(selected);
  function formatValue(k,v) {
    if(k==='scale')return Math.round(v*100)+'%';
    if(['feather','bgCutout','brightness','contrast','saturation'].includes(k))return Math.round(v)+'%';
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
  let cutoutTimer=null;
  function setValue(k,value) {
    const [, ,min,max,step]=getSliderDef(k);
    const v=Number(Math.max(min,Math.min(max,Math.round(value/step)*step)).toFixed(2));
    if(isMask(k)) {
      state.mask=normalizeMask({...state.mask,[k]:v});
      if(state.bgCutout > 0) scheduleCutoutRefresh();
    } else {
      state[k]=v;
      if(k==='bgCutout') scheduleCutoutRefresh();
    }
    render();
  }
  function scheduleCutoutRefresh() {
    clearTimeout(cutoutTimer);
    cutoutTimer = setTimeout(async () => {
      const s = library[state.source];
      state.autoCutoutUrl = await generateAutoCutout(s, state.mask, state.bgCutout || 0);
      render();
    }, 80);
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
    state.swapKind=kind;
    state.mode='composite';
    if(library[state.source].isRaster || library[state.target].isRaster) {
      runAutoMagic(true);
    } else {
      const s=dims(library[state.source]);
      state.mask=preset(kind, s.w, s.h);
      state.x=0; state.y=0; state.rotation=0; state.scale=1;
      render();
    }
  }
  $('faceMode').onclick=()=>setKind('face');
  $('headMode').onclick=()=>setKind('head');
  if($('autoSwap')) $('autoSwap').onclick=()=>runAutoMagic(false);
  function targetOriginal() {
    const t=library[state.target], {w}=dims(t);
    return backdrop(t)+flipItem(body(t)+head(t),state.targetMirror,w);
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
  function maskOverlayMarkup(m) {
    const pts=[['n',m.cx,m.cy-m.ry],['e',m.cx+m.rx,m.cy],['s',m.cx,m.cy+m.ry],['w',m.cx-m.rx,m.cy]];
    const r = Math.max(6, Math.round(Math.min(dims(library[state.source]).w, dims(library[state.source]).h) * 0.02));
    return `<g data-mask-ui="true"><ellipse cx="${m.cx}" cy="${m.cy}" rx="${m.rx}" ry="${m.ry}" fill="rgba(110,231,183,.14)" stroke="#6ee7b7" stroke-width="${Math.max(2, r*0.3)}" stroke-dasharray="6 4" data-handle="move" style="cursor:move"/>`+
      pts.map(([h,x,y])=>`<circle cx="${x}" cy="${y}" r="${r}" fill="#6ee7b7" stroke="#081018" stroke-width="${Math.max(2, r*0.3)}" data-handle="${h}" style="cursor:${h==='n'||h==='s'?'ns-resize':'ew-resize'}"/>`).join('')+'</g>';
  }
  function sourceHeadMarkup(s) {
    if(s.isRaster && state.autoCutoutUrl) {
      const {w, h} = dims(s);
      return `<g id="head"><image href="${state.autoCutoutUrl}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet"/></g>`;
    }
    return head(s);
  }
  function composite() {
    const s=library[state.source],t=library[state.target];
    const sd=dims(s), td=dims(t);
    const scx=sd.w/2, scy=sd.h*0.4;
    const tcx=td.w/2, tcy=td.h*0.4;
    const transform=`translate(${tcx+state.x} ${tcy+state.y}) rotate(${state.rotation}) scale(${state.scale}) translate(${-scx} ${-scy})`;
    const filterDef=colorFilter();
    const sourceLayer='<g'+(filterDef?' filter="url(#skinTone)"':'')+'>'+(state.cleanup?'':backdrop(s))+flipItem(sourceHeadMarkup(s),state.sourceMirror,sd.w)+'</g>';
    const m=state.mask, edge=state.feather;
    const baseFill=edge?'url(#edgeFade)':'white';
    const edgeGrad=edge?'<radialGradient id="edgeFade"><stop offset="'+(100-edge)+'%" stop-color="white"/><stop offset="100%" stop-color="black"/></radialGradient>':'';
    const mw=sd.w*3, mh=sd.h*3;
    const defs='<defs>'+filterDef+edgeGrad+
      `<mask id="cutoutMask" maskUnits="userSpaceOnUse" x="${-sd.w}" y="${-sd.h}" width="${mw}" height="${mh}">`+
      `<rect x="${-sd.w}" y="${-sd.h}" width="${mw}" height="${mh}" fill="black"/>`+
      '<g fill="'+baseFill+'">'+M.ellipse(m)+'</g>'+strokePaths(false)+
      '</mask></defs>';
    const keepTargetHead = state.swapKind === 'face' || t.isRaster;
    return backdrop(t)+flipItem(body(t)+(keepTargetHead?head(t):''),state.targetMirror,td.w)+defs+'<g transform="'+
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
    const sourceOverlay = state.overlay ? (strokePaths(true) + (showHandles ? maskOverlayMarkup(state.mask) : '')) : '';
    $('sourceView').innerHTML=backdrop(s)+flipItem(body(s)+head(s),state.sourceMirror,sd.w)+sourceOverlay;
    $('sourceView').style.cursor=category==='eraser'?'crosshair':'default';
    $('targetView').innerHTML=targetOriginal();
    $('resultView').innerHTML=state.mode==='original'?targetOriginal():state.mode==='mask'?`<rect width="${sd.w}" height="${sd.h}" fill="#101010"/><g fill="#fff">`+
    M.ellipse(state.mask)+'</g>'+strokePaths(false):composite();
    if(state.mode==='mask')$('resultView').setAttribute('viewBox', `0 0 ${sd.w} ${sd.h}`);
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

  // Pointer interaction (Dynamic Mask handles + Freehand Eraser brush on BOTH Source and Result).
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
    const handle=e.target.getAttribute('data-handle');
    if(handle&&e.button===0) {
      beginGesture();
      const p=svgPoint(sourceView,e);
      maskDrag={id:e.pointerId,handle,x:p.x,y:p.y,orig:{...state.mask}};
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
    if(maskDrag&&maskDrag.id===e.pointerId) {
      const p=svgPoint(sourceView,e);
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
    const p=svgPoint(resultView,e), td=dims(library[state.target]);
    state.x=Math.max(-td.w,Math.min(td.w,Math.round(placement.ox+p.x-placement.x)));
    state.y=Math.max(-td.h,Math.min(td.h,Math.round(placement.oy+p.y-placement.y)));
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
      if(maskDrag&&maskDrag.id===e.pointerId) {
        maskDrag=null;
        if(state.bgCutout > 0) scheduleCutoutRefresh();
      }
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
    if(state.bgCutout > 0) scheduleCutoutRefresh();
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
    state.autoCutoutUrl=null;
    state.strokes=[];
    render();
    if(library[state.source].isRaster || library[state.target].isRaster) {
      runAutoMagic(true);
    } else {
      const sd=dims(library[state.source]);
      state.mask=preset(state.swapKind, sd.w, sd.h);
      render();
    }
  };

  // Export the composite PNG at the exact original target photo resolution.
  $('save').onclick=async()=> {
    if($('save').disabled)return;
    $('save').disabled=true;
    $('status').textContent='Exporting PNG…';
    const td=dims(library[state.target]);
    const outW = library[state.target].isRaster ? td.w : td.w * 2;
    const outH = library[state.target].isRaster ? td.h : td.h * 2;
    const barH = Math.max(22, Math.round(td.h * 0.06));
    const fontSize = Math.max(10, Math.round(td.h * 0.028));
    const label=`<rect x="0" y="${td.h-barH}" width="${td.w}" height="${barH}" fill="#111827" opacity=".9"/><text x="${td.w/2}" y="${td.h-Math.round(barH*0.32)}" text-anchor="middle" font-size="${fontSize}" font-family="sans-serif" fill="white">ILLUSTRATED CHARACTER COMPOSITE</text>`;
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${outW}" height="${outH}" viewBox="0 0 ${td.w} ${td.h}">`+composite()+label+`</svg>`;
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
      a.download=state.swapKind==='face'?'illustrated-face-composite.png':'illustrated-head-composite.png';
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
