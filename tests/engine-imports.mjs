import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';

// The engine must not know the game: its modules import only from src/engine/.
const root=resolve('src/engine');
const files=readdirSync(root,{recursive:true}).filter(f=>f.endsWith('.js'));
assert.ok(files.length>0,'src/engine enthält Module');
for(const file of files){
  const path=join(root,file),source=readFileSync(path,'utf8');
  for(const [,target] of source.matchAll(/(?:import|export)[^'"]*from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)){
    if(!target)continue;
    const resolved=resolve(dirname(path),target);
    assert.ok(resolved.startsWith(root+'/'),`${file} importiert ${target} von außerhalb der Engine`);
  }
  assert.ok(!/splatdrive|rallye|yosemite|wawona|puerto/i.test(source),`${file} nennt einen Begriff des Spiels`);
}
console.log(`engine-imports ok (${files.length} Module)`);
