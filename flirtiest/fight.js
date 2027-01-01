/* Survival of the Flirtiest: one-on-one fights, seen from the side. Any era can use it:
   valley.fight(H,{at:[x,z],foe:person,name,lv,coach,arm(p,hand),me:{...},crowd:[people],done(win,clean)})
   The day stands still while a fight is on. Hit beats Heavy, Block beats Hit, Heavy beats Block. */
(()=>{
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),lerp=(a,b,t)=>a+(b-a)*t,R=Math.random;
/* wind: time before it lands, on: how long it can land, rec: recovery, reach in meters */
const MOVES={hit:{wind:.15,on:.1,rec:.2,reach:1.72,dmg:7,stun:.34,push:2.6},heavy:{wind:.4,on:.12,rec:.4,reach:2,dmg:17,stun:.55,push:6.5,breaks:1},special:{wind:.3,on:.34,rec:.45,reach:1.75,dmg:30,stun:.8,push:9,dash:9},air:{wind:.08,on:.3,rec:.05,reach:1.6,dmg:10,stun:.42,push:4}};
/* opponents. think: seconds between decisions, block: chance to block your Hit, dodge: chance to deal with your Heavy, combo: most hits in a row,
   slow: how much longer his quick hits take to start than yours, learn: how fast he starts blocking if you only press Hit */
const FOES=[{hp:60,dmg:.65,think:.62,block:.12,dodge:.05,heavy:.45,combo:1,speed:1.9,slow:2.7,learn:.05},{hp:78,dmg:.8,think:.46,block:.32,dodge:.15,heavy:.36,combo:2,speed:2.3,slow:2.2,learn:.12,cap:3},{hp:95,dmg:.95,think:.36,block:.48,dodge:.3,heavy:.34,combo:3,speed:2.6,slow:1.95,learn:.17,cap:3},{hp:205,dmg:1.55,think:.22,block:.7,dodge:.75,heavy:.34,combo:3,speed:3.1,slow:1.75,learn:.3,cap:2,special:1,rage:1}];
const ARENA=2.5,GRAV=19;
let css=0,F=null;
function start(H,o){const T3=H.T3,V=H.V(),el=H.el,K=(...a)=>V.kit.beep(...a),[cx,cz]=o.at;
  if(!css){css=1;const s=document.createElement('style');s.textContent=`
body.cine :is(#info,#mute,#score,.hud){visibility:hidden!important}
#val.cine>:not(canvas):not(#vf):not(#vhurt){visibility:hidden!important}
#vf{position:absolute;inset:0;z-index:6;color:#fff;font-family:Rubik,sans-serif;touch-action:none;user-select:none;-webkit-user-select:none}
#vf .top{position:absolute;left:10px;right:10px;top:10px;display:grid;grid-template-columns:1fr 1fr;gap:12px}#vf .top b{display:block;font:400 16px "Bowlby One",Impact,sans-serif;text-shadow:0 2px 0 #260610;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#vf .top div+div{text-align:right}
#vf .bar{display:block;height:20px;border:3px solid #fff;border-radius:6px;background:#3a0a14;overflow:hidden;position:relative;margin-top:3px}#vf .bar i,#vf .bar u{position:absolute;top:0;bottom:0;transition:width .12s}#vf .bar i{background:#ffce3d}#vf .bar u{background:#e8402c;transition:width .6s .25s}#vf .r i,#vf .r u{right:0}#vf .l i,#vf .l u{left:0}
#vf .pow{height:10px;border-width:2px;margin-top:4px;width:70%}#vf .pow i{background:#4fb6ff}#vf .pow.full i{background:#fff27a}
#vf .say{position:absolute;left:0;right:0;top:25%;text-align:center;font:400 44px/1 "Bowlby One",Impact,sans-serif;color:#ffce3d;-webkit-text-stroke:2px #260610;text-shadow:0 4px 0 #260610;pointer-events:none}
#vf .tip{position:absolute;left:12px;right:12px;bottom:214px;text-align:center;font-weight:700;font-size:16px;text-shadow:0 0 5px #000,0 1px 2px #000;pointer-events:none}
#vf .l3,#vf .r3{position:absolute;bottom:max(18px,env(safe-area-inset-bottom));display:grid;gap:8px}#vf .l3{left:10px;width:150px}#vf .r3{right:10px;grid-template-columns:84px 84px}
#vf .k{height:84px;border-radius:18px;border:4px solid #260610;background:#fbe9cb;color:#260610;font-weight:700;font-size:16px;display:flex;align-items:center;justify-content:center;touch-action:none;padding:0}#vf .k.dn{transform:translateY(3px);filter:brightness(.82)}
#vf .mv{display:grid;grid-template-columns:1fr 1fr;padding:0}#vf .mv svg{width:34px;margin:auto;opacity:.75;pointer-events:none}#vf .mv.a svg:first-child,#vf .mv.b svg:last-child{opacity:1;transform:scale(1.35)}
#vf .hit{background:#e8604c;color:#fff}#vf .heavy{background:#9b2d1f;color:#fff}#vf .block{background:#2f78c4;color:#fff}#vf .special{background:#6a5a60;color:#cbbfc0}#vf .special.full{background:#ffce3d;color:#260610;box-shadow:0 0 18px #ffce3d}
#vf .quit{position:absolute;right:10px;top:84px;min-height:44px;padding:0 14px;border-radius:12px;background:#260610b0;color:#fff;font-size:14px;border:0}
@media(max-width:350px){#vf .r3{grid-template-columns:74px 74px}#vf .l3{width:130px}}`;document.head.append(s)}
  const ui=document.createElement('div');ui.id='vf';const tri=d=>`<svg viewBox="0 0 20 20" aria-hidden="true"><path fill="#260610" d="${d<0?'M15 2v16L3 10z':'M5 2v16l12-8z'}"/></svg>`;
  ui.innerHTML=`<div class="top"><div><b>You</b><span class="bar l"><u></u><i></i></span><span class="bar l pow"><i></i></span></div><div><b></b><span class="bar r"><u></u><i></i></span></div></div><div class="say"></div><div class="tip"></div><button class="quit">Give up</button>
  <div class="l3"><button class="k" data-k="jump">Jump</button><div class="k mv" role="group" aria-label="Move">${tri(-1)}${tri(1)}</div></div><div class="r3"><button class="k heavy" data-k="heavy">Heavy</button><button class="k special" data-k="special">Special</button><button class="k block" data-k="block">Block</button><button class="k hit" data-k="hit">Hit</button></div>`;
  el.append(ui);const q=s=>ui.querySelector(s),bars=ui.querySelectorAll('.bar');ui.querySelectorAll('.top b')[1].textContent=o.name;
  /* stage: the camera stands on the -x side looking +x, so right on screen is +z */
  const y0=Math.max(...[[0,0],[2,0],[-2,0],[0,3],[0,-3],[2,2.5],[2,-2.5]].map(p=>H.ground(cx+p[0],cz+p[1])))+.04,stage=new T3.Group();
  const floor=new T3.Mesh(new T3.CylinderGeometry(6,6.3,1.6,28),new T3.MeshLambertMaterial({color:'#dfc08a'}));floor.position.set(cx,y0-.8,cz);floor.receiveShadow=true;const ring=new T3.Mesh(new T3.RingGeometry(3.1,3.3,40),new T3.MeshBasicMaterial({color:'#a8683c'}));ring.rotation.x=-Math.PI/2;ring.position.set(cx,y0+.015,cz);stage.add(floor,ring);H.scene.add(stage);
  const hid=[],hide=g=>{if(g.visible){g.visible=false;hid.push(g)}};hide(o.foe.g);for(const a of V.an)if(Math.hypot(a.x-cx,a.z-cz)<16)hide(a.g);
  const fans=[];{const near=o.crowd.filter(c=>c!==o.foe&&c.g.visible&&Math.hypot(c.x-cx,c.z-cz)<16);near.forEach((c,i)=>{if(i<9)fans.push({c,x:cx+4.5+(i%2)*.9,z:cz+(i-(Math.min(9,near.length)-1)/2)*.95,p:R()*6});else hide(c.g)})}
  const mk=(k,fur,big,hand,weapon,x,face,prm,wear)=>{const p=H.person(k,fur,big,wear);p.foe=face<0;H.scene.add(p.g);p.g.rotation.order='YXZ';weapon(p,hand);return{p,hand,big,x,y:0,vx:0,vy:0,face,hp:prm.hp,max:prm.hp,dmg:prm.dmg,speed:prm.speed,pow:0,st:'idle',t:0,ph:0,lean:0,mv:0,blk:false,buf:null,bt:0,n:0,pose:{a:-1.3,b:-.7,l:.3}}};
  const A=mk(V.me.k,'#fff3d6',1,1,o.arm,-1.25,1,{hp:o.me.hp,dmg:o.me.dmg,speed:2.9},'#e2452f'),C=FOES[o.lv],B=mk(o.foe.m.k,o.fur||'#7a4f30',o.big||1,0,o.arm,1.25,-1,C,o.wear||'#2c4a86');
  F={A,B,C,t:0,ph:'intro',pt:1.5,stop:0,shake:0,ui,o,tipT:0,clean:true,combo:0,ct:0,ai:{t:.8,plan:'wait',pt:0,seen:null},sparks:[],slow:1,rage:0};
  const say=(t,d=1)=>{q('.say').textContent=t;F.sayT=d},tip=(t,d=1.6)=>{if(!o.coach&&!F.force)return;q('.tip').textContent=t;F.tipT=d};
  const setBar=(e,v)=>e.querySelectorAll('i,u').forEach(x=>x.style.width=v+'%');setBar(bars[0],100);setBar(bars[1],0);setBar(bars[2],100);
  /* ---------- controls ---------- */
  const keys={l:0,r:0,block:0},held=new Map(),mv=q('.mv'),setMv=()=>{mv.classList.toggle('a',!!keys.l);mv.classList.toggle('b',!!keys.r)};
  const press=k=>{if(k==='block')keys.block=1;else{A.buf=k;A.bt=.2}},lift=k=>{if(k==='block')keys.block=0};
  const side=e=>{const r=mv.getBoundingClientRect(),l=e.clientX<r.left+r.width/2;keys.l=+l;keys.r=+!l;setMv()};
  mv.onpointerdown=e=>{e.preventDefault();try{mv.setPointerCapture(e.pointerId)}catch{}held.set(e.pointerId,'mv');side(e)};mv.onpointermove=e=>{if(held.get(e.pointerId)==='mv')side(e)};
  const free=e=>{if(held.get(e.pointerId)==='mv'){held.delete(e.pointerId);keys.l=keys.r=0;setMv()}};for(const n of['pointerup','pointercancel','lostpointercapture'])mv.addEventListener(n,free);
  ui.querySelectorAll('[data-k]').forEach(b=>{const k=b.dataset.k,off=()=>{b.classList.remove('dn');lift(k)};b.onpointerdown=e=>{e.preventDefault();try{b.setPointerCapture(e.pointerId)}catch{}b.classList.add('dn');press(k)};for(const n of['pointerup','pointercancel','lostpointercapture'])b.addEventListener(n,off)});
  const allUp=e=>{if(!e.touches||!e.touches.length){held.clear();keys.l=keys.r=keys.block=0;setMv();ui.querySelectorAll('.dn').forEach(b=>b.classList.remove('dn'))}};
  const KEY={arrowleft:'l',a:'l',arrowright:'r',d:'r',arrowup:'jump',w:'jump',' ':'jump',j:'hit',k:'heavy',l:'block',s:'block',arrowdown:'block',i:'special',u:'special'};
  const kd=e=>{const k=KEY[e.key.toLowerCase()];if(!k)return;e.preventDefault();e.stopPropagation();if(e.repeat)return;k==='l'||k==='r'?keys[k]=1:press(k)},ku=e=>{const k=KEY[e.key.toLowerCase()];if(!k)return;k==='l'||k==='r'?keys[k]=0:lift(k)};
  addEventListener('keydown',kd,true);addEventListener('keyup',ku,true);addEventListener('touchend',allUp,true);addEventListener('touchcancel',allUp,true);addEventListener('blur',allUp);
  q('.quit').onclick=()=>{if(F.ph!=='over')end(false,true)};ui.addEventListener('touchstart',e=>{if(e.cancelable&&!e.target.closest('.quit'))e.preventDefault()},{passive:false});ui.oncontextmenu=e=>e.preventDefault();
  /* ---------- rules ---------- */
  const mv_=f=>{const m=MOVES[f.st];return m&&f===B?{...m,wind:m.wind*(f.st==='hit'||f.st==='air'?C.slow:1.45)}:m};   // his quick hits start slower, so you can see them
  const busy=f=>f.st!=='idle'&&f.st!=='block',gap=()=>Math.abs(A.x-B.x);
  const act=(f,k)=>{if(f.y>.02&&k==='hit')k='air';if(k==='special'){if(f.pow<100)return false;f.pow=0;if(f===B){say('Special! Block!',.7)}K(200,900,.4,'sawtooth',.09)}f.st=k;f.t=0;f.did=false;f.n++;if(f===A)F.spam=k==='hit'?(F.spam||0)+1:0;K(k==='heavy'?180:300,k==='heavy'?90:160,.1,'square',.03);return true};
  const spark=(x,y,c,n)=>{for(let i=0;i<n;i++){const m=new T3.Mesh(new T3.SphereGeometry(.05+R()*.05,5,4),new T3.MeshBasicMaterial({color:c}));m.position.set(cx-.5,y0+y,cz+x);H.scene.add(m);F.sparks.push({m,v:[(R()-.6)*2,R()*3.5,(R()-.5)*6],t:.4+R()*.2})}};
  function land(a,b,k){const m=MOVES[k],me=a===A,mid=(a.x+b.x)/2;a.did=true;
    if(b.st==='block'&&b.face!==a.face&&!m.breaks){if(k==='special')b.hp=Math.max(1,b.hp-m.dmg*a.dmg*.15);a.st='hurt';a.t=0;a.stun=k==='special'?.75:.52;a.vx=-a.face*1.7;if(b===B){F.ai.back=1;F.ai.t=.1}b.vx=-b.face*.5;spark(mid,1.35,'#9fd4ff',5);K(1100,600,.1,'square',.06);if(me)tip('Blocked. Now he hits back! Use Heavy against a block.',2);else{A.pow=Math.min(100,A.pow+10);tip('Blocked. Now hit him back!',1.4)}return}
    const broke=b.st==='block'&&m.breaks,cut=b.st==='heavy'&&b.t<mv_(b).wind;let d=m.dmg*a.dmg*(cut?1.35:1);b.hp=Math.max(0,b.hp-d);b.st='hurt';b.t=0;b.stun=m.stun*(broke?1.25:1);b.vx=a.face*m.push*(b.hp<=0?1.4:1);b.blk=false;if(b.y>.05||m.push>6)b.vy=3.2;
    a.pow=Math.min(100,a.pow+(me?d*1.2*(o.me.pow||1):d*1.2));b.pow=Math.min(100,b.pow+d*.8);F.stop=m.dmg>12?.11:.06;F.shake=m.dmg>12?.16:.07;spark(mid,1.45,m.dmg>12?'#fff27a':'#ffb04a',m.dmg>12?12:6);K(m.dmg>12?150:220,50,.18,'sawtooth',.11);F.cheer=.9;
    if(me){F.combo=F.ct>0?F.combo+1:1;if(C.cap&&k!=='special'&&F.combo%C.cap===0)F.ai.brk=1;F.ct=.95;if(F.combo>1)say(F.combo+' hits',.6);if(cut)say('Counter',.7);else if(broke)say('Guard broken',.8)}else{F.clean=false;F.combo=0;V.hurt=.5}
    if(b.hp<=0){F.ph='ko';F.pt=1.9;F.slow=.28;b.st='down';b.t=0;b.vy=4;say('K.O.',2);K(400,40,1,'sawtooth',.13);a.win=a===A}}
  function move(f,d,g){f.t+=d;const M=mv_(f),onG=f.y<=.001;if(f.bt>0&&(f.bt-=d)<=0)f.buf=null;
    if(f.st==='idle'||f.st==='block'){f.st=f.blk&&onG?'block':'idle';if(onG)f.vx=f.st==='block'?0:f.mv*f.speed*(f.mv===f.face?1:.8);
      if(f.buf==='jump'&&onG){f.vy=6.7;f.y=.01;f.buf=null;K(260,480,.1,'sine',.05)}else if(f.buf&&f.buf!=='jump'){const k=f.buf;f.buf=null;if(!act(f,k)&&f===A)tip('Special needs a full blue bar. Hit and block to fill it.',1.8)}}
    else if(M){if(onG&&!M.dash)f.vx*=Math.pow(.002,d);if(M.dash){f.vx=f.t>M.wind&&f.t<M.wind+M.on&&!f.did?f.face*M.dash:f.vx*Math.pow(.001,d)}if(f.st==='heavy'&&f.t>M.wind-.1&&f.t<M.wind)f.vx=f.face*3.4;
      if(!f.did&&f.t>=M.wind&&f.t<M.wind+M.on&&gap()<M.reach*(1+(f.big-1)*.5)&&(g.x-f.x)*f.face>0&&g.st!=='down'&&!(f.st!=='air'&&g.y>.62)&&g.inv<=0)land(f,g,f.st);
      if(f.t>=M.wind+M.on+M.rec*(f.did?.75:1)||f.st==='air'&&onG&&f.t>.1){f.st='idle';f.t=0}}
    else if(f.st==='hurt'){f.vx*=Math.pow(.01,d);if(f.t>=f.stun){f.st='idle';f.t=0;f.inv=.12;if(f===B&&F.ai.brk){F.ai.brk=0;F.ai.pt=0;f.blk=false;f.face=A.x>=f.x?1:-1;act(f,'hit');f.inv=MOVES.hit.wind*C.slow+.12;f.mad=1;F.ai.chain=C.combo-1;F.ai.t=.5;say('Block!',.5)}}}
    f.inv=Math.max(0,(f.inv||0)-d);if(f.y>0||f.vy>0){f.vy-=GRAV*d;f.y=Math.max(0,f.y+f.vy*d);if(f.y===0)f.vy=0}f.x=clamp(f.x+f.vx*d,-ARENA,ARENA)}
  /* ---------- the opponent ---------- */
  function think(d){const a=F.ai,f=B,D=gap(),C_=F.C,rage=F.rage?.75:1;a.t-=d;a.pt-=d;if(C_.rage&&!F.rage&&B.hp<B.max*.5){F.rage=1;say('He is angry',1);K(120,70,.8,'sawtooth',.1)}
    if(a.pt<=0){f.mv=0;f.blk=false}
    /* answer what the player just started, once per swing */
    if(MOVES[A.st]&&a.seen!==A.n&&A.t>.07&&!busy(f)){a.seen=A.n;if(D<2.5){if(A.st==='hit'||A.st==='air'){if(R()<Math.min(.92,C_.block+C_.learn*Math.max(0,(F.spam||0)-3))){f.blk=true;a.pt=.55+R()*.2;a.t=.4*rage;return}}else if(R()<C_.dodge){if(A.st==='heavy'&&R()<.5&&D<1.7)f.buf='hit';else if(R()<.5)f.buf='jump';else{f.mv=-f.face;a.pt=.45}f.bt=.3;a.t=.5*rage;return}}}
    if(a.back&&!busy(f)){a.back=0;f.blk=false;a.pt=0;f.buf='hit';f.bt=.25;a.chain=C_.combo-1;a.t=C_.think*.8;return}
    if(busy(f)){if(f.st==='hit'&&f.did&&a.chain>0&&f.t>.3&&R()<.5){a.chain--;f.st='idle';f.buf='hit';f.bt=.2}return}
    if(a.t>0)return;a.t=C_.think*rage*(.7+R()*.7);const r=R();
    if(C_.special&&f.pow>=100&&D<3.4&&r<.5){f.buf='special';f.bt=.3;return}
    if(busy(A)&&A.st!=='hurt'&&D<2&&A.t>.3&&r<.75){f.buf='hit';f.bt=.2;a.chain=C_.combo-1;return}
    if(D>1.75){if(r<.82){f.mv=f.face;a.pt=a.t+.1}else if(r<.9&&D<2.6&&C_.combo>1){f.buf='jump';f.bt=.2;f.mv=f.face;a.pt=.5;a.air=1}else{f.mv=-f.face;a.pt=.25}return}
    if(r<C_.heavy){f.buf='heavy';f.bt=.3}else if(r<.84){f.buf='hit';f.bt=.3;a.chain=R()*C_.combo|0}else if(r<.93){f.blk=true;a.pt=.5}else{f.mv=-f.face;a.pt=.35}}
  function step(d){F.t+=d;if(F.sayT>0&&(F.sayT-=d)<=0)q('.say').textContent='';if(F.tipT>0&&(F.tipT-=d)<=0)q('.tip').textContent='';F.ct-=d;F.cheer=Math.max(0,(F.cheer||0)-d);F.shake*=Math.pow(.002,d);V.hurt=Math.max(0,V.hurt-d*2);
    for(const s of F.sparks){s.t-=d;s.v[1]-=9*d;s.m.position.x+=s.v[0]*d;s.m.position.y+=s.v[1]*d;s.m.position.z+=s.v[2]*d;if(s.t<0){H.scene.remove(s.m);s.m.geometry.dispose();s.m.material.dispose()}}F.sparks=F.sparks.filter(s=>s.t>0);
    if(F.ph==='intro'){F.pt-=d;if(F.pt<.55&&!F.fi){F.fi=1;say('Fight!',.8);K(500,900,.3,'square',.07)}if(F.pt<=0)F.ph='go';return}
    if(F.stop>0){F.stop-=d;return}if(F.ph==='ko'){d*=F.slow;F.slow=Math.min(1,F.slow+.012);F.pt-=d;if(F.pt<=0){end(!!A.win);return}}
    if(F.ph==='go'){A.mv=keys.r-keys.l;A.blk=!!keys.block;think(d);if(F.ai.air&&B.y>.35&&B.vy<1){F.ai.air=0;if(gap()<2.2){B.buf='hit';B.bt=.2}}
      if(B.st==='heavy'&&B.t<.06)tip('Heavy coming: jump back, or Hit him first!',1);else if(B.st==='block'&&F.tipT<=0)tip('He is blocking. Use Heavy.',.8);else if(A.pow>=100&&F.tipT<=0)tip('Blue bar full. Press Special!',.9);else if(gap()>1.9&&F.t<6&&F.tipT<=0)tip('Walk right until you can reach him.',.5)}
    else{A.mv=B.mv=0;A.blk=B.blk=false;A.buf=B.buf=null}
    for(const f of[A,B])if(!busy(f)&&f.y<.05&&f.st!=='down')f.face=f===A?(B.x>=A.x?1:-1):(A.x>=B.x?1:-1);
    move(A,d,B);move(B,d,A);{const D=gap(),mn=.95;if(D<mn&&Math.abs(A.y-B.y)<1){const p=(mn-D)/2*(A.x<=B.x?1:-1);A.x=clamp(A.x-p,-ARENA,ARENA);B.x=clamp(B.x+p,-ARENA,ARENA)}}
    const bar=setBar;bar(bars[0],A.hp/A.max*100);bar(bars[1],A.pow);bar(bars[2],B.hp/B.max*100);const full=A.pow>=100;bars[1].classList.toggle('full',full);q('.special').classList.toggle('full',full)}
  /* ---------- drawing ---------- */
  const ease=x=>x*x*(3-2*x);
  function pose(f,d){const p=f.p,w=f.hand,M=mv_(f),P=f.pose;let a=-1.25+Math.sin(F.t*5+f.x)*.05,b=-.9,l=.28,lean=.06,roll=0,spd=14;const walk=Math.abs(f.vx)>.4&&f.y<=.01&&f.st==='idle';
    if(f.st==='block'){a=-2.15;b=-1.5;lean=-.14;l=.38;spd=26}
    else if(M){const pre=f.t<M.wind,k=pre?ease(f.t/M.wind):1;spd=pre?20:45;if(f.st==='hit'){a=pre?-2.5:-.72;lean=pre?-.05:.28;l=pre?.25:.55}else if(f.st==='heavy'){a=pre?-2.4-k*1.2:-.55;b=pre?-2.4:-.3;lean=pre?-.3*k:.5;l=pre?.35:.75}else if(f.st==='special'){a=pre?.5:-.85;lean=pre?-.25:.5;l=pre?.4:.85}else{a=pre?-2.8:-.6;lean=.35;l=.7}}
    else if(f.st==='hurt'){a=-.3;b=.4;lean=-.42;l=.45;spd=30}
    else if(f.st==='down'){a=-2.4;b=-2.2;l=.2;lean=-1.5*Math.min(1,f.t/.5);spd=40}
    else if(F.ph==='ko'&&f.hp>0&&F.pt<1.5){a=-2.9+Math.sin(F.t*9)*.2;b=-2.9;lean=-.05}
    if(f.y>.05&&f.st==='idle'){l=.6;lean=.12}const e=1-Math.exp(-d*spd);P.a+=(a-P.a)*e;P.b+=(b-P.b)*e;P.l+=(l-P.l)*(1-Math.exp(-d*16));f.lean+=(lean-f.lean)*(f.st==='down'?1:e);f.ph+=f.vx*f.face*d*4.2;
    p.hs[w].rotation.set(P.a,0,0);p.hs[1-w].rotation.set(P.b,0,0);const s=walk?Math.sin(f.ph)*.6:P.l;p.l[0].rotation.x=w?s:-s;p.l[1].rotation.x=w?-s:s;
    p.g.position.set(cx,y0+f.y+(f.st==='down'?.18:0)+(walk?Math.abs(Math.sin(f.ph))*.04:0),cz+f.x);p.g.rotation.set(f.lean,f.face>0?0:Math.PI,0);p.head.rotation.x=-f.lean*.6;
    /* wind-up glow, so a heavy can be seen coming */
    const g=p.glow;if(g){if(f.st!=='hit')f.mad=0;const on=(f.st==='heavy'||f.st==='special'||f.mad)&&f.t<M.wind;g.visible=!!on;if(on)g.material.color.set(f.mad?'#ffffff':f.st==='special'?'#7fe0ff':f===B?'#ff4a2a':'#ffd84a')}}
  function draw(d){const c=H.cam();pose(A,d);pose(B,d);for(const s of fans){const up=F.cheer>0||F.ph==='ko';s.c.g.position.set(s.x,y0+(up?Math.abs(Math.sin(F.t*9+s.p))*.16:0),s.z);s.c.g.rotation.set(0,-Math.PI/2,0);s.c.hs?.forEach((h,i)=>h.rotation.set(up&&i?-2.8+Math.sin(F.t*11+s.p+i)*.3:-.1,0,0))}
    const th=Math.tan(c.fov*Math.PI/360)*c.aspect,hw=gap()/2+.95,D=clamp(hw/th,3.1,9),mid=clamp((A.x+B.x)/2,-1.7,1.7);F.cd=lerp(F.cd||D+1.5,D,1-Math.exp(-d*5));F.cm=lerp(F.cm||0,mid,1-Math.exp(-d*6));const half=F.cd*Math.tan(c.fov*Math.PI/360),sh=F.shake;
    c.position.set(cx-F.cd,y0+1.02-half*.03+(R()-.5)*sh,cz+F.cm+(R()-.5)*sh);c.rotation.set(-.02,-Math.PI/2,0);H.paint()}
  function end(win,quit){if(F.ph==='over')return;F.ph='over';for(const n of[['keydown',kd],['keyup',ku]])removeEventListener(n[0],n[1],true);removeEventListener('touchend',allUp,true);removeEventListener('touchcancel',allUp,true);removeEventListener('blur',allUp);
    ui.remove();H.scene.remove(stage,A.p.g,B.p.g);F.sparks.forEach(s=>H.scene.remove(s.m));hid.forEach(g=>g.visible=true);H.cine(null);V.hurt=0;const cl=F.clean,left=B.hp/B.max;F=null;o.done(win,win&&cl,quit,left)}
  window.valley.fighting.press=(k,on)=>{if(k==='l'||k==='r')keys[k]=+on;else if(k==='block'&&!on)keys.block=0;else press(k)};H.cine({step,draw});say('Round 1'.replace('Round 1',o.title||'Ready'),.95);step(0.0001)}
window.valley.fight=start;window.valley.fighting={MOVES,FOES,press:null,get F(){return F}};
})();
