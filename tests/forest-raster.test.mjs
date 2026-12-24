import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { SHADE } from "../app/components/asciiShade.js";
import * as browserModule from "../app/resume/forest.generated.js";
import { TEXT_TO_LATTICE_DOCUMENT_POLICY } from "../workers/text-to-lattice-response-policy/worker.js";

const binary = await readFile(new URL("../app/resume/forest.wasm", import.meta.url));
const binaryModule = await WebAssembly.compile(binary);
function scene(w, h, columns, rows, count = 0, wasm = new WebAssembly.Instance(binaryModule).exports) {
  wasm.init(w, h, columns, rows, count);
  const bytes = (ptr, n) => new Uint8Array(wasm.memory.buffer, ptr, n);
  const floats = (ptr) => new Float32Array(wasm.memory.buffer, ptr, rows*columns);
  const render = () => new TextDecoder().decode(bytes(wasm.render(), rows*columns*2));
  return { wasm, bytes, floats, render };
}

test("the forest is self-contained and document still forbids workers", () => {
  assert.deepEqual(WebAssembly.Module.imports(binaryModule), []);
  const policy = TEXT_TO_LATTICE_DOCUMENT_POLICY["Content-Security-Policy"].split("; ");
  assert.deepEqual(policy.filter(d => d.startsWith("worker-src ")), ["worker-src 'none'"]);
  assert.deepEqual(policy.filter(d => d.startsWith("connect-src ")), ["connect-src 'self'"]);
  assert.equal(policy.some(d => d.includes("unsafe-eval")), false);
});

for (const [name, engine] of [["Wasm", undefined], ["static browser JS", browserModule]]) {
test(name + " character planes match the reference math across uneven edges and time", () => {
  for (const [w,h,cols,rows] of [[1,1,1,1],[17,13,7,4],[63,37,47,19],[217,84,81,21],
    [33,15,17,8],[34,16,17,8],[35,16,17,8],[34,17,17,8]]) {
    const {wasm,bytes,floats,render} = scene(w,h,cols,rows,0,engine);
    const red=bytes(wasm.floor(),w*h), grain=floats(wasm.grain());
    const tone=new Float32Array(cols*rows), history=new Float32Array(cols*rows);
    for (let i=0;i<grain.length;i++) grain[i]=((i*17)%31)/31-.5;
    for (let f=0;f<8;f++) {
      for (let i=0;i<red.length;i++) red[i]=f===0 ? 255 : 33+(i*17+Math.floor(f/2)*29+f%2)%223;
      for(let y=0;y<rows;y++)for(let x=0;x<cols;x++) {
        const x0=Math.round(x*w/cols), x1=Math.round((x+1)*w/cols);
        const y0=Math.round(y*h/rows), y1=Math.round((y+1)*h/rows);
        const samples=[];
        for(let j=y0;j<y1;j++)for(let i=x0;i<x1;i++) samples.push(255-red[j*w+i]);
        const mean=samples.reduce((sum,v)=>sum+v,0)/samples.length;
        tone[y*cols+x]=(mean*.977+Math.max(...samples)*.023)/222;
      }
      let normal="", dark="";
      for(let i=0;i<tone.length;i++) {
        const l=i%cols===0?i:i-1, r=(i+1)%cols===0?i:i+1;
        const field=(tone[l]+tone[r]+(tone[i-cols]??tone[i])+(tone[i+cols]??tone[i]))*.25;
        const value=tone[i]*1.18-.068+.58*(tone[i]-field);
        if(Math.abs(value-history[i])>.022)history[i]=value;
        const level=history[i]+grain[i]*.226;
        const code=tone[i] ? SHADE[Math.min(SHADE.length-1,Math.max(0,Math.round(level*17)))] : " ";
        normal+=code;
        dark+=level>.61-grain[i]*.22?code:" ";
      }
      assert.equal(render(),normal+dark);
      assert.deepEqual(floats(wasm.last()),history);
    }
  }
});

test(name + " preserves clipping, root anchoring, highlight order and route geometry", () => {
  const {wasm,bytes,floats,render} = scene(5,3,5,3,1,engine);
  const table=bytes(wasm.blend(),2*256*1024);
  for(const offset of [0,256*1024]) {
    table.fill(33,offset+255*1024,offset+255*1024+256);
    table.fill(255,offset+255*1024+256,offset+255*1024+512);
  }
  bytes(wasm.scratch(),9).set([1,1,1,1,9,1,1,1,1]);
  wasm.stamp(3,3);
  const draw=(x,y,shear)=>{
    new Float64Array(wasm.memory.buffer,wasm.poses(),6).set([0,x,y,shear,255,255]);
    return render().slice(0,15);
  };
  assert.equal(draw(-1,0,0),"MM   "+" M   "+"MM   ");
  assert.equal(draw(4,-1,0),"    M"+"    M"+"     ");
  assert.equal(draw(0,0,.4)," MMM "+" M M "+"MMM  ");
  const history = floats(wasm.last()).slice();
  wasm.replant(0);
  assert.deepEqual(floats(wasm.last()),history);
  assert.equal(render()," ".repeat(30));
});

test(name + " retains sparse row offsets when a crown crosses the top and bottom edges", () => {
  const w=260, h=4;
  const {wasm,bytes,render}=scene(w,h,w,h,1,engine);
  const ink=bytes(wasm.blend(),2*256*1024);
  ink.fill(33,255*1024,255*1024+256);
  ink.fill(255,255*1024+256,255*1024+512);
  // Top and bottom stamps have different highlight counts. Offscreen
  // rows must still advance both cursors in the contiguous stamp buffers.
  bytes(wasm.scratch(),15).set([1,9,1, 0,0,0, 0,1,9, 1,0,1, 9,1,0]);
  wasm.stamp(3,5);
  for(const [x,y,expected] of [[1,-1,["   "," M ","M M"," M "]],[257,1,["   ","M M","   "," M "]]]) {
    new Float64Array(wasm.memory.buffer,wasm.poses(),6).set([0,x,y,0,255,255]);
    const frame=render();
    for(const offset of [0,w*h]) {
      for(const [row,value] of expected.entries()) {
        const i=offset+row*w+x;
        assert.equal(frame.slice(i,i+3),value);
      }
    }
  }
});
}

test("large inputs trap before allocation and independently instantiated scenes remain usable", () => {
  const {wasm}=scene(1,1,1,1);
  assert.throws(()=>wasm.init(50000,50000,1,1,0),WebAssembly.RuntimeError);
  assert.equal(scene(1,1,1,1).render(),"  ");
});
