import { stampInk, sheet, type Tree } from "./forestPrint";
import { forestInk, type typeset } from "./forestType";

type Type = ReturnType<typeof typeset>;
type Raster = typeof import("./forest.generated.js");
let compiled:Promise<Raster>|undefined;

export function loadForest() {
  if(new URLSearchParams(location.search).get("forest")==="legacy")return;
  if(!compiled) {
    compiled=import("./forest.generated.js");
    void compiled.catch(()=>{compiled=undefined;});
  }
  return compiled;
}

export function forestDetail() {
  const option=new URLSearchParams(location.search).get("forest");
  return option!=="classic" && option!=="legacy";
}

function red(ctx:CanvasRenderingContext2D) {
  const { width, height } = ctx.canvas;
  const data = ctx.getImageData(0,0,width,height).data;
  const plane = new Uint8Array(width*height);
  for (let i=0; i<plane.length; i++) plane[i]=data[i*4];
  return plane;
}

// arrange() seals its canvas before handing it to the engine. On a
// return from Lists, avoid a synchronous GPU read during the clearing.
const floors=new WeakMap<CanvasRenderingContext2D,Uint8Array>();
function groundPlane(floor:CanvasRenderingContext2D) {
  let plane=floors.get(floor);
  if(!plane)floors.set(floor,plane=red(floor));
  return plane;
}

// A one-time calibration keeps platform-specific premultiplication and
// rounding, including Canvas implementations that round differently when
// drawing a sheared image. Each row maps the four source inks over all
// possible destination tones at one opacity.
let palette: Uint8Array | undefined;
function transferTable() {
  if (palette) return palette;
  const strip=sheet(1024,1);
  for (const [i,alpha] of [1,1,.86,.65].entries()) {
    strip.globalAlpha=alpha;
    strip.fillStyle=i===0?"#212529":"white";
    strip.fillRect(i*256,0,256,1);
  }
  const pen=sheet(1024,512);
  pen.imageSmoothingEnabled=false;
  const ramp=pen.createImageData(1024,512);
  for (let i=0; i<1024*512; i++) {
    ramp.data[i*4]=i&255;
    ramp.data[i*4+3]=255;
  }
  pen.putImageData(ramp,0,0);
  for (let i=0; i<512; i++) {
    const wind=i<256?0:.05;
    pen.globalAlpha=(i&255)/255;
    pen.setTransform(1,0,-wind,1,wind,i);
    pen.drawImage(strip.canvas,0,0);
  }
  palette=red(pen);
  return palette;
}

let small:boolean|undefined;
function smallBlends() {
  if(small!==undefined)return small;
  const pen=sheet(16,2),strip=sheet(16,1);
  pen.fillStyle="#212529";
  pen.fillRect(0,0,16,2);
  strip.fillStyle="white";
  strip.globalAlpha=.65;
  strip.fillRect(0,0,16,1);
  pen.imageSmoothingEnabled=false;
  pen.setTransform(1,0,-.01,1,.01,0);
  pen.drawImage(strip.canvas,0,0);
  small=red(pen)[8]===177;
  return small;
}

// Calibration is browser-specific and independent of the selected trail.
export function* prepareInk() {
  if(!compiled)return;
  transferTable();
  yield;
  smallBlends();
}

// The prepared opening and the live map share the same optional module.
// Keep the factory synchronously available across a Lists round trip.
type Glyphs = typeof import("./forestGlyphs").forestGlyphs;
let glyphFactory:Glyphs|undefined;
let loadingGlyphs:Promise<void>|undefined;
export function prepareGlyphs(){
  if(!forestDetail() || !forestInk())return;
  loadingGlyphs??=import("./forestGlyphs").then(module=>{
    glyphFactory=module.forestGlyphs;
  },()=>{loadingGlyphs=undefined;});
  return loadingGlyphs;
}

// The page never creates a Web Worker, runs eval, or instantiates Wasm.
// A statically compiled Rust module updates two native character planes.
export function forestEngine(map:HTMLElement, wake:()=>void) {
  const loading=loadForest();
  if(!loading)return;
  let disposed=false, frames=0;
  const gpu=prepareGlyphs();
  let glyphs=gpu ? glyphFactory?.(map) : undefined;
  if(!glyphs)void gpu?.then(()=>{
    if(!disposed)glyphs=glyphFactory?.(map);
  });
  let raster:Raster|undefined;
  let type:Type|undefined, poses:Float64Array|undefined;
  const ids=new Map<HTMLCanvasElement,number>();
  let setup:ReturnType<typeof install>|undefined;
  void loading.then(module=>{
    if(disposed)return;
    raster=module;
    wake();
  },()=>{ /* Keep printing with the existing canvas sampler. */ });

  function stop() {
    disposed=true;
    glyphs?.dispose();
    raster=undefined;
    poses=undefined;
    setup=undefined;
    ids.clear();
  }
  function* install(api:Raster,floor:CanvasRenderingContext2D, trees:Tree[], moving:Tree[], layout:Type) {
    const bytes=(ptr:number,n:number)=>new Uint8Array(api.memory.buffer,ptr,n);
    const {width,height}=floor.canvas;
    const {cols,rows,grain,last}=layout;
    const cells=cols*rows;
    if (type!==layout) {
      ids.clear();
      api.init(width,height,cols,rows,moving.length);
      yield;
      const blend=transferTable();
      bytes(api.blend(),blend.length).set(blend);
      if(smallBlends())api.small_blends();
      new Float32Array(api.memory.buffer,api.grain(),cells).set(grain);
      new Float32Array(api.memory.buffer,api.last(),cells).set(last);
      yield;
      for(const {print} of trees) {
        if(ids.has(print))continue;
        ids.set(print,ids.size);
        const colors=stampInk.get(print)!;
        bytes(api.scratch(),colors.length).set(colors);
        api.stamp(print.width,print.height);
        if(!(ids.size%8))yield;
      }
      type=layout;
    } else {
      api.replant(moving.length);
    }
    bytes(api.floor(),width*height).set(groundPlane(floor));
    const view=new Float64Array(api.memory.buffer,api.poses(),moving.length*6);
    moving.forEach(({print},i)=>{view[i*6]=ids.get(print)!;});
    poses=view;
  }
  // While the opening text is held, use a few milliseconds per frame to
  // set up the next scene. Abort a stale installation on any route change.
  function begin(floor:CanvasRenderingContext2D, trees:Tree[], moving:Tree[], layout:Type, prepare=false) {
    if (!raster || poses) return poses;
    setup??=install(raster,floor,trees,moving,layout);
    const until=prepare ? performance.now()+3 : Infinity;
    do {
      if(setup.next().done) {
        setup=undefined;
        break;
      }
    } while(!prepare || performance.now()<until);
    return poses;
  }
  function print() {
    if(!type || !raster)return;
    const start=raster.render();
    const output=new Uint8Array(raster.memory.buffer,start,2*type.rows*type.cols);
    // Let the GPU start while we synchronize the selectable text. Both
    // operations finish in the same task, before input or presentation.
    glyphs?.draw(type,output);
    type.commit(output);
    if(map.dataset.forestEngine!=="rust")map.dataset.forestEngine="rust";
    map.dataset.forestFrame=String(++frames);
  }
  function reset(resized:boolean) {
    if(resized)glyphs?.reset();
    poses=undefined;
    setup=undefined;
  }
  function opening(grid:Type,planes:Uint8Array) {
    glyphs?.draw(grid,planes);
  }
  return {begin,print,opening,select:()=>glyphs?.select(),installing:()=>!!setup,reset,stop};
}
