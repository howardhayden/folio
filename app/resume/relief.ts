import { randomSource, sheet, threshold } from "./forestPrint";

// Sections through the escarpments in map coordinates. The second and
// third ordinates mark the rim above the gorge and the foot in the mist.
type Section = [number, number, number];
const escarpments: Section[][] = [
  [[.533,.32,.32],[.565,.219,.36],[.594,.207,.403],[.652,.206,.441],[.69,.211,.433],
    [.728,.217,.45],[.772,.25,.452],[.831,.253,.438],[.889,.258,.39],[.983,.303,.303]],
  [[.012,.414,.414],[.062,.341,.531],[.118,.355,.592],[.186,.346,.648],[.234,.336,.681],
    [.277,.389,.68],[.342,.36,.708],[.386,.384,.627],[.415,.433,.556],[.442,.479,.479]],
  [[.558,.681,.681],[.59,.63,.804],[.644,.579,.856],[.695,.59,.861],[.737,.574,.834],
    [.788,.544,.818],[.829,.581,.802],[.882,.571,.762],[.923,.55,.724],[.976,.598,.598]]
];

function ridgeNoise(x: number) {
  return Math.sin(x*1.31)*.39 + Math.cos(x*2.13)*.33 + Math.sin(x*.56)*.28;
}
const sat = (t: number) => Math.min(1,Math.max(0,t));

export function* relief(width: number, height: number, ink: string) {
  const surface = sheet(width,height);
  const rnd = randomSource(9193);
  surface.fillStyle = ink;
  const near = Math.max(.65,Math.min(1.6,width/746));
  const horizon = (u: number) => .097+.038*ridgeNoise(u*14)+.029*ridgeNoise(33*u)+.013*ridgeNoise(84*u);
  const faces = escarpments.map((sections, j) => {
    const top = new Float32Array(width), bottom = new Float32Array(width);
    const shade = new Float32Array(width);
    for (let x=0; x<width; x++) {
      const u=x/width;
      const i=sections.findIndex(([s])=>s>u);
      if (i<1) continue;
      const [u1,y1,z1]=sections[i-1], [u2,y2,z2]=sections[i];
      const t=(u-u1)/(u2-u1), k=x/near+17*j;
      const breakage = 5*ridgeNoise(k*.19)+2*ridgeNoise(k*.63)+rnd()*1.7;
      top[x]=(y1+(y2-y1)*t)*height+breakage*near;
      bottom[x]=(z1+(z2-z1)*t)*height+ridgeNoise(k*.18)*13;
      shade[x]=sat(.41+(y2-y1)/(u2-u1)*.17 + .26*ridgeNoise(k*.11)+ridgeNoise(k*.29)*.11);
    }
    return {top,bottom,shade};
  });

  // Project successive hills into the same plate. Tighter and lighter halftones
  // in the distance leave a gap of aerial perspective between the stands.
  for (let x=0; x<width; x++) {
    if(!(x%16))yield;
    const u=x/width;
    const edge=sat(Math.min(u,1-u)*13);
    const first=Math.round(height*horizon(u));
    for (let layer=0;layer<3;layer++) {
      const rim=Math.max(0,Math.floor(first + (layer-1)*height*.047 + layer*height*.023*ridgeNoise(34*u+layer) + 4*rnd()));
      const drop=height*.115;
      for(let y=rim; y<rim+drop; y++) {
        const striation=ridgeNoise(x/near*.46+y*.14)*.15;
        // Where the plateau comes forward it hides the far slopes. Keep
        // their grain out of the narrow strip of ground above the cliff.
        const foreground=sat((y/height-.085)*13);
        surface.globalAlpha=edge*(.41+layer*.16)*(1-.72*foreground);
        if (threshold(x,y)<(.51+striation+.16*rnd())*(1-(y-rim)/drop)) surface.fillRect(x,y,1,1);
      }
    }
  }

  // Vertical fluting, joint planes, shelves and broken overhangs. Their shadows
  // run down the face, then disappear into the unprinted paper in the ravine.
  const fracture=Float64Array.from({length:height},(_,y)=>ridgeNoise(y*.15)*1.5);
  for(const [j,{top,bottom,shade}] of faces.entries()) {
    const grade=[-.32,.21,-.18][j];
    for(let x=0;x<width;x++) {
      if(!(x%8))yield;
      const rim=Math.round(top[x]), foot=Math.ceil(bottom[x]);
      if(foot<=rim) continue;
      const edge=sat(Math.min(x,width-1-x)/width*14)*sat((foot-rim)/34);
      const local=x/near+j*250;
      const fineRidge=ridgeNoise(local*.072)*5.3, broadRidge=ridgeNoise(local*.023)*9;
      const cutoff=4+3*ridgeNoise(local*.21);
      surface.globalAlpha=.96*edge;
      for(let y=rim-3;y<=foot;y++) {
        const z=(y-rim)/(foot-rim), down=(y-rim)/near;
        const crack=local+down*.062+fracture[y]+Math.floor(down/31)*1.15;
        // The strata tilt across the whole face. Fractures deflect at a
        // bedding plane, so the long dark columns break into uneven blocks.
        const strata=y/near+local*grade+fineRidge+broadRidge;
        const stratum=Math.floor(strata/34);
        const ledge=strata-stratum*34;
        const slip=Math.sin(stratum*1.72+j);
        const cut=local+down*grade*.39+3.05*slip+ridgeNoise(down*.07)*2;
        const block=cut+11*ridgeNoise(cut*.038)+1.7*ridgeNoise(cut*.22)+170;
        const joint=block%42;
        const seam=ridgeNoise(crack*.37)+ridgeNoise(crack*1.55)*.44;
        const face=joint<2?.66:joint<14?-.36:joint<21?-.17:joint<35?.29:.08;
        const source=Math.round((cut-j*250)*near);
        const plane=shade[Math.max(0,Math.min(width-1,source))];
        // A projecting slab catches a pale top edge. Its cast shadow
        // deepens on the adjacent recessed face, following the same dip.
        const broken=1.2+2*ridgeNoise(local*.117+stratum);
        const lip=ledge<3?-.26:ledge<5+broken?.37:0;
        const shelf=lip*sat(.34+.74*Math.sin(.097*local+1.57*stratum));
        const undercut=down<cutoff && down>0 ? .63 : 0;
        const weight=.075+.87*plane + face + .21*seam + shelf + (rnd()-.5)*.12 + undercut;
        const depth=sat(1.32-z*.99);
        if (down>=0 && (weight*depth>threshold(x,y) || (z<.88 && seam>.66 && rnd()>.16))) {
          surface.fillRect(x,y,1,1);
        }
      }
      // Long fissures and broken highlights at changes of plane.
      if(rnd()<.105) {
        const len=(foot-rim)*(.16+.67*rnd());
        const slant=[.16,-.13,.11][j]+(rnd()-.5)*.17;
        for(let v=0;v<len;v++) {
          if(rnd()>.9) continue;
          const sx=Math.round(x+v*slant+ridgeNoise(v*.18)*1.4-Math.floor(v/21));
          surface.globalAlpha=edge*(1-v/len)*.91;
          surface.fillRect(sx,rim+v,v<len*.22?2:1,1);
          if(slant>0 && rnd()>.38)surface.clearRect(sx-1,rim+v,1,1);
        }
      }
    }
  }

  function understory(x: number, y: number, h: number) {
    const u=x/width, v=y/height;
    if(v<.104 && v<horizon(u)) return 0;
    let level=1;
    for(const {top,bottom} of faces) {
      const i=Math.floor(x);
      if (!top[i]) continue;
      if (y<top[i]+1) {
        // Pines stand against the skyline, all the way out to the brink.
        if (y>top[i]-h*.6) return 1;
      } else {
        if(y<bottom[i])return 0;
        level=Math.min(level,sat((y-bottom[i]-h*.27)/(h*.74)));
      }
    }
    return level;
  }
  // This stipple belongs to the whole forest floor. Revealing a path
  // never changes the ground or puts a light stroke over the trees.
  for(let i=0;i<width*height*.115;i++) {
    if(!(i%2048))yield;
    const x=Math.floor(rnd()*width), y=Math.floor(rnd()*height);
    if(!understory(x,y,0))continue;
    const light=ridgeNoise(x*.054+y*.144)+.45*ridgeNoise(x*.13-y*.051);
    if(light<-.58)continue;
    surface.globalAlpha=(.23+.32*rnd()+.18*light)*sat(Math.min(x,width-x,height-y)/34);
    surface.fillRect(x,y,rnd()>.83?2:1,1);
    // Broken strokes of grass and small stones on the same ground plate.
    if(light>.15 && rnd()>.81) {
      surface.fillRect(x+1,y-1,1,1);
      if(rnd()<.37) {
        surface.fillRect(x-1,y-2,1,2);
        surface.fillRect(x+2,y-2,1,1);
      }
    }
  }
  return {surface:surface.canvas,understory};
}
