const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
test('historical photo code retained but not loaded',()=> {
  assert.ok(read('src/photo/editor-v520.js').includes('MAX=2048'));
  assert.doesNotMatch(read('index.html'),/src\/photo\/editor/);
});
