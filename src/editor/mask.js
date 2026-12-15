'use strict';
window.MaskEditor = (() => {

  // Mask geometry and coordinate bounds.
  const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
  const initial=()=>({
    cx:160,cy:143,rx:90,ry:99
  });
  const normalize=m=>({
    cx:clamp(m.cx,0,320),cy:clamp(m.cy,0,360),rx:clamp(m.rx,12,170),ry:clamp(m.ry,12,180)
  });
  const handles=m=>[['left',m.cx-m.rx,m.cy],['right',m.cx+m.rx,m.cy],['top',m.cx,m.cy-m.ry],['bottom',m.cx,
  m.cy+m.ry]];

  // Apply movement and resizing.
  function adjust(m,kind,dx,dy) {
    let out= {
      ...m
    };
    if(kind==='move') {
      out.cx+=dx;
      out.cy+=dy;
    }
    if(kind==='left')out.rx-=dx;
    if(kind==='right')out.rx+=dx;
    if(kind==='top')out.ry-=dy;
    if(kind==='bottom')out.ry+=dy;
    return normalize(out);
  }
  const ellipse=m=>'<ellipse cx="'+m.cx+'" cy="'+m.cy+'" rx="'+m.rx+'" ry="'+m.ry+'"/>';
  function overlay(m) {
    return '<g><ellipse class="maskMove" data-handle="move" cx="'+m.cx+'" cy="'+m.cy+'" rx="'+m.rx+'" ry="'+m.ry+'" fill="#83e5cf" fill-opacity=".10" stroke="#83e5cf" stroke-width="2" stroke-dasharray="5 4"/>'+
    handles(m).map(([k,x,y])=>'<circle class="maskHandle" data-handle="'+k+'" cx="'+x+'" cy="'+y+'" r="7" fill="#83e5cf" stroke="#102620" stroke-width="2"/>').join('')+
    '</g>';
  }
  function point(svg,e) {
    const p=svg.createSVGPoint();
    p.x=e.clientX;
    p.y=e.clientY;
    return p.matrixTransform(svg.getScreenCTM().inverse());
  }
  function bind(svg,getMask,change) {
    let drag=null;
    svg.addEventListener('pointerdown',e=> {
      const kind=e.target.getAttribute('data-handle');
      if(!kind)return;
      const p=point(svg,e);
      drag= {
        id:e.pointerId,kind,x:p.x,y:p.y,mask: {
          ...getMask()
        }
      };
      svg.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    svg.addEventListener('pointermove',e=> {
      if(!drag||drag.id!==e.pointerId)return;
      const p=point(svg,e);
      change(adjust(drag.mask,drag.kind,p.x-drag.x,p.y-drag.y));
    });
    const end=e=> {
      if(drag&&drag.id===e.pointerId)drag=null;
    };
    svg.addEventListener('pointerup',end);
    svg.addEventListener('pointercancel',end);
    svg.addEventListener('lostpointercapture',end);
  }
  return {
    initial,normalize,adjust,ellipse,overlay,bind
  };
})();
