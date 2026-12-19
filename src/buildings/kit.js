// The building kit: parts of a town house, built from boxes (cloud.js box; README "Quader"
// and "Häuser bauen"). Large boxes carry the form (walls, slabs, roof planes), small ones
// what the eye reads (frames, bars, sills, railings, eaves tiles). What is only a pattern on
// a surface is not built at all: weathered plaster, courses of stone, rows of roof tiles,
// planks and the slats of the shutters are surfaces the shader draws on a box
// (house-shader.js SURFACE). Soft splats are used only for plants.
//
// Every part is placed in a frame: u runs along a wall from left to right as seen from
// outside, v into the house (0 is the wall's outer face, negative is out over the street),
// z up from the house's ground-floor level. All sizes are metres.
//
// Layers: FAR (8) is always drawn and is all that is left beyond 150 m; NEAR (12) up to
// 150 m; CLOSE (13) up to 60 m (furniture, bars, slats, handles).
import {rgb,shade,clamp} from '../cloud.js';
import {roomCode,SURFACE} from './house-shader.js';

export const FAR={layer:8},NEAR={layer:12},CLOSE={layer:15};
// Surfaces of the large boxes, drawn at any distance.
export const PLASTER={layer:8,material:SURFACE.plaster},STONE={layer:8,material:SURFACE.stone},TILES={layer:8,material:SURFACE.tiles},
  PLANKS={layer:8,material:SURFACE.planks},FLAGS={layer:8,material:SURFACE.flags},LOUVRE={layer:8,material:SURFACE.louvre},
  CLOTH={layer:12,material:SURFACE.cloth};
export const wallThick=.34;

// A frame on the land: origin [x,y] of its left front corner, the direction of u as an angle
// about the vertical, and the height of z = 0.
export function makeFrame(cloud,origin,angle,base){
  const U=[Math.cos(angle),Math.sin(angle)],V=[-U[1],U[0]];
  const P=(u,v,z)=>[origin[0]+U[0]*u+V[0]*v,origin[1]+U[1]*u+V[1]*v,base+z];
  const D=d=>[U[0]*d[0]+V[0]*d[1],U[1]*d[0]+V[1]*d[1],d[2]];
  const f={cloud,origin,angle,base,U,V,P,
    // The frame of another wall of the same house: its origin at (u,v) here, turned by `turn`.
    face:(u,v,turn)=>makeFrame(cloud,P(u,v,0).slice(0,2),angle+turn,base),
    // A box by its extents along u, v and z.
    slab(u0,u1,v0,v1,z0,z1,colour,options){
      if(!(u1-u0>.003&&v1-v0>.003&&z1-z0>.003))return;
      // No piece longer than 10 m: lamp light, haze and wetness are taken once per box.
      if(u1-u0>10){f.slab(u0,(u0+u1)/2,v0,v1,z0,z1,colour,options);f.slab((u0+u1)/2,u1,v0,v1,z0,z1,colour,options);return}
      if(v1-v0>10){f.slab(u0,u1,v0,(v0+v1)/2,z0,z1,colour,options);f.slab(u0,u1,(v0+v1)/2,v1,z0,z1,colour,options);return}
      if(z1-z0>10){f.slab(u0,u1,v0,v1,z0,(z0+z1)/2,colour,options);f.slab(u0,u1,v0,v1,(z0+z1)/2,z1,colour,options);return}
      cloud.box(P((u0+u1)/2,(v0+v1)/2,(z0+z1)/2),[(u1-u0)/2,(v1-v0)/2,(z1-z0)/2],angle,colour,options);
    },
    // A box by its middle and half sizes, turned about the vertical by `turn`.
    box(c,half,colour,options,turn=0){cloud.box(P(...c),half,angle+turn,colour,options)},
    // A box free in space: the directions of its x and z axes in the frame.
    free(c,half,x,z,colour,options){
      if(half[0]>5){
        const l=Math.hypot(...x),h=half[0]/2,d=x.map(q=>q/l*h);
        for(const s of [-1,1])f.free(c.map((q,i)=>q+s*d[i]),[h,half[1],half[2]],x,z,colour,options);
        return;
      }
      cloud.box(P(...c),half,{x:D(x),z:D(z)},colour,options);
    },
    beam(a,b,width,height,colour,options){cloud.boxBeam(P(...a),P(...b),width,height,colour,options)},
    // A soft splat: half axes along u, v and z.
    soft(u,v,z,su,sv,sz,colour,opacity=.9,layer=12,material=0){cloud.add(...P(u,v,z),su,sv,sz,colour,angle,opacity,layer,0,0,material)},
  };
  return f;
}

// The pieces of a wall strip from a0 to a1 and z0 to z1 round its openings
// [{a0,a1,z0,z1}], sorted along the wall: piers between them, the piece under each and
// the piece over each. emit(a0,a1,z0,z1) gets every piece.
export function pierce(a0,a1,z0,z1,openings,emit){
  const piece=(p,q,r,s)=>{if(q-p>.01&&s-r>.01)emit(p,q,r,s)};
  let from=a0;
  for(const o of openings){
    piece(from,o.a0,z0,z1);piece(o.a0,o.a1,z0,Math.max(z0,o.z0));piece(o.a0,o.a1,Math.min(z1,o.z1),z1);from=o.a1;
  }
  piece(from,a1,z0,z1);
}

// ---- Windows ---------------------------------------------------------------------------
// A window in the opening u0..u1, z0..z1 of a wall `thick` deep: frame, meeting stiles and
// glazing bars set back in the reveal, a sill, and by choice a surround, a lintel, shutters,
// a flower box and the pane. o: {frame, bars (count of horizontal bars), sill, surround
// {colour,width}, lintel {colour}, shutters {colour, left, right: 0 open .. 1 closed},
// pane (colour of an opaque pane, for windows with no room behind), material (of that pane),
// door (a French window: with a kick panel), box {colour}, grille {iron}}.
export function windowUnit(g,rand,o){
  const {u0,u1,z0,z1,frame,bars=2,door=false}=o,uc=(u0+u1)/2,fd=.12,ft=.05,fw=.052;
  const two=u1-u0>.72;
  g.slab(u0,u0+fw,fd,fd+ft,z0,z1,frame,NEAR);g.slab(u1-fw,u1,fd,fd+ft,z0,z1,frame,NEAR);
  g.slab(u0+fw,u1-fw,fd,fd+ft,z1-fw,z1,frame,NEAR);g.slab(u0+fw,u1-fw,fd,fd+ft,z0,z0+fw+(door?.04:.012),frame,NEAR);
  if(two)g.slab(uc-.034,uc+.034,fd-.01,fd+ft,z0+fw,z1-fw,frame,NEAR);
  const low=z0+fw+(door?.34:0);
  if(door){
    // The kick panels of a French window, one in each leaf.
    g.slab(u0+fw,u1-fw,fd+.012,fd+ft-.008,z0+fw,low,shade(frame,.93),NEAR);
    g.slab(u0+fw,u1-fw,fd,fd+ft,low-.03,low+.025,frame,NEAR);
  }
  for(let k=1;k<=bars;k++){
    const z=low+(z1-fw-low)*k/(bars+1);
    g.slab(u0+fw,u1-fw,fd+.01,fd+ft-.012,z-.012,z+.012,frame,CLOSE);
  }
  if(o.pane)g.slab(u0+fw,u1-fw,fd+.02,fd+.035,low,z1-fw,o.pane,{layer:8,material:o.material??0});
  if(o.sill){
    const reach=o.surround?o.surround.width+.03:.07;
    g.slab(u0-reach,u1+reach,-.085,fd,z0-.07,z0,o.sill,NEAR);
    g.slab(u0-reach+.03,u1+reach-.03,-.05,0,z0-.11,z0-.07,shade(o.sill,.86),CLOSE);
  }
  if(o.surround){
    const w=o.surround.width,c=o.surround.colour,out=-.03;
    g.slab(u0-w,u0,out,.02,z0,z1+w,c,NEAR);g.slab(u1,u1+w,out,.02,z0,z1+w,c,NEAR);g.slab(u0,u1,out,.02,z1,z1+w,c,NEAR);
  }
  if(o.lintel){
    const c=o.lintel.colour;
    g.slab(u0-.17,u1+.17,-.035,.02,z1,z1+.2,c,NEAR);
    g.slab(uc-.085,uc+.085,-.055,.02,z1-.01,z1+.25,shade(c,1.06),NEAR);
  }
  if(o.shutters)shutters(g,rand,{u0,u1,z0:z0+.01,z1:z1-.01,...o.shutters});
  if(o.box)flowerBox(g,rand,u0+.04,u1-.04,-.1,z0,o.box.colour);
  if(o.grille)grille(g,{u0:u0-.02,u1:u1+.02,z0:z0+.02,z1:z1-.02,iron:o.grille.iron});
}

// A pair of louvred shutters hinged at the sides of an opening. left, right: how far each
// leaf is closed, 0 (flat against the wall) to 1 (shut in the opening). A leaf is one box:
// its frame and slats are drawn by the shader (SURFACE.louvre).
export function shutters(g,rand,{u0,u1,z0,z1,colour,left=0,right=0}){
  const lw=(u1-u0)/2-.004,hh=(z1-z0)/2,zc=(z0+z1)/2,th=.02;
  for(const side of [-1,1]){
    const closed=side<0?left:right,angle=closed*Math.PI,hinge=side<0?u0:u1;
    // The leaf's direction from its hinge: along the wall when open, across the opening when shut.
    const du=side*Math.cos(angle),dv=-Math.sin(angle);
    // Clear of the wall face when open, in the reveal when shut.
    const off=closed>.97?.04:-.03-.02*Math.sin(angle);
    g.box([hinge+du*lw/2,off+dv*lw/2,zc],[lw/2,th,hh],shade(colour,rand(.88,1.08)),LOUVRE,Math.atan2(dv,du));
    // Hinges on the wall, and the catch that holds an open leaf.
    for(const z of [z0+.16,z1-.16])g.box([hinge+side*.012,-.014,z],[.032,.014,.018],rgb('2a2c2d'),CLOSE);
    if(closed<.03)g.box([hinge+side*(lw-.08),-.062,z0+.1],[.012,.012,.035],rgb('2a2c2d'),CLOSE);
  }
}
// Iron bars before a ground-floor window: a belly of uprights between two rails.
export function grille(g,{u0,u1,z0,z1,iron}){
  const v=-.075,n=Math.max(3,Math.round((u1-u0)/.13));
  for(const z of [z0+.08,z1-.08])g.slab(u0,u1,v-.012,v+.012,z-.012,z+.012,iron,NEAR);
  for(const z of [z0+.08,z1-.08])for(const u of [u0,u1])g.slab(u-.012,u+.012,v,0,z-.012,z+.012,iron,CLOSE);
  for(let k=0;k<=n;k++){const u=u0+(u1-u0)*k/n;g.slab(u-.008,u+.008,v-.008,v+.008,z0,z1,iron,k===0||k===n?NEAR:CLOSE)}
  g.slab(u0,u1,v-.006,v+.006,(z0+z1)/2-.02,(z0+z1)/2+.02,iron,CLOSE);
}

// A trough of flowers on a sill or a balcony rail: the trough a box, the plants soft.
export function flowerBox(g,rand,u0,u1,v,z,colour){
  g.slab(u0,u1,v-.17,v,z,z+.15,colour,NEAR);
  g.slab(u0+.02,u1-.02,v-.15,v-.02,z+.13,z+.155,rgb('4b3a2c'),CLOSE);
  const greens=['4f6f3c','5f7d42','466238'].map(rgb),bloom=[['c5483e','d96a52'],['d98aa8','c2577f'],['e8d8cf','f0e7dc'],['c8a13a','e0bd4f']][Math.floor(rand(0,4))].map(rgb);
  const n=Math.max(3,Math.round((u1-u0)/.13));
  for(let k=0;k<n;k++){
    const u=u0+(k+.5)*(u1-u0)/n+rand(-.03,.03),h=rand(.07,.15);
    g.soft(u,v-.085+rand(-.03,.03),z+.17+h*.6,.075,.07,.045+h*.6,shade(greens[k%3],rand(.85,1.15)),.93,12);
    if(rand(0,1)<.75)g.soft(u+rand(-.04,.04),v-.1+rand(-.05,.03),z+.2+h+rand(0,.04),.034,.034,.03,shade(bloom[k%2],rand(.9,1.1)),.95,12);
    // Some hang over the edge.
    if(rand(0,1)<.4)g.soft(u,v-.19,z+.09-rand(0,.1),.05,.03,.09,shade(greens[(k+1)%3],.9),.9,12);
  }
}
// A pot with a plant, standing on a floor at (u,v,z).
export function pot(g,rand,u,v,z,size=1,kind=0){
  const r=.13*size,h=.24*size,clay=shade(rgb('b86a48'),rand(.85,1.1));
  g.slab(u-r,u+r,v-r,v+r,z,z+h,clay,NEAR);g.slab(u-r-.015,u+r+.015,v-r-.015,v+r+.015,z+h-.04,z+h,shade(clay,1.08),CLOSE);
  const green=shade(rgb(['4c6b3a','5d7a40','3f5a36'][kind%3]),rand(.9,1.1));
  if(kind===2){
    // A small bay or oleander: a stem and a round head.
    g.slab(u-.015,u+.015,v-.015,v+.015,z+h,z+h+.5*size,rgb('5a4634'),CLOSE);
    for(let k=0;k<7;k++)g.soft(u+rand(-.13,.13)*size,v+rand(-.13,.13)*size,z+h+(.55+rand(0,.3))*size,.13*size,.13*size,.12*size,shade(green,rand(.85,1.15)),.94,12);
  }else for(let k=0;k<6;k++){
    const a=rand(0,6.28),d=rand(0,.12)*size;
    g.soft(u+Math.cos(a)*d,v+Math.sin(a)*d,z+h+rand(.06,.3)*size,.09*size,.09*size,.1*size,shade(green,rand(.85,1.15)),.94,12);
    if(kind===1&&k<3)g.soft(u+Math.cos(a)*d*1.2,v+Math.sin(a)*d*1.2,z+h+rand(.2,.36)*size,.04*size,.04*size,.035*size,rgb(k%2?'cf4a3c':'e06a50'),.95,12);
  }
}

// ---- Doors -------------------------------------------------------------------------------
// A double door of wood with raised panels in the opening u0..u1, 0..top, set back in the
// reveal, with a stone surround, a transom light over it up to `head` and a step.
export function doorUnit(g,rand,o){
  const {u0,u1,z0=0,top,head=top,wood,stone,frame=wood,number=null,ground=-.12}=o,uc=(u0+u1)/2,dv=.16,w=u1-u0;
  const leaf=shade(wood,rand(.95,1.05));
  g.slab(u0,u1,dv,dv+.05,z0,top,leaf,FAR);
  // Meeting line, panels: two tall, one low in each leaf.
  g.slab(uc-.008,uc+.008,dv-.006,dv+.01,z0,top,shade(wood,.35),NEAR);
  for(const side of [-1,1]){
    const a=uc+side*.035,b=uc+side*(w/2-.07),p0=Math.min(a,b),p1=Math.max(a,b);
    for(const [za,zb] of [[z0+.12,z0+.62],[z0+.72,z0+.72+(top-z0-.84)*.5-.05],[z0+.72+(top-z0-.84)*.5+.05,top-.12]]){
      g.slab(p0+.035,p1-.035,dv-.022,dv,za,zb,shade(leaf,1.1),NEAR);
      g.slab(p0+.075,p1-.075,dv-.03,dv-.02,za+.04,zb-.04,shade(leaf,.94),CLOSE);
    }
  }
  // A knob of brass, a letter slot and a kick plate.
  g.slab(uc+.05,uc+.095,dv-.06,dv,z0+1.02,z0+1.065,rgb('c9a24a'),CLOSE);
  g.slab(uc-.2,uc-.045,dv-.012,dv,z0+1.04,z0+1.075,rgb('b8963f'),CLOSE);
  g.slab(u0+.03,u1-.03,dv-.012,dv,z0+.01,z0+.1,shade(wood,.6),CLOSE);
  // The frame in the reveal and the transom light.
  g.slab(u0-.001,u0+.05,dv-.03,dv+.05,z0,head,frame,NEAR);g.slab(u1-.05,u1+.001,dv-.03,dv+.05,z0,head,frame,NEAR);
  if(head-top>.2){
    g.slab(u0,u1,dv-.03,dv+.05,top,top+.07,frame,NEAR);g.slab(u0,u1,dv-.03,dv+.05,head-.05,head,frame,NEAR);
    for(let k=1;k<3;k++)g.slab(u0+w*k/3-.012,u0+w*k/3+.012,dv-.02,dv+.03,top+.07,head-.05,frame,CLOSE);
    if(o.pane)g.slab(u0+.05,u1-.05,dv+.01,dv+.025,top+.07,head-.05,o.pane,{layer:8,material:o.material??0});
  }
  if(stone){
    // Jambs and a lintel of stone, proud of the plaster.
    const s=.17;
    const low=Math.min(z0,ground)-.25;
    g.slab(u0-s,u0,-.04,.03,low,head,shade(stone,rand(.96,1.04)),NEAR);g.slab(u1,u1+s,-.04,.03,low,head,shade(stone,rand(.96,1.04)),NEAR);
    g.slab(u0-s-.04,u1+s+.04,-.06,.03,head,head+.2,stone,NEAR);
    g.slab(u0-s-.07,u1+s+.07,-.09,.03,head+.2,head+.25,shade(stone,1.05),NEAR);
  }
  // The threshold and the steps down to the pavement.
  g.slab(u0-.02,u1+.02,-.06,dv,z0-.05,z0,shade(stone??rgb('a39b8e'),.92),NEAR);
  const drop=z0-ground,steps=drop>.06?Math.max(1,Math.round(drop/.17)):0;
  for(let k=0;k<steps;k++)g.slab(u0-.12,u1+.12,-.06-.3*(k+1),-.06-.3*k+.02,ground-.2,z0-(k+1)*drop/(steps+1)+.0,shade(stone??rgb('a39b8e'),.97-.03*k),NEAR);
  if(number!=null)housePlate(g,u1+(stone?.42:.3),-.012,z0+1.72,number);
}
// A plaque of enamel with the house's number in strokes.
export function housePlate(g,u,v,z,number){
  const text=String(number),w=.05+.075*text.length;
  g.slab(u-w/2,u+w/2,v-.012,v,z-.075,z+.075,rgb('e9e4d6'),NEAR);
  g.slab(u-w/2+.008,u+w/2-.008,v-.014,v-.011,z-.067,z+.067,rgb('26456e'),CLOSE);
  lettering(g,text,u-w/2+.035,v-.016,z-.042,.085,rgb('f1ede2'),.011,CLOSE,.075);
}
// A gate of planks for a cart or a car, with iron bands: one leaf box, its planks drawn by
// the shader.
export function gateUnit(g,rand,{u0,u1,top,wood,stone,ground=-.12}){
  const dv=.18,uc=(u0+u1)/2;
  g.slab(u0,u1,dv-.01,dv+.05,ground-.1,top,shade(wood,rand(.9,1.05)),PLANKS);
  for(const z of [ground+.35,top-.4]){
    g.slab(u0,u1,dv-.024,dv-.008,z,z+.07,rgb('2c2e2f'),NEAR);
    for(const u of [u0+.12,uc-.14,uc+.14,u1-.12])g.slab(u-.014,u+.014,dv-.034,dv-.022,z+.02,z+.05,rgb('1f2021'),CLOSE);
  }
  g.slab(uc-.007,uc+.007,dv-.014,dv+.02,ground,top,rgb('1c1b1a'),NEAR);
  g.slab(uc-.2,uc-.12,dv-.05,dv-.012,ground+1.02,ground+1.06,rgb('2c2e2f'),CLOSE);
  if(stone){
    g.slab(u0-.2,u0,-.04,.03,ground-.3,top,shade(stone,.98),NEAR);g.slab(u1,u1+.2,-.04,.03,ground-.3,top,shade(stone,1.03),NEAR);
    g.slab(u0-.24,u1+.24,-.06,.03,top,top+.24,stone,NEAR);
    // Guard stones at the foot of the jambs.
    for(const u of [u0-.1,u1+.1])g.slab(u-.13,u+.13,-.22,-.03,ground-.3,ground+.42,shade(stone,.9),NEAR);
  }
}

// ---- Shop fronts ---------------------------------------------------------------------------
// A shop window of painted timber in the opening u0..u1, 0..top: a panelled stall riser, the
// display pane between slim posts and a row of small lights over a transom rail.
export function shopWindow(g,rand,{u0,u1,top,paint,riser=.55,ground=-.12}){
  const dv=.1,th=.06,w=u1-u0,rail=top-.48,dark=shade(paint,.82);
  g.slab(u0,u1,dv,dv+th,ground-.1,riser,paint,FAR);
  const panels=Math.max(1,Math.round(w/1.1));
  for(let k=0;k<panels;k++){
    const a=u0+w*k/panels+.07,b=u0+w*(k+1)/panels-.07;
    g.slab(a,b,dv-.016,dv,.1,riser-.09,shade(paint,1.12),NEAR);g.slab(a+.05,b-.05,dv-.024,dv-.014,.15,riser-.14,dark,CLOSE);
  }
  g.slab(u0-.02,u1+.02,dv-.05,dv+th,riser,riser+.06,shade(paint,1.1),NEAR);
  g.slab(u0,u0+.07,dv,dv+th,riser,top,paint,NEAR);g.slab(u1-.07,u1,dv,dv+th,riser,top,paint,NEAR);
  g.slab(u0,u1,dv,dv+th,top-.07,top,paint,NEAR);g.slab(u0,u1,dv-.01,dv+th,rail-.03,rail+.03,paint,NEAR);
  const lights=Math.max(2,Math.round(w/.42));
  for(let k=1;k<lights;k++)g.slab(u0+w*k/lights-.014,u0+w*k/lights+.014,dv+.01,dv+th-.01,rail+.03,top-.07,paint,CLOSE);
  if(w>2.3)g.slab(u0+w/2-.022,u0+w/2+.022,dv+.005,dv+th,riser+.06,rail-.03,paint,NEAR);
}
// A glazed shop door with a panel below, a push bar and a light over it.
export function shopDoor(g,rand,{u0,u1,top,paint,doorTop=2.12,ground=-.12}){
  const dv=.14,th=.05,uc=(u0+u1)/2;
  g.slab(u0,u0+.07,dv,dv+th,ground-.1,top,paint,NEAR);g.slab(u1-.07,u1,dv,dv+th,ground-.1,top,paint,NEAR);
  g.slab(u0,u1,dv,dv+th,top-.07,top,paint,NEAR);g.slab(u0,u1,dv-.01,dv+th,doorTop,doorTop+.07,paint,NEAR);
  // The leaf: stiles, a panel to knee height, a rail.
  const a=u0+.07,b=u1-.07;
  g.slab(a,a+.09,dv+.005,dv+th-.005,.02,doorTop,paint,NEAR);g.slab(b-.09,b,dv+.005,dv+th-.005,.02,doorTop,paint,NEAR);
  g.slab(a,b,dv+.005,dv+th-.005,.02,.62,paint,NEAR);g.slab(a+.13,b-.13,dv-.008,dv+.006,.1,.54,shade(paint,1.12),CLOSE);
  g.slab(a,b,dv+.005,dv+th-.005,doorTop-.1,doorTop,paint,NEAR);
  g.slab(a+.1,b-.1,dv-.04,dv-.015,1.02,1.06,rgb('c9a24a'),CLOSE);
  for(const u of [a+.14,b-.14])g.slab(u-.012,u+.012,dv-.04,dv+.006,1.02,1.06,rgb('c9a24a'),CLOSE);
  g.slab(u0-.02,u1+.02,-.05,dv+th,-.05,.0,rgb('8f887c'),NEAR);
  const drop=-ground;
  if(drop>.1)g.slab(u0-.1,u1+.1,-.34,-.03,ground-.2,-drop/2,rgb('9a9285'),NEAR);
}
// The fascia over a shop: a painted board with a cornice and the shop's name in strokes.
// painted: no board, the name is painted on the wall between two thin lines.
export function fascia(g,{u0,u1,z0,z1,paint,text,ink,painted=false}){
  if(painted){
    for(const z of [z0+.02,z1-.04])g.slab(u0+.2,u1-.2,-.006,.02,z,z+.02,ink,NEAR);
  }else{
    g.slab(u0,u1,-.07,.02,z0,z1,paint,FAR);
    g.slab(u0-.03,u1+.03,-.13,.02,z1,z1+.06,shade(paint,1.1),NEAR);g.slab(u0-.02,u1+.02,-.1,.02,z0-.04,z0,shade(paint,.9),NEAR);
  }
  if(text){
    const h=Math.min(.3,(z1-z0)*(painted?.5:.58)),w=textWidth(text,h);
    lettering(g,text,(u0+u1)/2-w/2,painted?-.008:-.075,(z0+z1)/2-h/2,h,ink,h*.13,NEAR);
  }
}
// An awning: striped canvas from the wall out over the pavement, a valance at its front
// edge and two iron arms. Stripes (each `stripe` wide; one colour: plain canvas in widths
// of cloth) are boxes laid in the slope.
export function awning(g,rand,{u0,u1,z,reach=1.25,drop=.5,colours,stripe=.3,layer=NEAR}){
  const len=Math.hypot(reach,drop),sl=[0,-reach/len,-drop/len],n=[0,-drop/len,reach/len],w=u1-u0;
  const stripes=Math.max(colours.length>1?4:2,Math.round(w/(colours.length>1?stripe:1.1)));
  for(let k=0;k<stripes;k++){
    const a=u0+w*k/stripes,b=u0+w*(k+1)/stripes,c=shade(colours[k%colours.length],rand(.96,1.04));
    g.free([(a+b)/2,-reach/2,z-drop/2],[(b-a)/2+.001,len/2,.007],[1,0,0],n,c,FAR);
    g.slab(a,b,-reach-.012,-reach+.004,z-drop-.19-(k%2?.03:0),z-drop+.01,c,layer);
  }
  g.slab(u0-.02,u1+.02,-.09,.0,z-.03,z+.06,rgb('5b5e60'),NEAR);
  g.beam([u0,-reach,z-drop],[u1,-reach,z-drop],.03,.03,rgb('4a4d4f'),NEAR);
  for(const u of [u0+.04,u1-.04])g.beam([u,-.02,z-drop-.32],[u,-reach+.03,z-drop-.02],.025,.025,rgb('4a4d4f'),NEAR);
}

// ---- Lettering -----------------------------------------------------------------------------
// Capital letters and digits as strokes on a grid 4 wide and 6 high, as a sign painter's block
// letters. Each stroke is a thin box.
const glyphs={
  A:[[0,0,2,6],[2,6,4,0],[.8,2.2,3.2,2.2]],B:[[0,0,0,6],[0,6,3,6],[3,6,3.8,5.2],[3.8,5.2,3.8,3.9],[3.8,3.9,3,3.2],[0,3.2,3,3.2],[3,3.2,4,2.4],[4,2.4,4,.8],[4,.8,3.2,0],[3.2,0,0,0]],
  C:[[4,5,3,6],[3,6,1,6],[1,6,0,5],[0,5,0,1],[0,1,1,0],[1,0,3,0],[3,0,4,1]],D:[[0,0,0,6],[0,6,2.6,6],[2.6,6,4,4.6],[4,4.6,4,1.4],[4,1.4,2.6,0],[2.6,0,0,0]],
  E:[[0,0,0,6],[0,6,3.8,6],[0,3.1,3,3.1],[0,0,3.8,0]],F:[[0,0,0,6],[0,6,3.8,6],[0,3.1,3,3.1]],
  G:[[4,5,3,6],[3,6,1,6],[1,6,0,5],[0,5,0,1],[0,1,1,0],[1,0,3,0],[3,0,4,1],[4,1,4,2.8],[4,2.8,2.3,2.8]],
  H:[[0,0,0,6],[4,0,4,6],[0,3.1,4,3.1]],I:[[2,0,2,6]],J:[[3.4,6,3.4,1],[3.4,1,2.4,0],[2.4,0,1,0],[1,0,0,1]],
  L:[[0,6,0,0],[0,0,3.6,0]],M:[[0,0,0,6],[0,6,2,2.6],[2,2.6,4,6],[4,6,4,0]],N:[[0,0,0,6],[0,6,4,0],[4,0,4,6]],
  O:[[1,0,3,0],[3,0,4,1],[4,1,4,5],[4,5,3,6],[3,6,1,6],[1,6,0,5],[0,5,0,1],[0,1,1,0]],
  P:[[0,0,0,6],[0,6,3,6],[3,6,4,5.2],[4,5.2,4,3.8],[4,3.8,3,3],[3,3,0,3]],
  R:[[0,0,0,6],[0,6,3,6],[3,6,4,5.2],[4,5.2,4,3.8],[4,3.8,3,3],[3,3,0,3],[2,3,4,0]],
  S:[[4,5,3,6],[3,6,1,6],[1,6,0,5],[0,5,0,4],[0,4,1,3.2],[1,3.2,3,2.8],[3,2.8,4,2],[4,2,4,1],[4,1,3,0],[3,0,1,0],[1,0,0,1]],
  T:[[2,0,2,6],[0,6,4,6]],U:[[0,6,0,1],[0,1,1,0],[1,0,3,0],[3,0,4,1],[4,1,4,6]],V:[[0,6,2,0],[2,0,4,6]],
  Z:[[0,6,4,6],[4,6,0,0],[0,0,4,0]],Y:[[0,6,2,3],[4,6,2,3],[2,3,2,0]],
  '0':[[1,0,3,0],[3,0,4,1],[4,1,4,5],[4,5,3,6],[3,6,1,6],[1,6,0,5],[0,5,0,1],[0,1,1,0]],'1':[[1,4.8,2.4,6],[2.4,6,2.4,0]],
  '2':[[0,5,1,6],[1,6,3,6],[3,6,4,5],[4,5,4,3.8],[4,3.8,0,0],[0,0,4,0]],'3':[[0,6,4,6],[4,6,2,3.4],[2,3.4,3.2,3.4],[3.2,3.4,4,2.6],[4,2.6,4,1],[4,1,3,0],[3,0,1,0],[1,0,0,1]],
  '4':[[3,0,3,6],[3,6,0,2],[0,2,4,2]],'5':[[4,6,.4,6],[.4,6,0,3.4],[0,3.4,3,3.4],[3,3.4,4,2.6],[4,2.6,4,1],[4,1,3,0],[3,0,0,0]],
  '6':[[3.6,6,1.4,6],[1.4,6,0,4.4],[0,4.4,0,1],[0,1,1,0],[1,0,3,0],[3,0,4,1],[4,1,4,2.4],[4,2.4,3,3.3],[3,3.3,0,3.3]],
  '7':[[0,6,4,6],[4,6,1.4,0]],'8':[[1,0,3,0],[3,0,4,1],[4,1,4,2.4],[4,2.4,3,3.2],[3,3.2,1,3.2],[1,3.2,0,2.4],[0,2.4,0,1],[0,1,1,0],[1,3.2,.3,4],[.3,4,.3,5.2],[.3,5.2,1,6],[1,6,3,6],[3,6,3.7,5.2],[3.7,5.2,3.7,4],[3.7,4,3,3.2]],
  '9':[[.4,0,2.6,0],[2.6,0,4,1.6],[4,1.6,4,5],[4,5,3,6],[3,6,1,6],[1,6,0,5],[0,5,0,3.6],[0,3.6,1,2.7],[1,2.7,4,2.7]],
};
const advance=c=>c===' '?.45:c==='I'||c==='1'?.42:c==='M'?.95:.84;
// Width of a text of capital height h.
export const textWidth=(text,h)=>[...text].reduce((w,c)=>w+advance(c)*h,0)-.17*h;
// Paints `text` on a wall face: left end at u, baseline at z, capitals h high, on the plane v.
export function lettering(g,text,u,v,z,h,ink,stroke=h*.13,options=NEAR,squeeze=null){
  const k=h/6;let x=u;
  for(const c of text){
    const strokes=glyphs[c],wide=(c==='I'||c==='1'?.1:c==='M'?.78:.66)*h/4;
    if(strokes)for(const [a,b,p,q] of strokes){
      const ax=x+a*wide,az=z+b*k,bx=x+p*wide,bz=z+q*k,len=Math.hypot(bx-ax,bz-az),dx=(bx-ax)/len,dz=(bz-az)/len;
      g.free([(ax+bx)/2,v,(az+bz)/2],[len/2+stroke*.45,stroke/2,.004],[dx,0,dz],[0,-1,0],ink,options);
    }
    x+=(squeeze??advance(c)*h);
  }
}

// ---- Balconies ---------------------------------------------------------------------------
// An iron railing along a polyline of floor points [[u,v],...] at height z: top and bottom
// rail, posts at the corners, slim balusters, and by style a second rail with a row of
// squares under the top or crosses in the panels.
export function railing(g,points,z,{iron,height=.98,style=0,step=.115}){
  for(let i=0;i+1<points.length;i++){
    const [au,av]=points[i],[bu,bv]=points[i+1],len=Math.hypot(bu-au,bv-av);
    const at=t=>[au+(bu-au)*t,av+(bv-av)*t];
    g.beam([au,av,z+height],[bu,bv,z+height],.045,.022,iron,NEAR);
    g.beam([au,av,z+.07],[bu,bv,z+.07],.028,.02,iron,NEAR);
    if(style===1)g.beam([au,av,z+height-.13],[bu,bv,z+height-.13],.02,.016,iron,NEAR);
    const n=Math.max(1,Math.round(len/step));
    for(let k=1;k<n;k++){
      const [u,v]=at(k/n);
      if(style===2&&k%4!==0)continue;
      g.slab(u-.007,u+.007,v-.007,v+.007,z+.07,z+height-(style===1?.13:0),iron,CLOSE);
      if(style===1&&k%2)g.slab(u-.03,u+.03,v-.006,v+.006,z+height-.105,z+height-.025,iron,CLOSE);
    }
    if(style===2){
      // Crosses between the posts of each panel.
      const panels=Math.max(1,Math.round(n/4));
      for(let k=0;k<panels;k++){
        const [pu,pv]=at(k/panels),[qu,qv]=at((k+1)/panels);
        g.beam([pu,pv,z+.09],[qu,qv,z+height-.03],.012,.012,iron,CLOSE);g.beam([pu,pv,z+height-.03],[qu,qv,z+.09],.012,.012,iron,CLOSE);
      }
    }
  }
  for(const [u,v] of points)g.slab(u-.017,u+.017,v-.017,v+.017,z,z+height+.03,iron,NEAR);
}
// A balcony on brackets: a thin slab of stone with a moulded edge and a railing round it.
export function balcony(g,rand,{u0,u1,z,depth=.78,stone,iron,style=0,pots=0,wash=null}){
  g.slab(u0,u1,-depth,0,z-.1,z,stone,FAR);
  g.slab(u0-.025,u1+.025,-depth-.025,0,z-.045,z-.01,shade(stone,1.07),NEAR);
  const n=Math.max(2,Math.round((u1-u0)/1.25)+1);
  for(let k=0;k<n;k++){
    const u=u0+.14+(u1-u0-.28)*k/(n-1);
    g.slab(u-.055,u+.055,-depth*.8,0,z-.2,z-.1,shade(stone,.95),NEAR);g.slab(u-.045,u+.045,-depth*.45,0,z-.33,z-.2,shade(stone,.9),NEAR);
    g.slab(u-.035,u+.035,-depth*.2,0,z-.43,z-.33,shade(stone,.86),CLOSE);
  }
  const e=.04;
  railing(g,[[u0+e,-.01],[u0+e,-depth+e],[u1-e,-depth+e],[u1-e,-.01]],z,{iron,style});
  for(let k=0;k<pots;k++)pot(g,rand,k%2?u1-.24:u0+.24,-depth+.26+(k>1?.3:0),z,rand(.8,1.1),Math.floor(rand(0,3)));
  if(wash)washing(g,rand,u0+.2,u1-.3,-depth+e,z+.98,wash);
}
// Washing hung over a rail from u0 to u1 at (v,z): towels and sheets, each folded over the
// rail with the long end outside.
export function washing(g,rand,u0,u1,v,z,tones){
  let u=u0;
  while(u<u1-.3){
    const sheet=rand(0,1)<.14,w=Math.min(u1-u,sheet?rand(.8,1.2):rand(.26,.5)),h=sheet?rand(.6,.85):rand(.32,.75);
    const c=shade(rgb(tones[Math.floor(rand(0,tones.length-.01))]),rand(.9,1.05));
    g.slab(u,u+w,v-.05,v-.034,z-h,z+.014,c,CLOTH);
    g.slab(u,u+w,v-.05,v+.034,z+.012,z+.024,shade(c,1.04),CLOSE);g.slab(u,u+w,v+.03,v+.044,z-h*rand(.3,.6),z+.014,shade(c,.92),CLOSE);
    // A hem, darker where the cloth is doubled.
    g.slab(u,u+w,v-.054,v-.05,z-h,z-h+.03,shade(c,.88),CLOSE);
    u+=w+rand(.05,.2);
  }
}

// ---- Arches ----------------------------------------------------------------------------
// The head of an arched opening in a wall of colour `wall`: the wall is filled in over a
// segmental arch from the springing zs (half width hw, rise) with boxes laid radially, so
// the soffit is a true curve of short faces; a ring of stones marks it on the face.
// The wall itself must be closed from zs+rise upwards.
export function archHead(g,rand,{uc,hw,zs,rise,v0=0,v1=wallThick,wall,stone=null,options=FAR}){
  const R=(hw*hw+rise*rise)/(2*rise),cz=zs+rise-R,half=Math.asin(Math.min(1,hw/R)),n=Math.max(5,Math.round(2*half*R/.36)|1);
  const reach=Math.hypot(hw,R)-R+.08;
  for(let k=0;k<n;k++){
    const a=-half+2*half*(k+.5)/n,w=R*Math.tan(half/n)+.01,s=Math.sin(a),c=Math.cos(a);
    // Radial direction (s,c) in (u,z); the box starts on the arc and reaches outwards.
    g.free([uc+s*(R+reach/2),(v0+v1)/2,cz+c*(R+reach/2)],[w,(v1-v0)/2,reach/2],[c,0,-s],[s,0,c],wall,options);
    if(stone){
      const key=k===(n-1)/2,d=key?.34:.27;
      g.free([uc+s*(R+d/2),v0-.012,cz+c*(R+d/2)],[w-.012,.03,d/2],[c,0,-s],[s,0,c],shade(stone,key?1.06:rand(.93,1.05)),NEAR);
    }
  }
}

// ---- Roofs -----------------------------------------------------------------------------
// One plane of a tiled roof over the strip u0..u1: from the eaves (at ve, height ze) up the
// slope to the ridge (at vr, height zr). The rows of tiles are drawn by the shader
// (SURFACE.tiles); built are only the cover tiles' ends at the eaves, in step with those
// rows, the verge tiles at both ends and the pans' ends under the eaves.
export function roofPlane(g,rand,{u0,u1,ve,ze,vr,zr,tile,detail=true}){
  const run=vr-ve,rise=zr-ze,len=Math.hypot(run,rise),s=[0,run/len,rise/len],n=[0,-Math.sign(run)*rise/len,Math.abs(run)/len];
  const at=(u,t,h)=>[u,ve+s[1]*t+n[1]*h,ze+s[2]*t+n[2]*h];
  const pieces=Math.ceil((u1-u0)/9);
  for(let k=0;k<pieces;k++){
    const a=u0+(u1-u0)*k/pieces,b=u0+(u1-u0)*(k+1)/pieces,mid=(a+b)/2,half=(b-a)/2;
    g.free(at(mid,len/2,-.05),[half,len/2,.05],[1,0,0],n,tile,TILES);
    if(!detail)continue;
    for(let i=Math.ceil(-half/.26-.5);(i+.5)*.26<half-.04;i++){
      const u=mid+(i+.5)*.26;
      if(u-a>.05)g.free(at(u,.13,.028),[.072,.15,.03],[1,0,0],n,shade(tile,rand(.9,1.12)),NEAR);
    }
  }
  if(!detail)return;
  for(const u of [u0+.085,u1-.085])g.free(at(u,len/2,.03),[.085,len/2,.032],[1,0,0],n,shade(tile,rand(.95,1.08)),NEAR);
  g.free(at((u0+u1)/2,.04,-.02),[(u1-u0)/2,.045,.03],[1,0,0],n,shade(tile,.72),NEAR);
}
// Ridge tiles from u0 to u1 at (v,z).
export function ridge(g,rand,{u0,u1,v,z,tile}){
  g.slab(u0,u1,v-.1,v+.1,z-.05,z+.07,shade(tile,.95),FAR);
  const n=Math.max(2,Math.round((u1-u0)/.4));
  for(let k=0;k<n;k++){
    const a=u0+(u1-u0)*k/n,b=u0+(u1-u0)*(k+1)/n;
    g.slab(a-.02,b-.03,v-.125,v+.125,z+.03+(k%2)*.012,z+.115+(k%2)*.012,shade(tile,rand(.88,1.12)),NEAR);
  }
}
// A gable under a roof, on the wall strip u0..u1: courses of wall from the eaves line ze
// up to the two slopes (ridge at vr, zr), and under each slope a band a finger proud of the
// wall that closes the steps of the courses. No two faces of these boxes lie in one plane:
// faces that do shade each other in the sun (README "Häuser bauen").
export function gable(g,{u0,u1,v0,v1,ze,vr,zr,colour,material=PLASTER}){
  const rise=zr-ze,pf=rise/(vr-v0),pb=rise/(v1-vr),depth=.7,step=.66;
  for(let z=0;z<rise-.05;z+=step){
    const top=Math.min(rise,z+step),a=v0+top/pf,b=v1-top/pb;
    if(b-a>.3)g.slab(u0,u1,a,b,ze+z,ze+top,colour,material);
  }
  for(const [ve,side,proud] of [[v0,1,.012],[v1,-1,.024]]){
    const run=vr-ve,len=Math.hypot(run,rise),s=[0,run/len,rise/len],n=[0,-side*rise/len,Math.abs(run)/len];
    g.free([(u0+u1)/2,ve+s[1]*len/2-n[1]*depth/2,ze+s[2]*len/2-n[2]*depth/2],[(u1-u0)/2+proud,len/2,depth/2],[1,0,0],n,colour,material);
  }
}
// A television aerial on a mast at (u,v) from z0: a boom with a row of rods.
export function aerial(g,rand,{u,v,z0,h=2.2}){
  const steel=rgb('8f9294'),top=z0+h;
  g.slab(u-.018,u+.018,v-.018,v+.018,z0,top,rgb('74787a'),NEAR);
  g.slab(u-.012,u+.012,v-.55,v+.45,top-.12,top-.096,steel,NEAR);
  for(let k=0;k<6;k++){const w=.34-.035*k,vv=v-.5+k*.17;g.slab(u-w,u+w,vv-.006,vv+.006,top-.114,top-.102,steel,CLOSE)}
  g.slab(u-.3,u+.3,v+.4,v+.412,top-.3,top+.06,steel,CLOSE);
}
// A chimney on the roof at (u,v), from z0 (inside the roof) up to z1: a plastered stack, a
// cap on four feet and pots.
export function chimney(g,rand,{u,v,z0,z1,colour,stone,w=.55,d=.45}){
  g.slab(u-w/2,u+w/2,v-d/2,v+d/2,z0,z1,colour,FAR);
  g.slab(u-w/2-.05,u+w/2+.05,v-d/2-.05,v+d/2+.05,z1-.08,z1+.02,stone,NEAR);
  for(const a of [-1,1])for(const b of [-1,1])g.slab(u+a*(w/2-.07)-.05,u+a*(w/2-.07)+.05,v+b*(d/2-.07)-.05,v+b*(d/2-.07)+.05,z1+.02,z1+.2,shade(colour,.93),NEAR);
  g.slab(u-w/2-.08,u+w/2+.08,v-d/2-.08,v+d/2+.08,z1+.2,z1+.27,shade(rgb('b9694a'),rand(.9,1.08)),NEAR);
  g.slab(u-w/2+.06,u+w/2-.06,v-d/2+.06,v+d/2-.06,z1+.02,z1+.2,rgb('1d1a18'),NEAR);
}
// A cornice under the eaves along u0..u1: mouldings stepping out, by choice with dentils or
// the ends of the rafters.
export function cornice(g,rand,{u0,u1,z,colour,kind='moulded',wood=rgb('5a4634')}){
  if(kind==='rafters'){
    g.slab(u0,u1,-.05,.02,z-.2,z-.02,colour,FAR);
    const n=Math.max(2,Math.round((u1-u0)/.55));
    for(let k=0;k<=n;k++){const u=u0+.1+(u1-u0-.2)*k/n;g.slab(u-.045,u+.045,-.44,.0,z-.1,z+.02,shade(wood,rand(.85,1.1)),NEAR)}
    g.slab(u0,u1,-.47,-.44,z-.12,z+.03,shade(wood,.9),NEAR);
    return;
  }
  g.slab(u0,u1,-.07,.02,z-.3,z-.18,colour,NEAR);g.slab(u0,u1,-.15,.02,z-.18,z-.09,shade(colour,1.04),NEAR);g.slab(u0,u1,-.25,.02,z-.09,z+.02,shade(colour,1.07),FAR);
  if(kind==='dentil'){
    const n=Math.round((u1-u0)/.2);
    for(let k=0;k<n;k++){const u=u0+(k+.5)*(u1-u0)/n;g.slab(u-.045,u+.045,-.13,-.06,z-.3,z-.2,shade(colour,1.02),CLOSE)}
  }
}
// A gutter under the eaves and a pipe down the wall at ud, with its swan neck and clamps.
export function gutter(g,{u0,u1,v,z,ud,ground,zinc=rgb('737a7d')}){
  g.slab(u0,u1,v-.11,v,z-.1,z-.012,zinc,NEAR);g.slab(u0,u1,v-.095,v-.015,z-.03,z-.008,shade(zinc,.5),CLOSE);
  const n=Math.max(2,Math.round((u1-u0)/.9));
  for(let k=0;k<=n;k++){const u=u0+.1+(u1-u0-.2)*k/n;g.slab(u-.012,u+.012,v-.12,v+.02,z-.115,z-.1,shade(zinc,.7),CLOSE)}
  g.beam([ud,v-.055,z-.1],[ud,-.09,z-.5],.075,.075,zinc,NEAR);
  g.slab(ud-.038,ud+.038,-.128,-.052,ground+.02,z-.48,zinc,FAR);
  for(let zc=ground+.5;zc<z-.6;zc+=1.7)g.slab(ud-.055,ud+.055,-.14,0,zc,zc+.035,shade(zinc,.75),CLOSE);
  g.slab(ud-.05,ud+.05,-.2,-.05,ground,ground+.1,shade(zinc,.85),NEAR);
}
// Corner stones up a corner at u (the corner's face runs towards `dir`): long and short in turn.
export function quoins(g,rand,{u,dir,z0,z1,stone,course=.31}){
  const n=Math.max(1,Math.round((z1-z0)/course)),h=(z1-z0)/n;
  for(let k=0;k<n;k++){
    const len=k%2?.3:.5,a=dir>0?u:u-len,c=shade(stone,rand(.93,1.06));
    g.slab(a,a+len,-.035,.02,z0+k*h+.008,z0+(k+1)*h-.008,c,NEAR);
  }
}
// A wall lantern on a bracket at (u,z): glass that is lit when it gets dark.
export function wallLamp(g,{u,z,iron=rgb('2a2c2d'),tone=0}){
  g.slab(u-.03,u+.03,-.03,0,z-.1,z+.1,iron,NEAR);
  g.beam([u,-.02,z+.06],[u,-.32,z+.16],.02,.02,iron,NEAR);g.beam([u,-.02,z-.06],[u,-.2,z+.1],.014,.014,iron,CLOSE);
  const lit=roomCode({tone,lit:true,lamp:true});
  g.slab(u-.07,u+.07,-.39,-.25,z-.12,z+.1,rgb('e9dfc2'),{layer:12,material:lit});
  for(const a of [-1,1])for(const b of [-1,1])g.slab(u+a*.07-.008,u+a*.07+.008,-.32+b*.07-.008,-.32+b*.07+.008,z-.13,z+.1,iron,CLOSE);
  g.slab(u-.1,u+.1,-.42,-.22,z+.1,z+.125,iron,NEAR);g.slab(u-.055,u+.055,-.375,-.265,z+.125,z+.17,iron,CLOSE);
  g.slab(u-.08,u+.08,-.4,-.24,z-.15,z-.125,iron,CLOSE);
}
// A street's name on an enamel plate at (u,z) of a wall.
export function streetPlate(g,{u,z,text}){
  const h=.085,w=textWidth(text,h)+.12;
  g.slab(u,u+w,-.014,0,z,z+.2,rgb('e9e4d6'),NEAR);g.slab(u+.01,u+w-.01,-.017,-.012,z+.01,z+.19,rgb('24426b'),NEAR);
  lettering(g,text,u+.06,-.019,z+.058,h,rgb('f1ede2'),.012,CLOSE);
}
// What the utilities leave on a front: a meter cupboard low by the door, a cable from it up
// the wall and along under the band to the end of the house.
export function utilities(g,rand,{u,ground,z,u1}){
  g.slab(u-.2,u+.2,-.03,0,ground+.5,ground+1.0,shade(rgb('a9aca6'),rand(.9,1.05)),NEAR);
  g.slab(u-.17,u+.17,-.036,-.028,ground+.53,ground+.97,rgb('8d918b'),CLOSE);g.slab(u+.1,u+.13,-.045,-.034,ground+.72,ground+.78,rgb('3a3c3d'),CLOSE);
  g.slab(u-.011,u+.011,-.022,0,ground+1.0,z,rgb('35373a'),NEAR);
  if(u1!=null)g.slab(Math.min(u,u1),Math.max(u,u1),-.022,0,z-.011,z+.011,rgb('35373a'),NEAR);
}
