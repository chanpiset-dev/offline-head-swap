const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
// DOM double for the built-in fictional artwork workflow only.
// This is not a browser renderer: generated SVG is retained for string assertions.
class El {
  constructor(tag='div') {
    this.tagName=tag;
    this.children=[];
    this.events={};
    this.attrs={};
    this.dataset={};
    this.style={setProperty() {}};
    this.value='';
    this.id='';
    this.parentElement=null;
    this._html='';
    const classes=new Set();
    this.classList={
      toggle(name, force) {
        const enabled=force===undefined?!classes.has(name):!!force;
        if(enabled)classes.add(name);else classes.delete(name);
        return enabled;
      },
      contains:name=>classes.has(name)
    };
  }
  set innerHTML(markup) {
    this._html=markup;
    this.replaceChildren();
    // Dynamic UI inserts simple controls using HTML templates.
    // Do not parse or simulate rendering of SVG artwork.
    if(this.tagName==='svg')return;
    for(const m of markup.matchAll(/<([a-z][a-z0-9-]*)\b[^>]*\bid="([^"]+)"/gi)) {
      const el=new El(m[1]);
      el.id=m[2];
      this.appendChild(el);
    }
  }
  get innerHTML() {return this._html;}
  setAttribute(k,v) {this.attrs[k]=String(v);}
  addEventListener(k,f) {(this.events[k]??=[]).push(f);}
  fire(k,e) {for(const f of this.events[k]||[])f(e);}
  add(x) {this.appendChild(x);}
  append(...nodes) {for(const node of nodes)this.appendChild(node);}
  appendChild(node) {
    this.children.push(node);
    if(node instanceof El)node.parentElement=this;
    return node;
  }
  insertBefore(node,reference) {
    const i=this.children.indexOf(reference);
    assert.notEqual(i,-1,'reference must be a child');
    this.children.splice(i,0,node);
    node.parentElement=this;
    return node;
  }
  after(node) {
    const parent=this.parentElement;
    assert.ok(parent,'element must be attached');
    const next=parent.children[parent.children.indexOf(this)+1];
    if(next)parent.insertBefore(node,next);else parent.appendChild(node);
  }
  replaceChildren() {
    for(const node of this.children)if(node instanceof El)node.parentElement=null;
    this.children=[];
  }
  closest(tag) {
    for(let el=this;el;el=el.parentElement)if(el.tagName===tag)return el;
    return null;
  }
  querySelector(selector) {
    if(selector==='.panel-top')return find(this,el=>el.className==='panel-top');
    return null;
  }
  setPointerCapture() {}
  createSVGPoint() {
    return {matrixTransform(){return {x:this.x,y:this.y};}};
  }
  getScreenCTM() {return {inverse(){return {};}};}
}
function find(root,predicate) {
  if(!(root instanceof El))return null;
  if(predicate(root))return root;
  for(const child of root.children) {
    const match=find(child,predicate);
    if(match)return match;
  }
  return null;
}

// Static IDs come from the real entry page, while the small parent structure
// models only the relationships used during initialization.
const html=read('index.html');
const els=Object.fromEntries([...html.matchAll(/<([a-z][a-z0-9-]*)\b[^>]*\bid="([^"]+)"/gi)].map(m=>{
  const el=new El(m[1]);
  el.id=m[2];
  return [el.id,el];
}));
const headNode=new El('head'), bodyNode=new El('body');
for(const el of Object.values(els))bodyNode.appendChild(el);
for(const id of ['sourceView','targetView','resultView']) {
  const section=new El('section'), top=new El(), footer=new El();
  top.className='panel-top';
  footer.className='panel-footer';
  section.appendChild(top);
  bodyNode.children.splice(bodyNode.children.indexOf(els[id]),1);
  section.appendChild(els[id]);
  section.appendChild(footer);
  bodyNode.appendChild(section);
}
const w=new El(), doc={
  head:headNode,body:bodyNode,
  getElementById:id=>find(headNode,el=>el.id===id)||find(bodyNode,el=>el.id===id),
  createElement:tag=>new El(tag),
  createTextNode:s=>s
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
test('Dynamic interface initializes with existing controls',()=> {
  for(const id of ['minimalStudioStyle','sourcePickBtn','targetPickBtn','enterFsBtn',
    'fsDoneBtn','fsUndoBtn','fsRedoBtn','fsModeBtn','fsSaveBtn','pipSourceView',
    'eyeAlignCancel','eraserTab','hairTab']) {
    assert.ok(doc.getElementById(id),id+' should exist after initialization');
  }
  assert.ok(view().length>0);
});
test('Each panel preserves its three-child grid contract',()=> {
  for(const id of ['source','target','result']) {
    const svg=e[id+'View'], section=svg.parentElement;
    const [header,preview,footer]=section.children;
    assert.equal(section.children.length,3,id+' panel must have exactly three direct children');
    assert.equal(header.className,'panel-top');
    assert.equal(preview,svg);
    assert.equal(footer.className,'panel-footer');
    const button=doc.getElementById(id==='result'?'enterFsBtn':id+'PickBtn');
    assert.equal(button.parentElement,header,id+' control belongs in its panel header');
    assert.equal(typeof button.onclick,'function',id+' control handler must remain attached');
  }
});
test('Head mode replaces target head and keeps body',()=> {
  assert.ok(view().includes(body));
  assert.ok(!view().includes(head));
  assert.equal(e.headMode.attrs['aria-pressed'],'true');
});
test('Face mode retains target head beneath source patch',()=> {
  e.faceMode.onclick();
  assert.ok(view().includes(head));
  assert.ok(view().includes(A.head(A.characters[0])));
  assert.match(view(), /<ellipse[^>]*rx="59(?:\.0)?"/);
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
  assert.match(view(), /mask="url\(#cutoutMask\)"/);
  assert.match(view(), /<feGaussianBlur stdDeviation="[0-9.]+"/);
  assert.equal(e.ruler.attrs['aria-valuenow'],'10');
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
  assert.ok(!view().includes('cutoutMask'));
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
  assert.ok(view().includes('cutoutMask'));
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

