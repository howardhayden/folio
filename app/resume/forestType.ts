import { randomSource, threshold } from "./forestPrint";
import { SHADE } from "../components/asciiShade.js";

// Use the cat's light-to-dark scale. The only surfaces presented in the
// document are the two pieces of type, including a second impression in
// deep shadow. The offscreen bitmap supplies luminance, never display pixels.
const alphabet = new TextEncoder().encode(SHADE);

export function typeset(w:number,h:number) {
  const step=w<780?3:w<1490?4:5;
  const size=step*1.115;
  const cols=Math.round(w/(size*.602)),rows=Math.ceil(h/step);
  const blank=()=>Array.from({length:rows},(_,i)=>document.createTextNode(i===rows-1?" ":" \n"));
  const lines=blank(),darks=blank();

  // The first frame can be composed before a page swap. Only attach the
  // two live text runs once their actual typeface is available to measure.
  function attach(map:HTMLElement) {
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
    type.replaceChildren(...lines);
    shadow.replaceChildren(...darks);
  }
  const random=randomSource(513);
  const dither=Float32Array.from({length:cols*rows},(_,n)=>
    threshold(n%cols,Math.floor(n/cols))*.62+random()*.38-.5);
  const decoder=new TextDecoder();
  const text=new Uint8Array(cols),over=new Uint8Array(cols);
  const edges=Int32Array.from({length:cols+1},(_,n)=>Math.round(n*w/cols));
  // Resolve the silhouette before mapping it to type. Contrast is local:
  // a lit twig in a dark stand and a dark fissure on pale stone can each
  // occupy a single character without turning the whole map into noise.
  const tone=new Float32Array(rows*cols);
  const last=new Float32Array(tone.length);
  function print(pen:CanvasRenderingContext2D){
    const pixels=pen.getImageData(0,0,w,h).data;
    for(let r=0;r<rows;r++){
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
        text[c]=alphabet[density];
        over[c]=level>.61-grain*.22?alphabet[density]:32;
      }
      const end=r===rows-1?"":"\n";
      const row=decoder.decode(text)+end;
      if(lines[r].data!==row)lines[r].data=row;
      const weight=decoder.decode(over)+end;
      if(darks[r].data!==weight)darks[r].data=weight;
    }
  }
  return {attach,print};
}
