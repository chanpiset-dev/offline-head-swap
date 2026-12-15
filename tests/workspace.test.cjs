const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
test('single character workspace, no photo editor UI',()=> {
  const h=read('index.html');
  for(const id of ['sourceView','targetView','resultView','sourceFile','targetFile','save'])assert.ok(h.includes('id="'+
  id+'"'));
  assert.doesNotMatch(h,/photosWorkspace|photosTab|src\/photo\/|#photos|illustrationsWorkspace" hidden/);
  assert.match(h,/src\/main-v530\.js/);
});
test('legacy photo route returns to studio',()=> {
  assert.match(read('photo.html'),/url=index\.html\?v=530/);
});
