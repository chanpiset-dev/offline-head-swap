const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
class El {
  constructor() {
    this.children=[];
    this.events= {
    };
    this.attrs= {
    };
    this.dataset= {
    };
    this.style= {
      setProperty() {
      }
    };
    this.value='';
    this.innerHTML='';
  }
  setAttribute(k,v) {
    this.attrs[k]=v;
  }
  addEventListener(k,f) {
    (this.events[k]??=[]).push(f);
  }
  fire(k,e) {
    for(const f of this.events[k]||[])f(e);
  }
  add(x) {
    this.children.push(x);
  }
  append(...x) {
    this.children.push(...x);
  }
  replaceChildren() {
    this.children=[];
  }
  setPointerCapture() {
  }
  createSVGPoint() {
    return {
      matrixTransform() {
        return {
          x:this.x,y:this.y
        }
      }
    };
  }
  getScreenCTM() {
    return {
      inverse() {
        return {
        }
      }
    }
  }
}

// Minimal DOM doubles for interaction tests.
const els=Object.fromEntries([...read('index.html').matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new El()]));
const w=new El(), doc= {
  getElementById:k=>els[k],createElement:()=>new El(),createTextNode:s=>s
};
const Option=function(name,value) {
  this.name=name;
  this.value=value;
};
for(const p of ['src/editor/artwork.js','src/editor/mask.js','src/editor/import-v501.js'])new Function('window',read(p))(w);
new Function('window','document','Option',read('src/main-v530.js'))(w,doc,Option);
const e=els, M=w.MaskEditor,A=w.Artwork;
let count=0;
function test(name,fn) {
  fn();
  count++;
  console.log('PASS '+name);
}
const head=A.head(A.characters[1]), body=A.body(A.characters[1]);
const view=()=>e.resultView.innerHTML;
test('Head mode replaces target head and keeps body',()=> {
  assert.ok(view().includes(body));
  assert.ok(!view().includes(head));
  assert.equal(e.headMode.attrs['aria-pressed'],'true');
});
test('Face mode retains target head beneath source patch',()=> {
  e.faceMode.onclick();
  assert.ok(view().includes(head));
  assert.ok(view().includes(A.head(A.characters[0])));
  assert.ok(view().includes('rx="59"'));
});
test('Undo and redo compositing mode',()=> {
  e.illUndo.onclick();
  assert.equal(e.headMode.attrs['aria-pressed'],'true');
  assert.ok(!view().includes(head));
  e.illRedo.onclick();
  assert.equal(e.faceMode.attrs['aria-pressed'],'true');
});

// Mode, history, controls and geometry tests.
const key=k=>e.ruler.fire('keydown', {
  key:k,preventDefault() {
  }
});
test('Mask ruler keyboard adjustment',()=> {
  e.maskTab.onclick();
  key('ArrowRight');
  assert.equal(e.ruler.attrs['aria-valuenow'],'161');
  assert.ok(view().includes('cx="161"'));
});
test('Mask ruler pointer drag with grouped undo',()=> {
  e.ruler.fire('pointerdown', {
    button:0,pointerId:1,clientX:100,preventDefault() {
    }
  });
  e.ruler.fire('pointermove', {
    pointerId:1,clientX:50
  });
  e.ruler.fire('pointerup', {
    pointerId:1
  });
  assert.equal(e.ruler.attrs['aria-valuenow'],'171');
  e.illUndo.onclick();
  assert.equal(e.ruler.attrs['aria-valuenow'],'161');
});
test('Transform ruler changes scale',()=> {
  e.placementTab.onclick();
  key('ArrowRight');
  assert.ok(view().includes('scale(1.01)'));
});
test('Feather uses alpha mask',()=> {
  e.blendTab.onclick();
  key('PageUp');
  assert.ok(view().includes('mask="url(#edgeMask)"'));
  assert.ok(view().includes('offset="90%"'));
});
test('Source and target mirror independently',()=> {
  e.mirrorSource.onclick();
  assert.equal(e.mirrorSource.attrs['aria-pressed'],'true');
  assert.equal(e.mirrorTarget.attrs['aria-pressed'],'false');
  e.mirrorTarget.onclick();
  assert.equal(e.mirrorTarget.attrs['aria-pressed'],'true');
});
test('Original and mask preview',()=> {
  e.mode.onchange({
    target: {
      value:'original'
    }
  });
  assert.ok(!view().includes('resultClip'));
  e.mode.onchange({
    target: {
      value:'mask'
    }
  });
  assert.ok(view().includes('fill="#fff"'));
  e.mode.onchange({
    target: {
      value:'composite'
    }
  });
  assert.ok(view().includes('resultClip'));
});
test('Reverse source and target',()=> {
  e.swap.onclick();
  assert.equal(e.source.value,1);
  assert.equal(e.target.value,0);
});
test('Reset returns head mode and initial placement',()=> {
  e.reset.onclick();
  assert.equal(e.headMode.attrs['aria-pressed'],'true');
  assert.ok(view().includes('scale(1)'));
});
test('Mask geometry movement',()=>assert.equal(M.adjust(M.initial(),'move',10,-5).cx,170));
test('Mask geometry resize',()=>assert.equal(M.adjust(M.initial(),'right',20,0).rx,110));
test('Mask geometry limits',()=>assert.equal(M.normalize({
  cx:-1,cy:999,rx:0,ry:999
}).ry,180));
test('Restricted vector parser excludes raster tags',()=> {
  assert.ok(!read('src/editor/import-v501.js').includes("'image'"));
  assert.ok(read('src/editor/import-v501.js').includes("['head','body']"));
});
test('No fixed SVG byte or text cap remains',()=> {
  assert.ok(!read('src/main-v530.js').includes('file.size'));
  assert.ok(!read('src/editor/import-v501.js').includes('xml.length'));
});
test('Vector complexity and entity checks retained',()=> {
  const s=read('src/editor/import-v501.js');
  assert.ok(s.includes('++count>400'));
  assert.ok(s.includes('depth>16'));
  assert.ok(s.includes('<!ENTITY'));
});
console.log(count+' mock interaction / geometry tests passed');
