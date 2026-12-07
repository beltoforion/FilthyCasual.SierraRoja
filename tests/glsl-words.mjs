// No shader variable may be named after a word GLSL ES 3.00 reserves: the
// shader then fails to compile only in the browser, where no test sees it.
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';

const reserved=['patch','flat','smooth','sample','input','output','filter','active','common','partition','superp',
  'buffer','shared','coherent','volatile','restrict','readonly','writeonly','resource','noperspective','subroutine',
  'centroid','invariant','layout','attribute','varying','precise','namespace','using','class','union','enum','typedef',
  'template','this','goto','inline','noinline','public','static','extern','external','interface','long','short',
  'double','half','fixed','unsigned','sizeof','cast','asm','packed','dvec2','dvec3','dvec4','hvec2','hvec3','hvec4'];
const declaration=new RegExp(`\\b(?:float|int|uint|bool|[iu]?vec[234]|mat[234])\\s+(${reserved.join('|')})\\b`,'g');
const found=[];
for(const dir of ['src','src/engine','src/buildings'])for(const name of readdirSync(dir).filter(n=>n.endsWith('.js'))){
  const text=readFileSync(`${dir}/${name}`,'utf8');
  for(const m of text.matchAll(declaration))found.push(`${dir}/${name}: ${m[0]}`);
}
assert.deepEqual(found,[],'reservierte GLSL-Wörter als Namen');
console.log('keine reservierten GLSL-Wörter als Variablennamen');
