/* Survival of the Flirtiest: the sperm round. You lead a blue swarm to the egg: shoot the gates, swim through one of each pair, beat the boss.
   index.html calls swarm.run(opts) and gets the result in opts.done({left,lost,kills,t,traits,up}). Between rounds it draws the title backdrop. */
{
const R=Math.random,pick=a=>a[R()*a.length|0],clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
/* ---------- TUNING ---------- */
const TUNE={speed:205,     // how fast the track moves at level 1
  step:.16,                // each level: this much more and tougher reds
  faster:.035,             // each level: this much faster
  crowd:[.8,85,2.3],       // reds scale with your swarm: base, swimmers per extra 1x, most
  fire:.15,                // seconds between volleys
  power:14.5,               // damage a second for a swarm of 10
  grow:.55,                // how much a bigger swarm helps (1 = fully)
  gateCost:[11,15,24,42],   // hits to lift a gate one step: bad traits, minor, solid, major
  redHp:1,bossHp:250};
const PTS={red:1,carrier:8,boss:60,left:1,brave:40,ring:10,legend:400,flawless:250};
/* Forks: the track splits for `len` seconds. reds = share of a normal crowd in each pack, prize = trait level at the end of the risky lane, extra = swimmers that come with it. */
const FORK={len:5,safe:1.7,risky:[1.3,1.5],carrier:[30,58],prize:[5,6],extra:[15,25],triple:.3},WALL=130;
/* The legendary path, offered at the second fork to anyone who made it through the first risky one. Swim through the middle of every ring.
   Miss one and the prize turns into a curse. aim = how far off center still counts (the lane is about 90 wide). */
/* Checkpoints: beat the boss and you can fertilize, or swim on into a harder leg. There is no last one.
   Each leg multiplies how tough the reds are, and the speed, by this much. The pot is only paid if you fertilize. */
const LEG={hard:1.25,fast:1.06,pot:150,bodies:85,rings:12,bite:.3,boss:.85,hit:.6};
const LEGEND={rings:9,aim:8,reds:.8,extra:30,squeeze:15};
/* ---------- TRAIT LADDERS, one per area. Levels 0-2 are bad (worst first), 3-6 good (minor to extreme). Each level holds every trait of that size,
   so a gate shows different ones each time. Her traits and yours are picked more often. ---------- */
const OK=3,TOP=6,AREA=['Strength','Wits','Charm','Health'],HOME={'Thick skull':3,'Eagle eyes':1};let T={},LAD=null,o={};
function ladders(t){T=t;LAD=AREA.map(()=>Array.from({length:8},()=>[]));for(const x of Object.values(t)){const a=x.s.map(Math.abs),st=HOME[x.n]??a.indexOf(Math.max(...a));LAD[st][x.good?x.tier+2:Math.max(0,3-x.tier)].push(x.n)}}
/* the nearest level in this area that has any traits, looking in direction d */
const level=(st,l,d=1)=>{l=clamp(l,0,TOP);while(!LAD[st][l]?.length){l+=d;if(l<0||l>TOP){d=-d;l=clamp(l,0,TOP)}}return l};
const name=(st,l)=>{const a=LAD[st][l],fam=a.filter(n=>o.kin?.includes(n));return fam.length&&R()<.6?pick(fam):pick(a)};
const at=(st,l,d)=>{l=level(st,l,d);return{l,n:name(st,l)}};
const beep=(...a)=>o.beep?.(...a);
/* ---------- SPACE: x is -100..100 across the track, z is distance ahead of the swarm ---------- */
const cv=document.getElementById('game'),c=cv.getContext('2d'),W=400,F=230,FAR=1000;let H=800,sc=1;
function size(){const h=innerHeight,w=Math.min(innerWidth,h*.66),d=Math.min(devicePixelRatio||1,2);cv.style.width=w+'px';cv.style.height=h+'px';cv.width=w*d;cv.height=h*d;sc=w*d/W;H=h*W/w}
addEventListener('resize',size);size();
const top=()=>64*W/cv.clientWidth;   // room for the score and buttons
const K=z=>F/(F+Math.max(z,-90)),HZ=()=>H*.22,PY=()=>H*.79,SX=(x,z)=>200+x*1.72*K(z),SY=z=>HZ()+(PY()-HZ())*K(z);
let G,mom=-1,keys={};
/* mom: what the mother is best at, which changes her round. -1 is nothing in particular. */
const QUIRK=['Her reds are tougher','Her reds dodge','More gates, more reds','A bigger start, a bigger boss'];
const fresh=mode=>({mode,t:0,x:0,tx:0,n:Math.round(o.start||12)+(mom===3?5:0),lv:[null,null,null,null],items:[],b:[],p:[],fl:[],cd:0,i:0,kills:0,shield:o.shield,msg:'',msgT:0,leg:1,lt:0,pot:0,flaws:0,ringN:LEGEND.rings,shake:0,boss:null,dist:0,flash:0,
  v:TUNE.speed*(1+TUNE.faster*((o.level||1)-1))*(1+(o.soft||0)),hard:1+TUNE.step*((o.level||1)-1)})
,mass=()=>G.hard*Math.min(TUNE.crowd[2],TUNE.crowd[0]+G.n/TUNE.crowd[1]);
/* ---------- THE COURSE: [seconds from the start, what arrives] ---------- */
const course=()=>{const a=[[3.5,'gate',0],[7.5,'red',0],[11,'gate',1],[14.2,'fork',0],[22.4,'red',2],[25.4,'gate',3],[28.4,'fork',1],[37,'boss']];
  if(mom===2){a.splice(4,1,[21.6,'gate',2],[23.6,'red',2]);a.splice(-1,0,[35.3,'red',0])}return a};
const plus=s=>({k:'add',v:[6,8,12,16,22][s],hp:0}),times=()=>({k:'mul',v:2,hp:0});
function traitGate(s,good){const st=mom>=0&&R()<.45?mom:R()*4|0;return{k:'trait',st,...at(st,good?Math.min(TOP,OK+(s>2?1:0)+(st===mom&&s>0?1:0)+Math.min(2,G.leg-1)):R()*3|0,good?1:-1),hp:0,hid:s>1&&R()<.3&&!o.scan}}
function gatePair(s){const crowd=s===1&&R()<.75||s===3&&R()<.35?times():plus(s),r=R();
  const pr=s===4?[traitGate(4,1),R()<.5?times():traitGate(3,1)]:r<.68?[traitGate(s,R()<.62),crowd]:[traitGate(s,1),traitGate(s,0)];
  if(pr[0].k==='trait'&&pr[1].k==='trait'&&pr[0].st===pr[1].st){const st=(pr[1].st+1+(R()*3|0))%4;Object.assign(pr[1],{st,...at(st,pr[1].l,pr[1].l<OK?-1:1)})}
  return R()<.5?pr:pr.reverse()}
function redGroup(s){const few=mom===0,n0=Math.round([7,13,20,28][s]*(few?.65:mom===2?.82:1)*mass()),n=Math.min(LEG.bodies,n0),cx=(R()-.5)*90,st=R()*4|0,out=[];
  const hp=(TUNE.redHp*(few?1.35:1)+(s>2?1:0))*n0/n;
  for(let i=0;i<n;i++){const a=i*2.4,r=Math.sqrt(i+1)*8.5;out.push({k:'red',x:clamp(cx+Math.cos(a)*r,-94,94),z:FAR+40+Math.sin(a)*r*1.9,hp,r:6,ph:R()*9,home:13+R()*12})}
  const two=s>1?2:1;for(let i=0;i<two;i++)out.push({k:'red',big:1,st:(st+i)%4,...at((st+i)%4,2-Math.min(2,(s+i)/1.5|0),-1),x:clamp(cx+(i?45:0)*(cx>0?-1:1),-80,80),z:FAR+i*60,hp:[9,18,28,38][s]*(few?1.1:1)*mass(),hp0:[9,18,28,38][s]*(few?1.1:1)*mass(),r:14,ph:R()*9,home:30});
  return out}
/* a pair of gates with a wall between them: you end up on one side, and the other gate closes */
function pair(l,r,z,more){const a={...l,z,side:-1,hit:0,...more},b={...r,z,side:1,hit:0,...more};a.mate=b;b.mate=a;G.items.push(a,b)}
/* reds that fill one lane */
function pack(side,n,z,s,big){const few=mom===0,m=mass();n=Math.max(2,Math.round(n*(few?.65:mom===2?.82:1)*m));const tough=Math.max(1,n/LEG.bodies);n=Math.round(n/tough);   // past a point reds get tougher instead of more numerous
  for(let i=0;i<n;i++){const a=i*2.4,q=Math.sqrt(i+1)*8;G.items.push({k:'red',x:side*clamp(50+Math.cos(a)*q,12,90),z:z+Math.sin(a)*q*2.1,hp:TUNE.redHp*(few?1.35:1)*tough,r:6,ph:R()*9,home:13+R()*10})}
  if(big){const st=R()*4|0,hp=big*(few?1.1:1)*m;G.items.push({k:'red',big:1,st,...at(st,s?0:1,-1),x:side*50,z:z+70,hp,hp0:hp,r:14,ph:R()*9,home:20})}}
/* a fork: a few reds and a small prize on one side, a mob and a big prize on the other */
function fork(s){if(s&&G.open||o.open)return legend();const v=G.v,len=FORK.len*v,rs=R()<.5?-1:1,base=[13,24][s],small=plus(s?2:1);
  const st=mom>=0&&R()<.5?mom:R()*4|0,big=R()<FORK.triple?{k:'mul',v:3,hp:0}:{k:'trait',st,...at(st,FORK.prize[s]),hp:0,extra:FORK.extra[s]};
  G.items.push({k:'wall',z:FAR,len:len+12,fork:1},{k:'sign',z:FAR,side:-rs,safe:1,prize:small},{k:'sign',z:FAR,side:rs,prize:big});
  pack(-rs,base*FORK.safe,FAR+len*.45,s);FORK.risky.forEach((q,i)=>pack(rs,base*q,FAR+len*(.34+i*.3),s,i&&FORK.carrier[s]));
  pair(rs<0?big:small,rs<0?small:big,FAR+len,{fork:1,risky:rs})}
function legend(){const len=FORK.len*G.v,rs=R()<.5?-1:1,small=plus(2),free=[0,1,2,3].filter(a=>G.lv[a]?.l!==7),fresh4=free.filter(a=>!o.found?.includes(LAD[a][7][0])),un=fresh4.length?fresh4:free,st=pick(un.length?un:[0,1,2,3]);
  const big={k:'trait',st,l:7,n:LAD[st][7][0],hp:0,extra:LEGEND.extra,legend:1};
  G.items.push({k:'wall',z:FAR,len:len+12,fork:1,legend:rs},{k:'sign',z:FAR,side:-rs,safe:1,prize:small},{k:'sign',z:FAR,side:rs,legend:1,prize:big});
  const n=G.ringN=Math.min(LEG.rings,LEGEND.rings+G.leg-1);G.missed=0;let hi=R()<.5;for(let i=0;i<n;i++){G.items.push({k:'ring',i,z:FAR+len*(.2+.72*i/(n-1)),x:rs*(hi?60+R()*17:24+R()*17)});if(R()<.85)hi=!hi}
  pack(-rs,24*FORK.safe,FAR+len*.45,1);pack(rs,24*LEGEND.reds,FAR+len*.5,1);G.rings=0;
  pair(rs<0?big:small,rs<0?small:big,FAR+len,{fork:1,risky:rs})}
/* through the ring, or not */
function ring(g){g.done=1;if(G.side!==Math.sign(g.x)||G.missed)return;
  if(Math.abs(G.x-g.x)<=LEGEND.aim){G.rings++;o.pts?.(PTS.ring);beep(420+G.rings*90,520+G.rings*110,.12,'triangle',.09);burst(g.x,6,'#ffce6b',8);if(G.rings===G.ringN){say('Perfect',1.6);G.flash=.7}}
  else{G.missed=1;G.shake=.4;beep(260,60,.5,'sawtooth',.08);say(G.rings?`Missed. ${G.rings} of ${G.ringN}.`:'Missed the first one',2);const p=G.items.find(x=>x.legend&&x.side&&x.k==='trait');if(p){p.extra=0;p.fixed=1;p.pop=1;Object.assign(p,at(p.st,1,-1))}}}
function arrive(kind,s){
  if(kind==='gate'){const [l,r]=gatePair(s);G.items.push({k:'wall',z:FAR-WALL,len:WALL+12});pair(l,r,FAR)}
  else if(kind==='fork')fork(s)
  else if(kind==='red')G.items.push(...redGroup(s));
  else{const st=R()*4|0,{l,n:nm}=at(st,0,1),hp=(TUNE.bossHp+G.n*1.9)*G.hard*Math.pow(LEG.boss,G.leg-1)*(mom===3?1.2:1);G.boss={k:'red',boss:1,big:1,n:nm,st,l,x:0,z:FAR,hp,hp0:hp,r:40,ph:0,home:20};G.items.push(G.boss);say(nm+' is guarding the egg',2.4);beep(90,60,.8,'sawtooth',.07)}}
const say=(m,t=1.5,low)=>{G.msg=m;G.msgT=t;G.low=low},float=(x,z,s,col)=>G.fl.push({x,z,s,col,l:1.1});
const burst=(x,z,col,n)=>{const X=SX(x,z),Y=SY(z),k=K(z);for(let i=0;i<n&&G.p.length<150;i++){const a=R()*6.28,v=(40+R()*150)*k;G.p.push({x:X,y:Y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,l:.35+R()*.3,col,r:(2+R()*4)*k+1})}};
const radius=()=>{const a=Math.min(46,7+Math.sqrt(G.n)*4.3);return a+(Math.min(a,LEGEND.squeeze)-a)*(G.tight||0)};   // the swarm bunches up on the legendary path
const cost=g=>g.k==='add'?4:g.k==='mul'?60:TUNE.gateCost[g.l<OK?0:Math.min(3,g.l-OK+1)]*(1+G.n/90);
function hurt(n){G.touched=1;G.n=Math.max(0,G.n-n)}
/* a bad trait sticks: an area you have drops a step, an empty one goes bad */
function stick(st,g){const a=G.lv[st];G.lv[st]=!a||a.l<OK&&g.l<a.l?{l:g.l,n:g.n}:a.l>=OK?at(st,a.l-1,-1):a;
  say(a&&a.l>=OK?`${a.n} is now ${G.lv[st].n}`:`${G.lv[st].n} stuck to you`,1.8);G.shake=.4;beep(240,70,.35,'sawtooth',.07)}
function take(g){g.hid=false;if(g.fork&&g.side===g.risky&&!g.fixed){G.open=1;o.pts?.(g.legend?PTS.legend:PTS.brave);if(g.extra){G.n+=g.extra;float(G.x,0,'+'+g.extra,'#1f7bf2')}else float(G.x,40,'Brave','#a8560a')}
  if(g.k==='add'){G.n+=g.v;float(G.x,0,'+'+g.v,'#1f7bf2')}else if(g.k==='mul'){const n=G.n;G.n=Math.round(G.n*g.v);float(G.x,0,'+'+Math.round(G.n-n),'#1f7bf2')}
  else if(g.l<OK){stick(g.st,g);return}
  else{const a=G.lv[g.st];if(a&&a.l>=TOP&&g.l<=a.l){G.n+=15;say('Cannot get better. +15',1.5)}else{G.lv[g.st]=!a||a.l<g.l?{l:g.l,n:g.n}:at(g.st,a.l+1);say(G.lv[g.st].n,1.5)}}
  G.n=Math.min(300,G.n);G.flash=.5;beep(420,900,.22,'triangle',.1)}
function shot(g,d){g.hit=1;
  if(g.k==='red'){g.hp-=d;if(g.hp<=0){g.dead=1;G.kills++;o.pts?.(g.boss?PTS.boss:g.big?PTS.carrier:PTS.red);burst(g.x,g.z,'#e0202f',g.boss?60:g.big?18:5);beep(g.big?160:220,60,g.boss?.7:.1,'triangle',g.big?.1:.04);
      if(g.boss){G.shake=.6;checkpoint();for(const o of G.items)if(o.k==='red'&&!o.dead){o.dead=1;burst(o.x,o.z,'#e0202f',4)}}else if(g.big)float(g.x,g.z,'Gone','#8a0f1c')}return}
  if(g.fixed||g.k==='trait'&&g.l>=TOP)return;
  g.hp+=d;const k=cost(g);if(g.hp>=k){g.hp=Math.min(g.hp-k,k*.5);
    if(g.k==='add')g.v=Math.min(g.v+1,40);else if(g.k==='mul'){if(g.v<3){g.v=3;beep(500,800,.12,'triangle',.07)}}
    else{Object.assign(g,at(g.st,g.l+1));g.pop=1;g.hid=false;beep(380+g.l*70,620+g.l*90,.14,'triangle',.08);burst(g.side*48,g.z,g.l>=OK?'#12a07c':'#ff9440',10)}}}
/* the boss is down: bank it or keep going */
function checkpoint(){G.done=G.leg;G.pot+=LEG.pot*G.leg;G.clean=!G.touched;if(G.clean){G.flaws++;G.pot+=PTS.flawless}G.mode='wait';G.dt=0;G.b=[];say(G.leg>1?`Checkpoint ${G.leg}`:'You reached the egg',1.4)}
function choose(more){if(G.mode!=='choice')return;
  if(!more){G.mode='dive';G.dt=0;say('The egg is yours',2);return}
  G.leg++;G.lt=0;G.i=0;G.hard*=LEG.hard;G.v*=LEG.fast;G.course=course();G.items=[];G.boss=G.wall=null;G.side=0;G.open=G.touched=0;G.mode='play';px=null;say(`Leg ${G.leg}. Faster and meaner.`,2);beep(300,900,.4,'triangle',.08)}
function step(d){
  G.t+=d;G.msgT-=d;G.shake=Math.max(0,G.shake-d);G.flash=Math.max(0,G.flash-d*2);
  for(const p of G.p){p.x+=p.vx*d;p.y+=p.vy*d;p.l-=d}G.p=G.p.filter(p=>p.l>0);for(const f of G.fl)f.l-=d;G.fl=G.fl.filter(f=>f.l>0);
  if(G.mode==='demo'){G.dist+=G.v*d;G.x=Math.sin(G.t*.8)*40;return}
  if(G.mode==='done'||G.mode==='choice')return;
  if(G.mode==='wait'){G.dt+=d;G.dist+=G.v*d*.4;if(G.dt>.9){if(o.choice){G.mode='choice';o.choice({leg:G.leg,pot:G.pot,clean:G.clean,left:Math.floor(G.n),traits:G.lv.filter(Boolean).map(a=>a.n),hard:LEG.hard,fast:LEG.fast},choose)}else{G.mode='choice';choose(false)}}return}
  G.lt+=d;
  if(G.mode==='dive'||G.mode==='lost'){G.dt+=d;G.dist+=G.v*d*(G.mode==='dive'?2.2:0);G.x+=(0-G.x)*d*3;if(G.mode==='lost'&&G.killer)G.killer.z+=d*260;if(G.dt>2)finish();return}
  const hold=G.boss&&!G.boss.dead&&G.boss.z<330,v=G.v;if(!hold)G.dist+=v*d;
  const C=G.course;while(G.i<C.length&&G.lt>=C[G.i][0]-FAR/v){arrive(C[G.i][1],C[G.i][2]);G.i++}
  const kd=(keys.ArrowRight||keys.d?1:0)-(keys.ArrowLeft||keys.a?1:0);if(kd)G.tx=clamp(G.tx+kd*230*d,-84,84);
  G.x+=clamp(G.tx-G.x,-420*(o.turn||1)*d,420*(o.turn||1)*d);
  const rad=radius();G.cd-=d;G.tight=clamp((G.tight||0)+(G.wall?.legend&&G.side===G.wall.legend?d*3:-d*3),0,1);
  /* between walls you are on one side and stay there until the gate */
  const w=G.items.find(g=>g.k==='wall'&&g.z<=14&&g.z+g.len>0);if(w!==G.wall){G.wall=w;G.side=w?(G.x<0?-1:1):0}
  if(w){const lo=Math.min(40,rad*.8+8),hi=Math.max(lo,86-rad*.4),f=x=>G.side*clamp(x*G.side,lo,hi);G.tx=f(G.tx);G.x+=clamp(f(G.x)-G.x,-500*d,500*d)}
  if(o.first&&!G.told&&G.items.some(g=>g.side&&g.z<640)){G.told=1;say('Pick one gate',1.8,1)}
  if(G.cd<=0){const rate=TUNE.fire/(o.rate||1);G.cd=Math.max(G.cd+rate,0);const m=Math.min(7,1+Math.floor(G.n/9)),dm=TUNE.power*Math.pow(G.n/10,TUNE.grow)*TUNE.fire/m;
    for(let i=0;i<m;i++)G.b.push({x:G.x+(m>1?(i/(m-1)-.5)*rad*1.5:0),z:12,d:dm,vx:o.shaky?(R()-.5)*60:0});if(G.b.length%3===0)beep(560,260,.05,'square',.012)}
  for(const b of G.b){b.z+=920*d;b.x+=b.vx*d}
  /* move things */
  G.add=[];
  for(const g of G.items){g.ph+=d;g.hit=Math.max(0,(g.hit||0)-d*7);g.pop=Math.max(0,(g.pop||0)-d*3);
    if(g.boss){g.z-=(g.z>330?v:27)*d;if(g.z<330&&(g.call=(g.call??1)-d)<0){g.call=2.1;const m=Math.round(4*mass());for(let j=0;j<m;j++)G.add.push({k:'red',x:clamp(g.x+(j%2?1:-1)*(30+R()*55),-94,94),z:g.z+20+R()*60,hp:1,r:6,ph:R()*9,home:26})}}else g.z-=v*(g.k==='red'?1.12:1)*d;
    if(g.k==='red'&&g.z<520){const dx=g.lane&&g.lane!==(G.side||(G.x<0?-1:1))?0:G.x-g.x;   // no chasing through a wall
      g.x+=clamp(dx,-g.home*d*1.8,g.home*d*1.8);if(mom===1&&!g.boss)g.x=clamp(g.x+Math.cos(g.ph*3.4)*52*d,-94,94)}
    if(g.k==='red'&&!g.boss){const w=G.items.find(w=>w.k==='wall'&&g.z>w.z&&g.z<w.z+w.len);g.lane=w?g.lane||(g.x<0?-1:1):0;if(w)g.x=g.lane*clamp(g.x*g.lane,10,92)}
    if(g.k==='sign'&&!g.said&&g.safe&&g.z<620){g.said=1;say(G.items.some(x=>x.k==='sign'&&x.legend)?'Safe or legendary?':'Safe or risky?',1.8,1)}}
  G.items.push(...G.add);
  /* bullets: nearest thing first */
  const tg=G.items.filter(g=>g.k!=='wall'&&g.k!=='sign'&&g.k!=='ring'&&!g.dead&&!g.done&&g.z>0&&g.z<720).sort((a,b)=>a.z-b.z);
  for(const b of G.b){const z0=b.z-920*d-8;for(const g of tg){if(g.dead||g.z>b.z+4)continue;if(g.z<z0-14)continue;if(g.k==='red'?Math.abs(b.x-g.x)<g.r+3.5:(g.side<0?b.x<0:b.x>=0)){b.dead=1;shot(g,b.d);break}}if(G.mode!=='play')return}
  G.b=G.b.filter(b=>!b.dead&&b.z<740);
  /* contact */
  for(const g of G.items){if(g.dead||g.done||g.k==='wall'||g.k==='sign')continue;if(g.k==='ring'){if(g.z<=4)ring(g);continue}
    if(G.side&&g.lane===-G.side){if(g.z<-70)g.dead=1;continue}   // other side of the wall
    if(g.k==='red'){if(g.boss){if(g.z<42){g.z=42;hurt(d*9*(1+LEG.bite*(G.leg-1)));if(R()<d*9)burst(G.x,8,'#1f7bf2',3);if(!g.warn){g.warn=1;say('He is eating your swimmers')}}}
      else if(g.big?g.z<8:(g.z<8&&Math.abs(g.x-G.x)<rad+9)){g.dead=1;burst(g.x,4,'#1f7bf2',6);
        if(G.shield){G.shield=0;G.touched=1;say('Shield gone');G.flash=1;beep(900,120,.4,'sawtooth',.06);for(const o of G.items)if(o.k==='red'&&!o.boss&&o.z<260){o.dead=1;burst(o.x,o.z,'#e0202f',4)}}
        else{hurt((g.big?Math.ceil(g.hp*.35):Math.ceil(g.hp/2))*(1+LEG.hit*(G.leg-1)));if(g.big)stick(g.st,g);else beep(150,80,.08,'triangle',.06)}
        if(G.n<1)G.killer=g}
      else if(g.z<-70)g.dead=1}
    else if(g.z<=6){g.done=1;if((G.side||(G.x<0?-1:1))===g.side)take(g)}}
  if(G.n<1){G.n=0;G.killer??=G.boss;if(!G.killer.big){G.killer.big=1;G.killer.r=14;G.killer.st=R()*4|0;Object.assign(G.killer,at(G.killer.st,1,-1))}G.killer.dead=0;G.killer.z=20;G.mode='lost';G.dt=0;say('A red got there first',2);beep(300,50,.9,'sawtooth',.08)}
  G.items=G.items.filter(g=>!(g.dead&&g!==G.killer)&&g.z+(g.len||0)>-80)}
/* ---------- THE SON ---------- */
function finish(){const lost=G.mode==='lost';G.mode='done';let up=null;
  if(lost){const k=G.killer;G.lv=G.lv.map((a,st)=>a&&(a.l>=OK?at(st,a.l-1,-1):a));G.lv[k.st]={l:k.l,n:k.n}}
  else if(G.n>=60){const q=G.lv.map((a,st)=>[a?a.l:-1,st]).filter(x=>x[0]<TOP).sort((a,b)=>b[0]-a[0])[0];if(q){up=at(q[1],Math.max(OK,q[0]+1));G.lv[q[1]]=up}}
  const left=Math.floor(G.n);if(!lost)o.pts?.(G.pot);o.pts?.(left*PTS.left);
  if(!G.lv.some(Boolean)){const st=R()*4|0;G.lv[st]=at(st,OK)}
  o.done?.({lost,left,kills:G.kills,t:G.t,traits:G.lv.filter(Boolean).map(a=>a.n),up:up&&up.n,deep:G.done||0,pot:G.pot,flaws:G.flaws,rings:G.rings,ringN:G.ringN,missed:G.missed})}
/* ---------- DRAWING ---------- */
const SP={};
function sprite(col,dark,faceOn){const s=document.createElement('canvas');s.width=s.height=96;const q=s.getContext('2d');q.translate(48,48);
  q.fillStyle=dark;q.beginPath();q.ellipse(0,2,26,38,0,0,7);q.fill();q.fillStyle=col;q.beginPath();q.ellipse(0,-1,24,35,0,0,7);q.fill();
  q.fillStyle='#ffffff66';q.beginPath();q.ellipse(-10,-17,8,12,.5,0,7);q.fill();
  if(faceOn){q.fillStyle='#fff';for(const x of[-11,11]){q.beginPath();q.arc(x,6,9.5,0,7);q.fill()}q.fillStyle='#2c0a12';for(const x of[-10,10]){q.beginPath();q.arc(x,9,4.6,0,7);q.fill()}
    q.strokeStyle='#2c0a12';q.lineWidth=5;q.lineCap='round';q.beginPath();q.moveTo(-21,-8);q.lineTo(-5,0);q.moveTo(21,-8);q.lineTo(5,0);q.stroke();q.lineWidth=4;q.beginPath();q.arc(0,28,7,3.6,5.8);q.stroke()}
  return s}
SP.b=sprite('#3d95ff','#0f4fb0');SP.r=sprite('#f5404c','#8a0f1c',1);SP.w=sprite('#fff','#ffb9bd',1);
function swimmer(img,x,y,r,ph,tail,col){ // tail: +1 trails toward you, -1 away
  c.strokeStyle=col;c.lineCap='round';let lx=x,ly=y+tail*r*.7;for(let i=1;i<=6;i++){const X=x+Math.sin(ph*14-i*1)*r*.1*i,Y=y+tail*r*(.7+i*.36);c.lineWidth=Math.max(1,r*.5*(1-i/8));c.beginPath();c.moveTo(lx,ly);c.lineTo(X,Y);c.stroke();lx=X;ly=Y}const s=r*2.7;c.drawImage(img,x-s/2,y-s/2,s,s)}
function txt(s,x,y,px,fill,stroke,max,font='"Bowlby One",Impact,sans-serif'){c.font=`400 ${px}px ${font}`;c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';if(max){const w=c.measureText(s).width;if(w>max)c.font=`400 ${px*max/w}px ${font}`}if(stroke){c.lineWidth=Math.max(3,px*.24);c.strokeStyle=stroke;c.strokeText(s,x,y)}c.fillStyle=fill;c.fillText(s,x,y)}
/* the wall between lanes, seen from above and behind */
function wall(w){const a=Math.max(w.z,-85),b=Math.min(w.z+w.len,1500);if(b<=a)return;const wd=6,pts=[];for(let z=a;z<b;z+=z<350?24:90)pts.push(z);pts.push(b);const up=z=>SY(z)-(33+5*Math.sin((z+G.dist)*.07))*K(z),e=(z,s,q)=>[SX(s*wd*q*(1+.18*Math.sin((z+G.dist)*.07)),z)];
  const ribbon=(q,top,col)=>{c.fillStyle=col;c.beginPath();pts.forEach(z=>c.lineTo(e(z,-1,q)[0],top(z)));[...pts].reverse().forEach(z=>c.lineTo(e(z,1,q)[0],top(z)));c.fill()};
  c.fillStyle='#a8324c';c.beginPath();c.moveTo(SX(-wd*1.5,a),SY(a)+3*K(a));pts.forEach(z=>c.lineTo(e(z,-1,1)[0],up(z)));[...pts].reverse().forEach(z=>c.lineTo(e(z,1,1)[0],up(z)));c.lineTo(SX(wd*1.5,a),SY(a)+3*K(a));c.fill();ribbon(1,up,'#f08a92');ribbon(.45,z=>up(z)-2*K(z),'#ffd2ca');
  if(w.z>-60){const k=K(a),x=SX(0,a),y=SY(a);c.fillStyle='#a8324c';c.beginPath();c.moveTo(x-19*k,y+5*k);c.quadraticCurveTo(x-13*k,y-30*k,x-13*k,y-38*k);c.arc(x,y-38*k,13*k,Math.PI,0);c.quadraticCurveTo(x+13*k,y-30*k,x+19*k,y+5*k);c.fill();c.fillStyle='#f08a92';c.beginPath();c.arc(x,y-38*k,11*k,0,7);c.fill();c.fillStyle='#ffe2dc';c.beginPath();c.ellipse(x-3*k,y-43*k,5*k,3.4*k,-.4,0,7);c.fill()}}
/* the board over each lane of a fork */
function hoop(g){if(G.missed||g.done)return;const k=K(g.z),x=SX(g.x,g.z),y=SY(g.z)-22*k,next=g.i===G.rings,a=(LEGEND.aim+5)*1.72*k;
  c.lineWidth=(next?9:6)*k+1;c.strokeStyle='#7a3d00';c.beginPath();c.ellipse(x,y,a+2*k,26*k,0,0,7);c.stroke();c.lineWidth=(next?6:3.5)*k;c.strokeStyle=next?'#fff3c8':'#ffb52e';c.beginPath();c.ellipse(x,y,a,25*k,0,0,7);c.stroke()}
function sign(g){const k=K(g.z),x0=SX(g.side<0?-98:5,g.z),x1=SX(g.side<0?-5:98,g.z),w=x1-x0,m=(x0+x1)/2,y1=SY(g.z),h=190*k,y0=y1-h,p=g.prize,me=(G.side||(G.x<0?-1:1))===g.side;
  for(const x of[x0+10*k,x1-10*k]){c.strokeStyle='#b03a54';c.lineWidth=13*k;c.lineCap='round';c.beginPath();c.moveTo(x,y0+60*k);c.lineTo(x,y1);c.stroke();c.strokeStyle='#f29a9e';c.lineWidth=6*k;c.beginPath();c.moveTo(x-1.5*k,y0+60*k);c.lineTo(x-1.5*k,y1-2*k);c.stroke()}
  c.fillStyle=g.safe?'#1f7bf2':g.legend?'#5a2a86':'#b3121f';c.beginPath();c.roundRect(x0,y0,w,(p.extra?136:112)*k,10*k);c.fill();c.strokeStyle=me&&g.z<700?'#ffce6b':'#fff';c.lineWidth=(me&&g.z<700?8:4)*k;c.stroke();
  txt(g.safe?'SAFE':g.legend?'LEGENDARY':'RISKY',m,y0+24*k,31*k,'#fff','#0004',w*.9);
  if(g.legend)txt(`${G.ringN} rings. Miss none.`,m,y0+55*k,19*k,'#fff',null,w*.9,'Rubik,sans-serif');const n=g.legend?0:g.safe?2:5,q=16*k;for(let i=0;i<n;i++)c.drawImage(SP.r,m+(i-(n-1)/2)*q*1.15-q*.65,y0+42*k,q*1.3,q*1.3);
  txt(o.blind&&g.z>300?'~~~~~':p.k==='add'?'+'+p.v:p.k==='mul'?'x'+p.v:p.n,m,y0+87*k,27*k,g.safe?'#fff':'#ffce6b','#0005',w*.9);if(p.extra)txt('and +'+p.extra,m,y0+117*k,24*k,'#ffce6b','#0005',w*.9)}
function gate(g){const k=K(g.z),x0=SX(g.side<0?-97:3,g.z),x1=SX(g.side<0?-3:97,g.z),y1=SY(g.z)+10*k,h=128*k*(1+g.pop*.12),y0=y1-h,w=x1-x0,m=(x0+x1)/2;
  const shut=G.side&&g.side!==G.side&&G.wall&&g.z<G.wall.z+G.wall.len,here=!shut&&g.z<560&&(G.side||(G.x<0?-1:1))===g.side;
  if(shut){c.globalAlpha=.8;c.fillStyle='#4a3a40';c.beginPath();c.roundRect(x0,y0,w,h,10*k);c.fill();c.strokeStyle='#8d7c80';c.lineWidth=5*k;c.stroke();c.lineWidth=9*k;c.lineCap='round';c.beginPath();c.moveTo(x0+18*k,y0+16*k);c.lineTo(x1-18*k,y1-16*k);c.moveTo(x1-18*k,y0+16*k);c.lineTo(x0+18*k,y1-16*k);c.stroke();c.globalAlpha=1;txt('Closed',m,(y0+y1)/2,34*k,'#fff','#2c2226',w*.9);return}
  const bad=g.k==='trait'&&g.l<OK&&!g.hid,col=g.hid?'#6d4a9c':bad?'#e0202f':g.l>TOP?'#7a3fb5':g.k==='trait'?'#0e9a76':'#1f7bf2';
  c.globalAlpha=.84;c.fillStyle=col;c.beginPath();c.roundRect(x0,y0,w,h,10*k);c.fill();c.globalAlpha=1;
  if(g.hit>0){c.fillStyle=`rgba(255,255,255,${g.hit*.28})`;c.fill()}
  c.strokeStyle=here?'#ffce6b':'#fff';c.lineWidth=(here?11:5)*k;c.stroke();
  if(g.side>0&&!g.fork&&g.z>WALL){const q=20*k,ox=SX(0,g.z),oy=(y0+y1)/2;c.fillStyle='#260610';c.beginPath();c.arc(ox,oy,q,0,7);c.fill();c.strokeStyle='#fff';c.lineWidth=3*k;c.stroke();txt('or',ox,oy,20*k,'#fff')}
  const top=g.fixed||g.k==='trait'&&g.l>=TOP||g.k==='mul'&&g.v>=3,big=g.hid?'? ? ?':g.k==='add'?'+'+g.v:g.k==='mul'?'x'+g.v:o.blind&&g.z>300?'~~~~~':g.n;
  if(g.k==='trait'&&!g.hid){const wd=big.split(' '),two=big.length>11&&wd.length>1,cut=two?Math.ceil(wd.length/2):0,ls=two?[wd.slice(0,cut).join(' '),wd.slice(cut).join(' ')]:[big];
    txt(AREA[g.st],m,y0+20*k,19*k,'#ffffffdd',null,w*.9,'Rubik,sans-serif');ls.forEach((l,i)=>txt(l,m,y0+(two?48+i*29:60)*k,29*k,'#fff','#0005',w*.9))}
  else txt(big,m,y0+55*k,(g.hid?40:54)*k,'#fff','#0004',w*.9);
  const bw=w*.8,bx=m-bw/2,by=y1-24*k;if(!top){c.fillStyle='#0006';c.beginPath();c.roundRect(bx,by,bw,12*k,6*k);c.fill();c.fillStyle='#ffce6b';c.beginPath();c.roundRect(bx,by,Math.max(12*k,bw*clamp(g.hp/cost(g),0,1)),12*k,6*k);c.fill()}
  else txt(g.fixed?'Cursed':g.l>TOP?'Legendary':'Best it gets',m,by+4*k,15*k,'#ffe9b8',null,bw,'Rubik,sans-serif')}
/* ---------- THE TUNNEL: birth canal, cervix, uterus, fallopian tube ----------
   Cross-sections from near to far, each filled inside the last. Every stop: when you reach it (0-1 of a leg), half width of the walls,
   height of the roof, light and dark wall color, and how ridged, veined and hairy it is. The lane you steer in is always 104 either side. */
const STOPS=[[0,178,720,[238,128,142],[186,58,86],1,.5,0],[.2,170,700,[240,132,142],[190,62,88],1,.5,0],[.262,128,500,[255,188,176],[226,118,128],.5,.15,0],[.296,128,500,[255,188,176],[226,118,128],.5,.15,0],[.35,320,1060,[214,62,84],[138,24,54],.25,1,0],[.66,335,1100,[214,62,84],[138,24,54],.25,1,0],[.74,160,640,[246,154,130],[196,84,96],.55,.35,1],[1.3,152,610,[250,166,134],[204,92,98],.55,.35,1]];
const PLACE=[[.25,'Birth canal'],[.31,'Cervix'],[.7,'Uterus'],[9,'Fallopian tube']],RING=64;
/* after the first egg you turn around in the uterus and try the other tube */
const along=t=>{const p=Math.max(0,t/40);return G.leg>1?.36+p*.64:p};
function stop_(p){let i=0;while(i<STOPS.length-2&&p>STOPS[i+1][0])i++;const a=STOPS[i],b=STOPS[i+1],u=clamp((p-a[0])/(b[0]-a[0]),0,1),k=u*u*(3-2*u),m=(x,y)=>x+(y-x)*k;return{hw:m(a[1],b[1]),up:m(a[2],b[2]),A:a[3].map((v,j)=>m(v,b[3][j])),B:a[4].map((v,j)=>m(v,b[4][j])),rug:m(a[5],b[5]),vein:m(a[6],b[6]),hair:m(a[7],b[7])}}
const hash=n=>{const x=Math.sin(n*127.1+11.7)*43758.5453;return x-Math.floor(x)},NP=22;
/* one point on a cross-section: q from 0 to 1 goes round clockwise from the right. The bottom is flattened so the lane stays clear. */
function rim_(r,q){const a=q*Math.PI*2,C=Math.cos(a),S=Math.sin(a),lump=1+(S<.3?r.rug*.055*Math.sin(q*50+r.id*2.1)+.05*Math.sin(q*19+r.id*.7):0),low=S>0;
  return[200+r.bend+Math.sign(C)*Math.pow(Math.abs(C),low?.62:.9)*r.w*lump,low?r.mid+Math.pow(S,1.15)*(r.fl-r.mid):r.mid+S*(r.mid-r.tp)*lump]}
/* the walls are drawn small and stretched: they are soft anyway, and it keeps phones fast */
const vc=document.createElement('canvas'),v_=vc.getContext('2d'),VS=.9;
function trace(r){for(let i=0;i<=NP;i++){const a=rim_(r,i/NP),b=rim_(r,(i+1)/NP),m=[(a[0]+b[0])/2,(a[1]+b[1])/2];i?v_.quadraticCurveTo(a[0],a[1],m[0],m[1]):v_.moveTo(m[0],m[1])}v_.closePath()}
function tunnel(now,er,ey){const vw=Math.ceil((W+40)*VS),vh=Math.ceil((H+40)*VS);if(vc.width!==vw||vc.height!==vh){vc.width=vw;vc.height=vh}v_.setTransform(VS,0,0,VS,20*VS,20*VS);const t=calm?0:now*.001,d0=G.dist%RING,id0=Math.floor(G.dist/RING),rs=[],rgb=(a,f,g)=>`rgb(${a.map((v,j)=>Math.round(clamp(v*f+g[j],0,255))).join()})`;
  for(let i=-1;i<24;i++){const z=i*RING-d0;if(z<-88)continue;const k=K(z),s=stop_(along(G.mode==='demo'?4:G.lt+z/Math.max(60,G.v||200))),id=id0+i,sq=1+(calm?0:.028*Math.sin(t*2.6-z*.011)),fl=SY(z)+9*k;
    rs.push({...s,z,k,id,w:s.hw*1.72*k*sq*(1+(id%2?.02:-.02)*s.rug*2),fl,tp:fl-s.up*k*sq,mid:fl-s.up*k*.48,bend:Math.sin(id*.16)*14*(1-k)})}
  /* bands: lit near you, dim in the middle distance, warm again where the egg glows */
  const warm=f=>[95*f,52*f,10*f];rs.forEach((r,i)=>{const far=clamp(r.z/1400,0,1),f=1.02-far*.62,g=warm(Math.pow(far,1.6)*.9);v_.fillStyle=rgb(r.id%2?r.A:r.A.map((v,j)=>v*.55+r.B[j]*.45),f,g);if(!i){v_.fillRect(-20,-20,W+40,H+40);}v_.beginPath();trace(r);v_.fill();
    if(r.k>.14){/* the fold itself: a dark crease behind, a wet edge in front */
     v_.strokeStyle=rgb(r.B,f*.8,g);v_.lineWidth=(3+r.rug*9)*r.k;v_.stroke();v_.save();v_.translate(0,(2+r.rug*3)*r.k);v_.strokeStyle=`rgba(255,214,206,${(.16+r.rug*.3)*(1-far*.6)})`;v_.lineWidth=(1.5+r.rug*3)*r.k;v_.stroke();v_.restore()}});
  v_.lineCap='round';
  /* blood vessels wander along the walls */
  for(let j=0;j<7;j++){const base=[.56,.64,.71,.79,.86,.95,.53][j];for(let i=0;i<rs.length-1;i++){const a=rs[i],b=rs[i+1];if(b.k<.17||a.vein<.1)continue;const q=r=>base+Math.sin(r.id*.55+j*2)*.022,p=rim_(a,q(a)),n=rim_(b,q(b));v_.strokeStyle=`rgba(${j%3?'150,18,48':'104,40,110'},${.5*a.vein})`;v_.lineWidth=(j%3?5:7)*b.k;v_.beginPath();v_.moveTo(p[0],p[1]);v_.lineTo(n[0],n[1]);v_.stroke();
     if(hash(a.id*3+j)<.4){const e=rim_(b,q(b)+(hash(a.id+j*9)-.5)*.13);v_.lineWidth=2.4*b.k;v_.beginPath();v_.moveTo(p[0],p[1]);v_.quadraticCurveTo(n[0],p[1],e[0],e[1]);v_.stroke()}}}
  for(const r of rs){if(r.k<.16)continue;const h0=hash(r.id);
    /* uterus: soft lining with gland openings */
    if(r.hw>200)for(let j=0;j<5;j++){const q=.5+hash(r.id*7+j)*.5,p=rim_(r,q),x=p[0]+(200-p[0])*.06,y=p[1]+(r.mid-p[1])*.06,a=(9+hash(r.id+j*5)*13)*r.k;v_.fillStyle='rgba(255,150,150,.34)';v_.beginPath();v_.ellipse(x,y,a*1.5,a*1.1,0,0,7);v_.fill();v_.fillStyle='rgba(96,10,36,.62)';v_.beginPath();v_.ellipse(x,y+a*.12,a*.7,a*.5,0,0,7);v_.fill()}
    /* tube: cilia, all waving you along */
    if(r.hair>.4&&r.k>.2)for(let j=0;j<20;j++){const q=.505+j/20*.49,p=rim_(r,q),w=Math.sin(t*5-r.z*.02+j*.5)*.4,dx=200-p[0],dy=r.mid-p[1],l=Math.hypot(dx,dy)||1,n=30*r.k*r.hair;v_.strokeStyle=`rgba(255,226,206,${.5+.25*hash(j+r.id)})`;v_.lineWidth=Math.max(1,4.2*r.k);v_.beginPath();v_.moveTo(p[0],p[1]);v_.quadraticCurveTo(p[0]+dx/l*n*.6,p[1]+dy/l*n*.6,p[0]+dx/l*n-dy/l*n*w,p[1]+dy/l*n+dx/l*n*w);v_.stroke()}
    /* wet shine, and the odd drip from the roof */
    {const a=rim_(r,.6),b=rim_(r,.655),e=rim_(r,.7);v_.strokeStyle='rgba(255,246,240,.2)';v_.lineWidth=8*r.k;v_.beginPath();v_.moveTo(a[0]+12*r.k,a[1]+10*r.k);v_.quadraticCurveTo(b[0]+12*r.k,b[1]+12*r.k,e[0],e[1]+13*r.k);v_.stroke()}
    if(h0<.3&&r.hw<200){const p=rim_(r,.62+h0*.85),l=(34+hash(r.id*3)*52+(calm?0:Math.sin(t*1.7+r.id)*8))*r.k;v_.fillStyle='rgba(255,232,224,.5)';v_.beginPath();v_.moveTo(p[0]-9*r.k,p[1]);v_.quadraticCurveTo(p[0]-2*r.k,p[1]+l*.5,p[0]-4.5*r.k,p[1]+l);v_.arc(p[0],p[1]+l,4.8*r.k,Math.PI,0,true);v_.quadraticCurveTo(p[0]+2*r.k,p[1]+l*.5,p[0]+9*r.k,p[1]);v_.fill()}}
  /* glow from the egg */
  const g=v_.createRadialGradient(200,ey,er*.5,200,ey,er+150);g.addColorStop(0,'rgba(255,214,120,.75)');g.addColorStop(.45,'rgba(255,170,90,.24)');g.addColorStop(1,'rgba(255,150,90,0)');v_.fillStyle=g;v_.fillRect(-20,-20,W+40,H+40);c.drawImage(vc,-20,-20,vw/VS,vh/VS)}
/* the egg, in its jelly coat with a crown of small cells */
function egg(now,er,ey){const t=calm?0:now*.0004,n=18;for(let i=0;i<n;i++){const a=i/n*Math.PI*2+t,x=200+Math.cos(a)*er*1.2,y=ey+Math.sin(a)*er*1.2,q=er*(.17+.035*Math.sin(i*2.3+t*9));c.fillStyle='#e8875a';c.beginPath();c.arc(x,y,q,0,7);c.fill();c.fillStyle='#ffb98a';c.beginPath();c.arc(x-q*.2,y-q*.25,q*.66,0,7);c.fill();c.fillStyle='#c25a4a';c.beginPath();c.arc(x,y,q*.24,0,7);c.fill()}
  c.fillStyle='rgba(255,240,206,.72)';c.beginPath();c.arc(200,ey,er*1.11+(calm?0:Math.sin(now*.003)*er*.015),0,7);c.fill();const g=c.createRadialGradient(200-er*.3,ey-er*.4,er*.05,200,ey,er);g.addColorStop(0,'#fff6d4');g.addColorStop(.5,'#ffce6b');g.addColorStop(1,'#e88f3c');c.fillStyle=g;c.beginPath();c.arc(200,ey,er,0,7);c.fill();
  c.fillStyle='rgba(214,110,44,.42)';c.beginPath();c.arc(200+er*.16,ey+er*.14,er*.34,0,7);c.fill();c.fillStyle='rgba(160,62,30,.55)';c.beginPath();c.arc(200+er*.2,ey+er*.17,er*.12,0,7);c.fill()}
/* the lane: a slick of mucus down the middle, pale so you can read what is on it */
function lane(dv){const zf=1500,zn=-85,wob=(z,s)=>s*(104+5*Math.sin((z+G.dist)*.031+s));c.globalAlpha=Math.max(0,1-dv*1.6);const path=w=>{c.beginPath();for(let z=zn;z<=zf;z+=z<300?28:110)c.lineTo(SX(wob(z,-1)-w,z),SY(z));for(let z=zf;z>=zn;z-=z<=300?28:110)c.lineTo(SX(wob(z,1)+w,z),SY(z));c.closePath()};
  c.fillStyle='rgba(255,206,196,.34)';path(9);c.fill();c.fillStyle='rgba(255,214,204,.74)';path(0);c.fill();
  for(let i=0;i<22;i++){const z=i*RING-(G.dist%RING),k=K(z),id=Math.floor(G.dist/RING)+i;if(z<zn)continue;c.strokeStyle=id%2?'rgba(226,112,122,.34)':'rgba(255,246,240,.6)';c.lineWidth=(id%2?7:3.5)*k;c.beginPath();c.moveTo(SX(-98,z),SY(z));c.quadraticCurveTo(200,SY(z)+15*k,SX(98,z),SY(z));c.stroke();
   if(hash(id*5)<.55){const x=(hash(id*11)-.5)*150;c.fillStyle='rgba(255,255,255,.5)';c.beginPath();c.ellipse(SX(x,z+20),SY(z+20),13*k,4.5*k,0,0,7);c.fill()}}c.globalAlpha=1}
/* bits adrift in the fluid */
function drift(){for(let i=0;i<20;i++){const z=900-((G.dist*1.25+i*173)%990),k=K(z),x=(hash(i*3.3+1)-.5)*330,y=SY(z)-(40+hash(i*7.7)*230)*k,q=(3+hash(i*1.9)*6)*k;c.strokeStyle=`rgba(255,240,232,${.5*clamp((900-z)/300,0,1)})`;c.lineWidth=1.6*k+.3;c.beginPath();c.arc(SX(x,z),y,q,0,7);c.stroke();c.fillStyle='rgba(255,240,232,.14)';c.fill()}}
function draw(now){
  c.setTransform(sc,0,0,sc,0,0);const hz=HZ(),sh=G.shake>0&&!calm?G.shake*14:0;if(sh)c.translate((R()-.5)*sh,(R()-.5)*sh);
  /* the egg at the end of the tunnel grows as you get closer */
  const pr=G.mode==='demo'?.35:clamp(G.lt/40,0,1),dv=G.mode==='dive'||G.mode==='done'&&G.n>0?clamp((G.dt||0)/1.7,0,1):0,er=24+Math.pow(pr,1.5)*58+dv*dv*560,ey=hz-er*.3+dv*dv*H*.35;
  tunnel(now,er,ey);egg(now,er,ey);if(dv<.6)lane(dv);if(!dv)drift();
  for(const b of G.b){const k=K(b.z);c.fillStyle='#0f4fb0';c.beginPath();c.ellipse(SX(b.x,b.z),SY(b.z)-14*k,3.4*k+1,11*k+1,0,0,7);c.fill();c.fillStyle='#fff';c.beginPath();c.ellipse(SX(b.x,b.z),SY(b.z)-15*k,1.6*k+.5,7*k,0,0,7);c.fill()}
  const L=G.items.filter(x=>!x.dead||x===G.killer).sort((a,b)=>b.z-a.z);let drawn=false;
  for(const e of L)if(e.k==='wall')wall(e);
  for(const e of L){if(e.k==='wall')continue;if(!drawn&&e.z<0){swarm(now);drawn=true}if(e.done)continue;if(e.k==='sign'){if(e.z>-40)sign(e);continue}if(e.k==='ring'){hoop(e);continue}if(e.k!=='red'){gate(e);continue}
    const k=K(e.z),x=SX(e.x,e.z),y=SY(e.z)-e.r*1.3*k,r=e.r*1.75*k;c.fillStyle='#8a0f1c33';c.beginPath();c.ellipse(x,SY(e.z)+4*k,r*.9,r*.3,0,0,7);c.fill();swimmer(e.hit>.4?SP.w:SP.r,x,y,r,e.ph,-1,'#c22533');
    if(e.big){const nm=e.n,ty=Math.max(y-r*(e.boss?2.5:2.6),e.boss?118:0);txt(nm,x,ty,Math.max(13,(e.boss?34:25)*k),'#fff','#8a0f1c',e.boss?300:170);if(e.hp<e.hp0){const w=r*2.2,yy=ty+Math.max(11,(e.boss?26:20)*k);c.fillStyle='#0007';c.fillRect(x-w/2,yy,w,6);c.fillStyle='#ffce6b';c.fillRect(x-w/2,yy,w*clamp(e.hp/e.hp0,0,1),6)}}}
  if(!drawn)swarm(now);
  for(const p of G.p){c.globalAlpha=clamp(p.l*3,0,1);c.fillStyle=p.col;c.beginPath();c.arc(p.x,p.y,p.r,0,7);c.fill()}c.globalAlpha=1;
  for(const f of G.fl){c.globalAlpha=clamp(f.l*2,0,1);txt(f.s,SX(f.x,f.z),SY(f.z)-60-(1.1-f.l)*50,Math.max(15,30*K(f.z)),f.col,'#fff')}c.globalAlpha=1;
  if(G.mode!=='demo'&&G.mode!=='done')hud();
  if(G.flash>0){c.fillStyle=`rgba(255,255,255,${G.flash*(calm?.15:.4)})`;c.fillRect(-20,-20,W+40,H+40)}
  if(dv>.75){c.fillStyle=`rgba(255,243,200,${(dv-.75)*4})`;c.fillRect(-20,-20,W+40,H+40)}
  if(G.mode==='done'){c.fillStyle='#3b0c18f2';c.fillRect(-20,-20,W+40,H+40)}}
function swarm(now){const n=Math.min(70,Math.ceil(G.n)),dive=G.mode==='dive'?G.dt:0,R0=radius()*(1+dive*.3);if(!n)return;const pts=[];
  for(let i=0;i<n;i++){const a=i*2.39996,r=R0*Math.sqrt(i/Math.max(6,n));pts.push([G.x+Math.cos(a)*r+Math.sin(now*.004+i)*1.4,-Math.sin(a)*r*.85+dive*dive*(150+(i%7)*30),i])}
  pts.sort((a,b)=>b[1]-a[1]);for(const [x,z,i] of pts){const k=K(z),y=SY(z);swimmer(SP.b,SX(x,z),y-8*k,(i?9.5:13)*k,now*.001+i,1,'#1b66cf')}
  if(G.shield){c.strokeStyle='#fff';c.lineWidth=5;c.setLineDash([16,8]);c.lineDashOffset=-now*.02;c.beginPath();c.ellipse(SX(G.x,0),PY(),R0*1.9+14,R0*1.3+14,0,0,7);c.stroke();c.setLineDash([])}
  if(G.wall?.legend&&G.side===G.wall.legend&&!G.missed)txt(G.rings+' / '+G.ringN,SX(-G.side*56,70),SY(70),44,'#ffce6b','#5a2a86');
  if(G.mode!=='demo'&&!dive&&!(G.tight>.3&&!G.missed))txt(String(Math.ceil(G.n)),SX(G.x,0),PY()-R0*1.1-36,27,'#fff','#0f4fb0')}
function hud(){c.textBaseline='middle';const w=92,y=H-46;
  AREA.forEach((a,i)=>{const l=G.lv[i]?G.lv[i].l:null,x=8+i*97;c.fillStyle=l===null?'#260610b0':l>=OK?'#0e9a76':'#b3121f';c.beginPath();c.roundRect(x,y,w,40,10);c.fill();
    txt(a,x+w/2,y+12,12,'#ffffffd8',null,w-8,'Rubik,sans-serif');txt(l===null?'nothing yet':G.lv[i].n,x+w/2,y+28,l===null?12:14,'#fff',null,w-10,l===null?'Rubik,sans-serif':'700 Rubik,sans-serif'.slice(4))});
  const pr=clamp(G.lt/40,0,1),ty=top();c.fillStyle='#260610cc';c.beginPath();c.roundRect(14,ty,84,10,5);c.fill();c.fillStyle='#3d95ff';c.beginPath();c.roundRect(14,ty,Math.max(10,84*pr),10,5);c.fill();c.fillStyle='#ffce6b';c.beginPath();c.arc(100,ty+5,9,0,7);c.fill();
  {const p=along(G.lt),s=PLACE.find(x=>p<x[0])[1],y=ty+(G.leg>1?46:18);c.fillStyle='#260610cc';c.beginPath();c.roundRect(14,y,112,24,8);c.fill();txt(G.leg>1&&s==='Fallopian tube'?'The other tube':s,70,y+13,14,'#fbe9cb',null,102,'Rubik,sans-serif')}
  if(G.leg>1){c.fillStyle='#260610cc';c.beginPath();c.roundRect(14,ty+18,150,24,8);c.fill();txt(`Leg ${G.leg}   Pot ${G.pot.toLocaleString('en-US')}`,89,ty+31,15,'#ffce6b',null,140,'Rubik,sans-serif')}
  if(G.msgT>0){c.globalAlpha=clamp(G.msgT*3,0,1);txt(G.msg,200,H*(G.low?.57:.36),27,'#fff','#2c0a12',370);c.globalAlpha=1}}
/* ---------- INPUT ---------- */
let px=null;const vx=e=>e.clientX*W/cv.clientWidth,on=()=>G.mode==='play';
cv.addEventListener('pointerdown',e=>{if(!on())return;px=vx(e);try{cv.setPointerCapture(e.pointerId)}catch{}});
cv.addEventListener('pointermove',e=>{if(px===null||!on())return;G.tx=clamp(G.tx+(vx(e)-px)*.85,-84,84);px=vx(e)});
for(const n of['pointerup','pointercancel'])addEventListener(n,()=>px=null);
cv.addEventListener('touchstart',e=>{if(on()&&e.cancelable)e.preventDefault()},{passive:false});
addEventListener('keydown',e=>{keys[e.key]=1;if(on()&&/^Arrow/.test(e.key))e.preventDefault()});addEventListener('keyup',e=>keys[e.key]=0);addEventListener('blur',()=>{keys={};px=null});
/* ---------- FOR index.html ---------- */
const demo=()=>{mom=-1;o={};G=fresh('demo');G.n=40};demo();
window.swarm={demo,step,draw,TUNE,FORK,LEGEND,LEG,OK,choose,get on(){return G.mode!=='demo'&&G.mode!=='done'},get G(){return G},get LAD(){return LAD},
  run(opts){o=opts;mom=opts.mom??-1;ladders(opts.T);px=null;keys={};G=fresh('play');G.course=course();say(opts.first?'Drag to steer':mom>=0?QUIRK[mom]:'Race to the egg',2.4)}};
}
