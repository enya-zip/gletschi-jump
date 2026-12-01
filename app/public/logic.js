export const meta = { game: "Gletschi Jump", minPlayers: 1, maxPlayers: 1 };
function random(s){s.seed=(s.seed*1664525+1013904223)>>>0;return s.seed/4294967296;}
function platform(s,i){
  const prev=s.platforms[s.platforms.length-1];
  const base=i===0?95:(prev.base<180?220+random(s)*68:65+random(s)*65);
  const kind=i>0&&i%10===0?"gondola":i>6&&i%7===0?"crumble":i>4&&i%4===0?"moving":i>2&&i%5===0?"roof":"ice";
  return {id:i,base,x:base,y:i===0?0:prev.y+(i<5?96:88+(i%3)*8),w:i<4?114:Math.max(72,108-i*.8),kind,broken:false,age:0,lift:0,
    item:i>0&&i%13===5?"shield":i>0&&i%12===8?"spring":i>0&&i%18===12?"heart":null,used:false};
}
export function setup(players){
  const s={players:[...players],seed:26483,t:0,platforms:[],p:{x:95,y:0,vx:0,vy:0,on:0},highest:0,score:0,combo:0,lives:3,
    shield:false,boost:false,charge:0,holding:false,queuedHold:0,camera:0,maxY:0,over:false,won:false,event:"ready",eventId:0,training:false,jumps:0,perfect:0};
  for(let i=0;i<9;i++)s.platforms.push(platform(s,i));
  return s;
}
export function validateAction(s,id,a){
  if(!s.players.includes(id))return {ok:false,error:"Kein Spieler."};
  if(!a||typeof a!=="object"||Array.isArray(a))return {ok:false,error:"Ungültige Eingabe."};
  if(s.over)return {ok:false,error:"Die Runde ist vorbei."};
  if(a.type==="tick")return Number.isFinite(a.dt)&&a.dt>0&&a.dt<=1/30?{ok:true}:{ok:false,error:"Ungültiger Zeitschritt."};
  if(a.type==="cancel")return {ok:true};
  if(a.type==="training")return s.t===0&&typeof a.value==="boolean"?{ok:true}:{ok:false,error:"Training vor dem Start wählen."};
  if(a.type==="hold")return !s.holding?{ok:true}:{ok:false,error:"Erst landen."};
  if(a.type==="release")return (s.holding&&s.p.on!==null)||s.queuedHold>0?{ok:true}:{ok:false,error:"Zuerst gedrückt halten."};
  return {ok:false,error:"Unbekannte Aktion."};
}
function event(s,name){s.event=name;s.eventId++;}
function recover(s){
  s.combo=0;s.holding=false;s.charge=0;s.queuedHold=0;
  if(s.shield){s.shield=false;event(s,"saved");}
  else if(!s.training){s.lives--;event(s,"lost");}
  else event(s,"retry");
  if(s.lives<=0){s.over=true;event(s,"over");return;}
  const p=s.platforms.find(p=>p.id===s.highest);
  if(p){p.broken=false;p.age=0;p.kind=p.kind==="crumble"?"ice":p.kind;s.p={x:p.x,y:p.y,vx:0,vy:0,on:p.id};}
}
export function applyAction(state,id,a){
  if(!validateAction(state,id,a).ok)return state;
  const s={...state,p:{...state.p},platforms:state.platforms.map(p=>({...p}))};
  if(a.type==="training"){s.training=a.value;return s;}
  if(a.type==="cancel"){s.holding=false;s.charge=0;s.queuedHold=0;return s;}
  if(a.type==="hold"){if(s.p.on===null){s.queuedHold=.2;return s;}s.holding=true;s.charge=0;return s;}
  if(a.type==="release"){
    if(s.p.on===null){s.queuedHold=0;return s;}
    const next=s.platforms.find(p=>p.id===s.p.on+1);
    const dir=next?Math.sign(next.x-s.p.x)||1:1;
    s.p.vx=dir*(20+s.charge*320);s.p.vy=s.boost?630:540;s.boost=false;
    s.p.on=null;s.holding=false;s.charge=0;s.jumps++;event(s,"jump");return s;
  }
  const dt=a.dt;s.t+=dt;s.queuedHold=Math.max(0,(s.queuedHold||0)-dt);if(s.t>=180){s.over=true;event(s,"over");return s;}
  for(const p of s.platforms){
    const oldX=p.x;
    if(p.kind==="moving")p.x=p.base+Math.sin(s.t*(1.1+Math.min(24,p.id)*.015)+p.id)*(14+Math.min(12,p.id*.45));
    if(s.p.on===p.id){
      s.p.x+=p.x-oldX;
      if(p.kind==="gondola"&&p.lift<40){const delta=Math.min(40-p.lift,dt*32);p.y+=delta;p.lift+=delta;s.p.y=p.y;}
      if(p.kind==="crumble"){p.age+=dt;if(p.age>(p.id<15?2.2:1.8)){p.broken=true;s.p.on=null;s.p.vy=0;s.p.vx=0;s.holding=false;s.charge=0;event(s,"crumble");}}
    }
  }
  if(s.holding)s.charge=Math.min(1,s.charge+dt/1.15);
  if(s.p.on===null){
    const oldY=s.p.y;s.p.vy-=1000*dt;s.p.x+=s.p.vx*dt;s.p.y+=s.p.vy*dt;
    if(s.p.vy<0){
      let hit=null;
      for(const p of s.platforms){
        if(!p.broken&&oldY>=p.y-1&&s.p.y<=p.y&&Math.abs(s.p.x-p.x)<=p.w/2+7&&(!hit||p.y>hit.y))hit=p;
      }
      if(hit){
        s.p.y=hit.y;s.p.vx=0;s.p.vy=0;s.p.on=hit.id;if(s.queuedHold>0){s.holding=true;s.charge=0;s.queuedHold=0;}
        const perfect=Math.abs(s.p.x-hit.x)<hit.w*.19;
        if(hit.id>s.highest){
          s.highest=hit.id;s.combo=perfect?s.combo+1:0;s.perfect+=perfect?1:0;
          s.score+=100+(perfect?50+Math.min(s.combo,10)*10:0)+(hit.kind==="gondola"?150:0);
          event(s,perfect?"perfect":"land");
          if(hit.item&&!hit.used){
            hit.used=true;
            if(hit.item==="shield"){s.shield=true;event(s,"shield");}
            if(hit.item==="spring"){s.boost=true;event(s,"spring");}
            if(hit.item==="heart"){s.lives=Math.min(3,s.lives+1);event(s,"heart");}
          }else if(hit.kind==="gondola")event(s,"gondola");
          else if(hit.kind==="crumble")event(s,"snow");
          else if(hit.kind==="moving"&&hit.id===8)event(s,"moving");
        }else event(s,"land");
      }
    }
  }
  s.maxY=Math.max(s.maxY,s.p.y);
  // The camera follows landed progress, so a high jump cannot hide its landing.
  const highest=s.platforms.find(p=>p.id===s.highest);
  s.camera+=(Math.max(0,(highest?.y||0)-80)-s.camera)*Math.min(1,dt*6);
  if(s.p.y<s.camera-180||s.p.x<-70||s.p.x>430)recover(s);
  let last=s.platforms[s.platforms.length-1].id;
  while(last<Math.min(32,s.highest+8)){last++;s.platforms.push(platform(s,last));}
  s.platforms=s.platforms.filter(p=>p.id>=s.highest-3);
  if(s.highest>=(s.training?3:32)){s.over=true;s.won=true;event(s,"summit");}
  return s;
}
export function isGameOver(s){return s.over?{over:true,winner:null,score:s.score,height:Math.round(s.highest*57.6),won:s.won}:{over:false};}
export function viewFor(s,id){return s.players.includes(id)?{...s,yourTurn:true}:null;}
