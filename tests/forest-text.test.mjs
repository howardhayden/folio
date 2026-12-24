import assert from "node:assert/strict";
import test from "node:test";
import { conifer, highlights, stampInk } from "../app/resume/forestPrint.ts";
import { forestProfile, nativeCadence, typeset } from "../app/resume/forestType.ts";

test("native forest waits for sustained late refreshes and discards interrupted samples", () => {
  const cadence=nativeCadence();
  let now=0;
  const sample=ms=>cadence.slow(now+=ms);
  assert.equal(sample(0),false);
  for(const gap of [16,17,16,17,34,112,33,34,40,33])assert.equal(sample(gap),false);
  for(let i=0;i<9;i++)assert.equal(sample(75),false);
  cadence.reset();
  assert.equal(sample(60000),false);
  for(const gap of [16,75,16,75,75,75,75,75,75])assert.equal(sample(gap),false);
  assert.equal(sample(75),true);
  for(let i=0;i<30;i++)assert.equal(sample(1000/30),false);
});

test("classic density retains the whole map and both native text layers", t => {
  const previous=globalThis.document;
  t.after(()=>{
    if(previous===undefined)delete globalThis.document;
    else globalThis.document=previous;
  });
  globalThis.document={createTextNode:data=>({data})};
  const width=1410, height=783;
  const dense=typeset(width,height,true);
  const classic=typeset(width,height,false);
  assert.equal(dense.detail,true);
  assert.equal(classic.detail,false);
  assert.ok(classic.cols*classic.rows < dense.cols*dense.rows*.26);
  const plates=[0,1].map(()=>({style:{},offsetWidth:width,replaceChildren(...nodes){this.nodes=nodes;}}));
  const map={querySelector:selector=>plates[selector===".forest-ascii" ? 0 : 1]};
  for(const grid of [dense,classic,dense]){
    grid.attach(map);
    const cells=grid.rows*grid.cols;
    grid.commit(new Uint8Array(cells*2).fill(65,0,cells).fill(66,cells));
    for(const [i,plate] of plates.entries()){
      const rows=plate.nodes.map(node=>node.data).join("").split("\n");
      assert.equal(rows.length,grid.rows);
      assert.ok(rows.every(row=>row===(i?"B":"A").repeat(grid.cols)));
      assert.equal(plate.style.lineHeight,grid.detail?"2px":"4px");
    }
  }
});

test("forest ink accepts measured device scales and returns native for other profiles", () => {
  for(const d of [1,2]) {
    assert.equal(forestProfile(d,false,false,1),"srgb");
    assert.equal(forestProfile(d,false,false,1.25),undefined);
    assert.equal(forestProfile(d,true,true,1),undefined);
  }
  assert.equal(forestProfile(2,true,false,1),typeof Math.f16round==="function" ? "display-p3" : undefined);
  assert.equal(forestProfile(1,true,false,1),undefined);
  for(const d of [0,1.25,1.5,2.5,3])assert.equal(forestProfile(d,false,false,1),undefined);
});

test("the packed tree ink includes every canvas stroke and highlight, even where they overlap", t => {
  const previous = globalThis.document;
  t.after(() => {
    if(previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  });
  globalThis.document = {
    createElement(name) {
      assert.equal(name, "canvas");
      return {
        getContext() {
          this.pixels = new Uint8Array(this.width * this.height);
          return {
            canvas: this, globalAlpha: 1,
            fillRect(x, y, w, h) {
              const code = this.fillStyle === "#212529" ? 1 : this.globalAlpha === 1 ? 2 : this.globalAlpha > .75 ? 3 : 4;
              for(let j=y; j<y+h; j++) for(let i=x; i<x+w; i++) this.canvas.pixels[j*this.canvas.width+i] = code;
            },
          };
        },
      };
    },
  };
  const seen = new Set();
  for (const h of [5, 7, 12, 20, 21, 22, 30, 31, 45, 71, 72, 93, 140, 175]) {
    for(let seed=0; seed<6; seed++) {
      const tree = conifer(h, 539 + 907*seed, "#212529", "white");
      const light = highlights.get(tree)?.pixels;
      const expected = tree.pixels.map((code,i) => code | (light?.[i] ? 8 : 0));
      assert.deepEqual(stampInk.get(tree), expected);
      for(const value of expected) seen.add(value);
    }
  }
  for(const value of [0,1,2,3,4,9,10]) assert.ok(seen.has(value), "Missing ink " + value);
});

test("whole-row text batches retain the selectable grid, native line endings and unchanged nodes", t => {
  const previous = globalThis.document;
  t.after(() => {
    if(previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  });
  let writes = 0;
  globalThis.document = {
    createTextNode(value) {
      return {get data() {return value;}, set data(next) {value=next; writes++;}};
    },
  };
  for(const h of [1, 22, 23, 24, 25, 48, 49, 625, 853]) {
    const type=typeset(193,h,true);
    const {cols,rows}=type;
    const plate=()=>({style:{},offsetWidth:193,replaceChildren(...nodes){this.nodes=nodes;}});
    const layers=[plate(),plate()];
    type.attach({querySelector:sel=>layers[sel===".forest-ascii"?0:1]});
    const data=Uint8Array.from({length:2*cols*rows},(_,i)=>32+((i*7)%94));
    type.commit(data);
    for(const [k,layer] of layers.entries()) {
      const lines=layer.nodes.map(n=>n.data).join("").split("\n");
      assert.equal(lines.length,rows);
      for(const [i,line] of lines.entries()) {
        const start=(k*rows+i)*cols;
        assert.equal(line,String.fromCharCode(...data.subarray(start,start+cols)));
      }
    }
    writes=0;
    type.commit(data);
    assert.equal(writes,0);
    data[data.length-1]=126;
    type.commit(data);
    assert.equal(writes,1);
    // The raster may relocate both planes between scenes or after growth.
    const pair=new Uint8Array(data.length*2);
    for (const [i,mark] of ["o","K","."].entries()) {
      const next=i===2 ? data : pair.subarray(i*data.length,(i+1)*data.length);
      next.fill(mark.charCodeAt(0),0,cols*rows);
      next.fill(32,cols*rows);
      type.commit(next);
      const read=layer=>layer.nodes.map(n=>n.data).join("");
      assert.equal(read(layers[0]),Array(rows).fill(mark.repeat(cols)).join("\n"));
      assert.equal(read(layers[1]),Array(rows).fill(" ".repeat(cols)).join("\n"));
    }
  }
});

test("the prepared GPU opening matches both selectable inks before the first paint", t => {
  const previous = globalThis.document;
  t.after(() => {
    if(previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  });
  globalThis.document = {createTextNode: data => ({data})};
  for(const h of [1, 24, 25, 97, 853]) {
    const w=193, type=typeset(w,h,true);
    const cells=type.cols*type.rows;
    const planes=new Uint8Array(2*cells);
    const data=Uint8ClampedArray.from({length:w*h*4},(_,i)=>(i*19)%256);
    const pen={getImageData:()=>({data})};
    const job=type.proof(pen,planes);
    while(!job.next().done) { /* resume each preparation slice */ }
    const plate=()=>({style:{},offsetWidth:w,replaceChildren(...nodes){this.nodes=nodes;}});
    const layers=[plate(),plate()];
    let called=false;
    type.attach({querySelector:sel=>layers[sel===".forest-ascii"?0:1]},()=>{
      for(const layer of layers) {
        assert.equal(layer.style.transform,"scaleX(1)");
        assert.equal(layer.nodes,undefined);
      }
      called=true;
    });
    assert(called);
    const read=()=>layers.map(layer=>layer.nodes.map(n=>n.data).join(""));
    const opening=read();
    for(const [i,text] of opening.entries()) {
      assert.equal(text.split("\n").length,type.rows);
      assert.equal(text.replaceAll("\n",""),new TextDecoder().decode(planes.subarray(i*cells,(i+1)*cells)));
    }
    type.commit(planes);
    assert.deepEqual(read(),opening);
    type.print(pen);
    assert.deepEqual(read(),opening);
  }
});
