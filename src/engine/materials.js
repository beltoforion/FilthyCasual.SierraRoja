// Materials by name. A game lists its materials once; the engine numbers them
// in that order (the number is what a splat stores) and gives the shader one
// named constant per material: M_<name>.
//
// names: material names; null leaves a number unused, for stored content
// whose numbers must not move.
export function makeMaterials(names){
  const id={};
  names.forEach((name,number)=>{
    if(name==null)return;
    if(!/^[A-Za-z][A-Za-z0-9]*$/.test(name))throw Error(`Materialname „${name}“ ist kein Bezeichner.`);
    if(name in id)throw Error(`Material „${name}“ ist doppelt registriert.`);
    id[name]=number;
  });
  Object.freeze(id);
  return {
    id,count:names.length,
    name:number=>names[number]??undefined,
    // Declarations for the shader's vertexDeclarations hook.
    glsl:()=>Object.entries(id).map(([name,number])=>`const int M_${name}=${number};\n`).join(''),
  };
}
