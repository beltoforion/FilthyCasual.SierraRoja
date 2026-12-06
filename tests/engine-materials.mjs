import assert from 'node:assert/strict';
import {makeMaterials} from '../src/engine/materials.js';

// The engine numbers materials in registration order; number 0 is the first name.
const m=makeMaterials(['plain','lamp',null,'carPaint']);
assert.deepEqual(m.id,{plain:0,lamp:1,carPaint:3});
assert.equal(m.count,4);
assert.equal(m.name(3),'carPaint');
assert.equal(m.name(2),undefined,'eine freigelassene Nummer hat keinen Namen');
// The shader gets one named constant per material.
assert.equal(m.glsl(),'const int M_plain=0;\nconst int M_lamp=1;\nconst int M_carPaint=3;\n');
// The ids cannot be changed afterwards.
assert.throws(()=>{'use strict';m.id.plain=5});
// Mistakes in the list are programming errors.
assert.throws(()=>makeMaterials(['a','a']),/a.*doppelt/);
assert.throws(()=>makeMaterials(['car paint']),/car paint/);
assert.throws(()=>makeMaterials(['1st']),/1st/);
console.log('engine-materials ok');
