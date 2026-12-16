'use strict';
window.VectorImport = (() => {

  // SVG schema and vector attributes.
  const ns='http://www.w3.org/2000/svg';
  const tags=new Set(['g','path','rect','circle','ellipse','line','polyline','polygon']);
  const attrs=new Set(['d','x','y','x1','x2','y1','y2','cx','cy','r','rx','ry','width','height','points','fill','stroke','stroke-width','stroke-linecap','stroke-linejoin','fill-rule','opacity','fill-opacity','stroke-opacity','transform']);
  const color=/^(?:none|transparent|#[0-9a-f]{3,8}|[a-z]{1,24})$/i;
  const numeric=/^[0-9eE+.,\s-]+$/;
  const transform=/^[a-zA-Z0-9eE+.,()\s-]+$/;

  // Parse and validate a fictional character document.
  const path=/^[MmZzLlHhVvCcSsQqTtAa0-9eE+.,\s-]+$/;
  function read(xml) {
    if(typeof xml!=='string')throw Error('Unable to read SVG text.');
    if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('SVG document types and entities are not supported.');
    const doc=new DOMParser().parseFromString(xml,'image/svg+xml'), root=doc.documentElement;
    if(doc.querySelector('parsererror')||root.localName!=='svg'||root.namespaceURI!==ns)throw Error('Invalid SVG file.');
    const v=(root.getAttribute('viewBox')||'').trim().split(/[\s,]+/).map(Number);
    if(v.length!==4||v.some(n=>!Number.isFinite(n))||v[0]!==0||v[1]!==0||v[2]!==320||v[3]!==360)throw Error('Use viewBox="0 0 320 360" as in the template.');
    let count=0;
    function clean(el,depth=0) {
      if(depth>16||++count>400||el.namespaceURI!==ns||!tags.has(el.localName))throw Error('Only simple vector shapes and groups are supported.');
      const out=document.createElementNS(ns,el.localName);
      for(const a of el.attributes) {
        if(a.name==='id'&&el.parentElement===root)continue;
        if(!attrs.has(a.name)||a.namespaceURI)throw Error('Unsupported SVG attribute: '+a.name);
        const s=a.value;
        const ok=a.name==='fill'||a.name==='stroke'?color.test(s):a.name==='d'?path.test(s):a.name==='transform'?transform.test(s):a.name==='stroke-linecap'?
        /^(butt|round|square)$/.test(s):a.name==='stroke-linejoin'?/^(miter|round|bevel)$/.test(s):a.name==='fill-rule'?/^(nonzero|evenodd)$/.test(s):numeric.test(s);
        if(!ok||s.length>10000)throw Error('Unsupported SVG value.');
        out.setAttribute(a.name,s);
      }
      for(const child of el.children)out.append(clean(child,depth+1));
      return out;
    }
    const children=Array.from(root.children), groups= {
    };
    for(const el of children) {
      const id=el.getAttribute('id');
      if(el.localName!=='g'||!['head','body'].includes(id)||groups[id])throw Error('Use exactly two top-level groups: head and body.');
      groups[id]=clean(el);
    }
    if(!groups.head||!groups.body||!groups.head.children.length||!groups.body.children.length)throw Error('Both head and body groups must contain artwork.');
    const serial=new XMLSerializer();
    return {
      head:serial.serializeToString(groups.head),body:serial.serializeToString(groups.body)
    };
  }

  // Fast mobile-friendly raster loader: uses ObjectURL + caps extreme mobile dimensions (max 1600px) so SVG stays responsive.
  function readImage(file) {
    return new Promise((resolve, reject) => {
      const rawUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const origW = img.naturalWidth || 320;
        const origH = img.naturalHeight || 360;
        const maxSide = 1600;
        const scale = Math.min(1, maxSide / Math.max(origW, origH));
        const w = Math.max(16, Math.round(origW * scale));
        const h = Math.max(16, Math.round(origH * scale));

        if (scale < 1) {
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          c.getContext('2d').drawImage(img, 0, 0, w, h);
          URL.revokeObjectURL(rawUrl);
          c.toBlob(blob => {
            if (!blob) return reject(Error('Unable to process image file.'));
            const optUrl = URL.createObjectURL(blob);
            const tag = `<image href="${optUrl}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet"/>`;
            resolve({
              head: `<g id="head">${tag}</g>`,
              body: `<g id="body">${tag}</g>`,
              isRaster: true,
              w,
              h,
              exportW: origW,
              exportH: origH
            });
          }, 'image/png');
        } else {
          const tag = `<image href="${rawUrl}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet"/>`;
          resolve({
            head: `<g id="head">${tag}</g>`,
            body: `<g id="body">${tag}</g>`,
            isRaster: true,
            w,
            h,
            exportW: origW,
            exportH: origH
          });
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(rawUrl);
        reject(Error('Unable to decode image file.'));
      };
      img.src = rawUrl;
    });
  }

  return {
    read,
    readImage
  };
})();
