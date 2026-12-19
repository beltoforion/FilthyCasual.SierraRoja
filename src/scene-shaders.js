import {boxType} from './engine/splat-format.js';

// The D3D11 compiler's cost grows very rapidly with the amount of live code in
// one program. Share passes (including the debug count), but keep unrelated
// geometry generators apart. narrow() folds the batchKind guards before ANGLE.
// Static geometry and facade instances share the box finishes. Keeping
// them together leaves both stone clipping and glass out of vegetation.
export const sceneGroups=[[-3,-2,-1,6],[0,5],[1],[2,3,8],[4],[7,9],[10,11]];
export function sceneKey({batchKind}){
  return {batchKind:sceneGroups.find(g=>g.includes(batchKind))??[batchKind]};
}

// Scenery and detached spray remain in the splat pass.
export const seaScenery=`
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

// Use the simulation maps directly, with one sample per effect.
export const sceneEvents=`
  impactPlane=vec3(0);
  vec3 emission=vec3(0);
  if(batchKind<=0||batchKind==3||batchKind==4||batchKind==5||batchKind==7||batchKind==8){
    int mat=int(surface.a);
    if(s.w!=2.&&!noGround(mat)){
      bool placed=batchKind==3||batchKind==5||batchKind==8;
      bool leaves=mat==M_shrubBranch||(s.w==4.&&mat==M_foliageMass)||(batchKind==3&&treeLeaf(mat,surface.rgb));
      vec2 at=placed?origin.xy:p.xy;
      if(impactAt(at,.35)){
        if(siteCode>0.&&(batchKind==0||batchKind==5))buildSite(p,color,batchKind==5?origin.z+(orientation*p.xyz).z:p.z);
        if(s.w==3.)impactPlane=vec3(impactHeight,impactSlope);
        float fall=max(impactFall,stormWind);
        if(leaves&&(!placed||mat==M_shrubBranch))s.z*=1.-.94*fall;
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
          // walls, windows and roof fall together in every pass.
          if(batchKind==0&&impactFloor> -1000.&&impactFall>0.&&
             (mat==M_plain||mat==M_masonryStone||mat==M_houseRoom||mat==M_landmarkFar||
              (mat==M_asphalt&&s.w==${boxType}.)||
              (mat>=M_streetlampBulb&&mat<=M_aviationLight))){
            float rubble=fract(sin(dot(floor(p.xyz*3.),vec3(.143,1.31,7.23)))*1193.);
            p.z=mix(p.z,impactFloor+impactHeight+.12+.54*rubble,impactFall);
            p.xy+=impactFall*(rubble-.5)*vec2(1.43,.83);
            s.xyz*=1.-.6*impactFall;
            color=mix(color,vec3(.24,.205,.17),impactFall*.7);
          }
        }
        if(leaves&&impactScorch>0.)p.w*=1.-smoothstep(.15,.7,impactScorch);
        color*=1.-.65*max(impactScorch,stormScour);
        emission+=vec3(1.,.28,.05)*impactGlow;
      }
      float since,burn;int severity;bool renewed;
      if(fireNow.y>.5&&fireRead(at,since,burn,severity,renewed)){
        float keep=fireHealed(at,renewed,0.,1.)*fireRecovery(since,severity,p,s);
        vec4 state=fireCurve(since,burn)*keep;
        if(leaves)p.w*=1.-keep*smoothstep(.35*burn,burn,since);
        // Exposed rock takes soot. A burning cell must not light the
        // entire height of a basalt column as a flame.
        bool stone=mat==M_riftWall||mat==M_solidRock;
        color*=1.-(stone?.32:.82)*state.y;
        if(!stone)emission+=fireColour(fract(seconds*.8+dot(p.xy,vec2(.3,.4))))*state.x;
      }
      // Only the terrain rises with the flow. Road paint, gravel, plants
      // and the asphalt depth pass stay on the original ground and are
      // buried together. Structures keep their anchors as the melt rises.
      bool terrain=s.w==3.;
      bool cover=batchKind==3||s.w==4.||batchKind==4||batchKind==7||batchKind==8||
        mat==M_ground||mat==M_asphalt||mat==M_roadVerge||mat==M_mountainRoadPaint;
      if((terrain||cover)&&lavaNear(at,1.)){
        vec4 flow=lavaRead(at);
        float keep=lavaKept(at,step(.14,flow.g));
        float skin=lavaCover(flow.r)*keep;
        if(terrain){
          // The splat terrain used during world assembly has no mesh fragments.
          p.z+=flow.r*keep;
          impactPlane.x+=flow.r*keep;
          color=mix(color,vec3(.195,.18,.18),skin);
          emission+=lavaGlowColour(flow.g)*flow.g*skin;
        }else if(batchKind==3&&!leaves){
          // A trunk protruding through the crust is charred, still rooted below.
          color*=1.-.7*skin;
        }else p.w*=1.-skin;
      }
    }
  }`;

export const headlightShader=`
vec3 headlightAt(vec3 world,float strength){
  vec3 r=transpose(bodyFrame)*(world-carPos);
  float beam=smoothstep(0.,2.,r.y)*(1.-smoothstep(20.,90.,r.y));
  return vec3(1.,.94,.76)*strength*beam*exp(-max(0.,r.y)/48.-dot(r.xz,r.xz)/max(1.,.04*r.y*r.y));
}`;

export const sceneLight=`
  vec3 view=normalize(delta);
  bool lamp=surfaceType==M_headlampBeam||surfaceType==M_brakeGlow||surfaceType==M_tailLampLens
    ||surfaceType==M_headlampReflector||surfaceType==M_trafficTailLamp||surfaceType==M_trafficHeadlamp
    ||surfaceType==M_streetlampBulb||surfaceType==M_streetlampGlow||surfaceType==M_rainDrop
    ||glowingParticle(surfaceType)||(surfaceType>=M_beaconLamp&&surfaceType<=M_aviationLight);
  if(sky){
    if(surfaceType==M_plain){if(batchKind==0)color=skyColourAt(view);}
    else if(surfaceType!=M_sunDisc&&surfaceType!=M_star&&!glowingParticle(surfaceType)){
      if(night)color*=vec3(.04,.05,.07);
      else color=cloudColour(color,.5);
    }
  }else if(!lamp&&batchKind!=6){
    vec3 n=vec3(0,0,1);
    if(surfaceType==M_shrubBranch)n=normalize(ax+az);
    else if(box)n=boxFacing;
    else if(batchKind==0||batchKind==5||batchKind==9){
      float flatness;n=splatNormal(ax,ay,az,-delta,flatness);
      if(surfaceType==M_asphalt||surfaceType==M_ground)n=vec3(0,0,1);
    }
    if(shadowing.x>0.){
      sunShadow=terrainShade(world)*shadowing.x;
      if(pass==0)stageShade=sunReach(n,0.);
      else if(shadowing.y>.5&&!(box&&surfaceType==M_asphalt))sunShadow=max(sunShadow,shadowing.x*(1.-sunMapVisibility(world,.1+.3*layerSoft,0.)));
    }
    if(batchKind<=0||batchKind==4||batchKind==7){
      if(surfaceType==M_asphalt||surfaceType==M_ground||batchKind==4||batchKind==7){
        if(box&&surfaceType==M_asphalt)shapeExtent.w=4.;
        else color*=carShadowAt(world.xy);
        color*=1.-.42*trackPress;
      }
      if(surfaceType==M_asphalt||pavedGrain){color*=1.-.35*surfaceWetness(showerAt(world.xy),localSnow,litSwitch.z,litLevel.w);localSnow*=.83;}
    }
    if(surfaceType==M_shrubBranch)
      leafLight=contentDetail.x*leafTranslucency(view,normalize(sunDirection),z)*leafGlow(color);
    if(localSnow>0.&&batchKind!=1&&batchKind!=2)
      color=mix(color,vec3(.93,.96,.99),localSnow*clamp(1.8*n.z,0.,.97)*(1.-trackPress));
    if(night)color*=nightLight(n)+.72*streetIllumination(world);
    else if(litSwitch.x>.5)color=litColour(color,n,0.,false,view,false);
    if(box)faceTone=boxTones(boxNormals(ax,ay,az,-delta),boxChief,night);
    if(lamps.x>.5&&batchKind!=1){
      float strength=night?.70:mix(.055,.36,storm.x);
      // A box can span the whole road. Use the ray hit for its headlight cone.
      if(box)shapeFrame.w=strength;
      else color+=headlightAt(world,strength);
    }
    if(surfaceType==M_houseRoom)houseGlow(surface,color,max(impactRuin,impactFall));
  }
  if(surfaceType==M_harbour)blendWeight=harbourWeight(surface.a);
  if(batchKind==11)color=cellColour(surface.rgb,vec3(0));
  pigment.rgb=color+emission+morphGlow;
  if(litSwitch.y<.5&&!sky)pigment.rgb=mix(pigment.rgb,night?vec3(.039,.058,.086):vec3(.75,.78,.80),1.-exp(-.00175*max(0.,z-12.)));`;
