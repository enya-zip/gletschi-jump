import assert from "node:assert/strict";
import {setup,validateAction,applyAction,isGameOver} from "../src/logic.js";
const tick=s=>applyAction(s,"p",{type:"tick",dt:1/60});
let s=setup(["p"]),original=JSON.stringify(s);
assert.equal(validateAction(s,"other",{type:"hold"}).ok,false);
for(const a of [null,[],{}, {type:"tick",dt:Infinity},{type:"tick",dt:-1},{type:"tick",dt:1},{type:"release"}])assert.equal(validateAction(s,"p",a).ok,false);
let changed=applyAction(s,"p",{type:"hold"});assert.equal(JSON.stringify(s),original);assert.notEqual(changed,s);
changed=tick(changed);assert.ok(changed.charge>0);changed=applyAction(changed,"p",{type:"cancel"});assert.equal(changed.charge,0);
function jump(state,charge){
 state=applyAction(state,"p",{type:"hold"});for(let i=0;i<Math.round(charge*1.15*60);i++)state=tick(state);
 state=applyAction(state,"p",{type:"release"});for(let i=0;i<180&&state.p.on===null&&!state.over;i++)state=tick(state);return state;
}
s=applyAction(s,"p",{type:"training",value:true});let successes=0;
for(let i=0;i<150;i++){
 const next=s.platforms.find(p=>p.id===s.p.on+1),old=s.highest,v=s.boost?630:540;
 const ft=(v+Math.sqrt(v*v-2000*(next.y-s.p.y)))/1000;
 const charge=Math.max(0,Math.min(1,(Math.abs(next.x-s.p.x)/ft-20)/320));
 s=jump(s,charge);if(s.highest>old)successes++;
 assert.ok(Number.isFinite(s.p.x)&&Number.isFinite(s.p.y));assert.ok(s.platforms.length<15);assert.equal(s.lives,3);
}
assert.ok(successes>120);console.log("Procedural reachability",successes+"/150");
s=setup(["p"]);for(let i=0;i<3;i++)s=jump(s,1);assert.equal(s.lives,0);assert.equal(isGameOver(s).over,true);
assert.equal(validateAction(s,"p",{type:"hold"}).ok,false);
let practice=applyAction(setup(["p"]),"p",{type:"training",value:true});for(let i=0;i<10;i++)practice=jump(practice,1);
assert.equal(practice.lives,3);assert.equal(practice.over,false);
let one=setup(["p"]),two=setup(["p"]);for(let i=0;i<60;i++){one=tick(one);two=tick(two);}assert.deepEqual(one,two);
console.log("PASS: validation, immutability, deterministic physics, 3-life game over, training, platform generation.");
