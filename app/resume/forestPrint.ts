/** Ordered halftones in the same two inks as the rest of the résumé.
 * A tree is grown on a small raster once and reused at its native scale.
 * Displacing it doesn't change which pixels make up the needles. */
export function randomSource(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function sheet(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  // Every surface feeds the CPU luminance pass. Keep it on the same side
  // of the GPU boundary as the canvas read back by the typesetter.
  return canvas.getContext("2d",{willReadFrequently:true})!;
}

const bayer = [0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
export function threshold(x: number, y: number) {
  return (bayer[(x & 3) + (y & 3) * 4] + .5) / 16;
}

// Each highlight is cut from the needles on one side of a specific tree.
// It follows their projection as the crown turns into the light.
export const highlights = new WeakMap<HTMLCanvasElement,HTMLCanvasElement>();

// Record the same four ink codes as we draw. Reading each completed
// canvas separately can stall the browser's compositor during the fog.
export const stampInk = new WeakMap<HTMLCanvasElement, Uint8Array>();

export function conifer(height: number, seed: number, ink: string, paper: string) {
  const rnd = randomSource(seed);
  const radius = Math.ceil(height * (.164 + rnd() * .118));
  const half = radius + 5;
  const width = half * 2 + 1;
  const print = sheet(width, height + 2);
  const value = new Float32Array(width * (height + 2));
  const colors = new Uint8Array(value.length);
  const lean = (rnd() - .5) * radius * .38;
  const trunk = (y: number) => half + lean * (1-y/height) + Math.sin(y * .1 + seed) * .5;
  const needle = (x: number, y: number, tone: number) => {
    const key = Math.round(x) + width * Math.round(y);
    if (key < 0 || key >= value.length || x < 0 || x >= width) return;
    value[key] = tone;
  };
  const skirt = .76 + rnd() * .17;
  const bend = .12 + rnd() * .48;
  // The crown breaks into irregular tiers of boughs. A light-facing side
  // and dark undersides turn the dither into volume at very small sizes.
  for (let y = 1; y <= height; y++) {
    const x = trunk(y);
    needle(x,y,.99);
    if (height > 57 && y > height * .4) needle(x + 1,y,.68);
    if (height > 75 && y > height * .74) needle(x - 1,y,.4);
  }
  for (let y = 3; y < height * skirt; y += 1.35 + rnd() * height * .051) {
    const tier = Math.pow(y / (height * skirt),.79);
    for (const side of [-1,1]) {
      const reach = (.49 + rnd() * .55) * radius * tier + 1;
      const fall = reach * (bend + rnd() * .61);
      const shade = side < 0 ? .41 : .98;
      const light = shade + (rnd()-.5)*.4;
      for (let n = 0; n <= reach; n += .65) {
        const t = n / reach;
        const x = trunk(y) + side * n;
        const v = y + fall * (1.5*t - .64*t*t) + rnd() * .9;
        const tip = (1 - t*.7) * (.98 + height * .063 * rnd());
        const tilt = rnd() * .9;
        const tone = light + (rnd()-.5)*.21;
        for (let j = -tip * .58; j <= tip; j += .65) {
          needle(x + side * j * tilt, v + j, tone + j * .14);
        }
        if (rnd() > .13) needle(x,v,side>0?.99:.81);
      }
      if (rnd() < .4) needle(trunk(y) + side * (reach + 1), y + fall, .9);
    }
  }
  // Reserve a broken strip of paper on the sunward edges. Where one tree
  // stands in front of another, its tiers still have a readable silhouette.
  const gleam=height>30 ? sheet(width,height+2) : null;
  if(gleam)gleam.fillStyle=paper;
  const rim=Math.max(1,Math.round(height*.038));
  for (let y = 0; y <= height; y++) {
    const axis=trunk(y);
    for (let x = 0; x < width; x++) {
      const tone = value[y*width+x];
      const lit=x<axis+1;
      const offset=Math.abs(x-axis)/(1+radius*y/height);
      if(!tone && !lit && offset<.58 && y>4 && y<height*skirt){
        // Shadows from successive boughs merge on the sheltered side.
        if(threshold(x,y)<.85-offset*.76) {
          colors[y*width+x]|=1;
          print.fillStyle=ink;
          print.fillRect(x,y,1,1);
        }
        continue;
      }
      if(!tone && height>21){
        for(let k=1;k<=rim+1;k++){
          const above=value[(y+k)*width+x];
          const beside=value[y*width+x+(lit?k:-k)];
          if((lit && (above || beside)) || (!lit && k<=rim && beside && !above)){
            if(lit || threshold(x,y)<.52){
              colors[y*width+x]|=lit?3:4;
              print.globalAlpha=lit?.86:.65;
              print.fillStyle=paper;
              print.fillRect(x,y,1,1);
              print.globalAlpha=1;
            }
            break;
          }
        }
      }
      if (!tone) continue;
      // Cut the tip of each tier into the sun-facing half of the tree.
      // Shelter under the branch deepens at the trunk.
      const tier=Math.floor(y/Math.max(3,height*.113));
      const row=y/Math.max(3,height*.113)-tier;
      const reach=offset+.075*Math.sin(tier*7.2+seed);
      const ribbon=(row-reach*.73+1)%1;
      const exposed=height>26 && lit && reach>.16;
      const relief=exposed ? (ribbon<.3?-.35:ribbon>.68?.21:0) : 0;
      const shaded=tone+relief > threshold(x,y);
      colors[y*width+x]|=shaded?1:2;
      print.fillStyle = shaded ? ink : paper;
      print.fillRect(x,y,1,1);
      if(gleam && lit && !value[(y-1)*width+x] && threshold(y,x)<.82){
        colors[y*width+x]|=8;
        if(height>=72)colors[(y+1)*width+x]|=8;
        gleam.fillRect(x,y,1,height>=72?2:1);
      }
    }
  }
  stampInk.set(print.canvas,colors);
  if(gleam)highlights.set(print.canvas,gleam.canvas);
  return print.canvas;
}

export type Point = { x: number; y: number };
export type Tree = Point & {
  print: HTMLCanvasElement;
  opacity: number;
  phase: number;
  dx: number;
  dy: number;
  sapling?: boolean;
  opening?: {id:number;dx:number;dy:number};
};

export function* plant(width: number, height: number, ink: string, paper: string,
  understory: (x:number,y:number,h:number)=>number, heads:Point[]) {
  const rnd = randomSource(11438);
  const scale = Math.min(1.62, Math.max(.79, width / 746));
  const trees: Tree[] = [];
  const sizes = [10, 14, 19, 24, 30, 36, 45, 54, 65, 78, 92, 108];
  const prints: HTMLCanvasElement[][] = [];
  for (const [i,size] of sizes.entries()) {
    const row: HTMLCanvasElement[] = [];
    for(let j=0;j<6;j++){
      yield;
      row.push(conifer(Math.round(size*scale), 539 + i*231 + j*907, ink, paper));
    }
    prints.push(row);
  }

  // Cut five tapered inlets into the planting boundary. Measure against
  // the whole crown, so a tall pine cannot quietly close a gap on a phone.
  function edge(tree:Tree) {
    for(let id=0;id<heads.length;id++){
      const p=heads[id], side=p.x<width*.12 || p.x>width*.88;
      const inward=(side?p.x/width:p.y/height)<.5?1:-1;
      const a=tree.x-p.x,b=tree.y-tree.print.height*.41-p.y;
      const along=inward*(side?a:b);
      const reach=scale*29;
      const offset=(side?b:a)+Math.sin(along*.045+id*1.23)*reach*.22;
      const gap=reach*(.78+.33*Math.min(1,-along/70));
      const cross=Math.max(0,Math.abs(offset)-(side?tree.print.height*.38:tree.print.width*.25));
      const run=Math.max(0,along-(side?tree.print.width*.2:tree.print.height*.29));
      const d=Math.hypot(cross/Math.max(gap,reach*.44),run/reach);
      if(d<1)return false;
      if(d<2.15 && along>-reach*3) {
        const push=Math.sign(offset)*(2.15-d)*reach*.53;
        tree.opening={id,dx:side?0:push,dy:side?push:0};
      }
    }
    return true;
  }
  // The near trees are taller and farther apart. Successive stands have
  // different exposure to the light, even at the same depth.
  for (let i=0; i<width*height/(105*scale*scale); i++) {
    if(!(i%1024))yield;
    const x=rnd()*width, y=height*(.05+rnd()*.935);
    const u=x/width,v=y/height;
    const rim=Math.hypot((u-.5)*1.83,(v-.53)*1.76);
    const limit=1.13+.036*Math.sin(27*u+21*v)+.05*Math.cos(24*v-15*u);
    if(rim>limit || rnd()<v*.52) continue;
    const stand=.32*Math.sin(u*32+v*17)+.24*Math.sin(v*40-u*11)+.18*Math.cos(u*12-v*34);
    let size=Math.max(0,Math.min(11,Math.floor(v*8.5+rnd()*(2+2*v)+stand*1.6)));
    // Younger stands reach close to the rocks on narrow ledges.
    if(i%5===0)size=Math.max(1,size-4);
    const print=prints[size][Math.floor(rnd()*6)];
    if(y<print.height+3 || x<print.width*.45 || x>width-print.width*.45) continue;
    const light=understory(x,y,print.height);
    const fade=Math.min(1,(limit-rim)*6,Math.min(u,1-u)*22,(1-v)*21);
    const exposure=.43+.82*v+.205*stand+.068*Math.sin(20*u-35*v);
    const opacity=fade*light*Math.min(1,exposure+rnd()*.165+.095*Math.max(0,1-Math.abs(v-.22)*4));
    if(opacity<.04)continue;
    const tree={x,y,print,opacity,phase:rnd()*Math.PI*2,dx:0,dy:0};
    if(edge(tree))trees.push(tree);
  }
  // A lower stand fills the spaces between mature trunks. Small crowns can
  // grow much closer to a winding footpath than the tall pines can.
  const low: Tree[]=[];
  const small=Math.min(1.26,Math.max(.68,width/1060));
  const underprints=[7,9,11,13,14,17].flatMap((size,i)=>
    Array.from({length:4},(_,n)=>conifer(Math.round(size*small),213+i*394+n*479,ink,paper)));
  for(let i=0;i<width*height/(52*small*small);i++){
    if(!(i%1024))yield;
    const x=rnd()*width,y=height*(.086+.9*rnd());
    const u=x/width,v=y/height;
    const rim=Math.hypot((u-.5)*1.83,(v-.53)*1.76);
    const limit=1.09+.036*Math.sin(27*u+21*v)+.05*Math.cos(24*v-15*u);
    if(rim>=limit)continue;
    const print=underprints[Math.floor(rnd()*underprints.length)];
    const light=understory(x,y,print.height);
    const stand=Math.sin(x*.087+y*.065)+Math.cos(y*.14-x*.05);
    const fade=Math.min(1,(limit-rim)*6,Math.min(u,1-u)*19,(1-v)*17);
    const opacity=fade*light*(.167+.19*v+.067*stand+.105*rnd());
    if(opacity<.07)continue;
    const sprout={x,y,print,opacity,phase:rnd()*Math.PI*2,dx:0,dy:0,sapling:true};
    if(edge(sprout))low.push(sprout);
  }
  return low.concat(trees.sort((a,b)=>a.y-b.y));
}
