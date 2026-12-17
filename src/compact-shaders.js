// Windows browsers normally use ANGLE/D3D11. Avoid compiling the extra
// Gaussian variants there, as in the desktop app. Explicit choices win.
export function shaderMode(requested,platform){
  if(['compact','drive','full'].includes(requested))return requested;
  return /^win/i.test(platform)?'compact':'drive';
}

// The D3D11 compiler's cost grows very rapidly with the amount of live code in
// one program. Share passes (including the debug count), but keep unrelated
// geometry generators apart. narrow() folds the batchKind guards before ANGLE.
const groups=[[-3,-2,-1,6],[0],[1],[2,3,5,8],[4],[7,9],[10,11]];
export function compactKey({batchKind}){
  return {batchKind:groups.find(g=>g.includes(batchKind))??[batchKind]};
}

// The busiest Gaussian batches benefit from lower register pressure. Keep
// their box code out and compile a depth-only variant without colour work.
// Batches with modeled boxes share the compact program for their group.
export function driveKey(key){
  const group=compactKey(key);
  if(!key.gaussOnly||![0,2,4].includes(group.batchKind[0]))return group;
  return {...group,gaussOnly:true,...(key.pass===1?{pass:1}:{})};
}

// Keep the sea's swell, wind waves and the boat in sync. Approximate the
// sheltered basin so each seaSurface call avoids an inlined polygon walk.
export const compactBasin=`
float harbourInside(vec2 p){
  vec2 d=vec2(48.,70.)-abs(p-vec2(716.,33.));
  return min(d.x,d.y);
}
float harbourShelter(vec2 p){return smoothstep(-8.,1.,harbourInside(p));}
`;

// Scenery and detached spray remain in the splat pass.
export const compactSea=`
  if(batchKind<=0){
    int mat=int(surface.a);
    // The harbour's mortar beds (+.5) would wash out the joints between nearby stones.
    if(batchKind==0){
      if(mat==M_masonryBed&&fract(surface.a)>.25)p.w*=mix(.2,1.,smoothstep(18.,44.,distance(p.xyz,eye)));
    }
    if(mat==M_cliffSurf)p.w=0.;
    else if(mat==M_pondWater)placePondWater(p,fract(surface.a),color);
    else if(mat==M_pondRipple)placePondRipple(p,s,fract(surface.a),color);
    else if(mat==M_moatWater)placeMoatWater(p,color,fract(surface.a),color);
    else if(mat==M_harbour){
      int kind=harbourKind(surface.a);
      if(kind==2||kind==3)p.w=0.;
      if(kind>=4&&kind<=6)p.w*=harbourDark();
    }
  }`;

// Use the simulation maps directly. A single sample per effect replaces the
// detailed deformation, crack, ember and debris calculations of the full path.
export const compactEvents=`
  impactPlane=vec3(0);
  vec3 emission=vec3(0);
  if(batchKind<=0||batchKind==3||batchKind==4||batchKind==5||batchKind==7||batchKind==8){
    int mat=int(surface.a);
    if(s.w!=2.&&!noGround(mat)){
      bool placed=batchKind==3||batchKind==5||batchKind==8;
      vec2 at=placed?origin.xy:p.xy;
      if(impactAt(at,.35)){
        if(siteCode>0.&&(batchKind==0||batchKind==5))buildSite(p,color,batchKind==5?origin.z+(orientation*p.xyz).z:p.z);
        if(s.w==3.)impactPlane=vec3(impactHeight,impactSlope);
        float fall=max(impactFall,stormWind);
        if(placed){
          origin.z+=impactHeight;
          if(batchKind==5){
            // Facade templates are rooted one storey at a time.
            if(impactFloor> -1000.)origin.z=mix(origin.z,impactFloor+impactHeight+.4,impactFall);
            p.z*=1.-.93*impactFall;
            s.xyz*=1.-.72*impactFall;
          }else p.z*=1.-.94*fall;
        }
        else{
          p.z+=impactHeight;
          // Storm and surge damage share the structural footprint, so the
          // walls, windows and roof fall together in the compact passes too.
          if(batchKind==0&&impactFloor> -1000.&&impactFall>0.&&
             (mat==M_plain||mat==M_masonryStone||mat==M_houseRoom||mat==M_landmarkFar||
              (mat>=M_streetlampBulb&&mat<=M_aviationLight))){
            float rubble=fract(sin(dot(floor(p.xyz*3.),vec3(.143,1.31,7.23)))*1193.);
            p.z=mix(p.z,impactFloor+impactHeight+.12+.54*rubble,impactFall);
            p.xy+=impactFall*(rubble-.5)*vec2(1.43,.83);
            s.xyz*=1.-.6*impactFall;
            color=mix(color,vec3(.24,.205,.17),impactFall*.7);
          }
        }
        if(batchKind==3&&impactScorch>0.&&treeLeaf(mat,surface.rgb))p.w*=1.-smoothstep(.15,.7,impactScorch);
        color*=1.-.65*max(impactScorch,stormScour);
        emission+=vec3(1.,.28,.05)*impactGlow;
      }
      float since,burn;int severity;bool renewed;
      if(fireNow.y>.5&&fireRead(at,since,burn,severity,renewed)){
        float keep=fireHealed(at,renewed,0.,1.)*fireRecovery(since,severity,p,s);
        vec4 state=fireCurve(since,burn)*keep;
        if(batchKind==3&&treeLeaf(mat,surface.rgb))p.w*=1.-keep*smoothstep(.35*burn,burn,since);
        // Exposed rock takes soot. A burning cell must not light the
        // entire height of a basalt column as a flame.
        bool stone=mat==M_riftWall||mat==M_solidRock;
        color*=1.-(stone?.32:.82)*state.y;
        if(!stone)emission+=fireColour(fract(seconds*.8+dot(p.xy,vec2(.3,.4))))*state.x;
      }
      // The trench wall stays rooted while the melt rises against it.
      if(mat!=M_riftWall&&mat!=M_solidRock&&mat!=M_graniteDetail&&mat!=M_sandstoneDetail&&lavaNear(at,1.)){
        vec4 flow=lavaRead(at);
        float thick=flow.r*lavaKept(at,step(.14,flow.g));
        float skin=smoothstep(.01,.25,thick);
        if(batchKind==3&&treeLeaf(mat,surface.rgb))p.w*=1.-skin;
        if(!placed)p.z+=thick;
        if(s.w==3.)impactPlane.x+=thick;
        if(skin>0.){
          // Cooled clinker has grey faces, rusty weathering and dark joints.
          // Let incandescent melt show through breaks in the crust.
          float grain=lavaHash(vec3(floor(at*1.7),.7));
          float rough=lavaNoise(at*.24)+.42*(grain-.5);
          vec3 clinker=mix(vec3(.135,.145,.16),vec3(.34,.32,.305),smoothstep(.15,.83,rough));
          clinker=mix(clinker,vec3(.34,.195,.116),smoothstep(.72,.93,lavaNoise(at*.064))*.72);
          color=mix(color,clinker,skin);
          float seam=1.-smoothstep(.02,.16,abs(rough-.56));
          emission+=lavaGlowColour(flow.g)*flow.g*skin*(.17+.86*seam);
          if(batchKind==4||batchKind==8)p.w*=1.-skin;
        }
      }
    }
  }`;

export const compactLight=`
  vec3 view=normalize(delta);
  bool lamp=surfaceType==M_headlampBeam||surfaceType==M_brakeGlow||surfaceType==M_tailLampLens
    ||surfaceType==M_headlampReflector||surfaceType==M_trafficTailLamp||surfaceType==M_trafficHeadlamp
    ||surfaceType==M_streetlampBulb||surfaceType==M_streetlampGlow||surfaceType==M_rainDrop
    ||(surfaceType==M_wheelDust&&surface.r>1.01)||(surfaceType>=M_beaconLamp&&surfaceType<=M_aviationLight);
  if(sky){
    if(surfaceType==M_plain){if(batchKind==0)color=skyColourAt(view);}
    else if(surfaceType!=M_sunDisc&&surfaceType!=M_star){
      if(night)color*=vec3(.04,.05,.07);
      else color=cloudColour(color,.5);
    }
  }else if(!lamp&&batchKind!=6){
    vec3 n=vec3(0,0,1);
    if(box)n=boxFacing;
    else if(batchKind==0||batchKind==5||batchKind==9){
      float flatness;n=splatNormal(ax,ay,az,-delta,flatness);
      if(surfaceType==M_asphalt||surfaceType==M_ground)n=vec3(0,0,1);
    }
    if(shadowing.x>0.){
      sunShadow=terrainShade(world)*shadowing.x;
      if(pass==0)stageShade=sunReach(n,0.);
      else if(shadowing.y>.5)sunShadow=max(sunShadow,shadowing.x*(1.-sunMapVisibility(world,.1+.3*layerSoft,0.)));
    }
    if(batchKind<=0||batchKind==4||batchKind==7){
      if(surfaceType==M_asphalt||surfaceType==M_ground||batchKind==4||batchKind==7){
        color*=carShadowAt(world.xy);
        color*=1.-.42*trackPress;
      }
      if(surfaceType==M_asphalt||pavedGrain)color*=1.-.35*litSwitch.z;
    }
    if(snow.x>0.&&n.z>0.&&batchKind!=1&&batchKind!=2)
      color=mix(color,vec3(.89,.92,.96),.93*snow.x*n.z*(1.-trackPress));
    if(night)color*=nightLight(n)+.72*streetIllumination(world);
    else if(litSwitch.x>.5)color=litColour(color,n,0.,false,view,false);
    if(box)faceTone=boxTones(boxNormals(ax,ay,az,-delta),boxChief,night);
    if(lamps.x>.5&&batchKind!=1){
      vec3 r=transpose(bodyFrame)*(world-carPos);
      float beam=smoothstep(0.,2.,r.y)*(1.-smoothstep(20.,90.,r.y));
      float strength=night?.70:mix(.055,.36,storm.x);
      color+=vec3(1.,.94,.76)*strength*beam*exp(-max(0.,r.y)/48.-dot(r.xz,r.xz)/max(1.,.04*r.y*r.y));
    }
    if(surfaceType==M_houseRoom)houseGlow(surfaceType,surface,color,0.,max(impactRuin,impactFall),true);
  }
  if(surfaceType==M_wheelDust)blendWeight=surface.r>1.01?-4.:10.;
  if(surfaceType==M_harbour)blendWeight=harbourWeight(surface.a);
  if(batchKind==11)color=cellColour(surface.rgb,vec3(0));
  else if(cellOn)color*=1.-.65*cellGloomAt(world.xy);
  pigment.rgb=color+emission+morphGlow;
  if(litSwitch.y<.5&&!sky)pigment.rgb=mix(pigment.rgb,night?vec3(.039,.058,.086):vec3(.75,.78,.80),1.-exp(-.00175*max(0.,z-12.)));`;
