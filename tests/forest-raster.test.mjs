import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { SHADE } from "../app/components/asciiShade.js";
import { typeset } from "../app/resume/forestType.ts";
import { forestEngine, loadForest, prepareProof } from "../app/resume/forestEngine.ts";
import { stampInk } from "../app/resume/forestPrint.ts";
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
test(name + " opening strips reproduce Canvas proof bytes and history, even after an interruption", t => {
  const previous=globalThis.document;
  t.after(()=>{if(previous===undefined)delete globalThis.document; else globalThis.document=previous;});
  globalThis.document={createTextNode:data=>({data})};
  for(const [w,h] of [[1,1],[32,22],[137,95],[193,97],[251,393],[1294,853]]) {
    const grid=typeset(w,h,true);
    const {rows,cols}=grid, cells=rows*cols;
    const {wasm,bytes,floats}=scene(w,h,cols,rows,0,engine);
    const expected=new Uint8Array(2*cells);
    const data=new Uint8ClampedArray(w*h*4);
    for(let i=0;i<w*h;i++)data[4*i]=i%13===0 ? 255 : 33+(i*17+Math.floor(i/w)*71)%223;
    const job=grid.proof({getImageData:()=>({data})},expected);
    while(!job.next().done) { /* prepare the reference */ }
    floats(wasm.grain()).set(grid.grain);
    floats(wasm.last()).fill(.3);
    const pixels=bytes(wasm.pixels(),w*h);
    pixels.fill(33);
    wasm.proof(0,Math.min(48,rows));
    let output;
    for(let first=0;first<rows;first+=48) {
      const end=Math.min(first+48,rows);
      const top=Math.round(Math.max(0,first-1)*h/rows);
      const bottom=Math.round(Math.min(rows,end+1)*h/rows);
      pixels.fill(0);
      for(let p=top*w;p<bottom*w;p++)pixels[p]=data[p*4];
      output=wasm.proof(first,end);
    }
    assert.deepEqual(bytes(output,2*cells),expected);
    assert.deepEqual(floats(wasm.last()),grid.last);
  }
});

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

test("a live forest preempts an unfinished return and reuses only the original stamps", async t => {
  const {document,location}=globalThis;
  t.after(()=>{
    if(document===undefined)delete globalThis.document; else globalThis.document=document;
    if(location===undefined)delete globalThis.location; else globalThis.location=location;
  });
  globalThis.location={search:"?glyphs=native"};
  const blank=(w,h)=>({data:new Uint8ClampedArray(w*h*4)});
  globalThis.document={
    createTextNode:data=>({data}),
    createElement:()=>({getContext(){return {
      canvas:this, createImageData:blank, getImageData:(_x,_y,w,h)=>blank(w,h),
      fillRect(){}, drawImage(){}, putImageData(){}, setTransform(){}
    };}})
  };
  const w=193,h=395;
  const grid=()=>typeset(w,h,true);
  const reads=[];
  const floor={canvas:{width:w,height:h},getImageData(_x,y,width,height){
    reads.push(height);
    const image=blank(width,height);
    for(let i=0;i<width*height;i++)image.data[4*i]=(i+y*width)*37%256;
    return image;
  }};
  const api=await loadForest();
  const tree={print:{width:1,height:1}};
  stampInk.set(tree.print,new Uint8Array([1]));
  async function mount(layout,trees=[tree]) {
    const engine=forestEngine({dataset:{}},()=>{});
    await loadForest();
    const poses=engine.begin(floor,trees,trees,layout);
    assert.equal(poses.length,6*trees.length);
    return engine;
  }
  const finish=work=>{while(!work.next().done) { /* drain the proof */ }};
  const first=grid(), cells=first.cols*first.rows;
  const expected=new Uint8Array(2*cells);
  finish(first.proof(floor,expected));
  (await mount(first)).stop();
  // Reusing the installed stamp must not read from the canvas again.
  stampInk.delete(tree.print);
  const opening=grid(), planes=new Uint8Array(2*cells);
  reads.length=0;
  const job=prepareProof(floor,opening,planes);
  assert.equal(job.next().done,false);
  assert.deepEqual(reads,[98]);
  assert.ok(planes.every(p=>p===0) && opening.last.every(p=>p===0));
  const live=grid();
  live.last.fill(.5);
  const renderer=await mount(live);
  finish(job);
  assert.deepEqual(planes,expected);
  assert.deepEqual(opening.last,first.last);
  assert.deepEqual(new Float32Array(api.memory.buffer,api.last(),cells),live.last);
  renderer.stop();
  const next=grid();
  reads.length=0;
  planes.fill(0);
  finish(prepareProof(floor,next,planes));
  assert.ok(reads.length>1 && reads.every(height=>height<=100));
  assert.deepEqual(planes,expected);
  assert.deepEqual(next.last,first.last);
  // A different planting at the same size must install its new ink.
  const replacement={print:{width:1,height:1}};
  stampInk.set(replacement.print,new Uint8Array([4]));
  (await mount(next,[replacement])).stop();
  assert.equal(new Uint8Array(api.memory.buffer,api.scratch(),1)[0],4);
});

test("large inputs trap before allocation and independently instantiated scenes remain usable", () => {
  const {wasm}=scene(1,1,1,1);
  assert.throws(()=>wasm.init(50000,50000,1,1,0),WebAssembly.RuntimeError);
  assert.equal(scene(1,1,1,1).render(),"  ");
});
