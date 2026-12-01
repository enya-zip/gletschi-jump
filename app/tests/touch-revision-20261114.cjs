const {chromium}=require('/usr/local/lib/node_modules/playwright');
const http=require('http'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const bases={gletschi:path.resolve(__dirname,'..')};
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.mp3':'audio/mpeg','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2'};
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});fs.mkdirSync('/home/user/qa-polish',{recursive:true});
 for(const [name,base] of Object.entries(bases)){
  if(process.env.TEST_GAMES&&!process.env.TEST_GAMES.split(',').includes(name))continue;
  const root=base+'/public',L=await import(base+'/src/logic.js');
  const server=http.createServer((req,res)=>{const p=path.join(root,new URL(req.url,'http://x').pathname==='/'?'index.html':decodeURIComponent(new URL(req.url,'http://x').pathname));if(!p.startsWith(root)){res.writeHead(403).end();return;}fs.readFile(p,(e,b)=>{if(e){res.writeHead(404).end();return;}res.setHeader('Content-Type',mime[path.extname(p)]||'application/octet-stream');res.end(b);});});await new Promise(r=>server.listen(0,'127.0.0.1',r));
  for(const [w,h] of [[320,568],[430,932]]){
   const ctx=await browser.newContext({viewport:{width:w,height:h},hasTouch:true,isMobile:true,deviceScaleFactor:1});const page=await ctx.newPage();page.setDefaultTimeout(6000);let state,owner;const errors=[];page.on('pageerror',e=>errors.push(e.message));
   if(['parkett','lonza'].includes(name))await page.routeWebSocket('**/ws/**',ws=>{ws.onMessage(raw=>{if(raw==='__ping'){ws.send('__pong');return;}const m=JSON.parse(raw);if(m.type==='join'){owner=m.playerId;state=L.setup([owner]);}else if(m.type==='reset')state=L.setup([owner]);else if(m.type==='action'){const a={...m.action,now:Date.now()};const v=L.validateAction(state,owner,a);if(!v.ok){ws.send(JSON.stringify({type:'error',error:v.error||'invalid'}));return;}state=L.applyAction(state,owner,a);}ws.send(JSON.stringify({type:'state',view:L.viewFor(state,owner)}));});});
   await page.goto('http://127.0.0.1:'+server.address().port+'/?qa=1');await page.waitForTimeout(150);await page.screenshot({path:`/home/user/qa-polish/${name}-${w}-cover.jpg`,type:'jpeg',quality:68});
   if(['parkett','lonza'].includes(name)){
    await page.locator('#enter').tap();await page.screenshot({path:`/home/user/qa-polish/${name}-${w}-menu.jpg`,type:'jpeg',quality:68});await page.locator('#settings').tap();await page.locator('[data-option="music"]').tap();await page.locator('#settings-done').tap();
    await page.locator('#play').tap();if(name==='parkett'){await page.locator('#grid [data-cell="3"]').tap();await page.locator('#training-play').tap();}else{await page.locator('#skip').tap();}
    await page.waitForFunction(()=>document.querySelectorAll('#grid button').length>0);await page.waitForTimeout(100);
    if(name==='parkett'){
     await page.locator('#rotate').tap();await page.locator('#cut').tap();await page.waitForFunction(()=>document.querySelectorAll('#pieces button').length===3);assert.equal(state.pieces.length,3);await page.locator('#undo').tap();await page.waitForFunction(()=>document.querySelectorAll('#pieces button').length===2);
     for(let round=0;round<3;round++){
      // Tap the far bottom-right square of each piece footprint, not its top-left anchor.
      await page.locator('#grid [data-cell="5"]').tap();await page.waitForFunction(()=>document.querySelectorAll('#grid .wood').length===4);await page.locator('#grid [data-cell="7"]').tap();await page.locator('#retry').waitFor();assert.equal(state.phase,'final');await page.locator('#retry').tap();await page.waitForFunction(()=>document.querySelectorAll('#grid .wood').length===0);
     }
     await page.locator('#pause').tap();await page.locator('#pause-menu').tap();await page.locator('#levels').tap();await page.locator('[data-level="2"]').tap();await page.locator('#play').tap();await page.waitForTimeout(100);
     const rotate=(cells,r)=>{let a=cells.map(c=>c.slice());for(let n=0;n<r;n++)a=a.map(([x,y])=>[-y,x]);const mx=Math.min(...a.map(c=>c[0])),my=Math.min(...a.map(c=>c[1]));return a.map(([x,y])=>[x-mx,y-my]);};
     let solved=state;for(let i=0;i<state.pieces.length;i++)solved=L.applyAction(solved,owner,{type:'hint',seq:solved.seq});
     for(let i=0;i<solved.pieces.length;i++){
      await page.locator(`#pieces [data-piece="${i}"]`).tap();const goal=solved.placements[i];for(let r=0;r<goal.r;r++)await page.locator('#rotate').tap();let placed=false;
      for(const [dx,dy] of rotate(solved.pieces[i],goal.r)){
       const before=state.seq;await page.locator(`#grid [data-cell="${(goal.y+dy)*state.w+goal.x+dx}"]`).tap();await page.waitForTimeout(40);
       if(state.seq!==before&&state.placements[i]?.x===goal.x&&state.placements[i]?.y===goal.y){placed=true;break;}
       if(state.seq!==before){await page.locator('#undo').tap();await page.waitForTimeout(40);await page.locator(`#pieces [data-piece="${i}"]`).tap();for(let r=0;r<goal.r;r++)await page.locator('#rotate').tap();}
      }assert.ok(placed,'touch-place asymmetric piece '+i);
     }assert.equal(state.phase,'final');await page.locator('#retry').tap();await page.waitForTimeout(100);
     console.log('PASS Meichtry asymmetric pieces in level 2 via touch and rotation');
    }else{
     for(let round=0;round<3;round++){
      if(round>0){await page.locator('#pause').tap();await page.locator('#pause-menu').tap();await page.locator('#levels').tap();await page.locator(`[data-level="${round+1}"]`).tap();await page.locator('#play').tap();await page.waitForTimeout(100);}
      for(let i=0;i<30&&state.phase!=='final';i++){await page.locator('#hint').tap();await page.waitForTimeout(25);}assert.equal(state.phase,'final');await page.locator('#retry').tap();await page.waitForTimeout(100);
     }
    }
    await page.locator('#pause').tap();assert.equal(state.phase,'paused');await page.locator('#resume').tap();assert.equal(state.phase,'active');
    await page.screenshot({path:`/home/user/qa-polish/${name}-${w}-game.jpg`,type:'jpeg',quality:72});
    const boxes=await page.locator('button').evaluateAll(es=>es.filter(e=>e.getClientRects().length&&!e.closest('dialog:not([open])')).map(e=>{const r=e.getBoundingClientRect();return{id:e.id,x:r.x,y:r.y,w:r.width,h:r.height};}));assert.ok(boxes.every(b=>b.x>=-1&&b.y>=-1&&b.x+b.w<=w+1&&b.y+b.h<=h+1),JSON.stringify(boxes));
    await page.reload();await page.locator('#enter').tap();await page.locator('#settings').tap();assert.equal(await page.locator('[data-option="music"]').textContent(),'Aus');
    console.log('PASS '+name+' '+w+'x'+h+': cover/menu, 3 complete rounds (local rules/WebSocket fixture), touch, pause/resume/restart, settings reload, layout');
   }else{
    await page.clock.install();await page.clock.pauseAt(new Date());
    await page.route('**/api/start/**',r=>r.fulfill({json:{ok:true,token:'local-test-fixture'}}));
    if(name==='kauwerk'){
     await page.locator('[data-action="enter"]').tap();await page.screenshot({path:`/home/user/qa-polish/${name}-${w}-menu.jpg`,type:'jpeg',quality:68});await page.locator('[data-action="settings"]').tap();await page.locator('[data-setting="music"]').tap();await page.locator('[data-action="close"]').tap();
     await page.locator('[data-action="training"]').tap();
     for(let hit=0;hit<10;hit++){if(await page.locator('#overlay [data-action="start"]').count())break;
      await page.clock.runFor(500);const v=await page.evaluate(()=>window.__qa.get());let at=null;for(let t=Math.max(120,Math.ceil(v.elapsed/16)*16);t<10000;t+=16){const a={type:'drop',elapsed:t,attempt:v.game.attempt};const after=L.applyAction(v.game,'local',a);if(after.last?.quality==='perfect'){at=t+24;break;}}assert.notEqual(at,null);await page.clock.runFor(Math.max(0,at-v.elapsed));await page.locator('[data-action="drop"]').tap();await page.clock.runFor(1600);
     }
     await page.locator('#overlay [data-action="start"]').tap();await page.locator('[data-action="ready"]').tap();
     // Three full failure rounds using genuine touch drops far outside the target.
     for(let round=0;round<3;round++){
      for(let miss=0;miss<3;miss++){
       await page.clock.runFor(550);const v=await page.evaluate(()=>window.__qa.get());let at=null;for(let t=Math.max(120,Math.ceil(v.elapsed/16)*16);t<10000;t+=16){const after=L.applyAction(v.game,'local',{type:'drop',elapsed:t,attempt:v.game.attempt});if(after.lives<v.game.lives){at=t;break;}}assert.notEqual(at,null);await page.clock.runFor(Math.max(0,at-v.elapsed));await page.locator('[data-action="drop"]').tap();await page.clock.runFor(1700);
      }
      assert.equal(await page.evaluate(()=>window.__qa.get().screen),'result');await page.locator('[data-action="start"]').tap();await page.locator('[data-action="ready"]').tap();
     }
     await page.locator('[data-action="pause"]').tap();assert.equal(await page.evaluate(()=>window.__qa.get().paused),true);await page.locator('[data-action="resume"]').tap();
     await page.clock.runFor(2000);await page.screenshot({path:`/home/user/qa-polish/${name}-${w}-game.jpg`,type:'jpeg',quality:72});
     const audio=await page.locator('audio[data-game-music]').evaluate(e=>({src:e.currentSrc||e.src,paused:e.paused}));assert.ok(audio.src.includes('kauwerk-hiphop-20261114'));assert.equal(audio.paused,true);
     await page.reload();await page.locator('[data-action="enter"]').tap();await page.locator('[data-action="settings"]').tap();assert.equal(await page.locator('[data-setting="music"]').getAttribute('aria-checked'),'false');
     console.log('PASS Kauwerk '+w+'x'+h+': 3 training hits, 3 complete losing rounds with touch, pause, restart, new audio resource, independent saved music toggle (API start fixture)');
    }else{
     await page.locator('#enter').tap();await page.screenshot({path:`/home/user/qa-polish/${name}-${w}-menu.jpg`,type:'jpeg',quality:68});await page.locator('#settings').tap();await page.locator('#music-toggle').tap();await page.locator('#close-sheet').tap();await page.locator('#training').tap();
     const cdp=await ctx.newCDPSession(page);
     for(let jump=0;jump<9;jump++){if(await page.evaluate(()=>window.GLETSCHI.state.won))break;
      const v=await page.evaluate(()=>window.GLETSCHI.state);let duration=null,bestDistance=Infinity;
      for(let frames=1;frames<=69;frames++){let q=L.applyAction(v,'solo',{type:'hold'});for(let f=0;f<frames;f++)q=L.applyAction(q,'solo',{type:'tick',dt:1/60});q=L.applyAction(q,'solo',{type:'release'});for(let f=0;f<150&&q.highest<=v.highest;f++)q=L.applyAction(q,'solo',{type:'tick',dt:1/60});if(q.highest>v.highest){const d=Math.abs(q.p.x-q.platforms.find(p=>p.id===q.highest).x);if(d<bestDistance){bestDistance=d;duration=frames*1000/60;}}}
      assert.notEqual(duration,null);const b=await page.locator('#jump').boundingBox(),point={x:b.x+b.width/2,y:b.y+b.height/2,id:1};await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});await page.clock.runFor(duration);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.clock.runFor(1500);
     }
     assert.equal(await page.evaluate(()=>window.GLETSCHI.state.won),true);await page.locator('#training-play').tap();await page.waitForTimeout(100);await page.clock.runFor(100);
     for(let round=0;round<3;round++){
      // Short deliberate misses verify loss, reset and full round completion.
      for(let attempt=0;attempt<12;attempt++){if(await page.evaluate(()=>window.GLETSCHI.state.over))break;const b=await page.locator('#jump').boundingBox();await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2,id:1}]});await page.clock.runFor(1150);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.clock.runFor(1800);}
      if(!await page.evaluate(()=>window.GLETSCHI.state.over))await page.clock.runFor(185000);
      assert.equal(await page.evaluate(()=>window.GLETSCHI.state.over),true);await page.clock.runFor(1200);await page.locator('#again').tap();await page.waitForTimeout(100);await page.clock.runFor(100);
     }
     await page.locator('#pause').tap();assert.equal(await page.evaluate(()=>window.GLETSCHI.paused),true);await page.locator('#resume').tap();await page.clock.runFor(2000);await page.screenshot({path:`/home/user/qa-polish/${name}-${w}-game.jpg`,type:'jpeg',quality:72});
     await page.reload();await page.locator('#enter').tap();await page.locator('#settings').tap();assert.equal(await page.locator('#music-toggle').getAttribute('aria-pressed'),'false');
     console.log('PASS Gletschi '+w+'x'+h+': 3 training jumps, 3 full rounds with CDP touch and accelerated simulation clock, pause, restart, settings reload (API start fixture)');
    }
   }
   assert.deepEqual(errors,[]);await ctx.close();
  }
  await new Promise(r=>server.close(r));
 }
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
