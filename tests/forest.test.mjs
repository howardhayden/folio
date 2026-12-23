import assert from "node:assert/strict";
import test from "node:test";
import { part, rim, survey, trailhead } from "../app/resume/trails.ts";
import { thoughts } from "../app/resume/thoughts.ts";

const gap = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const heads = thoughts.map(line => trailhead(line.id));
test("five lines begin at distinct forest edges and a resting forest has no trail", () => {
  assert.deepEqual(survey("",0,1280,720), { points: [], stops: [] });
  assert.equal(new Set(heads.map(({x,y}) => x+","+y)).size, 5);
  for (const {x,y} of heads) {
    assert.ok(x > 0 && x < 1 && y > 0 && y < 1);
    assert.ok(Math.min(x,y,1-x,1-y) < .20);
  }
});

test("each record has a reachable stop in walking order on a continuous path", () => {
  for (const [w,h] of [[313,496],[313,560],[382,630],[740,560],[1294,690],[1568,848]]) {
    const posts = heads.map(({x,y}) => ({x:x*w,y:y*h}));
    for (const [n,line] of thoughts.entries()) {
      const count = line.projectIds.length+line.experienceIds.length;
      const {points,stops} = survey(line.id,count,w,h);
      assert.deepEqual(points[0], posts[n]);
      assert.equal(stops.length, count);
      for (let i = 1; i < points.length; i++) assert.ok(gap(points[i-1],points[i]) < 2);
      let last = 0;
      for (const [i,stop] of stops.entries()) {
        const index = points.indexOf(stop);
        assert.ok(index > last);
        last = index;
        for (const previous of [...posts, ...stops.slice(0,i)]) {
          assert.ok(gap(previous,stop) > 38, line.title+" stop "+i+" at "+w);
        }
      }
      for (const {x,y} of [...posts,...stops]) assert.ok(Math.min(x,w-x,y,h-y) >= 22);
    }
  }
});

test("trees actually move to open ground as the clearing travels up the trail", () => {
  const trail = { points: Array.from({ length: 301 }, (_, i) => ({ x: 200, y: 400 - i })), stops:[] };
  const move = part(trail, 640, 520, (x,y) => x < 250 && y > 90);
  const offset = (x, y) => move({ x, y, phase: .5, print: {height: 46, width: 19} });
  const left = offset(195, 362), right = offset(205, 362), far = offset(318, 362);
  assert.ok(left.dx < 0 && right.dx > 0);
  assert.ok(offset(195, 159).delay > left.delay);
  assert.equal(Math.hypot(far.dx, far.dy), 0);
  const home = part({ points: [] }, 640, 520, () => true);
  assert.deepEqual(home({x:195,y:362}), {dx:0, dy:0, delay:0});
});

test("saplings overhang narrow stretches and move farther out at a clearing", () => {
  const points = Array.from({length:501}, (_,i) => ({x:640,y:600-i}));
  const stops = [points[250],points[500]];
  const place = part({points,stops},1280,850,()=>true);
  const sapling = (x,y) => ({x,y,phase:1,sapling:true,print:{height:10,width:15}});
  const edgeAt = y => Array.from({length:48},(_,i)=>place(sapling(640+i,y)).delay).filter(Boolean).length;
  const widths = [180,290,420,441,520].map(edgeAt);
  assert.ok(new Set(widths).size > 1);
  assert.ok(edgeAt(350)>2*Math.max(...widths));
  for(const x of [625,655]) {
    const tree=sapling(x,352);
    const move=place(tree);
    const edge=rim(tree,move,stops,1280,850);
    assert.equal(edge.id,0);
    const placed={x:x+move.dx,y:tree.y+move.dy};
    assert.ok(gap(stops[0],{x:placed.x+edge.dx,y:placed.y+edge.dy})>gap(stops[0],placed));
  }
  const far=sapling(630,210);
  assert.equal(rim(far,place(far),stops,1280,850),undefined);
});
