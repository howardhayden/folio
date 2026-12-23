import type { Point, Tree } from "./forestPrint";

export type Trail = { points: Point[]; stops: Point[] };
type Coordinate = [number,number];

// Each walk starts at a distinct edge of the wood. These bearings keep the
// turns on the upper shelves or the floor of the ravine, away from the faces.
const pass: Coordinate[] = [
  [.458,.65],[.486,.60],[.562,.555],[.575,.516],[.521,.487],[.474,.446],
  [.482,.392],[.517,.35],[.491,.296],[.444,.265],
];
const west: Coordinate[] = [
  [.081,.733],[.131,.715],[.167,.723],[.25,.733],[.305,.786],[.379,.77],
  [.403,.713],[.451,.695],
];
const north: Coordinate[] = [
  [.23,.099],[.285,.17],[.362,.19],[.399,.206],[.389,.236],[.43,.244],
];
const east: Coordinate[] = [
  [.919,.485],[.855,.508],[.796,.491],[.727,.527],[.684,.496],[.608,.482],
];
const south: Coordinate[] = [
  [.33,.922],[.387,.88],[.456,.879],[.485,.834],[.444,.78],[.465,.737],
];
const southeast: Coordinate[] = [
  [.835,.919],[.751,.906],[.667,.925],[.61,.875],[.535,.854],[.508,.796],[.541,.756],[.495,.707],
];
const divide: Coordinate[] = [[.479,.238],[.547,.15],[.606,.166],[.694,.153],[.772,.208],[.86,.2]];
const crag: Coordinate[] = [[.377,.323],[.313,.315],[.244,.266],[.196,.302],[.091,.283]];
const tracks: Record<string,Coordinate[]> = {
  verification: [...west,...pass,...divide],
  judgment: [...south,...pass,...crag],
  continuity: [...north,...pass.slice().reverse(),[.48,.721],[.42,.78],[.333,.8],[.261,.733],[.173,.843]],
  civic: [...southeast,...pass,[.408,.211],[.365,.185],[.302,.222],[.282,.263],[.237,.285],[.16,.252]],
  attention: [...east,...pass.slice(0,4).reverse(),[.428,.728],[.377,.78],[.32,.766],[.244,.733],[.202,.834],[.08,.954]],
};
export function trailhead(id: string): Point {
  const [x,y]=tracks[id][0];
  return {x,y};
}

export type Offset = { dx: number; dy: number; delay: number };

const distance = (a: Point, b: Point) => Math.hypot(a.x-b.x, a.y-b.y);

// Each bend interpolates the surveyed anchor points. Sample at near-pixel
// spacing so the tree line and the invisible controls follow the same turns.
function bend(points: Point[]) {
  const samples: Point[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i-2] || points[i-1], b = points[i-1], c = points[i], d = points[i+1] || c;
    // A hairpin can inherit long tangents from either neighbour.
    const steps = Math.ceil(Math.max(distance(b,c),distance(a,c)*.45,distance(b,d)*.45));
    for (let j = 0; j < steps; j++) {
      const t = j/steps;
      const f = (t*t*(2-t)-t)/2, g = 1+t*t*(1.5*t-2.5);
      const h = t*(.5+t*(2-1.5*t)), k = t*t*(t-1)/2;
      samples.push({ x: a.x*f+b.x*g+c.x*h+d.x*k, y: a.y*f+b.y*g+c.y*h+d.y*k });
    }
  }
  samples.push(points[points.length-1]);
  return samples;
}

// Short changes in footing between the larger turns, measured along the
// walk. Taper the deviations at the edge opening and the last clearing.
function meander(path:Point[],width:number) {
  const scale=Math.max(.56,Math.min(1.25,width/1040));
  const points=[path[0]];
  let walked=0;
  for(let i=1;i<path.length;i++) {
    walked+=distance(path[i-1],path[i]);
    const a=path[Math.max(0,i-7)], b=path[Math.min(path.length-1,i+7)];
    const d=walked/scale;
    const shift=scale*Math.min(1,i/22,(path.length-1-i)/22)*
      (4.3*Math.sin(d*.091+Math.sin(d*.053))+1.85*Math.sin(d*.167)+.86*Math.cos(d*.319));
    const s=shift/Math.max(1,distance(a,b));
    const p={x:path[i].x+(a.y-b.y)*s,y:path[i].y+(b.x-a.x)*s};
    const last=points[points.length-1];
    const subdivisions=Math.ceil(distance(last,p)/1.75);
    for(let k=1;k<subdivisions;k++)points.push({
      x:last.x+(p.x-last.x)*k/subdivisions,y:last.y+(p.y-last.y)*k/subdivisions,
    });
    points.push(p);
  }
  return points;
}

// Station spacing follows distance walked, including on tall phone screens.
// The first station sits clear of the trailhead so all five lines stay usable.
export function survey(id: string, count: number, width: number, height: number): Trail {
  if (!tracks[id] || !count) return {points:[],stops:[]};
  const points = meander(bend(tracks[id].map(([u,v]) => ({x: u*width, y:v*height}))),width);
  const lengths = [0];
  for (let n=1;n<points.length;n++) lengths.push(lengths[n-1]+distance(points[n-1],points[n]));
  const length = lengths[lengths.length-1];
  const stops: Point[] = [];
  const heads = Object.values(tracks).map(([[x,y]])=>({x:x*width,y:y*height}));
  // A station may only advance along the path. Measure the radial gap
  // between round touch targets, allowing extra space for edge openings.
  let last = 0;
  for(let n=0; n<count; n++) {
    const goal = (n+1)/count*length;
    let score=Infinity, nearest=0;
    for(let i=last+1; i<points.length-(count-n-1);i++) {
      const diff=Math.abs(lengths[i]-goal);
      if(diff>=score)continue;
      const p=points[i];
      const gap=Math.min(...heads.map(s=>distance(s,p)-8), ...stops.map(s=>distance(s,p)));
      const cost=diff+Math.max(0,40-gap)*12;
      if(cost<score){score=cost; nearest=i;}
    }
    stops.push(points[nearest]);
    last=nearest;
  }
  return {points,stops};
}

function clearingSize(p:Point,width:number,height:number) {
  return Math.min(28,Math.max(12.5,width*.0195))*(1.13-.1*p.y/height);
}

// The lip of a clearing can open a little farther on focus or selection.
// Push the nearby boughs outward, leaving the ground itself exactly as it was.
export function rim(tree:Tree,move:Offset,stops:Point[],width:number,height:number) {
  const x=tree.x+move.dx,y=tree.y+move.dy;
  const h=tree.print.height;
  let nearest=Infinity, edge;
  for(let i=0;i<stops.length;i++){
    const p=stops[i];
    const radius=clearingSize(p,width,height);
    const dx=x-p.x,dy=y-Math.min(h*.88,Math.max(h*.12,y-p.y))-p.y;
    if(Math.abs(dx)>radius*2.2+h*.22 || Math.abs(dy)>radius*1.9)continue;
    const d=Math.hypot(dx,dy*1.32);
    const dist=(d-h*.13)/radius;
    if(dist>2 || dist>=nearest || d<1)continue;
    nearest=dist;
    const shift=Math.min(.61,(2-dist)*.53)*radius/d;
    edge={id:i,dx:dx*shift,dy:dy*shift,delay:.01+.71*(i+1)/stops.length};
  }
  return edge;
}

// This map is a planting constraint only. No part of it is printed.
// Each occupied cell holds the time the clearing reaches it.
export function part(trail:Trail, width:number,height:number,ground:(x:number,y:number)=>boolean) {
  if(!trail.points.length)return ()=>({dx:0,dy:0,delay:0});
  // A two-pixel grid keeps the planting calculation independent of the
  // rendering resolution. The trunk and every level of the crown are tested.
  const cols=Math.ceil(width/2),rows=Math.ceil(height/2);
  const barred=new Float32Array(cols*rows);
  const stride=cols+1;
  const sums=new Uint16Array(stride*rows);
  const scale=Math.min(1.22,Math.max(.64,cols/605));
  let walked=0;
  trail.points.forEach((p,i)=>{
    const x=p.x/2, y=p.y/2;
    const t=i/trail.points.length;
    if(i)walked+=distance(p,trail.points[i-1])/scale;
    const radius=Math.max(1.04,(1.62+.44*y/rows+.58*Math.cos(.14*walked)+.33*Math.sin(.37*walked))*scale);
    for(let v=-4;v<=4;v++)for(let u=-4;u<=4;u++) {
      const col=Math.round(x)+u,row=Math.round(y)+v;
      if(col<0 || col>=cols || row<0 || row>=rows)continue;
      if(u*u+v*v*1.26<radius*radius)barred[row*cols+col]=.01+t*.71;
    }
  });
  // Reserve a patch of earth per record. Three overlapping irregular lobes
  // vary the outline and how the trail enters and leaves each clearing.
  trail.stops?.forEach((p,i)=>{
    const r=clearingSize(p,width,height)/2;
    const phase=i*2.39+p.x/width*5;
    const t=.01+.71*trail.points.indexOf(p)/trail.points.length;
    for(let row=Math.floor(p.y/2-r*1.3);row<=p.y/2+r*1.3;row++){
      for(let col=Math.floor(p.x/2-r*1.6);col<=p.x/2+r*1.6;col++) {
        if(col<0||col>=cols||row<0||row>=rows)continue;
        const u=(col-p.x/2)/r,v=(row-p.y/2)*1.3/r;
        const d=Math.min(Math.hypot(u,v)/.86,
          Math.hypot(u-.7*Math.cos(phase),v-.59*Math.sin(phase))/.62,
          Math.hypot(u+.69*Math.cos(phase+.85),v+.7*Math.sin(phase+.85))/.57);
        if(d<1+.12*Math.sin(col*1.43+row*.42)+.08*Math.cos(row*1.97-col*.73))barred[row*cols+col]=t;
      }
    }
  });
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++) {
    sums[y*stride+x+1]=sums[y*stride+x]+Number(barred[y*cols+x]>0);
  }
  // Test all tiers of the crown. A tighter fit near the apex lets individual
  // branches reach over the trail. Find the nearest patch of actual soil
  // that will take this tree, even on the inside of a hairpin.
  return (tree:Tree): Offset=>{
    const x=Math.floor(tree.x/2),y=Math.floor(tree.y/2);
    const h=Math.ceil(tree.print.height/2),w=tree.print.width/2;
    const spread=tree.sapling ? .096 : .21;
    const base=tree.sapling?Math.floor(h*.15):0;
    const tip=tree.sapling?Math.ceil(h*.79):h;
    function collision(px:number,py:number) {
      for(let r=base;r<tip;r+=2){
        const row=py-r, half=Math.round((1-r/h)*w*spread);
        if(row<0 || row>=rows)continue;
        const l=Math.max(px-half,0),right=Math.min(px+half,cols-1);
        if(sums[row*stride+l]===sums[row*stride+right+1])continue;
        for(let c=l;c<=right;c++)if(barred[row*cols+c])return barred[row*cols+c];
      }
      return 0;
    }
    const delay=collision(x,y);
    if(!delay)return {dx:0,dy:0,delay:0};
    for(let radius=2;radius<=h*2+26;radius+=2.1) {
      const r=radius+.48*Math.sin(tree.phase);
      for(let n=0;n<15;n++){
        const theta=tree.phase+n*2.4;
        const dx=Math.round(r*Math.cos(theta)),dy=Math.round(r*.85*Math.sin(theta));
        const a=x+dx,b=y+dy;
        if(a<1 || a>=cols-1 || b<h || b>=rows-1 || !ground(2*a,2*b))continue;
        if(!collision(a,b))return {dx:dx*2,dy:dy*2,delay};
      }
    }
    return {dx:0,dy:0,delay};
  };
}
