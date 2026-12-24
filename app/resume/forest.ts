import { FROSTED_STATE_DURATION_MS } from "./frostedStateTransition.js";
import { forestDetail, forestEngine, loadForest, prepareGlyphs, prepareInk, prepareProof, warmGlyphs } from "./forestEngine";
import { forestInk, nativeCadence, typeset } from "./forestType";
import { relief } from "./relief";
import { highlights, plant, sheet, type Tree } from "./forestPrint";
import { part, rim, survey, trailhead, type Offset } from "./trails";
import { thoughts } from "./thoughts";

type Move = Offset & {fromX:number;fromY:number;edge:ReturnType<typeof rim>};
const smooth=(t:number)=>t<=0 ? 0 : t>=1 ? 1 : t*t*(3-2*t);

function printTree(pen:CanvasRenderingContext2D,tree:Tree,time:number,push=0,poses?:Float64Array,offset=0) {
  const {print,opening}=tree;
  const x=Math.round(tree.x+tree.dx+(opening?.dx??0)*push);
  const y=Math.round(tree.y+tree.dy+(opening?.dy??0)*push);
  const phase=time*1.95-x*.013-y*.009+.33*Math.sin(tree.phase)-print.height*.012;
  // A gust reaches the distant ridge before the foreground. Taller
  // trees catch it first; the small trees below move in their lee.
  const front=time*.83-x*.008-y*.011+print.height*.009;
  const gust=.54+.35*Math.sin(front)+.145*Math.cos(front*1.43+x*.004);
  const wind=time && !tree.sapling?gust*(.078*Math.sin(phase)+.028*Math.sin(phase*1.59+tree.phase)):0;
  const glint=tree.opacity*(.13+.84*smooth(.4-wind*6));
  if(poses) {
    poses[offset+1]=x-Math.floor(print.width/2);
    poses[offset+2]=y-print.height+1;
    poses[offset+3]=wind;
    poses[offset+4]=Math.round(tree.opacity*255);
    poses[offset+5]=Math.round(glint*255);
    return;
  }
  pen.globalAlpha=tree.opacity;
  pen.setTransform(1,0,-wind,1,x-Math.floor(print.width/2)+wind*print.height,y-print.height+1);
  pen.drawImage(print,0,0);
  const light=highlights.get(print);
  if(light) {
    pen.globalAlpha=glint;
    pen.drawImage(light,0,0);
  }
}

// Prepare only the opening frame. These are the actual text nodes used by
// the moving canopy, so there is no intermediate image to fade or replace.
function* firstFrame(w:number,h:number,paper:string,scene:Landscape,detail:boolean) {
  const type=typeset(w,h,detail);
  yield;
  // The opening always starts from the original planting. Only the
  // leading saplings have zero shear and zero push at every timestamp.
  // Preserve their paint order, including saplings inside trail openings.
  const time=performance.now();
  let base=scene.base;
  if(!base) {
    const ground=sheet(w,h);
    ground.imageSmoothingEnabled=false;
    ground.fillStyle=paper;
    ground.fillRect(0,0,w,h);
    ground.drawImage(scene.plate.surface,0,0);
    let first=0;
    while(scene.trees[first]?.sapling) {
      if(!(first%512))yield;
      printTree(ground,scene.trees[first++],time/1000);
    }
    // Publish only after the last static tree. The job may be cancelled
    // between batches by another navigation or a viewport change.
    scene.base=base={surface:ground.canvas,first};
    yield;
  }
  const gpu=detail && prepareGlyphs();
  const pen=sheet(w,h);
  pen.imageSmoothingEnabled=false;
  pen.drawImage(base.surface,0,0);
  for(let i=base.first;i<scene.trees.length;i++) {
    // WebKit defers the stamp draws until the first pixel read. Bound
    // that queue while the outgoing view is still visible. A one-pixel
    // read leaves the original draw order and every color intact.
    if(gpu && i>base.first && (i-base.first)%96===0) {
      pen.getImageData(0,0,1,1);
      yield;
    } else if(!(i%512))yield;
    printTree(pen,scene.trees[i],time/1000);
  }
  yield;
  // Preserve exactly the opening's two ASCII planes for WebKit. A second
  // raster pass would change the wind phase and the hysteresis history.
  const planes=gpu ? new Uint8Array(2*type.rows*type.cols) : undefined;
  yield* prepareProof(pen,type,planes);
  return {time,type,planes,stand:undefined as Stand|undefined};
}

// Cut the terrain and crowns in small batches while the outgoing page
// frosts over. Both the preview and the live map use the same CSS measure.
// Only the most recent size is retained, never a rendered picture or path.
function* landscape(w:number,h:number,ink:string,paper:string) {
  const plate=yield* relief(w,h,ink);
  const openings=thoughts.map(({id})=>{
    const head=trailhead(id);
    return {x:head.x*w,y:head.y*h};
  });
  const trees=yield* plant(w,h,ink,paper,plate.understory,openings);
  return {plate,trees,base:undefined as {surface:HTMLCanvasElement; first:number}|undefined};
}
type Landscape = ReturnType<typeof landscape> extends Generator<void,infer Result> ? Result : never;
// Store the immutable ground and indices only. Hover and route state
// belong to each visit. Resizing or changing the ink creates a new plate.
const resting=new WeakMap<Landscape["plate"],{
  floor:CanvasRenderingContext2D; moves:Move[]; indices:number[];
}>();
// A default trail can be laid out in advance. Keep the same tree order
// and blending as a synchronous route change, including on cancellation.
function* arrange(trees:Tree[],plate:Landscape["plate"],paper:string,
  trail:ReturnType<typeof survey>,fresh=false) {
  const {width:w,height:h}=plate.surface;
  // Only a new planting has zero displacement at every root. Returning
  // from a trail still needs its own floor while the clearing closes.
  const initial=fresh && !trail.points.length;
  const saved=initial && resting.get(plate);
  if(saved) {
    const {floor,moves,indices}=saved;
    return {trees,floor,moves,moving:indices.map(i=>trees[i])};
  }
  const floor=sheet(w,h);
  const place=part(trail,w,h,(x,y)=>plate.understory(x,y,1)>0);
  // Cache only those saplings that stay put through this change of route.
  // The ones along a clearing move with the canopy on every frame.
  floor.globalAlpha=1;
  floor.fillStyle=paper;
  floor.fillRect(0,0,w,h);
  floor.drawImage(plate.surface,0,0);
  const moves:Move[]=[], moving:Tree[]=[],indices:number[]=[];
  for(let i=0;i<trees.length;i++){
    if(!(i%512))yield;
    const tree=trees[i];
    const move=place(tree);
    const edge=rim(tree,move,trail.stops,w,h);
    if(tree.sapling && !tree.opening && !move.delay && !edge && !tree.dx && !tree.dy) {
      floor.globalAlpha=tree.opacity;
      floor.drawImage(tree.print,Math.round(tree.x)-Math.floor(tree.print.width/2),Math.round(tree.y)-tree.print.height+1);
    } else {
      if(initial)indices.push(i);
      moving.push(tree);
      moves.push({...move,fromX:tree.dx,fromY:tree.dy,edge});
    }
  }
  if(initial)resting.set(plate,{floor,moves,indices});
  return {trees,floor,moves,moving};
}
type Stand = ReturnType<typeof arrange> extends Generator<void,infer Result> ? Result : never;

let current: ReturnType<typeof prepare> | undefined;
function prepare(w:number,h:number,ink:string,paper:string) {
  const job=landscape(w,h,ink,paper);
  let ready:Landscape | undefined;
  function advance(budget:number) {
    const end=performance.now()+budget;
    while(!ready) {
      const step=job.next();
      if(step.done)ready=step.value;
      if(performance.now()>=end)break;
    }
    return ready;
  }
  return {w,h,ink,paper,advance,classic:false,get ready(){return !!ready;},opening:null as {time:number; type:ReturnType<typeof typeset>; planes?:Uint8Array; stand?:Stand} | null};
}
function plan(w:number,h:number,style:CSSStyleDeclaration) {
  const ink=style.getPropertyValue("--ink").trim();
  const paper=style.getPropertyValue("--paper").trim();
  if(!current || current.w!==w || current.h!==h || current.ink!==ink || current.paper!==paper) {
    current=prepare(w,h,ink,paper);
  }
  return current;
}

export function prepareForest() {
  loadForest();
  prepareGlyphs();
  const sample=document.createElement("div");
  sample.className="forest-space forest-map";
  sample.style.cssText="position:fixed;visibility:hidden;pointer-events:none";
  document.body.append(sample);
  const job=plan(sample.clientWidth,sample.clientHeight,getComputedStyle(sample));
  sample.remove();
  // Yield between batches without a chain of clamped timers. A direct
  // visit or a resize can finish the same iterator in measure().
  const channel=new MessageChannel();
  let timer=0;
  function stop() {
    clearTimeout(timer);
    channel.port1.close();
    channel.port2.close();
  }
  function* preview(scene:Landscape) {
    const {w,h,paper}=job;
    const opening=yield* firstFrame(w,h,paper,scene,forestDetail() && (!job.classic || !!forestInk()));
    job.opening=opening;
    yield;
    const trees=scene.trees.map(tree=>({...tree}));
    opening.stand=yield* arrange(trees,scene.plate,paper,survey("",0,w,h),true);
    yield;
    if(opening.planes) {
      warmGlyphs?.(sample,opening.type);
      yield;
    }
    yield* prepareInk();
  }
  let work:ReturnType<typeof preview>|undefined;
  channel.port1.onmessage=()=>{
    if(job!==current)return stop();
    const end=performance.now()+4;
    const scene=job.advance(4);
    if(scene) {
      work??=preview(scene);
      while(performance.now()<end) {
        if(work.next().done)return stop();
      }
    }
    channel.port2.postMessage(null);
  };
  // On a return visit the terrain is ready immediately. A canvas
  // readback would then wait on the outgoing page's first filter paint.
  // Leave two thirds of the fade for the grid on a busy display.
  if(job.ready) {
    timer=window.setTimeout(()=>channel.port2.postMessage(null),FROSTED_STATE_DURATION_MS/3);
  } else channel.port2.postMessage(null);
  return ()=>{stop();job.opening=null;};
}

export function growForest(space:HTMLElement) {
  const canvas=document.createElement("canvas");
  const map=space.querySelector<HTMLElement>(".forest-map")!;
  const ctx=canvas.getContext("2d",{willReadFrequently:true});
  let type:ReturnType<typeof typeset>;
  if(!ctx)return;
  const style=getComputedStyle(space);
  const paper=style.getPropertyValue("--paper").trim();
  const heads=Array.from(map.querySelectorAll<HTMLButtonElement>(".forest-shift"));
  const heading=space.closest(".forest-timeline")?.querySelector(".forest-heading");
  let heldAt=0,heldFor=0;
  const pressure=heads.map(()=>0);
  let hover=-1;
  let stops:HTMLButtonElement[]=[],spread:number[]=[];
  let pointed:EventTarget|null=null;
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const detail=forestDetail();
  const cadence=nativeCadence();
  let job:ReturnType<typeof plan>;
  let trees:Tree[]=[],moving:Tree[]=[],moves:Move[]=[];
  let floor:CanvasRenderingContext2D;
  let plate:Landscape["plate"];
  let width=0,height=0;
  let start=0,frame=0,lastPaint=0,nextPaint=0,visible=false,dirty=true,currentLine="";
  // WebKit can withhold animation callbacks for several refreshes while
  // timers still run. Race one timer against the next GPU frame, using
  // the same clock and pause checks for both. Only the winner can draw.
  const interval=1000/30;
  let deadline=0,inputUntil=0;
  function onDeadline() {
    deadline=0;
    cancelAnimationFrame(frame);
    draw(performance.now());
  }
  function wake() {
    if(!visible || document.hidden || frame)return;
    frame=requestAnimationFrame(draw);
    if(nextPaint && !heldAt && map.dataset.forestGlyphs==="gpu" && !reduced.matches) {
      const delay=Math.max(nextPaint,inputUntil)-performance.now();
      deadline=window.setTimeout(onDeadline,Math.max(1,Math.ceil(delay)));
    }
  }

  const fog=new MutationObserver(()=>{
    fog.disconnect();
    wake();
  });
  const held=()=>!reduced.matches && (heading?.querySelector(".trail-chooser.show")
    || map.closest("[data-fog-moving],[data-icing=true],.resume-modal-open"));
  const engine=style.getPropertyValue("--ink").trim()==="#212529" && paper==="white"
    ? forestEngine(map,wake)
    : undefined;
  const text=map.querySelector<HTMLPreElement>(".forest-ascii")!;
  let dragging=false;
  let currentStop=space.dataset.stop;
  function selecting(reflow=false) {
    const selection=document.getSelection();
    if(!selection || selection.isCollapsed)return false;
    for(let i=selection.rangeCount-1;i>=0;i--) {
      const range=selection.getRangeAt(i);
      if(!range.intersectsNode(text))continue;
      if(!reflow)return true;
      // A new grid or trail replaces the selected characters.
      selection.removeRange(range);
    }
    return false;
  }
  function measure() {
    const w=map.clientWidth,h=map.clientHeight;
    if(!w || !h)return;
    dirty=false;
    const resized=w!==width || h!==height;
    const line=space.dataset.line || "";
    if(resized || line!==currentLine || currentStop!==space.dataset.stop)selecting(true);
    currentStop=space.dataset.stop;
    if(resized)job=plan(w,h,style);
    // A trail can shift the P3 baseline by a fraction of a device pixel.
    // Retry the atlas on a new mount or when the heading lines up again.
    if(job.classic) {
      const profile=forestInk();
      if(profile && (resized || (profile==="display-p3"
        && Number.isInteger(map.getBoundingClientRect().top*devicePixelRatio))))job.classic=false;
    }
    if(!resized && line===currentLine)return;
    engine?.reset(resized);
    cadence.reset();
    const opening=resized && !reduced.matches ? job.opening : null;
    job.opening=null;
    if(resized) {
      width=canvas.width=w;
      height=canvas.height=h;
      type=opening?.type ?? typeset(w,h,detail && (reduced.matches || !job.classic));
      const planes=opening?.planes;
      type.attach(map,planes ? ()=>engine?.opening(type,planes) : undefined);

      const scene=job.advance(Infinity)!;
      plate=scene.plate;
      // Motion is local to this visit. Preserve the clean planting for
      // a return from Lists, including when a different trail is active.
      trees=opening?.stand?.trees ?? scene.trees.map(tree=>({...tree}));
    }
    currentLine=line;
    stops=Array.from(map.querySelectorAll<HTMLButtonElement>(".forest-pick"));
    spread=stops.map(()=>0);
    const trail=survey(line,stops.length,w,h);
    trail.stops.forEach((p,i)=>{
      stops[i].style.left=(100*p.x/w)+"%";
      stops[i].style.top=(100*p.y/h)+"%";
    });
    if(opening?.stand && !line) {
      ({trees,floor,moves,moving}=opening.stand);
    } else {
      const layout=arrange(trees,plate,paper,trail,resized);
      let step=layout.next();
      while(!step.done)step=layout.next();
      ({floor,moves,moving}=step.value);
    }
    start=performance.now();
    nextPaint=0;
    if(resized)lastPaint=opening?start:0;
    if(opening)heldFor=start-opening.time;
  }

  function draw(now:number) {
    frame=0;
    if(deadline) {
      clearTimeout(deadline);
      deadline=0;
    }
    if(!visible || document.hidden)return;
    // ResizeObserver also fires on the initial observation. Check whether
    // anything actually changed before disturbing the held impression.
    if(dirty)measure();
    if(dirty)return;
    // Leave the text untouched until selectionchange wakes the renderer.
    if(lastPaint && (dragging || selecting())) {
      engine?.select();
      if(!heldAt)heldAt=now;
      return;
    }
    // Keep the last printed canopy behind the menu. A newly mounted map
    // still needs its first impression before the page can come into focus.
    const covering=lastPaint && held();
    if(covering) {
      if(!heldAt)heldAt=now;
      const ready=engine?.begin(floor,trees,moving,type,true);
      if(engine && !ready && engine.installing())return wake();
      fog.observe(covering,{attributes:true,attributeFilter:["data-icing","data-fog-moving","class"]});
      return;
    }
    if(heldAt) {
      cadence.reset();
      heldFor+=now-heldAt;
      // A different trail can be selected while the canopy is held.
      // Never charge the new route for time spent reading the menu.
      start+=Math.max(0,now-Math.max(start,heldAt));
      heldAt=0;
      nextPaint=0;
    }
    const still=reduced.matches;
    // Reuse the same trees, trail, wind clock and selectable text. Only
    // change the grid on a struggling native surface, once per landscape.
    if (map.dataset.forestGlyphs === "gpu") cadence.reset();
    else if (!still && type.detail && type.cols * type.rows >= 150_000 && lastPaint && cadence.slow(now)) {
      job.classic=true;
    }
    const t=still ? 2 : Math.max(0,(now-start)/1180);
    // Follow the display clock without accumulating rounding error when
    // a refresh arrives late. Drop missed deadlines instead of queuing work.
    if(!still && lastPaint && (now+1<nextPaint || performance.now()<inputUntil))return wake();
    // Attach only when this callback can fill both text layers before paint.
    const detailed = detail && (still || !job.classic);
    if (type.detail !== detailed) {
      engine?.reset(true);
      type=typeset(width,height,detailed);
      type.attach(map);
      nextPaint=0;
      cadence.reset();
    }
    // Three refresh intervals on a 120 Hz panel. A 30 ms timer drifts
    // between refresh boundaries and some updates get presented together.
    // Keep the lower rate for native text. Wind follows elapsed time.
    const period=map.dataset.forestGlyphs==="gpu" ? 1000/40 : interval;
    nextPaint=still ? 0 : (nextPaint && now-nextPaint<period ? nextPaint : now)+period;
    const elapsed=lastPaint?now-lastPaint:interval;
    lastPaint=now;
    // Preserve the original hover and stop easing at the higher wind rate.
    const ticks=t<1.31 ? 1 : Math.min(1,elapsed/50);
    const headStep=1-Math.pow(.77,ticks),stopStep=1-Math.pow(.71,ticks);
    pressure.forEach((p,i)=>{
      const goal=heads[i].value===currentLine ? .8 : hover===i ? 1 : 0;
      pressure[i]=still?goal:p+(goal-p)*headStep;
    });
    spread.forEach((p,i)=>{
      const goal=(stops[i].getAttribute("aria-pressed")==="true" ? 1 : 0)+
        (stops[i]===pointed || stops[i]===document.activeElement && stops[i].matches(":focus-visible") ? .52 : 0);
      spread[i]=still?goal:p+(goal-p)*stopStep;
    });
    const pen=ctx!;
    const poses=engine?.begin(floor,trees,moving,type);
    if(!poses) {
      pen.imageSmoothingEnabled=false;
      pen.drawImage(floor.canvas,0,0);
    }
    const time=still?0:(now-heldFor)/1000;
    for(let i=0;i<moving.length;i++) {
      const tree=moving[i],m=moves[i];
      const progress=smooth((t-m.delay)/(.49+.06*Math.sin(tree.phase)));
      const widen=m.edge?spread[m.edge.id]*smooth((t-m.edge.delay-.2)/.58):0;
      tree.dx=m.fromX+(m.dx-m.fromX)*progress+(m.edge?.dx??0)*widen;
      tree.dy=m.fromY+(m.dy-m.fromY)*progress+(m.edge?.dy??0)*widen;
      printTree(pen,tree,time,tree.opening?pressure[tree.opening.id]:0,poses,i*6);
    }
    if(poses)engine!.print();
    else {
      pen.resetTransform();
      pen.globalAlpha=1;
      type.print(pen);
      map.dataset.forestEngine="legacy";
    }
    if(!still)wake();
  }
  const events=new AbortController();
  const options={signal:events.signal};
  // Leave one refresh for the controls to respond before queuing another
  // large text paint. If a click follows, the actual filter takes over.
  // Moving past a control never stops the animation or resets its clock.
  const prioritize=()=>{inputUntil=performance.now()+interval;};
  const onKey=(e:Event)=>{
    if(e instanceof KeyboardEvent && !e.repeat && (e.key==="Enter" || e.key===" "))prioritize();
  };
  const controls=[
    ...document.querySelectorAll(".site-header a"),
    ...(heading?.querySelectorAll(".forest-switch > button, [aria-controls=trail-choices]") ?? []),
  ];
  for(const control of controls) {
    control.addEventListener("pointerenter",prioritize,options);
    control.addEventListener("pointerdown",prioritize,options);
    control.addEventListener("keydown",onKey,options);
  }
  // At mouse-down the range is still collapsed. Replacing that first
  // row before the pointer moves can discard the selection anchor.
  text.addEventListener("pointerdown",event=>{
    if(event.isPrimary && event.button===0 && event.pointerType==="mouse") {
      dragging=true;
      // Restore the current text before the browser places its drag anchor.
      engine?.select();
    }
  },options);
  const release=()=>{
    if(!dragging)return;
    dragging=false;
    wake();
  };
  window.addEventListener("pointerup",release,{...options,capture:true});
  window.addEventListener("pointercancel",release,{...options,capture:true});
  window.addEventListener("blur",release,options);
  map.addEventListener("pointerover",event=>{pointed=event.target;wake();},options);
  map.addEventListener("pointerout",()=>{pointed=null;wake();},options);
  map.addEventListener("focusin",wake,options);
  map.addEventListener("focusout",wake,options);
  heads.forEach((head,i)=>{
    const enter=()=>{hover=i;wake();};
    const leave=()=>{if(hover===i)hover=-1;wake();};
    head.addEventListener("pointerenter",enter,options);
    head.addEventListener("pointerdown",enter,options);
    head.addEventListener("pointerleave",leave,options);
    head.addEventListener("blur",leave,options);
    head.addEventListener("focus",()=>{if(head.matches(":focus-visible"))enter();},options);
  });
  function changed(){dirty=true;wake();}
  const resize=new ResizeObserver(changed);
  const changes=new MutationObserver(changed);
  const watch=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;cadence.reset();wake();});
  const resume=()=>{cadence.reset();wake();};
  // Print beneath the full blur, before its first clearing frame. Waiting
  // for IntersectionObserver here can expose a blank sheet for one paint.
  if(space.closest("[data-icing=true]") && map.getClientRects().length) {
    visible=true;
    draw(performance.now());
  }
  watch.observe(space);
  resize.observe(map);
  // The title settles after the line selection and can move the map
  // without changing its width or height.
  if(heading)resize.observe(heading);
  changes.observe(space,{attributes:true,attributeFilter:["data-line","data-stop"]});
  document.addEventListener("visibilitychange",resume);
  reduced.addEventListener("change",resume);
  document.addEventListener("selectionchange",wake,options);
  return ()=>{
    fog.disconnect();
    engine?.stop();
    cancelAnimationFrame(frame);
    clearTimeout(deadline);
    events.abort();
    resize.disconnect();changes.disconnect();watch.disconnect();
    document.removeEventListener("visibilitychange",resume);
    reduced.removeEventListener("change",resume);
  };
}
