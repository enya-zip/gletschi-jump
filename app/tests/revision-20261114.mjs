import assert from 'node:assert/strict';
import {writeFileSync,mkdirSync} from 'node:fs';
const bases=['gletschi'];
for(const base of bases){
 const L=await import('../src/logic.js');let s;const act=a=>{a={seq:s.seq,...a};const before=JSON.stringify(s);assert.equal(L.validateAction(s,'p',a).ok,true,JSON.stringify(a));const n=L.applyAction(s,'p',a);assert.equal(JSON.stringify(s),before,'immutable');s=n;};const start=level=>{s=L.setup(['p']);act({type:'begin',level,now:1});};
 if(base==='parkett'){
  for(let level=1;level<=24;level++){start(level);for(let i=0;i<8&&s.phase!=='final';i++)act({type:'hint'});assert.equal(s.phase,'final');}
  start(2);const area=s.pieces.flat().length;const orig=JSON.stringify(s.pieces);act({type:'cut',piece:0,r:0,axis:'x',line:1});assert.equal(s.pieces.flat().length,area);assert.equal(s.pieces.length,4);act({type:'undo'});assert.equal(JSON.stringify(s.pieces),orig);assert.equal(s.cuts,0);
  assert.equal(L.validateAction(s,'p',{type:'cut',seq:s.seq,piece:0,r:0,axis:'x',line:99}).ok,false);
  start(1);act({type:'place',piece:0,x:0,y:0,r:0});act({type:'undo'});assert.equal(s.placements[0],null);act({type:'pause'});assert.equal(L.validateAction(s,'p',{type:'place',seq:s.seq,piece:0,x:0,y:0,r:0}).ok,false);act({type:'resume'});
  console.log('PASS Meichtry: 24 rooms solvable; cutting conserves area; undo cut/placement; invalid cuts; pause; immutable updates');
 }else if(base==='lonza'){
  const began=performance.now();for(let level=1;level<=30;level++){start(level);assert.equal(s.n,level<=2?3:level<=10?4:5);assert.equal(s.checkpoints.length,level<=2?0:Math.min(4,1+Math.floor(level/6)));for(let i=0;i<30&&s.phase!=='final';i++)act({type:'hint'});assert.equal(s.phase,'final','level '+level);assert.ok(s.checkpoints.every(k=>s.lit.includes(k)));}const ms=performance.now()-began;assert.ok(ms<5000);console.log('PASS Lonza: all 30 levels solvable with required stations, immutable; total generation and solution '+Math.round(ms)+'ms');
 }else{
  s=L.setup(['p']);s={...s,p:{x:s.platforms[1].x,y:s.platforms[1].y+2,vx:0,vy:-80,on:null}};act({type:'hold'});assert.ok(s.queuedHold>0);act({type:'tick',dt:1/60});act({type:'tick',dt:1/60});assert.equal(s.p.on,1);assert.equal(s.holding,true);act({type:'cancel'});assert.equal(s.holding,false);assert.equal(s.queuedHold,0);
  s=L.setup(['p']);s={...s,p:{...s.p,on:null,y:200,vy:20}};act({type:'hold'});act({type:'release'});assert.equal(s.queuedHold,0);
  // Search legal hold durations at each platform, then simulate the exact unchanged physics.
  s=L.setup(['p']);for(let level=0;level<32;level++){
   let success=null;for(let frames=1;frames<=69;frames++){let q=s;const step=a=>q=L.applyAction(q,'p',a);step({type:'hold'});for(let f=0;f<frames;f++)step({type:'tick',dt:1/60});step({type:'release'});for(let f=0;f<150&&(q.highest<=level||q.p.on===null)&&!q.over;f++)step({type:'tick',dt:1/60});if(q.highest>level&&q.p.on!==null&&q.lives===s.lives){success=q;break;}}
   if(!success)console.log(JSON.stringify({level,p:s.p,next:s.platforms.find(p=>p.id===level+1),boost:s.boost,lives:s.lives,platform:s.platforms.find(p=>p.id===level)}));assert.ok(success,'reachable platform '+(level+1));s=success;level=s.highest-1;
  }assert.equal(s.won,true);console.log('PASS Gletschi: pre-landing hold buffer, release and cancel; all 32 platforms reachable using actual physics');
 }
}
