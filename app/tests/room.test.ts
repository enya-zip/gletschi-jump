import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";
async function connect(room:string,id:string){
 const res=await SELF.fetch("https://game.test/ws/"+room,{headers:{Upgrade:"websocket"}});
 expect(res.status).toBe(101);const ws=res.webSocket;if(!ws)throw new Error("Missing socket");ws.accept();
 const frames:any[]=[];ws.addEventListener("message",e=>{try{frames.push(JSON.parse(String(e.data)));}catch{}});
 ws.send(JSON.stringify({type:"join",playerId:id}));
 const next=async(pred:(x:any)=>boolean)=>{for(let i=0;i<150;i++){const hit=frames.find(pred);if(hit)return hit;await scheduler.wait(10);}throw new Error("Timed out");};
 return {ws,frames,next};
}
describe("Gletschi single-player room",()=>{
 it("starts one player, refuses a spectator, and preserves the player's state",async()=>{
  const name="jump-"+crypto.randomUUID().slice(0,8),a=await connect(name,"alice");
  const initial=await a.next(f=>f.type==="state"&&f.status==="playing");
  expect(initial.meta.game).toBe("Gletschi Jump");expect(initial.view.lives).toBe(3);expect(initial.view.score).toBe(0);
  a.frames.length=0;a.ws.send(JSON.stringify({type:"action",action:{type:"hold"}}));
  await a.next(f=>f.type==="state"&&f.view?.holding===true);
  const b=await connect(name,"spectator");await b.next(f=>f.type==="state");
  b.frames.length=0;b.ws.send(JSON.stringify({type:"action",action:{type:"hold"}}));
  expect((await b.next(f=>f.type==="error")).error).toBe("spectators cannot act");
  a.ws.close();const restored=await connect(name,"alice");
  expect((await restored.next(f=>f.type==="state")).view.holding).toBe(true);
  restored.ws.close();b.ws.close();
 });
 it("rejects invalid physics input",async()=>{
  const a=await connect("invalid-"+crypto.randomUUID().slice(0,8),"p");await a.next(f=>f.type==="state");a.frames.length=0;
  a.ws.send(JSON.stringify({type:"action",action:{type:"tick",dt:1000}}));
  expect((await a.next(f=>f.type==="error")).error).toBe("Ungültiger Zeitschritt.");a.ws.close();
 });
});
