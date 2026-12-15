const test=require('node:test');
const assert=require('node:assert/strict');
global.window= {
};
require('../src/editor/mask.js');
const M=window.MaskEditor;
test('moving a selection preserves its radii',()=> {
  const m=M.initial();
  assert.deepEqual(M.adjust(m,'move',10,-5), {
    cx:170,cy:138,rx:90,ry:99
  });
});
test('handles resize along the appropriate axis',()=> {
  const m=M.initial();
  assert.equal(M.adjust(m,'right',20,0).rx,110);
  assert.equal(M.adjust(m,'top',0,-15).ry,114);
});
test('radius and center limits prevent invalid geometry',()=> {
  assert.deepEqual(M.normalize({
    cx:-1,cy:999,rx:0,ry:999
  }), {
    cx:0,cy:360,rx:12,ry:180
  });
});
