import {setup,validateAction,applyAction} from "./logic.js";
const QA=new URLSearchParams(location.search).has("qa"),apiSuffix=QA?"?qa=1":"";
const $=id=>document.getElementById(id);
const T={
 hold:"GEDRÜCKT HALTEN",release:"JETZT LOSLASSEN",flying:"GLETSCHI FLIEGT!",ready:"BEREIT FÜR DEN SPRUNG",
 hints:["Halten, aufladen, loslassen.","Länger halten = weiter springen.","Die Punkte zeigen deine Flugbahn.","Ziele auf die Mitte für eine Combo."],
 zones:["GLETSCHERSTART","ALPWIESEN","ARVENWALD","GIPFELLICHT"],
 event:{ready:"",jump:"",land:"",perfect:"PERFEKT!",lost:"UPPS!\nNoch einmal hoch.",saved:"GERETTET!\nDein Schild fängt dich auf.",retry:"NOCH EIN VERSUCH!",over:"",crumble:"DER SCHNEE BRICHT!",shield:"SCHNEEBALL-SCHUTZ!",spring:"MURMELTIER-BOOST!",heart:"+1 LEBEN!",gondola:"BONUSFAHRT!\n+150 Punkte",snow:"BRÜCHIGER SCHNEE\nSpring bald weiter.",moving:"DIE PLATTFORM BEWEGT SICH"},
};
function load(key,fallback){try{return JSON.parse(localStorage.getItem((QA?"qa:":"")+key))||fallback;}catch{return fallback;}}
function save(key,value){try{localStorage.setItem((QA?"qa:":"")+key,JSON.stringify(value));}catch{}}
let settings={sound:true,music:true,motion:!matchMedia("(prefers-reduced-motion: reduce)").matches,...load("gletschi:settings",{})};
const previousStats=load('gletschi:stats:v2',{});
let stats={bestHeight:0,bestScore:0,runs:0,perfect:0,last:[],intro:!!previousStats.intro,name:previousStats.name||"",id:previousStats.id||crypto.randomUUID(),...load("gletschi:stats:v3",{})};
const debugMode=new URLSearchParams(location.search).has("debug");
let screen="cover",s=setup(["solo"]),paused=false,training=false,activePointer=null,toastUntil=0,lastEvent=0,lastFrame=0,accumulator=0,frameCount=0,frameTotal=0;
let width=360,height=740,scale=1;
const canvas=$("world"),ctx=canvas.getContext("2d",{alpha:false});
const hero=new Image(),bg=new Image(),ice=new Image();hero.src="./assets/gletschi-3d.webp";bg.src="./assets/glacier-3d.webp";ice.src="./assets/ice-3d.webp";
let audioContext=null,master=null,musicTimer=null,noteIndex=0;
function audioReady(){
 if(!audioContext){try{audioContext=new(window.AudioContext||window.webkitAudioContext)();master=audioContext.createGain();master.gain.value=.38;master.connect(audioContext.destination);}catch{return;}}
 if(audioContext.state==="suspended")audioContext.resume().catch(()=>{});
 if(!musicTimer)musicTimer=setInterval(scheduleMusic,180);
}
function tone(freq,duration=.12,type="sine",gain=.10,at=0,endFreq=0){
 if(!audioContext||!master)return;const now=audioContext.currentTime+at;
 const o=audioContext.createOscillator(),g=audioContext.createGain();o.type=type;o.frequency.setValueAtTime(freq,now);
 if(endFreq)o.frequency.exponentialRampToValueAtTime(endFreq,now+duration);
 g.gain.setValueAtTime(.0001,now);g.gain.exponentialRampToValueAtTime(gain,now+.012);g.gain.exponentialRampToValueAtTime(.0001,now+duration);
 o.connect(g);g.connect(master);o.start(now);o.stop(now+duration+.02);o.onended=()=>{o.disconnect();g.disconnect();};
}
const melody=[0,4,7,12,7,4,2,7,4,0,7,9,7,4,2,-1,0,4,9,12,9,7,4,2,5,9,12,14,12,9,7,-1];
function scheduleMusic(){
 if(!settings.music||screen==="cover"||paused||document.hidden||!audioContext||audioContext.state!=="running")return;
 const n=noteIndex++,phrase=Math.floor(n/32)%6,root=[60,65,67,60,57,65][phrase],step=melody[n%32];
 if(n%2===0&&step>=0){const transpose=phrase===4?-12:0;tone(440*2**((root+step+transpose-69)/12),.24,"triangle",.035);}
 if(n%8===0){tone(440*2**((root-24-69)/12),.65,"sine",.045);tone(440*2**((root+7-69)/12),.34,"sine",.018);}
 if(n%4===2)tone(880,.045,"triangle",.015);
}
function sound(kind){
 if(!settings.sound)return;audioReady();
 if(kind==="jump"){tone(260,.16,"sine",.17,0,650);}
 else if(kind==="perfect"||kind==="heart"||kind==="shield"||kind==="spring"||kind==="gondola"){tone(660,.13,"triangle",.12);tone(830,.18,"triangle",.10,.08);tone(1108,.24,"sine",.10,.16);}
 else if(kind==="lost"||kind==="over"){tone(340,.25,"triangle",.10,0,120);}
 else if(kind==="land"){tone(220,.07,"sine",.08);}
 else if(kind==="click"){tone(530,.06,"sine",.08);}
}
let capture={frames:0,events:[]},runToken=null,startVersion=0;save("gletschi:stats:v3",stats);
function apply(a){if(validateAction(s,"solo",a).ok){if(!training){if(a.type==='tick')capture.frames++;else if(['hold','release','cancel'].includes(a.type))capture.events.push([capture.frames,a.type]);}s=applyAction(s,"solo",a);}}
function setScreen(name){
 if(screen==="game")cancelHold();
 screen=name;for(const id of ["cover","menu","game","result"])$(id).hidden=id!==name;
 if(name==="menu"){updateMenu();paused=false;}
 if(name==="game")resize();
}
function updateMenu(){
 $("menu-best").innerHTML=Math.floor(stats.bestHeight)+' <small>m</small>';
 $("goal").textContent=stats.bestHeight?("NÄCHSTES ZIEL: "+Math.min(1843,(Math.floor(stats.bestHeight/461)+1)*461)+" M"):"AUF GEHT’S!";
 document.body.classList.toggle("reduced",!settings.motion);
}
function showNotice(text){$("notice").textContent=text;$("notice").classList.add("show");setTimeout(()=>$("notice").classList.remove("show"),2700);}
function showToast(text,time=1.7){if(!text)return;$("toast").textContent=text;$("toast").classList.add("show");toastUntil=s.t+time;}
function closeSheet(){if($("sheet").open)$("sheet").close();}
function sheet(title,body,action){
 $("sheet-content").innerHTML="<h2>"+title+"</h2>"+body;
 $("sheet").showModal();
 if(action)action();
}
async function begin(practice=false){
 const version=++startVersion;closeSheet();audioReady();paused=true;runToken=null;
 if(!practice){showNotice('Aufstieg wird vorbereitet …');try{const r=await fetch('/api/start/solo-v3-'+stats.id+apiSuffix,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({playerId:stats.id})});const d=await r.json();if(!r.ok||!d.ok)throw Error(d.error||'Start nicht möglich.');if(version!==startVersion)return;runToken=d.token}catch(e){showNotice('Online-Wertung nicht erreichbar. Du kannst lokal spielen.');}}
 if(version!==startVersion)return;$('notice').classList.remove('show');training=practice;s=setup(['solo']);capture={frames:0,events:[]};if(practice)apply({type:'training',value:true});
 paused=false;lastEvent=s.eventId;accumulator=0;lastFrame=0;setScreen('game');$('skip-training').hidden=!practice;updateHUD();showToast(practice?'DREI SPRÜNGE ZUM ÜBEN':'32 PLATTFORMEN. EIN GIPFEL.',1.5);
}

function openHowto(){
 sheet("SO SPRINGT’S SICH.",'<div class="step"><span>1</span><div><b>Gedrückt halten.</b><p>Halte den grossen Sprungknopf. Der Balken zeigt die Sprungkraft.</p></div></div><div class="step"><span>2</span><div><b>Im richtigen Moment loslassen.</b><p>Je länger du hältst, desto weiter springt Gletschi. Die Richtung zum nächsten Block wählt er selbst.</p></div></div><div class="step"><span>3</span><div><b>Die Mitte treffen.</b><p>Perfekte Landungen bringen eine Combo. Drei Leben, 32 Plattformen, maximal drei Minuten. Präzise Landungen halten deine Combo am Leben.</p></div></div><p class="note">Die Flugbahn zeigt beim Aufladen, wohin dein Sprung führt. Am Computer: Leertaste oder Pfeil nach oben. P oder Escape pausiert.</p><button id="help-train" class="primary">IM TRAINING AUSPROBIEREN ↗</button>',()=>$("help-train").onclick=()=>begin(true));
}
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function openRecords(){sheet('BESTENLISTE.','<p>Höhenmeter, dann Punkte, dann früherer Eintrag. Neuer Gipfelmodus · 2026.</p><div id="board-list" role="status">Wird geladen …</div><button id="refresh-board" class="secondary">Aktualisieren</button>',()=>{$('refresh-board').onclick=openRecords});try{const r=await fetch('/api/leaderboard'+apiSuffix),d=await r.json();if(!r.ok)throw Error();const el=$('board-list');if(!el)return;el.innerHTML=d.records.length?d.records.map((r,i)=>'<div class="record-row"><span>'+ (i+1)+'. '+esc(r.name)+'<small>'+new Date(r.date).toLocaleDateString('de-CH')+'</small></span><b>'+r.floors+' m<br>'+r.score+' Pkt.</b></div>').join(''):'Noch keine Einträge. Dein Aufstieg kann der erste sein.'}catch{if($('board-list'))$('board-list').textContent='Bestenliste nicht erreichbar. Bitte erneut versuchen.'}}
async function saveScore(e){e.preventDefault();const name=$('score-name').value.trim();if(name.length<2)return;stats.name=name;save('gletschi:stats:v3',stats);const button=$('save-score');button.disabled=true;$('save-status').textContent='Aufstieg wird geprüft …';try{if(!runToken)throw Error('Diese Runde wurde offline gestartet. Starte für die Online-Wertung eine neue Runde.');const r=await fetch('/api/submit/solo-v3-'+stats.id+apiSuffix,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({playerId:stats.id,token:runToken,name,...capture})}),d=await r.json();if(!r.ok||!d.ok)throw Error(d.error||'Speichern nicht möglich. Bitte erneut versuchen.');$('save-status').textContent='Gespeichert. Dein bester Aufstieg steht in der Bestenliste.';button.textContent='GESPEICHERT';}catch(e){$('save-status').textContent=e.message;button.disabled=false;button.textContent='ERNEUT SPEICHERN';}}

function pauseGame(){
 if(screen!=="game"||paused)return;cancelHold();paused=true;
 sheet("KURZ DURCHATMEN.",'<p>Dein nächster Sprung wartet. Du stehst gerade bei <b>'+Math.round(s.highest*57.6)+' Höhenmetern</b>.</p><button id="resume" class="primary">WEITERSPRINGEN ↗</button><button id="restart" class="secondary">Neu starten</button><button id="quit" class="text-button">Runde beenden · zum Menü</button>',()=>{
  $("resume").onclick=()=>{closeSheet();paused=false;lastFrame=0;};
  $("restart").onclick=()=>begin(training);
  $("quit").onclick=()=>{closeSheet();setScreen("menu");};
 });
}
function finish(){
 cancelHold();if(training){stats.intro=true;save('gletschi:stats:v3',stats);paused=true;sheet('BEREIT FÜR DEN GIPFEL.','<p>Drei Sprünge geschafft. Jetzt warten bewegte Plattformen, Schneebrücken und die Gipfelroute.</p><button id="training-play" class="primary">SPIELEN</button>',()=>{$('training-play').onclick=()=>begin(false)});return;}
 const h=Math.round(s.highest*57.6),previous=stats.bestHeight,record=h>previous;stats.runs++;stats.bestHeight=Math.max(previous,h);stats.bestScore=Math.max(stats.bestScore,s.score);stats.perfect+=s.perfect;stats.last.unshift({height:h,score:s.score});stats.last.length=Math.min(stats.last.length,4);save('gletschi:stats:v3',stats);
 $('result-title').textContent=s.won?'GIPFEL GESCHAFFT!':record?'NEUER HÖHENREKORD!':'DEIN AUFSTIEG.';
 $('result-height').textContent=h;$('result-score').textContent=s.score;$('result-perfect').textContent=s.perfect;$('result-record').textContent=record?'Neuer Rekord · bisher '+previous+' m':'Dein Rekord: '+stats.bestHeight+' m · '+Math.max(0,stats.bestHeight-h)+' m fehlen.';
 $('score-name').value=stats.name;$('save-status').textContent='Eintrag freiwillig. Dein persönlicher Rekord ist gespeichert.';$('save-score').disabled=false;$('save-score').textContent='HIGHSCORE SPEICHERN';setScreen('result');sound(record?'perfect':'over');
}

function hold(e){
 if(screen!=="game"||paused||s.over||activePointer!==null)return;
 if(e){if(e.button!==undefined&&e.button!==0)return;e.preventDefault();activePointer=e.pointerId;try{$("jump").setPointerCapture(e.pointerId);}catch{}}
 else activePointer="key";
 audioReady();apply({type:"hold"});$("jump").classList.add("charging");
}
function release(e){
 if(activePointer===null)return;
 if(e&&activePointer!==e.pointerId)return;
 if(e)e.preventDefault();activePointer=null;
 if(screen==="game"&&!paused)apply({type:"release"});
 $("jump").classList.remove("charging");
}
function cancelHold(){activePointer=null;apply({type:"cancel"});$("jump").classList.remove("charging");}
$("enter").onclick=()=>{audioReady();sound("click");setScreen("menu");};
$("play").onclick=()=>begin(!stats.intro);$("training").onclick=()=>begin(true);
$("howto").onclick=openHowto;$("records").onclick=openRecords;$("settings").onclick=openSettings;$("settings-top").onclick=openSettings;
$("pause").onclick=pauseGame;$("again").onclick=()=>begin(false);$("back-menu").onclick=()=>setScreen("menu");
$("close-sheet").onclick=()=>{if(training&&s.over){begin(false);return;}closeSheet();if(screen==="game"){paused=false;lastFrame=0;}};
$("sheet").addEventListener("cancel",e=>{if(training&&s.over){e.preventDefault();begin(false);return;}if(screen==="game"){paused=false;lastFrame=0;}});
$("jump").addEventListener("pointerdown",hold);$("jump").addEventListener("pointerup",release);
$("jump").addEventListener("pointercancel",()=>{cancelHold();if(screen==="game")pauseGame();});
$("jump").addEventListener("lostpointercapture",()=>{if(activePointer!==null)cancelHold();});
document.addEventListener("contextmenu",e=>{if(e.target.closest("#app"))e.preventDefault();});
document.addEventListener("keydown",e=>{
 if(e.code==="Space"||e.code==="ArrowUp"){
  if(screen==="game"&&!$("sheet").open){e.preventDefault();if(!e.repeat)hold();}
 }else if((e.code==="Escape"||e.code==="KeyP")&&screen==="game"&&!$("sheet").open){e.preventDefault();pauseGame();}
});
document.addEventListener("keyup",e=>{if((e.code==="Space"||e.code==="ArrowUp")&&activePointer==="key"){e.preventDefault();release();}});
document.addEventListener("visibilitychange",()=>{if(document.hidden&&screen==="game")pauseGame();if(document.hidden&&audioContext)audioContext.suspend().catch(()=>{});});
window.addEventListener("blur",()=>{if(screen==="game")pauseGame();});
$("share").onclick=async()=>{
 const data={title:"Gletschi Jump",text:"Ich bin mit Gletschi "+Math.round(s.highest*57.6)+" Höhenmeter gesprungen. Schaffst du mehr?",url:location.origin+"/"};
 try{if(navigator.share)await navigator.share(data);else{await navigator.clipboard.writeText(data.text+" "+data.url);showNotice("Rekord und Spiellink kopiert.");}}catch(e){if(e.name!=="AbortError")showNotice("Spiellink: "+location.origin);}
};
function resize(){
 const rect=$("app").getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2);
 width=360;scale=rect.width/width;height=rect.height/scale;
 canvas.width=Math.round(rect.width*dpr);canvas.height=Math.round(rect.height*dpr);
 ctx.setTransform(dpr*scale,0,0,dpr*scale,0,0);
}
window.addEventListener("resize",resize);
function sy(y){return height-175-(y-s.camera);}
function target(){return s.platforms.find(p=>p.id===(s.p.on===null?s.highest+1:s.p.on+1));}
function idealCharge(){
 const t=target();if(!t)return .5;const v=s.boost?630:540,dy=t.y-s.p.y;
 const flight=(v+Math.sqrt(Math.max(0,v*v-2000*dy)))/1000;
 return Math.max(0,Math.min(1,(Math.abs(t.x-s.p.x)/flight-20)/320));
}
function updateHUD(){
 $("height").textContent=Math.round(s.highest*57.6);$("score").textContent=s.score+" PUNKTE";
 $("hearts").textContent=training?"∞":"♥".repeat(s.lives)+"♡".repeat(3-s.lives);
 $("hearts").setAttribute("aria-label",training?"Training ohne Lebensverlust":s.lives+" Leben");
 $("zone").textContent=training?"TRAINING "+Math.min(3,s.highest)+"/3":T.zones[Math.min(3,Math.floor(s.highest/8))]+" · "+Math.ceil(Math.max(0,180-s.t))+" s";
 $("buffs").textContent=(s.shield?"◉ SCHUTZ ":"")+(s.boost?"↑ BOOST":"");
 $("charge-fill").style.width=(s.charge*100)+"%";
 $("jump-word").textContent=s.p.on===null?(s.queuedHold>0?"BEI LANDUNG":T.flying):s.holding?T.release:T.hold;
 
 $("hint").textContent=s.highest<3?T.hints[s.highest]:s.holding?"Ziele auf die Mitte der nächsten Plattform.":s.p.on===null?"":"Der Floh will noch höher.";
 const assist=training||s.highest<4;$("sweet-marker").hidden=!assist;$("sweet-marker").style.left=(idealCharge()*100)+"%";
 $("jump").setAttribute("aria-disabled",String(false));
 if(s.eventId!==lastEvent){
  lastEvent=s.eventId;sound(s.event);
  if(T.event[s.event])showToast(T.event[s.event]+(s.event==="perfect"&&s.combo>1?"\n"+s.combo+"× COMBO":""),s.event==="snow"?2.2:1.6);
 }
 if(s.t>toastUntil)$("toast").classList.remove("show");
}
function rounded(x,y,w,h,r,fill,stroke){
 ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}
}
function circle(x,y,r,fill){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();}
function star(x,y,size,color){
 ctx.beginPath();ctx.moveTo(x,y-size);ctx.lineTo(x+size*.3,y-size*.3);ctx.lineTo(x+size,y);ctx.lineTo(x+size*.3,y+size*.3);ctx.lineTo(x,y+size);ctx.lineTo(x-size*.3,y+size*.3);ctx.lineTo(x-size,y);ctx.lineTo(x-size*.3,y-size*.3);ctx.closePath();ctx.fillStyle=color;ctx.fill();
}
function drawBackground(){
 ctx.fillStyle="#8bbace";ctx.fillRect(0,0,width,height);
 if(bg.complete&&bg.naturalWidth){
  const ratio=Math.max(width/bg.width,height/bg.height),w=bg.width*ratio,h=bg.height*ratio;
  ctx.drawImage(bg,(width-w)/2,(height-h)/2,w,h);
 }
 const zone=Math.min(3,Math.floor(s.highest/8));
 const washes=["rgba(19,97,142,.28)","rgba(53,118,71,.24)","rgba(15,61,69,.35)","rgba(163,83,124,.24)"];
 ctx.fillStyle=washes[zone];ctx.fillRect(0,0,width,height);
 const grad=ctx.createLinearGradient(0,0,0,height);grad.addColorStop(0,"rgba(6,41,67,.28)");grad.addColorStop(.45,"rgba(229,249,255,.04)");grad.addColorStop(1,"rgba(4,43,65,.72)");ctx.fillStyle=grad;ctx.fillRect(0,0,width,height);
 // Light snow is deterministic decoration and follows the motion preference.
 for(let i=0;i<24;i++){
  const x=(i*83+Math.sin(i*3.1+(settings.motion?s.t*.3:0))*14+width)%width;
  const y=(i*71+(settings.motion?s.t*(6+i%4):0)+s.camera*.14)%(height+20);
  circle(x,y,i%3===0?1.6:.8,"rgba(236,253,255,.6)");
 }
}
function drawPlatform(p){
 const y=sy(p.y);if(y<-80||y>height+80||p.broken)return;
 const x=p.x,w=p.w,l=x-w/2,shake=p.kind==="crumble"&&p.age>1.1?Math.sin(s.t*40)*1.4:0;
 ctx.save();ctx.translate(shake,0);
 ctx.fillStyle="#06384b33";ctx.beginPath();ctx.ellipse(x,y+36,w*.52,8,0,0,Math.PI*2);ctx.fill();
 if(p.id===s.highest+1){ctx.strokeStyle="#cffaff66";ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(x,y+5,w*.64,14,0,0,Math.PI*2);ctx.stroke();}
 if(ice.complete&&ice.naturalWidth){const ih=w*ice.naturalHeight/ice.naturalWidth;ctx.drawImage(ice,l,y-4,w,ih);if(p.kind==="crumble"){ctx.strokeStyle="#68889a";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x-15,y+1);ctx.lineTo(x+3,y+10);ctx.lineTo(x-4,y+18);ctx.stroke();}if(p.kind==="moving"){ctx.fillStyle="#13445f";ctx.font="bold 9px Arial";ctx.textAlign="center";ctx.fillText("BEWEGT",x,y+14);}if(p.kind==="gondola"){ctx.strokeStyle="#244c61";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,y+8);ctx.lineTo(x,y+45);ctx.stroke();rounded(x-18,y+26,36,27,6,"#d43946");rounded(x-14,y+30,28,12,3,"#beeaf3");}}else if(p.kind==="gondola"){
  ctx.strokeStyle="#284b57";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,y-40);ctx.lineTo(width,y-40);ctx.stroke();ctx.beginPath();ctx.moveTo(x,y-40);ctx.lineTo(x,y+9);ctx.stroke();
  rounded(x-29,y+5,58,48,10,"#d83849","#8c2134");rounded(x-23,y+12,19,20,4,"#b7e8ef");rounded(x+4,y+12,19,20,4,"#b7e8ef");
  ctx.strokeStyle="#76253a";ctx.beginPath();ctx.moveTo(x,y+10);ctx.lineTo(x,y+48);ctx.stroke();
  rounded(l,y-3,w,8,4,"#eaffff","#b8e7f4");star(x,y+42,4,"#fff5d1");
 }else if(p.kind==="roof"){
  ctx.beginPath();ctx.moveTo(l-4,y+23);ctx.lineTo(l+15,y);ctx.lineTo(l+w-15,y);ctx.lineTo(l+w+4,y+23);ctx.closePath();ctx.fillStyle="#8c3f31";ctx.fill();
  rounded(l+9,y-4,w-18,9,5,"#f5ffff","#b8e5ed");
  ctx.strokeStyle="#b96a4c";for(let n=0;n<5;n++){ctx.beginPath();ctx.moveTo(l+12+n*(w-24)/5,y+10);ctx.lineTo(l+7+n*(w-10)/5,y+20);ctx.stroke();}
 }else{
  const g=ctx.createLinearGradient(l,y,l+w,y+40);g.addColorStop(0,p.kind==="moving"?"#65bed9":"#99ddea");g.addColorStop(.45,"#d2f5f7");g.addColorStop(.47,"#5ca8c2");g.addColorStop(1,"#257b9e");
  ctx.beginPath();ctx.moveTo(l,y+3);ctx.lineTo(l+w,y+3);ctx.lineTo(l+w-10,y+27);ctx.lineTo(x+7,y+38);ctx.lineTo(l+9,y+25);ctx.closePath();ctx.fillStyle=g;ctx.fill();
  ctx.beginPath();ctx.moveTo(l+14,y+11);ctx.lineTo(l+23,y+24);ctx.lineTo(x-3,y+18);ctx.strokeStyle="#efffff66";ctx.lineWidth=1.5;ctx.stroke();
  rounded(l-1,y-4,w+2,p.kind==="crumble"?13:9,6,p.kind==="crumble"?"#fff8ec":"#eaffff","#c6eff5");
  if(p.kind==="crumble"){ctx.strokeStyle="#8eafbf";ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(x-20,y-2);ctx.lineTo(x-13,y+4);ctx.lineTo(x-17,y+9);ctx.moveTo(x+15,y-2);ctx.lineTo(x+21,y+4);ctx.stroke();}
  if(p.kind==="moving"){ctx.fillStyle="#095d7b";ctx.font="bold 10px Arial";ctx.textAlign="center";ctx.fillText("‹  ›",x,y+22);}
 }
 if(p.id===s.highest+1){star(x,y-7,4,"#ffe29a");}
 if(p.item&&!p.used){
  const itemY=y-26+Math.sin(s.t*2+p.id)*3;
  if(p.item==="shield"){circle(x,itemY,12,"#cbf7ff88");ctx.strokeStyle="#efffff";ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,itemY,12,0,Math.PI*2);ctx.stroke();star(x,itemY,5,"#ffffff");}
  if(p.item==="heart"){ctx.font="25px Arial";ctx.textAlign="center";ctx.fillStyle="#ed3c55";ctx.fillText("♥",x,itemY+8);}
  if(p.item==="spring"){circle(x-8,itemY-7,5,"#80533b");circle(x+8,itemY-7,5,"#80533b");circle(x,itemY,12,"#b1845c");circle(x-4,itemY-2,2,"#212d34");circle(x+4,itemY-2,2,"#212d34");circle(x,itemY+3,3,"#f2d3a5");}
 }
 ctx.restore();
}
function drawAim(){
 if(!s.holding)return;
 const t=target(),dir=t?Math.sign(t.x-s.p.x)||1:1,vx=dir*(20+s.charge*320),vy=s.boost?630:540;
 for(let i=1;i<=18;i++){const dt=i*.047,x=s.p.x+vx*dt,y=s.p.y+vy*dt-500*dt*dt;if(x<0||x>360)break;circle(x,sy(y)-8,i>15?1.4:2.1,i>15?"#fff2a388":"#f2fcffbb");}
}
function drawHero(){
 const p=s.p,x=p.x,y=sy(p.y),charging=s.holding?s.charge:0,w=64*(1+charging*.10),h=75*(1-charging*.14),face=target()?Math.sign(target().x-p.x)||1:1;
 if(s.shield){ctx.strokeStyle="#ccfaffaa";ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(x,y-h*.52,w*.64,h*.65,0,0,Math.PI*2);ctx.stroke();}
 if(p.on!==null){ctx.fillStyle="#063c5866";ctx.beginPath();ctx.ellipse(x,y+1,19,4,0,0,Math.PI*2);ctx.fill();}
 ctx.save();ctx.translate(x,y);ctx.scale(face,1);
 if(p.on===null&&settings.motion)ctx.rotate(Math.max(-.12,Math.min(.12,p.vy*.0002)));
 if(hero.complete&&hero.naturalWidth){const r=Math.min(w/hero.naturalWidth,h/hero.naturalHeight);ctx.drawImage(hero,-hero.naturalWidth*r/2,-hero.naturalHeight*r,hero.naturalWidth*r,hero.naturalHeight*r);}
 ctx.restore();
 if(s.boost){star(x-29,y-45,5,"#ffd478");star(x+27,y-23,3,"#ffe7b4");}
}
function draw(){
 drawBackground();for(const p of s.platforms)drawPlatform(p);drawAim();drawHero();
 if(training){ctx.fillStyle="#06354caa";ctx.font="bold 9px Arial";ctx.textAlign="left";ctx.fillText("DREI SPRÜNGE ZUM ÜBEN",16,height-126);}
}
function frame(now){
 requestAnimationFrame(frame);
 if(screen!=="game"||paused){lastFrame=now;return;}
 if(!lastFrame)lastFrame=now;
 const delta=Math.min((now-lastFrame)/1000,.1);lastFrame=now;accumulator+=delta;
 while(accumulator>=1/60){apply({type:"tick",dt:1/60});accumulator-=1/60;if(s.over)break;}
 updateHUD();draw();frameCount++;frameTotal+=delta;
 if(debugMode&&frameCount%30===0){$("debug").hidden=false;$("debug").textContent=Math.round(frameCount/frameTotal)+" FPS · "+s.platforms.length+" Plattformen · "+Math.round(s.t)+" s";}
 if(s.over)finish();
}
$('score-form').onsubmit=saveScore;$('skip-training').onclick=()=>{stats.intro=true;save('gletschi:stats:v3',stats);begin(false)};
updateMenu();resize();requestAnimationFrame(frame);
// Only enabled explicitly for deterministic play-testing; no personal data is exposed.
Object.defineProperty(window,"GLETSCHI",{value:Object.freeze({get state(){return structuredClone(s)},get screen(){return screen},get paused(){return paused},get capture(){return structuredClone(capture)},get audio(){return {music:settings.music,effects:settings.sound}},get profile(){return structuredClone(stats)}})});

function openSettings(){
 sheet("DEIN SPIEL.",'<div class="setting-row"><div><b>Spieleffekte</b><small>Sprünge, Landungen und Bonusmomente</small></div><button class="toggle" id="sound-toggle" aria-label="Spieleffekte" aria-pressed="'+settings.sound+'"></button></div><div class="setting-row"><div><b>Musik</b><small>Eine fröhliche Melodie für den Aufstieg</small></div><button class="toggle" id="music-toggle" aria-label="Musik" aria-pressed="'+settings.music+'"></button></div><div class="setting-row"><div><b>Animationen und Effekte</b><small>Schneeflocken und sanfte Animationen</small></div><button class="toggle" id="motion-toggle" aria-label="Animationen und Effekte" aria-pressed="'+settings.motion+'"></button></div><p class="note">Automatische Pause, sobald du das Spiel verlässt. Zum Startbildschirm hinzufügen geht über das Teilen-Menü deines Browsers.</p><a href="https://www.aletscharena.ch/planen-buchen/erlebnisse/familien/gletschi" target="_blank" rel="noopener noreferrer">Gletschis Welt in der Aletsch Arena</a><p class="note">Spielkonzept für die Aletsch Arena. Gletschi und Logo: Aletsch Arena. Spielgrafiken aus der vorhandenen Markenwelt entwickelt.</p>',()=>{
  for(const key of ["sound","music","motion"])$(key+"-toggle").onclick=()=>{settings[key]=!settings[key];$(key+"-toggle").setAttribute("aria-pressed",String(settings[key]));save("gletschi:settings",settings);updateMenu();audioReady();};
 });
}
