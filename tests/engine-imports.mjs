import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';

// The engine must not know the game: its modules import only from src/engine/.
// Every module a source text loads: import … from, export … from, bare import, import().
function imports(source){
  const found=[];
  for(const m of source.matchAll(/(?:import|export)\b[^'"`;()]*?\bfrom\s*['"]([^'"]+)['"]|\bimport\s*['"]([^'"]+)['"]|\bimport\s*\(\s*['"`]([^'"`]+)['"`]/g))
    found.push(m[1]??m[2]??m[3]);
  return found;
}
assert.deepEqual(imports(`import {a} from './a.js';\nexport * from "../b.js";\nimport '../c.js';\nconst d=await import('../d.js');\nimport x,{y}\n  from './e.js';`),
  ['./a.js','../b.js','../c.js','../d.js','./e.js']);
const root=resolve('src/engine');
const files=readdirSync(root,{recursive:true}).filter(f=>f.endsWith('.js'));
assert.ok(files.length>0,'src/engine enthält Module');
for(const file of files){
  const path=join(root,file),source=readFileSync(path,'utf8');
  for(const target of imports(source)){
    const resolved=resolve(dirname(path),target);
    assert.ok(resolved.startsWith(root+'/'),`${file} importiert ${target} von außerhalb der Engine`);
  }
  assert.ok(!/splatdrive|rallye|yosemite|wawona|puerto/i.test(source),`${file} nennt einen Begriff des Spiels`);
}
console.log(`engine-imports ok (${files.length} Module)`);
