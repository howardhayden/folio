import { SHADE } from "../components/asciiShade.js";
import { forestInk, type typeset } from "./forestType";

type Grid = ReturnType<typeof typeset>;

// Use the screen font at its actual fractional scale.
// Leaving three spaces between marks isolates even their antialiased edges.
// Four interleaved runs per symbol preserve the advance along the whole line.
const lanes=4;
type Atlas = {width:number; height:number; coverage:Uint8Array; origin:number; pitch:number};
// A Lists round trip at the same size needs no new text rasterization.
// Keep just one font atlas. It contains no scene, route or selection data.
let cached:{key:string; tiles:Atlas}|undefined;
function masks(grid:Grid, pre:HTMLPreElement, d:number, x:number) {
  const {cols,w}=grid;
  const style=getComputedStyle(pre);
  const scale=w/pre.offsetWidth;
  // The canvas starts at an integral CSS pixel. Preserve the native
  // text's fractional transform and its device-pixel offset inside it.
  const origin=(x-Math.round(x))*scale+Math.round(x)-Math.floor(x/d)*d;
  const width=(w+1)*d;
  const stride=2*d+1; // include comma descenders
  const height=SHADE.length*lanes*stride;
  const key=[cols,width,height,origin,scale,style.fontSize,style.fontFamily].join("|");
  if(cached?.key===key)return cached.tiles;
  const sheet=document.createElement("canvas");
  sheet.width=width;
  sheet.height=height;
  const pen=sheet.getContext("2d",{willReadFrequently:true})!;
  const coverage=new Uint8Array(width*height*4);
  const lines=Array.from(SHADE,mark=>
    (mark+" ".repeat(lanes-1)).repeat(Math.ceil(cols/lanes)));
  for(let layer=0;layer<3;layer++){
    pen.resetTransform();
    pen.clearRect(0,0,width,height);
    pen.setTransform(scale*d,0,0,d,origin,0);
    pen.font=(layer?"700 ":"400 ")+style.fontSize+" "+style.fontFamily;
    pen.fillStyle=style.color;
    // The CSS shadow is a second impression at a fractional baseline.
    const baseline=2-(layer===1 ? .135*parseFloat(style.fontSize) : 0);
    for(let id=1;id<lines.length;id++)for(let lane=0;lane<lanes;lane++){
      const line=(" ".repeat(lane)+lines[id]).slice(0,cols);
      pen.fillText(line,0,(id*lanes+lane)*stride/d+baseline);
    }
    const data=pen.getImageData(0,0,width,height).data;
    for(let i=0;i<data.length;i+=4)coverage[i+layer]=data[i+3];
  }
  const tiles={width,height,coverage,origin,pitch:pen.measureText("M").width*scale*d};
  cached={key,tiles};
  return tiles;
}

// Warm only the reusable font coverage. The real layout still validates
// every part of the key (including fractional origin) before using it.
export function warmGlyphs(sample:HTMLElement,grid:Grid) {
  const profile=forestInk();
  if(!profile)return;
  const pre=document.createElement("pre");
  pre.className="forest-ascii";
  pre.style.fontSize="2.23px";
  pre.style.width=grid.cols+"ch";
  sample.append(pre);
  document.body.append(sample);
  try {
    const d=devicePixelRatio;
    const x=sample.getBoundingClientRect().left*d;
    if(pre.offsetWidth)masks(grid,pre,d,x);
    if(profile==="display-p3")p3Table();
  } catch {
    // Optional warmup. The live map still has its native text fallback.
  } finally {
    sample.remove();
    pre.remove();
  }
}

const vertex=`#version 300 es
void main() {
  vec2 p=vec2(gl_VertexID==1?3.0:-1.0,gl_VertexID==2?3.0:-1.0);
  gl_Position=vec4(p,0.0,1.0);
}`;

// Display P3 ink on macOS is blended into a transparent backing layer.
// The Metal path uses half precision for premultiplied source, destination
// and coverage, then writes each result to an 8-bit attachment. The fixed
// color is the site's #212529 expressed in Display P3 at that precision.
// Precompute all coverage / destination pairs once, outside the wind
// loop. Each channel rounds independently, including overlapping stamps.
let displayTable:Uint8Array<ArrayBuffer>|undefined;
function p3Table(){
  if(displayTable)return displayTable;
  const f=Math.f16round;
  const tone=[33.74,36.89,40.59,255].map(value=>f(f(value/255)/255));
  const table=new Uint8Array(256*256*4);
  for(let a=0;a<256;a++){
    const weight=f(1-f(a*tone[3]));
    for(let c=0;c<4;c++){
      const src=f(a*tone[c]);
      for(let d=0;d<256;d++){
        table[(a*256+d)*4+c]=Math.round(255*f(src+f(d/255)*weight));
      }
    }
  }
  return displayTable=table;
}
const displayInk=`
uniform highp usampler2D blendTable;
void stamp(int a) {
  if(a==0)return;
  if(ink.a==0) {
    ink=ivec4(texelFetch(blendTable,ivec2(0,a),0));
    return;
  }
  ink=ivec4(texelFetch(blendTable,ivec2(ink.r,a),0).r,
            texelFetch(blendTable,ivec2(ink.g,a),0).g,
            texelFetch(blendTable,ivec2(ink.b,a),0).b,
            texelFetch(blendTable,ivec2(ink.a,a),0).a);
}`;

function fragment(displayP3:boolean) {
  return `#version 300 es
precision highp float;
precision highp int;
uniform highp usampler2D cells, atlas;
uniform ivec2 grid;
uniform int height, stepY, baseY;
uniform float pitch, origin;
out vec4 pixel;

// Map ASCII codes directly to their four interleaved atlas rows.
// A lookup avoids a branch per shade for every overlapping stamp.
uniform int glyphBase[128];

// Blend in the same order as the original runs, including neighboring
// glyphs that touch the same device pixel. No bilinear sampling or SDF.
uniform bool filtered;
ivec4 ink;
${displayP3 ? displayInk : `void stamp(int a) {
  // CoreGraphics expands each 8-bit product before adding them.
  ivec4 src=ivec4(33,37,41,255)*a;
  ivec4 dst=ink*(255-a);
  ink=(src+dst+(src>>8)+(dst>>8)+2)>>8;
}`}
void row(int x,int c,int r,int y,bool dark) {
  if(r<0 || r>=grid.y)return;
  ivec3 weights=ivec3(0);
  for(int i=0;i<3;i++){
    int col=c+i-1;
    if(col<0 || col>=grid.x)continue;
    uint code=texelFetch(cells,ivec2(col,r+(dark?grid.y:0)),0).r;
    if(code==32u)continue;
    int line=glyphBase[code]+(col&3);
    ivec3 a=ivec3(texelFetch(atlas,ivec2(x,line*(stepY+1)+y),0).rgb);
    stamp(dark?a.g:a.r);
    weights[i]=a.b;
  }
  if(dark){stamp(weights.r);stamp(weights.g);stamp(weights.b);}
}
void layer(int x,int c,int y,bool dark) {
  if(y<0)return;
  int r=y/stepY;
  int local=y%stepY;
  if(local==0)row(x,c,r-1,stepY,dark);
  row(x,c,r,local,dark);
}
void main(){
  // A CSS filter isolates its input on transparent black. Otherwise
  // WebKit paints directly on the white page.
  ink=${displayP3 ? "ivec4(0)" : "filtered?ivec4(0):ivec4(255)"};
  int x=int(gl_FragCoord.x);
  int y=height-1-int(gl_FragCoord.y)-baseY;
  int c=int(floor((gl_FragCoord.x-origin)/pitch));
  // The dark plate's .19em offset moves it one physical pixel at 2x.
  layer(x,c,y,false);
  layer(x,c,y-(stepY/2-1),true);
  pixel=vec4(ink)/255.0;
}`;
}

function surface(map:HTMLElement,grid:Grid,pre:HTMLPreElement,d:number,profile:NonNullable<ReturnType<typeof forestInk>>,fail:()=>void) {
  const css=getComputedStyle(pre);
  if(css.color!=="rgb(33, 37, 41)" || css.fontSize!=="2.23px" || css.lineHeight!=="2px"
    || css.pointerEvents!=="auto" || (css.userSelect!=="text" && css.getPropertyValue("-webkit-user-select")!=="text")
    || !css.fontFamily.includes("ui-monospace") || !pre.offsetWidth)return;
  const canvas=document.createElement("canvas");
  canvas.className="forest-glyphs";
  canvas.setAttribute("aria-hidden","true");
  canvas.width=(grid.w+1)*d;
  canvas.height=(grid.h+1)*d;
  // Align to whole CSS pixels before applying the fractional origin.
  // WebKit rounds a composited canvas and a software snapshot differently.
  const rect=pre.parentElement!.getBoundingClientRect();
  const offsetX=rect.left-Math.floor(rect.left);
  const offsetY=rect.top-Math.floor(rect.top);
  canvas.style.left=-offsetX+"px";
  canvas.style.top=-offsetY+"px";
  canvas.style.width=(grid.w+1)+"px";
  canvas.style.height=(grid.h+1)+"px";
  const context=canvas.getContext("webgl2",{alpha:true,antialias:false,depth:false,stencil:false});
  if(!context)return;
  const gl=context;
  // Match the page's compositing color space before uploading coverage.
  const displayP3=profile==="display-p3";
  if(displayP3) {
    if(!matchMedia("(color-gamut: p3)").matches || !("drawingBufferColorSpace" in gl))return;
    gl.drawingBufferColorSpace="display-p3";
    if(gl.drawingBufferColorSpace!=="display-p3")return;
  }
  const program=gl.createProgram()!;
  const textures:WebGLTexture[]=[];
  const layers:HTMLElement[]=[];
  for(let el:HTMLElement|null=map;el;el=el.parentElement){
    if(el.matches(".forest-map,.shelf-fog,main,.portfolio-shell,.container"))layers.push(el);
  }
  const chooser=map.closest(".forest-timeline")?.querySelector<HTMLElement>(".trail-chooser");
  if(chooser)layers.push(chooser);
  const filtered=()=>!!map.closest("[data-fog-moving],[data-icing=true],.resume-modal-open")
    || !!chooser?.classList.contains("show")
    || layers.some(el=>el.style.filter.startsWith("blur(") && parseFloat(el.style.filter.slice(5))>0);
  // The P3 shader already produces the transparent layer required by
  // the filter. Let WebKit blur that same frame. Exposing the two hidden
  // text runs here makes it lay out and paint the entire map on menu open.
  // Only the sRGB path switches between white paper and transparent ink.
  let fog=!displayP3 && filtered();
  const observer=displayP3 ? undefined : new MutationObserver(()=>{
    const next=filtered();
    if(fog===next)return;
    fog=next;
    gl.uniform1i(gl.getUniformLocation(program,"filtered"),Number(fog));
    gl.drawArrays(gl.TRIANGLES,0,3);
  });
  function dispose(){
    observer?.disconnect();
    canvas.removeEventListener("webglcontextlost",fail);
    canvas.remove();
    delete map.dataset.forestGlyphs;
    delete map.dataset.forestSelecting;
    for(const tex of textures)gl.deleteTexture(tex);
    gl.deleteProgram(program);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
  try {
    for(const [kind,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment(displayP3)]] as const){
      const shader=gl.createShader(kind)!;
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)??"GL");
    gl.useProgram(program);
    gl.disable(gl.DITHER);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
    const {cols,rows}=grid;
    const tiles=masks(grid,pre,d,rect.left*d);
    const loc=(name:string)=>gl.getUniformLocation(program,name);
    gl.uniform1i(loc("filtered"),Number(fog));
    const offsets=new Int32Array(128);
    for(let i=0;i<SHADE.length;i++)offsets[SHADE.charCodeAt(i)]=i*lanes;
    gl.uniform1iv(loc("glyphBase[0]"),offsets);
    gl.uniform2i(loc("grid"),cols,rows);
    gl.uniform1i(loc("height"),canvas.height);
    gl.uniform1i(loc("stepY"),2*d);
    gl.uniform1i(loc("baseY"),d===2?Math.floor(offsetY*d):Math.round(offsetY));
    gl.uniform1f(loc("origin"),tiles.origin);
    gl.uniform1f(loc("pitch"),tiles.pitch);
    function bind(unit:number,name:string){
      const tex=gl.createTexture()!;
      textures.push(tex);
      gl.activeTexture(gl.TEXTURE0+unit);
      gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
      gl.uniform1i(loc(name),unit);
    }
    if(displayP3) {
      bind(2,"blendTable");
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8UI,256,256,0,gl.RGBA_INTEGER,gl.UNSIGNED_BYTE,p3Table());
    }
    bind(1,"atlas");
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8UI,tiles.width,tiles.height,0,gl.RGBA_INTEGER,gl.UNSIGNED_BYTE,tiles.coverage);
    bind(0,"cells");
    gl.texStorage2D(gl.TEXTURE_2D,1,gl.R8UI,cols,2*rows);
    if(gl.getError()!==gl.NO_ERROR || gl.drawingBufferWidth!==canvas.width ||
       gl.drawingBufferHeight!==canvas.height)throw Error("Glyph textures unavailable");
    if(observer)for(const node of layers)observer.observe(node,{
      attributes:true,attributeFilter:["data-fog-moving","data-icing","style","class"]
    });
    canvas.addEventListener("webglcontextlost",fail);
    return {grid,d,profile,dispose,draw(output:Uint8Array){
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,cols,2*rows,gl.RED_INTEGER,gl.UNSIGNED_BYTE,output);
      gl.drawArrays(gl.TRIANGLES,0,3);
      // Timer-driven frames may be outside the refresh callback. Submit
      // commands now without waiting for a readback or GPU completion.
      gl.flush();
      if(!canvas.parentElement){
        if(gl.getError()!==gl.NO_ERROR)throw Error("Glyph draw failed");
        pre.parentElement!.prepend(canvas);
        map.dataset.forestGlyphs="gpu";
      }
    }};
  } catch {
    dispose();
  }
}

export function forestGlyphs(map:HTMLElement) {
  const pre=map.querySelector<HTMLPreElement>(".forest-ascii")!;
  const media=matchMedia("print, (prefers-reduced-motion: reduce), (forced-colors: active), (prefers-reduced-transparency: reduce)");
  let active:ReturnType<typeof surface>;
  let failed=false;
  function reset(){
    active?.dispose();
    active=undefined;
  }
  function fail(){
    failed=true;
    reset();
  }
  // An existing canvas must never carry a stale profile onto a different
  // display. The native pre stays current even when the wind is paused.
  const events=new AbortController();
  const options={signal:events.signal};
  let profile:ReturnType<typeof forestInk>=forestInk();
  function checkDisplay(){
    profile=forestInk();
    if(active && (media.matches || active.d!==devicePixelRatio || active.profile!==profile))reset();
  }
  for(const query of [media,matchMedia("(color-gamut:p3)"),matchMedia("(color-gamut:rec2020)"),
    matchMedia("(pointer:fine)"),matchMedia("(resolution:1dppx)"),matchMedia("(resolution:2dppx)")]) {
    query.addEventListener("change",checkDisplay,options);
  }
  window.addEventListener("resize",checkDisplay,options);
  window.visualViewport?.addEventListener("resize",checkDisplay,options);
  function draw(grid:Grid,output:Uint8Array){
    const d=window.devicePixelRatio;
    if(active && (active.grid!==grid || active.d!==d || media.matches))reset();
    if(failed || media.matches || !profile || (d!==1 && d!==2))return;
    // A fractional P3 baseline can round differently between a text run
    // and its composited surface. Cover changes of trail and viewport as
    // well as first layout. Read before committing either new text run.
    if(profile==="display-p3" && !Number.isInteger(map.getBoundingClientRect().top*d)) {
      if(active)reset();
      return;
    }
    try {
      active??=surface(map,grid,pre,d,profile,fail);
      if(!active)return fail();
      active.draw(output);
      if(map.dataset.forestSelecting)delete map.dataset.forestSelecting;
    } catch { fail(); }
  }
  return {draw,reset,dispose(){events.abort();reset();},select(){if(active && !map.dataset.forestSelecting)map.dataset.forestSelecting="true";}};
}
