import { randomSource, threshold } from "./forestPrint.ts";
import { SHADE } from "../components/asciiShade.js";

// Use the cat's light-to-dark scale. The only surfaces presented in the
// document are the two pieces of type, including a second impression in
// deep shadow. The offscreen bitmap supplies luminance, never display pixels.
const alphabet = new TextEncoder().encode(SHADE);

// A map of the same dimensions always has the same grain. Keep the most
// recent one across page swaps. Neither renderer writes into this array.
let texture:{cols:number; rows:number; data:Float32Array}|undefined;
function grain(cols:number, rows:number) {
  if(texture?.cols===cols && texture.rows===rows)return texture.data;
  const data=new Float32Array(cols*rows);
  const random=randomSource(513);
  for(let y=0,i=0;y<rows;y++)for(let x=0;x<cols;x++)
    data[i++]=threshold(x,y)*.62+random()*.38-.5;
  texture={cols,rows,data};
  return data;
}

// These are the display paths compared with native text. Prefer that
// text anywhere an ink profile, CSS pixel scale or input mode is unknown.
export function forestProfile(density:number, p3:boolean, wide:boolean, zoom:number) {
  if(wide || zoom!==1 || (density!==1 && density!==2))return;
  if(p3)return density===2 && typeof Math.f16round==="function" ? "display-p3" : undefined;
  return "srgb";
}

export function forestInk() {
  const params=new URLSearchParams(location.search);
  if(params.get("glyphs")==="native" || !CSS.supports("-webkit-backdrop-filter","blur(0)")
    || !CSS.supports("content-visibility","hidden") || navigator.platform!=="MacIntel"
    || navigator.maxTouchPoints || !matchMedia("(pointer:fine)").matches
    || !window.getSelection || typeof WebGL2RenderingContext==="undefined")return;
  return forestProfile(devicePixelRatio,matchMedia("(color-gamut:p3)").matches,
    matchMedia("(color-gamut:rec2020)").matches,window.visualViewport?.scale ?? 1);
}

// Sample display callbacks, including the refreshes between wind updates.
// One expensive layout or a return from a hidden tab cannot force a regrid.
export function nativeCadence() {
  let previous: number | undefined;
  let samples = 0, missed = 0;
  function reset() {
    previous = undefined;
    samples = missed = 0;
  }
  function slow(now: number) {
    const last = previous;
    previous = now;
    if (last === undefined) return false;
    // Allow jitter around 30 Hz. Require eight late callbacks out of ten.
    if (now - last > 40) missed++;
    if (++samples < 10) return false;
    const sustained = missed >= 8;
    samples = missed = 0;
    return sustained;
  }
  return { reset, slow };
}

export function typeset(w:number,h:number,detail=false) {
  const step=detail?2:w<780?3:w<1490?4:5;
  const size=step*1.115;
  const cols=Math.round(w/(size*.602)),rows=Math.ceil(h/step);
  // Keep runs within a line intact. Splitting a long row changes fractional
  // glyph advances. A block of whole rows takes a single DOM write and
  // keeps the native selection, newlines and both inks exactly aligned.
  const batch=12, count=Math.ceil(rows/batch);
  const blank=()=>Array.from({length:count},()=>document.createTextNode(""));
  const lines=blank(),darks=blank();

  // The first frame can be composed before a page swap. Only attach the
  // two live text runs once their actual typeface is available to measure.
  function attach(map:HTMLElement, beforeText?:()=>void) {
    const type=map.querySelector<HTMLPreElement>(".forest-ascii")!;
    const shadow=map.querySelector<HTMLPreElement>(".forest-dark")!;
    for(const plate of [type,shadow]){
      plate.style.fontSize=size+"px";
      plate.style.lineHeight=step+"px";
      plate.style.width=cols+"ch";
    }
    // Measure before inserting thousands of glyphs to avoid a second layout.
    const scale="scaleX("+(w/type.offsetWidth)+")";
    type.style.transform=shadow.style.transform=scale;
    // If a GPU opening is ready, measure its font and install its glyphs
    // before inserting the two large runs. The foreground pre remains
    // the native selection target.
    beforeText?.();
    type.replaceChildren(...lines);
    shadow.replaceChildren(...darks);
  }
  const dither=grain(cols,rows);
  const decoder=new TextDecoder();
  const stride=cols+1;
  const text=new Uint8Array(stride*batch),over=new Uint8Array(stride*batch);
  for(let i=cols;i<text.length;i+=stride)text[i]=over[i]=10;
  function publish(r:number) {
    const end=r===rows-1;
    if(!end && (r+1)%batch)return;
    const index=Math.floor(r/batch);
    const length=(r%batch+1)*stride-Number(end);
    const normal=decoder.decode(end?text.subarray(0,length):text);
    const weight=decoder.decode(end?over.subarray(0,length):over);
    if(lines[index].data!==normal)lines[index].data=normal;
    if(darks[index].data!==weight)darks[index].data=weight;
  }
  const edges=Int32Array.from({length:cols+1},(_,n)=>Math.round(n*w/cols));
  // Resolve the silhouette before mapping it to type. Contrast is local:
  // a lit twig in a dark stand and a dark fissure on pale stone can each
  // occupy a single character without turning the whole map into noise.
  const tone=new Float32Array(rows*cols);
  const last=new Float32Array(tone.length);
  function* proof(pen:CanvasRenderingContext2D, planes?:Uint8Array){
    const pixels=pen.getImageData(0,0,w,h).data;
    for(let r=0;r<rows;r++){
      if(!(r%48))yield;
      const y0=Math.round(r*h/rows),y1=Math.round((r+1)*h/rows);
      for(let c=0;c<cols;c++) {
        const x0=edges[c],x1=edges[c+1];
        let sum=0,peak=0;
        for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++) {
          const value=255-pixels[(y*w+x)*4];
          peak=Math.max(value,peak);
          sum+=value;
        }
        tone[r*cols+c]=(sum/((x1-x0)*(y1-y0))*.977+peak*.023)/222;
      }
    }
    for(let r=0;r<rows;r++){
      if(!(r%48))yield;
      const line=r%batch*stride;
      const rowStart=r*cols, up=Math.max(0,rowStart-cols), down=Math.min(tone.length-cols,rowStart+cols);
      for(let c=0;c<cols;c++) {
        const i=rowStart+c, left=c>0?i-1:i, right=c+1<cols?i+1:i;
        const field=(tone[left]+tone[right]+tone[up+c]+tone[down+c])*.25;
        const value=tone[i]*1.18-.068+.58*(tone[i]-field);
        // Hold small differences inside one tonal step. Wind and glints
        // still move, but a resting slope cannot flicker between two letters.
        if(Math.abs(value-last[i])>.022) last[i]=value;
        const grain=dither[i];
        const level=last[i]+grain*.226;
        const density=tone[i]>0 ? Math.min(alphabet.length-1,Math.max(0,Math.round(level*17))) : 0;
        text[line+c]=alphabet[density];
        over[line+c]=level>.61-grain*.22?alphabet[density]:32;
      }
      if(planes) {
        planes.set(text.subarray(line,line+cols),rowStart);
        planes.set(over.subarray(line,line+cols),rows*cols+rowStart);
      }
      publish(r);
    }
  }
  function print(pen:CanvasRenderingContext2D) {
    // The live compatibility path must commit the entire grid before paint.
    const job=proof(pen);
    while(!job.next().done) { /* finish synchronously */ }
  }
  // The raster rewrites two fixed planes. Retain their row views across
  // frames instead of allocating two transient typed arrays per row on
  // every gust. Rebuild on replant, relocation or memory growth.
  let source:Uint8Array|undefined;
  let slices:Uint8Array[]=[];
  function commit(output:Uint8Array) {
    if(!source || source.buffer!==output.buffer || source.byteOffset!==output.byteOffset) {
      source=output;
      slices=Array.from({length:rows*2},(_,i)=>output.subarray(i*cols,(i+1)*cols));
    }
    for(let r=0;r<rows;r++) {
      const line=r%batch*stride;
      text.set(slices[r],line);
      over.set(slices[rows+r],line);
      publish(r);
    }
  }
  return {attach,print,proof,commit,w,h,cols,rows,detail,grain:dither,last};
}
