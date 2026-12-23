import { typeset } from "./forestType";
import { relief } from "./relief";
import { highlights, plant, sheet, type Tree } from "./forestPrint";
import { part, rim, survey, trailhead, type Offset } from "./trails";
import { thoughts } from "./thoughts";

type Move = Offset & {fromX:number;fromY:number;edge:ReturnType<typeof rim>};
const smooth=(t:number)=>t<=0 ? 0 : t>=1 ? 1 : t*t*(3-2*t);

function printTree(pen:CanvasRenderingContext2D,tree:Tree,time:number,push=0) {
  const {print,opening}=tree;
  const x=Math.round(tree.x+tree.dx+(opening?.dx??0)*push);
  const y=Math.round(tree.y+tree.dy+(opening?.dy??0)*push);
  const phase=time*1.95-x*.013-y*.009+.33*Math.sin(tree.phase)-print.height*.012;
  // A gust reaches the distant ridge before the foreground. Taller
  // trees catch it first; the small trees below move in their lee.
  const front=time*.83-x*.008-y*.011+print.height*.009;
  const gust=.54+.35*Math.sin(front)+.145*Math.cos(front*1.43+x*.004);
  const wind=time && !tree.sapling?gust*(.078*Math.sin(phase)+.028*Math.sin(phase*1.59+tree.phase)):0;
  pen.globalAlpha=tree.opacity;
  pen.setTransform(1,0,-wind,1,x-Math.floor(print.width/2)+wind*print.height,y-print.height+1);
  pen.drawImage(print,0,0);
  const light=highlights.get(print);
  if(light) {
    pen.globalAlpha=tree.opacity*(.13+.84*smooth(.4-wind*6));
    pen.drawImage(light,0,0);
  }
}

// Prepare only the opening frame. These are the actual text nodes used by
// the moving canopy, so there is no intermediate image to fade or replace.
function* firstFrame(w:number,h:number,paper:string,scene:Landscape) {
  const type=typeset(w,h);
  const pen=sheet(w,h);
  pen.imageSmoothingEnabled=false;
  pen.fillStyle=paper;
  pen.fillRect(0,0,w,h);
  pen.drawImage(scene.plate.surface,0,0);
  yield;
  const time=performance.now();
  for(let i=0;i<scene.trees.length;i++) {
    if(!(i%512))yield;
    printTree(pen,scene.trees[i],time/1000);
  }
  yield;
  type.print(pen);
  return {time,type};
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
  return {plate,trees};
}
type Landscape = ReturnType<typeof landscape> extends Generator<void,infer Result> ? Result : never;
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
  return {w,h,ink,paper,advance,opening:null as {time:number; type:ReturnType<typeof typeset>} | null};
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
  const sample=document.createElement("div");
  sample.className="forest-space forest-map";
  sample.style.cssText="position:fixed;visibility:hidden;pointer-events:none";
  document.body.append(sample);
  const job=plan(sample.clientWidth,sample.clientHeight,getComputedStyle(sample));
  sample.remove();
  // Yield between batches without a chain of clamped timers. A direct
  // visit or a resize can finish the same iterator in measure().
  const channel=new MessageChannel();
  function stop() {channel.port1.close();channel.port2.close();}
  let opening:ReturnType<typeof firstFrame> | undefined;
  channel.port1.onmessage=()=>{
    if(job!==current)return stop();
    const scene=job.advance(4);
    if(scene) {
      opening??=firstFrame(job.w,job.h,job.paper,scene);
      const step=opening.next();
      if(step.done) {
        job.opening=step.value;
        return stop();
      }
    }
    channel.port2.postMessage(null);
  };
  channel.port2.postMessage(null);
  return ()=>{stop();job.opening=null;};
}

export function growForest(space:HTMLElement) {
  const canvas=document.createElement("canvas");
  const map=space.querySelector<HTMLElement>(".forest-map")!;
  const ctx=canvas.getContext("2d",{willReadFrequently:true});
  let printFrame:ReturnType<typeof typeset>["print"];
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
  let trees:Tree[]=[],moving:Tree[]=[],moves:Move[]=[];
  let floor:CanvasRenderingContext2D;
  let plate:Landscape["plate"];
  let width=0,height=0;
  let start=0,frame=0,lastPaint=0,visible=false,dirty=true,currentLine="";
  function wake() {
    if(visible && !document.hidden && !frame) frame=requestAnimationFrame(draw);
  }

  function measure() {
    const w=map.clientWidth,h=map.clientHeight;
    if(!w || !h)return;
    dirty=false;
    const resized=w!==width || h!==height;
    const line=space.dataset.line || "";
    if(!resized && line===currentLine)return;
    const job=plan(w,h,style);
    const opening=resized && !reduced.matches ? job.opening : null;
    job.opening=null;
    if(resized) {
      width=canvas.width=w;
      height=canvas.height=h;
      const type=opening?.type ?? typeset(w,h);
      type.attach(map);
      printFrame=type.print;
      const scene=job.advance(Infinity)!;
      plate=scene.plate;
      floor=sheet(w,h);
      // Motion is local to this visit. Preserve the clean planting for
      // a return from Lists, including when a different trail is active.
      trees=scene.trees.map(tree=>({...tree}));
    }
    currentLine=line;
    stops=Array.from(map.querySelectorAll<HTMLButtonElement>(".forest-pick"));
    spread=stops.map(()=>0);
    const trail=survey(line,stops.length,w,h);
    trail.stops.forEach((p,i)=>{
      stops[i].style.left=(100*p.x/w)+"%";
      stops[i].style.top=(100*p.y/h)+"%";
    });
    const place=part(trail,w,h,(x,y)=>plate.understory(x,y,1)>0);
    // Cache only those saplings that stay put through this change of route.
    // The ones along a clearing move with the canopy on every frame.
    floor.globalAlpha=1;
    floor.fillStyle=paper;
    floor.fillRect(0,0,width,height);
    floor.drawImage(plate.surface,0,0);
    moves=[];
    moving=[];
    for(const tree of trees){
      const move=place(tree);
      const edge=rim(tree,move,trail.stops,w,h);
      if(tree.sapling && !tree.opening && !move.delay && !edge && !tree.dx && !tree.dy) {
        floor.globalAlpha=tree.opacity;
        floor.drawImage(tree.print,Math.round(tree.x)-Math.floor(tree.print.width/2),Math.round(tree.y)-tree.print.height+1);
      } else {
        moving.push(tree);
        moves.push({...move,fromX:tree.dx,fromY:tree.dy,edge});
      }
    }
    start=performance.now();
    if(resized)lastPaint=opening?start:0;
    if(opening)heldFor=start-opening.time;
  }

  function draw(now:number) {
    frame=0;
    if(!visible || document.hidden)return;
    // ResizeObserver also fires on the initial observation. Check whether
    // anything actually changed before disturbing the held impression.
    if(dirty)measure();
    if(dirty)return;
    // Keep the last printed canopy behind the menu. A newly mounted map
    // still needs its first impression before the page can come into focus.
    if(lastPaint && !reduced.matches && (heading?.querySelector(".trail-chooser.show")
      || map.closest("[data-fog-moving],[data-icing=true],.resume-modal-open"))) {
      if(!heldAt)heldAt=now;
      return wake();
    }
    if(heldAt) {
      heldFor+=now-heldAt;
      // A different trail can be selected while the canopy is held.
      // Never charge the new route for time spent reading the menu.
      start+=Math.max(0,now-Math.max(start,heldAt));
      heldAt=0;
    }
    const still=reduced.matches;
    const t=still ? 2 : Math.max(0,(now-start)/1180);
    if(!still && now-lastPaint<(t<1.31 ? 30 : 48))return wake();
    lastPaint=now;
    pressure.forEach((p,i)=>{
      const goal=heads[i].value===currentLine ? .8 : hover===i ? 1 : 0;
      pressure[i]=still?goal:p+(goal-p)*.23;
    });
    spread.forEach((p,i)=>{
      const goal=(stops[i].getAttribute("aria-pressed")==="true" ? 1 : 0)+
        (stops[i]===pointed || stops[i]===document.activeElement && stops[i].matches(":focus-visible") ? .52 : 0);
      spread[i]=still?goal:p+(goal-p)*.29;
    });
    const pen=ctx!;
    pen.imageSmoothingEnabled=false;
    pen.drawImage(floor.canvas,0,0);
    const time=still?0:(now-heldFor)/1000;
    for(let i=0;i<moving.length;i++) {
      const tree=moving[i],m=moves[i];
      const progress=smooth((t-m.delay)/(.49+.06*Math.sin(tree.phase)));
      const widen=m.edge?spread[m.edge.id]*smooth((t-m.edge.delay-.2)/.58):0;
      tree.dx=m.fromX+(m.dx-m.fromX)*progress+(m.edge?.dx??0)*widen;
      tree.dy=m.fromY+(m.dy-m.fromY)*progress+(m.edge?.dy??0)*widen;
      printTree(pen,tree,time,tree.opening?pressure[tree.opening.id]:0);
    }
    pen.resetTransform();
    pen.globalAlpha=1;
    printFrame(pen);
    if(!still)wake();
  }
  const events=new AbortController();
  const options={signal:events.signal};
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
  const watch=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;wake();});
  // Print beneath the full blur, before its first clearing frame. Waiting
  // for IntersectionObserver here can expose a blank sheet for one paint.
  if(space.closest("[data-icing=true]") && map.getClientRects().length) {
    visible=true;
    draw(performance.now());
  }
  watch.observe(space);
  resize.observe(map);
  changes.observe(space,{attributes:true,attributeFilter:["data-line","data-stop"]});
  document.addEventListener("visibilitychange",wake);
  reduced.addEventListener("change",wake);
  return ()=>{
    cancelAnimationFrame(frame);
    events.abort();
    resize.disconnect();changes.disconnect();watch.disconnect();
    document.removeEventListener("visibilitychange",wake);
    reduced.removeEventListener("change",wake);
  };
}
