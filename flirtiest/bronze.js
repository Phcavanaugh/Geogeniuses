/* Survival of the Flirtiest, era 4: Bronze Age, 3000 BC. The valley has a city now. eras[3].
   Core: earn silver, buy tin, mix it with copper, sell or use the bronze. Everything else is optional.
   Station (V.o.stn): serf, free, soldier, smith, trader, lord. Chosen on the start screen from what he qualifies for. */
window.valley.eras[3]=H=>{
const {M:m4,mesh,bake,ball,cyl,cone,box,taper,clamp,lerp,ground,LAKE,put,solid,spawn,say,gain,rep,fail,soft,hud,hurt,dist,turn,slide,puff,person,ask,close,gauge,pad}=H,R=Math.random,PI=Math.PI;
const ST=0,WI=1,CH=2,HE=3;
/* ---------- places and tuning ---------- */
const FORGE=[13.5,3],ANVIL=[17,7],MINE=[28,-4],QUAY=[19.5,-16.5],MARKET=[-7.5,18],BRICKS=[4,31],ESTATE=[25,24],CANAL=[24,11.5],YARD=[-23,4],CAMP=[-28,42],ZIG=[-24,-34],GATE=[-13.6,-19.3],SCRIBE=[-8,-26.5],RING=[2,-41],CARGO=[[19,-13],[7,-20],[-5,-19],[-10.5,-15.5]];
const TUNE={work:2.6,pay:{serf:1,other:2},dig:1.4,free:6,estate:12,guard:3,wage:2,shift:14,guards:{lord:4,other:2},
 mix:{speed:.95,up:.22,zone:.17,smith:.26},                     // pouring tin: needle speed, how much faster each pour, size of the green zone
 spar:[{t:1,hits:2,slips:2},{t:.88,hits:3,slips:2},{t:.78,hits:3,slips:2}],   // t: seconds to answer each move
 champ:{t:.8,end:.55,hits:6,slips:0,feint:.28},                  // the king's champion: one mistake and it is over
 tablet:[3,4,5],raids:[46,86,126,166,202],stock:8};
const NAME={serf:'Serf',free:'Free man',soldier:'Soldier',smith:'Bronze smith',trader:'Merchant',lord:'Lord'};
let V,stn,mode,estate,court,wins,champ,canal,lines,poured,sold,drove,raidN,deals,worked,guards,workers,traders,fighters,foreman,keeper,scribeP,esc,shipM,waterM,gateM,chiefA,mirrors,hauls;
const near=(p,d)=>Math.hypot(V.x-p[0],V.z-p[1])<d,lakeD=()=>Math.hypot(V.x-LAKE[0],V.z-LAKE[1]),K=(...a)=>V.kit.beep(...a),step_=(l,n)=>l[Math.min(l.length-1,n)];
const pay=(k,n)=>{V.bag[k]+=n;hud()};
/* ---------- models ---------- */
const beast=kind=>{const T3=H.T3;
  if(kind==='raider'||kind==='chief'){const c=kind==='chief',p=person({skin:R()*6|0,hair:0,style:c?2:R()*3|0,nose:1,jaw:2,beard:true},c?'#7a1f2b':'#4a3a44',c?1.3:1.04);p.a[0].add(blade(c?1.25:.8,'#d9a24a',false).g);p.a[0].rotation.x=-1.2;return{g:p.g,legs:[p.l[0],p.l[1]],body:{position:{y:0}},arms:p.a}}
  const g=new T3.Group(),legs=[],f='#8d8078',d='#4a403c',body=mesh([[ball(.42,2),f,m4(0,.98,-.1,0,0,0,.8,.85,1.55)],[cyl(.13,.22,.6,7),f,m4(0,1.28,.55,.6)],[ball(.18,2),f,m4(0,1.56,.84,.45,0,0,.8,.9,1.6)],[cone(.06,.38,5),f,m4(.1,1.86,.68,-.1,0,-.2)],[cone(.06,.38,5),f,m4(-.1,1.86,.68,-.1,0,.2)],[box(.05,.34,.7),d,m4(0,1.5,.36,-.95)],[ball(.03,0),'#1c0b08',m4(.13,1.6,.9)],[ball(.03,0),'#1c0b08',m4(-.13,1.6,.9)],[box(.42,.5,.75),'#b8603c',m4(.46,1.05,-.1)],[box(.42,.5,.75),'#3f8f8a',m4(-.46,1.05,-.1)],[box(.7,.5,.7),'#e0a13a',m4(0,1.6,-.15)]]);
  for(const z of[.38,-.5])for(const x of[.18,-.18]){const m=mesh([[cyl(.07,.055,.72,6),f,m4(0,-.36,0)]]);m.position.set(x,.72,z);legs.push(m);g.add(m)}g.add(body);return{g,legs,body}};
/* a sword that hangs from a hand; with glow it can light up to show what is coming */
function blade(len=.9,c='#e0a94f',glow=true){const T3=H.T3,g=new T3.Group();g.position.set(0,-.58,0);g.rotation.x=PI*.75;g.add(mesh([[cyl(.035,.035,.22,6),'#5b3b29',m4(0,0,0)],[box(.28,.05,.07),'#b97a1e',m4(0,.12,0)],[box(.1,len,.035),c,m4(0,.14+len/2,0)],[cone(.055,.16,4),c,m4(0,.2+len,0)]]));
  let lit=null;if(glow){lit=new T3.Mesh(box(.2,len+.25,.12),new T3.MeshBasicMaterial({color:'#fff27a'}));lit.position.y=.2+len/2;lit.visible=false;g.add(lit)}return{g,lit}}
const brick=(w,h,d,c,x,y,z)=>[[box(w,h,d),c,m4(x,y,z)],[box(w+.25,.22,d+.25),'#a5563a',m4(x,y+h/2+.08,z)]];
const house=(w,trim,tall)=>[...brick(5,2.8,4.4,w,0,1.2,0),[box(5.04,.28,4.44),trim,m4(0,2.15,0)],[box(1,1.9,.12),'#3d251b',m4(.8,.95,2.2)],[box(.5,.5,.1),'#3d251b',m4(-1.3,1.5,2.22)],...(tall?[...brick(3.4,2,2.9,w,-.6,3.7,-.5),[box(.5,.6,.1),'#3d251b',m4(-.2,3.8,.97)]]:[]),[cyl(.34,.24,.7,8),'#b8603c',m4(2,.35,2.7)]];
const stall=(c,w=3.6)=>[...[-w/2+.2,w/2-.2].flatMap(x=>[-.9,.9].map(z=>[cyl(.06,.07,2.3,5),'#6b4630',m4(x,1.1,z)])),[box(w,.08,2.5),c,m4(0,2.3,0,.12)],[box(w,.3,.05),'#fbe9cb',m4(0,2.05,1.25)],[box(w-.7,.12,.9),'#94653d',m4(0,.85,.5)],[box(w-.7,.75,.06),'#7a4f30',m4(0,.45,.92)]];

/* ---------- small games ---------- */
const stop=()=>{if(mode?.k==='duel')rest(mode.o);mode=null;gauge(null);pad(null)};
function busy(){const m=mode;if(!m)return null;if(m.k==='mix')return{t:'Pour',go:tip};if(m.k==='duel')return{t:'Give up',go:()=>lost(true)};if(m.k==='tablet')return{t:'Walk away',go:stop};return{t:{work:'Hauling bricks',dig:'Digging',canal:'Clearing the canal'}[m.k],go(){}}}
/* bronze: stop the needle in the green, three times */
function mixStart(){if(V.bag.copper<2||V.bag.tin<1)return;V.bag.copper-=2;V.bag.tin--;hud();mode={k:'mix',at:FORGE,v:0,d:1,n:0,ok:0,t:0};zone();say('Pour tin in the green','Three pours. Each good one makes a bronze.',2.2)}
function zone(){const w=(stn==='smith'||V.st[WI]>=7)?TUNE.mix.smith:TUNE.mix.zone;mode.lo=.12+R()*(.76-w);mode.hi=mode.lo+w}
function tip(){const m=mode;if(V.real<(m.nt||0))return;m.nt=V.real+.3;const hit=m.v>=m.lo&&m.v<=m.hi;m.n++;if(hit)m.ok++;K(hit?500+m.ok*150:160,hit?900:80,.15,hit?'triangle':'sawtooth',.08);puff(FORGE[0],ground(...FORGE)+2.1,FORGE[1],hit?'#ffce6b':'#6b5a55',6);if(m.n<3){zone();return}
  const k=m.ok;stop();if(!k){say('That is just hot copper',fail(WI,2),2.2);return}poured+=k;V.bag.bronze+=k;V.pts('cast');hud();gain(WI,Math.max(2,(k===3?12:k===2?8:4)-(hauls++>>1)),k===3?'A perfect cast':`${k} bronze`,k===3?'3 bronze. The smith pretends not to look.':'')}
/* work for silver. A serf keeps one in three. */
function workDone(){stop();const n=stn==='serf'?TUNE.pay.serf:TUNE.pay.other;worked++;V.bag.silver+=n;if(worked%2)V.bag.bread++;V.pts('dig');hud();K(700,500,.1,'triangle',.08);say(`${n} silver${worked%2?' and a loaf':''}`,stn==='serf'?'The lord keeps the other two.':'Honest pay. It was heavy.',1.5)}
/* a fight: watch which sword lights up and block that side, or strike when he drops his guard */
const moves=['left','open','right'];
function duel(o,c,name){const a=Math.atan2(V.x-o.x,V.z-o.z);mode={k:'duel',o,c,name,at:[o.x,o.z],px:o.x+Math.sin(a)*(c.slips?3.3:4),pz:o.z+Math.cos(a)*(c.slips?3.3:4),ph:'wait',t:1.5,hits:0,slips:0,n:0,since:0};o.a=a;
  pad({b:['Block left','Strike','Block right'],go:answer});say(name,c.slips?'Block the sword that lights up. Strike when he drops both.':'One mistake and it is over. No hints.',2.2);K(160,120,.4,'sawtooth',.06)}
const rest=o=>{o.pose=null;o.s.forEach(s=>s.lit.visible=false)};
function show(o,m){o.pose=m===1?[[0,0,1.3],[0,0,-1.3]]:m===0?[[-.5,0,0],[-2.7,0,-.25]]:[[-2.7,0,.25],[-.5,0,0]];o.s[0].lit.visible=m===2;o.s[1].lit.visible=m===0}
function next(){const m=mode,c=m.c;m.n++;m.mv=m.since>=3||R()<.34&&m.since>0?1:R()<.5?0:2;m.since=m.mv===1?0:m.since+1;const t=c.end?lerp(c.t,c.end,m.hits/(c.hits-1)):c.t;m.T=t;
  m.fake=c.feint&&m.n>2&&R()<c.feint?(m.mv+1+(R()<.5?1:0))%3:null;m.ph=m.fake===null?'tell':'fake';m.t=m.fake===null?t:.2;show(m.o,m.fake??m.mv);if(c.slips)pad.cue(['He swings left','He is open','He swings right'][m.mv]);K([300,500,300][m.fake??m.mv],[260,700,260][m.fake??m.mv],.08,'square',.04)}
function answer(i){const m=mode;if(!m)return;if(m.k==='tablet')return press(i);if(m.k!=='duel'||m.ph==='wait')return;if(m.ph==='fake'||i!==m.mv)return slip();
  rest(m.o);if(i===1){m.hits++;K(220,90,.2,'sawtooth',.09);puff(m.o.x,ground(m.o.x,m.o.z)+1.3,m.o.z,'#ffce6b',8);m.o.pose=[[.5,0,.3],[.5,0,-.3]];if(m.hits>=m.c.hits)return beat()}else{K(1200,700,.12,'square',.06);puff((V.x+m.o.x)/2,ground(V.x,V.z)+1.5,(V.z+m.o.z)/2,'#fff6c0',5)}
  m.ph='wait';m.t=m.c.slips?.5+R()*.35:.3+R()*.45;pad.cue(`${m.hits} of ${m.c.hits}`)}
function slip(){const m=mode;m.slips++;V.hurt=.8;K(140,50,.3,'sawtooth',.1);if(m.slips>m.c.slips)return lost();rest(m.o);m.ph='wait';m.t=.9;pad.cue(`Hit. ${m.c.slips-m.slips+1} more and you lose`)}
function beat(){const m=mode;stop();if(m.c===TUNE.champ){champ=true;V.champ=true;V.perks.legend=true;V.pts('champion');V.bag.silver+=8;hud();K(300,1200,.9,'triangle',.12);gain(ST,32,'You beat the king\'s champion','8 silver. Today the legendary path is open from the first fork.')}
  else{wins++;V.pts('wrestle');K(300,800,.3,'triangle',.1);let x=wins>2?'The king\'s champion heard about it.':'The next one is better.';if(wins===3&&stn==='serf'){stn='soldier';x='The army buys your freedom. You are a soldier.'}gain(ST,[8,10,12][wins-1],`You beat ${m.o.name}`,x)}}
function lost(quit){const m=mode,big=m.c===TUNE.champ;stop();V.lick=V.time+(big?8:10);const t=fail(ST,quit?2:big?5:3);say(quit?'You lay down your sword':big?'The champion wins':`${m.o.name} wins`,big&&!quit?`You landed ${m.hits} of ${m.c.hits}. Nobody has ever landed ${m.c.hits}. ${t}`:t,2.8)}
/* writing: repeat what the scribe presses */
function tablet(){mode={k:'tablet',at:SCRIBE,px:V.x,pz:V.z,r:0,q:[],i:0,ph:'wait',t:1};pad({b:['Reed','Bird','Sun'],go:answer});row();say('Copy the signs','Watch, then repeat them in order.',1.8)}
const row=()=>{const m=mode;m.q=Array.from({length:TUNE.tablet[m.r]},()=>R()*3|0);m.i=0;m.ph='show';m.t=.9;pad.cue('Watch')};
function press(i){const m=mode;if(m.ph!=='read')return;pad.lit(i);K([300,420,560][i],[300,420,560][i],.14,'triangle',.08);if(i!==m.q[m.i]){stop();V.lick2=V.time+5;say('The scribe sighs',`That says "goat soup". ${fail(WI,2)}`,2.4);return}
  if(++m.i<m.q.length)return;m.r++;if(m.r<TUNE.tablet.length){pad.cue('Good. A longer one.');const r=row;m.ph='gap';m.t=.9;m.nx=r;return}
  stop();lines=true;V.perks.scan=true;V.pts('wheel');gain(WI,16,'You can write','You sign your name on a wall. It is the first graffiti.')}
function play(d){const m=mode;if(!m)return;m.t+=m.k==='duel'||m.k==='tablet'?-d:d;
  if(m.k==='duel'||m.k==='tablet'){V.x=lerp(V.x,m.px,.2);V.z=lerp(V.z,m.pz,.2);V.vx=V.vz=0;V.inv=V.time+1;const o=m.k==='duel'?m.o:scribeP,ty=Math.atan2(-(o.x-V.x),-(o.z-V.z));V.yaw+=Math.atan2(Math.sin(ty-V.yaw),Math.cos(ty-V.yaw))*.2;V.pit=lerp(V.pit,m.k==='duel'?.16:0,.2)}
  else if(!near(m.at,4.6)){stop();say('You walked off','',1);return}
  if(m.k==='duel'){if(m.t>0)return;if(m.ph==='wait')next();else if(m.ph==='fake'){m.ph='tell';m.t=m.T;show(m.o,m.mv);K(600,300,.06,'square',.04)}else slip()}
  else if(m.k==='tablet'){if(m.t>0)return;if(m.ph==='gap'){m.nx()}else if(m.ph==='show'){if(m.i<m.q.length){pad.lit(m.q[m.i]);K([300,420,560][m.q[m.i]],[300,420,560][m.q[m.i]],.2,'triangle',.08);m.i++;m.t=.52}else{m.ph='read';m.i=0;pad.cue('Your turn')}}}
  else if(m.k==='mix'){const s=TUNE.mix.speed+m.n*TUNE.mix.up;m.v+=m.d*s*d;if(m.v>1){m.v=1;m.d=-1}if(m.v<0){m.v=0;m.d=1}gauge({v:m.v,lo:m.lo,hi:m.hi,done:m.n/3,label:`Pour ${m.n+1} of 3`})}
  else{if((m.t*3|0)!==m.b){m.b=m.t*3|0;K(200+R()*80,110,.06,'square',.05);puff(V.x-Math.sin(V.yaw)*1.6,ground(V.x,V.z)+1,V.z-Math.cos(V.yaw)*1.6,m.k==='dig'?'#57cdb0':'#b98a5e',3)}
    if(m.k==='canal')gauge({v:m.t/7,done:m.t/7,label:'Clearing the canal'});
    if(m.k==='work'&&m.t>=TUNE.work)workDone();else if(m.k==='dig'&&m.t>=TUNE.dig){stop();pay('copper',3);V.pts('dig');K(700,500,.1,'triangle',.08);say('3 copper','Your family used to fight over this.',1.3)}
    else if(m.k==='canal'&&m.t>=7){stop();canal=true;waterM.visible=true;V.pts('well');gain(HE,15,'The canal runs again','The fields are wet and people are washing. Some for the first time.')}}}

/* ---------- trading ---------- */
const one={silver:'silver',copper:'copper',tin:'tin',bronze:'bronze',bread:'bread',mirror:'mirror',perfume:'perfume'},amt=(k,n)=>k==='mirror'&&n>1?n+' mirrors':`${n} ${one[k]}`;
const DEALS=[{id:'ship',what:'tin and perfume',hi:'I crossed a sea for this tin. I was told there was no sea.',list:()=>[['silver',1,'tin',stn==='trader'?2:1],['silver',3,'tin',stn==='trader'?6:3],['silver',3,'perfume',1],['bronze',1,'silver',2]]},{id:'market',what:'bread for silver, silver for bronze',hi:'Bread is fresh. Bronze I buy by weight. Yours is light, before you ask.',list:()=>[['bronze',1,'silver',2],['silver',1,'bread',3]]}];
function trade(t,line){const c=t.d.list(),can=x=>V.bag[x[0]]>=x[1]&&(x[2]!=='silver'||t.stock>=x[3]),ch=c.filter(can).map(x=>[`${amt(x[0],x[1])} for ${amt(x[2],x[3])}`,()=>haggle(t,x)]),none=!ch.length;if(t.d.id==='ship'&&!esc&&V.time<198){const w=Math.ceil(25-(V.time-(V.escT??-99)));if(w<=0)ch.push([`Guard his caravan to the palace (up to ${stn==='soldier'?6:4} silver)`,()=>{V.escT=V.time;close();escort()}])}ch.push(['Leave',close,1]);
  ask(t,{name:t.name,sub:`Trades ${t.d.what}`,pic:t.m,line:line||t.d.hi,note:t.sulk>V.time?'He is still annoyed with you.':none?c.map(x=>`${amt(x[0],x[1])} gets you ${amt(x[2],x[3])}`).join('. ')+'.':'',ch:t.sulk>V.time?[['Leave',close,1]]:ch})}
function haggle(t,x){const[g,n,k,m]=x,c=V.st[CH]-5+(stn==='trader'?2:0),p1=clamp(.6+c*.06,.25,.93),p2=clamp(.34+c*.06,.1,.82),
  give=(e,f,why)=>{V.bag[g]-=n;V.bag[k]+=m+e;if(k==='silver')t.stock-=m;else if(g==='silver')t.stock+=n;if(g==='bronze')sold+=n;deals++;V.pts('trade');const q=Math.max(1,f-(deals>>2));rep(CH,q);hud();K(500,800,.15,'triangle',.08);trade(t,`${why} You got ${amt(k,m+e)}. +${soft(q)} Charm.`)},
  no=()=>{t.sulk=V.time+16;const s=fail(CH,2);K(250,140,.25,'sawtooth',.06);ask(t,{name:t.name,sub:`Trades ${t.d.what}`,pic:t.m,line:['At that price I would be paying you. I would have to be you.','Walk, then. Slowly. So I can enjoy it.','I have been robbed by pirates who were more polite.'][R()*3|0],note:`No deal for a while. ${s}`,ch:[['Leave',close,1]]})};
  ask(t,{name:t.name,sub:`Trades ${t.d.what}`,pic:t.m,line:`${amt(g,n)}, and you get ${amt(k,m)}. That is the price.`,ch:[['Shake on it',()=>give(0,2,'Done.')],[`Ask for one more (${Math.round(p1*100)}%)`,()=>R()<p1?give(1,5,'One more, then. Tell nobody.'):no()],[`Pretend to walk away (${Math.round(p2*100)}%)`,()=>R()<p2?give(2,8,'Wait. Wait. Fine.'):no()],['Never mind',()=>trade(t),1]]})}
function craft(){const at={x:ANVIL[0],z:ANVIL[1]},b=V.bag.bronze,ch=[];
  if(b>=1)ch.push(['A mirror: 1 bronze',()=>{V.bag.bronze--;V.bag.mirror++;if(mirrors++<4)rep(WI,2);K(900,1300,.1,'triangle',.08);hud();craft()}]);
  if(b>=2&&!V.sword)ch.push(['A sword: 2 bronze',()=>{V.bag.bronze-=2;V.sword=1;V.dmg++;close();gain(WI,4,'A bronze sword','You hit harder.');hud();K(600,1200,.2,'square',.06)}]);
  if(b>=2&&!V.guardS)ch.push(['A shield: 2 bronze',()=>{V.bag.bronze-=2;V.guardS=1;V.tough=1;close();gain(HE,5,'A bronze shield','Getting hit costs less, and bandits take less.');hud();K(400,900,.2,'square',.06)}]);
  ch.push(['Leave',close,1]);ask(at,{name:'The anvil',sub:`You have ${b} bronze`,line:b?'What will it be?':'You need bronze first. Two copper, one tin, and a steady hand at the forge.',ch})}
function palace(){const t=keeper,p=clamp(.42+(V.st[CH]-5)*.07+V.own[CH]*.006,.15,.93),W=(line,note,ch)=>ask(t,{name:t.name,sub:'Guards the palace gate',pic:t.m,line,note,ch:[...ch,['Leave',close,1]]});
  const go=how=>{court=true;close();V.pts('claim');gateM.visible=false;gain(CH,12,'You are in the palace',how+' The palace buys bronze for 3 silver each.');K(300,900,.5,'triangle',.1)};
  if(stn==='serf')return W('Deliveries are round the back. You are the delivery, yes?','Serfs are not let in. Buy your freedom from the foreman first.',[]);
  if(t.sulk>V.time)return W('You again. No.','Give him a moment to forget your face.',[]);
  W('Nobody sees the king without an appointment. Nobody has ever had an appointment.','',[[`Talk your way in (${Math.round(p*100)}%)`,()=>{if(R()<p)go('He thinks you are somebody\'s cousin.');else{t.sulk=V.time+18;const s=fail(CH,3);K(250,140,.25,'sawtooth',.06);W('"The king\'s other brother." He has one brother. He is standing behind you.',s,[])}}],...(V.bag.silver>=4?[['Slip him 4 silver',()=>{V.bag.silver-=4;hud();go('He was suddenly looking at a bird.')}]]:[])])}
function boss(){const t=foreman,ch=[];if(stn==='serf')ch.push(V.bag.silver>=TUNE.free?[`Buy your freedom: ${TUNE.free} silver`,()=>{V.bag.silver-=TUNE.free;stn='free';close();V.pts('claim');gain(CH,10,'You are a free man','You keep what you earn now. You can hire, buy land, and knock at the palace.');K(300,900,.5,'triangle',.1)}]:[`Your freedom costs ${TUNE.free} silver`,()=>boss(),1]);
  ch.unshift(['Haul bricks',()=>{close();mode={k:'work',at:[V.x,V.z],t:0}}]);ch.push(['Leave',close,1]);
  ask(t,{name:t.name,sub:'Runs the brickworks',pic:t.m,line:stn==='serf'?'One for you, two for the lord. I do not make the numbers. I cannot count past three.':'Two silver a load. Lift with your legs. Other people\'s legs, if you can afford it.',note:'',ch})}
function hireGuard(c){const mx=TUNE.guards[stn==='lord'?'lord':'other'];if(stn==='serf'){say('Serfs do not have guards','Serfs are what guards are for.',2);return}if(guards.length>=mx){say(`${mx} guards is plenty`,stn==='lord'?'The king is starting to count them.':'Own an estate and you can keep an army.',2.2);return}if(V.bag.silver<TUNE.guard){say(`${c.name} wants ${TUNE.guard} silver`,'He has a family. He also has a large stick.',2);return}
  V.bag.silver-=TUNE.guard;hud();c.hired=1;guards.push(c);V.pts('hire');gain(ST,4,guards.length>2?'You have an army':`${c.name} guards you`,guards.length>2?'Small, but it is yours.':'He fights whoever you are fighting.')}
/* guard a caravan from the ship to the palace */
function escort(){const d=spawn('donkey',...CARGO[0]);d.own=d.tame=1;d.cargo=1;esc={d,i:1,left:3,amb:[.25,.62],s:0,len:0,calm:0};for(let i=1;i<CARGO.length;i++)esc.len+=Math.hypot(CARGO[i][0]-CARGO[i-1][0],CARGO[i][1]-CARGO[i-1][1]);say('Walk with the donkey','Keep bandits off it until it reaches the palace.',2.6)}
function escDone(){const n=esc.left,d=esc.d;d.rm=1;d.dead=1;H.scene.remove(d.g);esc=null;if(!n){say('The donkey arrived with nothing',fail(ST,3),2.6);return}const s=n+1+(stn==='soldier'?2:0);V.bag.silver+=s;V.escorts=(V.escorts||0)+1;V.pts('drive');hud();gain(ST,[0,4,7,10][n]-Math.min(3,V.escorts-1),`The caravan is safe`,`${s} silver${n<3?`, minus what they took`:''}.`)}

/* ---------- bandits and guards ---------- */
function hit(a,dmg,by){a.hp-=dmg;puff(a.x,ground(a.x,a.z)+1.3,a.z,a.kind==='chief'?'#b8323e':'#e2d3b8',6);K(140,60,.16,'square',.07);
  if(a.kind==='chief'){if(a.hp<=0){a.dead=a.got=1;a.fall=0;a.sp=0;V.big='camp';V.perks.shield=true;V.pts('lion');V.bag.silver+=5;hud();K(300,70,1,'sawtooth',.1);gain(ST,26,'The bandit chief is down','5 silver from his tent, and everyone heard.')}else{a.st='charge';a.tm=7;if(!by)say('The chief is coming',`Sidestep. ${Math.ceil(a.hp/V.dmg)} more.`,1.6)}return}
  if(a.hp<=0){if(a.got2){V.bag[a.got2[0]]+=a.got2[1];hud()}a.st='gone';a.tm=8;a.beat=1;drove++;V.pts('drive');if(drove===5)V.perks.rapid=true;const p=stn==='soldier'?1:0;if(p){V.bag.silver++;hud()}gain(ST,by?2:5,by?`${by} drove him off`:'Bandit driven off',`${a.got2?'You got your things back. ':''}${p?'The army pays you 1 silver.':''}`);a.got2=null}else if(!by)say('Hit','',.7)}
const foe=(x,z,r)=>{let b=null,bd=r;for(const a of V.an)if((a.kind==='raider'||a.kind==='chief'&&(a.st==='charge'||Math.hypot(a.x-V.x,a.z-V.z)<11))&&!a.dead&&a.st!=='gone'){const d=Math.hypot(a.x-x,a.z-z);if(d<bd){bd=d;b=a}}return b};
function bandit(x,z,o={}){const a=spawn('raider',clamp(x,-70,70),clamp(z,-70,70));a.own=1;a.st='in';a.tm=0;Object.assign(a,o);return a}

const me={
 name:'bronze',rivalAt:50,linen:1,garb:['#f6ead2','#e9d3a4','#fff3d6','#d9a05a','#c9485b','#2f8f8a'],water:'#2b8fb8',motes:'#ffe0b0',ripen:0,busy,
 start:['There is a city here now','Tin comes from the ship, copper from the old mine. Mix them at the forge. Bronze is money.'],over:['They are closing the gates','Time to go home.'],
 items:{silver:'Silver',copper:'Copper',tin:'Tin',bronze:'Bronze',bread:'Bread',mirror:'Mirrors',perfume:'Perfume'},bag:{silver:1},worth:{silver:1,copper:.5,tin:.7,bronze:2,bread:.2,mirror:2,perfume:3},loot:['silver','bronze','perfume','tin'],
 food:[['bread',1]],gifts:['mirror','perfume','bread'],homeCost:[0,{silver:3},{silver:7},{silver:11,bronze:1},{silver:17,bronze:3}],
 homeModel(t){if(!t)return H.leanTo();const s=[0,.72,.92,1.06,1.2][t],w=['','#c98a5c','#d99e6e','#e9c79a','#f7e6c8'][t],p=[...brick(4.5*s,2.6,3.7*s,w,0,1.2,0),[box(1,1.85,.14),'#3d251b',m4(.6*s,.92,1.86*s)],[box(.55,.5,.12),'#3d251b',m4(-1.1*s,1.45,1.86*s)],[box(4.54*s,.26,3.74*s),'#2a6fb0',m4(0,2.1,0)]];
  if(t>1)for(const q of[1,-1])p.push([box(.24,1.3,2.6),w,m4(q*2.4*s,.6,1.9*s+1.1)]);if(t>2)p.push(...brick(3.2*s,2.1,2.6*s,w,-.4,3.8,-.3),[box(.55,.65,.12),'#3d251b',m4(-.9,3.8,1.3*s-.3)],[box(.55,.65,.12),'#3d251b',m4(.3,3.8,1.3*s-.3)]);
  if(t>3){p.push(...brick(1.9,1.5,1.7,'#2a6fb0',-.6,5.7,-.4));for(const q of[1,-1])p.push(...brick(1,4.4,1,w,q*3,2,2.7),[cone(.7,.9,4),'#e0a13a',m4(q*3,4.8,2.7,0,PI/4)])}return p},
 rich(v){v.bag.silver+=Math.round(v.w/14)},
 wants:[
  {bar:0,want:'bread',n:2,hello:'I have been standing in line since the city was invented. Did you bring anything to eat?',thanks:'Is this still warm? Do not talk. I am having a moment.',spot:[6,6]},
  {bar:14,want:'mirror',n:1,hello:'I am told I am beautiful. I would like a second opinion.',thanks:'Oh. Oh, they were right.',spot:[-13,-9]},
  {bar:26,want:'joke',n:0,hello:'My husband-to-be counts grain. He tells me the numbers. Please say something else.',thanks:'Ha! That is the first time anyone has laughed inside the walls.',spot:[11,-9.5]},
  {bar:42,want:'perfume',n:1,hello:'The whole city smells of goat. I have accepted it. I should not have to.',thanks:'What is that? It smells like somewhere with no goats.',spot:[-31,-14]},
  {bar:56,want:'feat',n:0,hello:'There are bandits on the hill and every man here has a bad back. Do you have a bad back?',thanks:'You went up there alone? That is either brave or a cry for help. Come here.',spot:[13,35]}],
 featNote:'Wants: the man who breaks the bandit camp.',
 snub:['Do you have a name, or do I call you by number?','I am very busy. I am looking at that wall.','The last man who talked to me owned a boat.','Come back when someone has carved you into something.'],
 nope:['I would rather be taxed.','No. But well said. Practice on someone else.','I am going to pretend the gate was noisy.'],laugh:8,
 jokes:[{q:'How do you know a man can write?',o:['Do not worry. He will tell you.','He has ink on his hands.','You ask him to read something.']},{q:'The king asked his builders for a pyramid.',o:['They said, you bring the cousin with the money, we bring the cousin with the bricks.','It took them twenty years.','They used a lot of stone.']},{q:'I bought a donkey from an honest man.',o:['He told me it was two goats.','It was a good donkey.','He gave me a fair price.']},{q:'What do you call a soldier with no bronze?',o:['A volunteer.','A soldier with a stick.','Unlucky.']},{q:'My neighbor built his house without a door.',o:['He says the rent collector has never been happier.','He forgot it.','He goes in by the roof.']}],
 meh:['You hit a man with a sword. He was holding still, I heard.','You poured one thing into another thing. I do that with soup.','You talked to a guard. He is paid to stand there.','You moved some mud and water came out. It was already water.'],
 heir:['Your father would have had that man on his back by now.','Your father could write. He wrote mostly about himself.','Your father talked his way into everything. And out, by the window.','Your father kept people fed. You brought an appetite.'],
 wow:['Is it true what they say about you? All of it? Sit.','You are the cleverest man inside the walls. Outside too, but it is mostly sheep.','I know exactly what you are doing. Do not stop.','People are alive because of you. It is a very good quality in a man.'],
 tags:{bread:'wants bread',mirror:'wants a mirror',joke:'wants to laugh',perfume:'wants perfume',feat:'wants the bandits gone'},
 kinds:{raider:{hp:2,r:.8,y:1.2,walk:4.5,run:5.7,name:'a bandit'},chief:{hp:8,r:1.1,y:1.4,walk:.9,run:6.9,name:'the chief'},donkey:{hp:99,r:.1,y:1,walk:.5,run:1,name:'a donkey'}},beast,
 clear:[[...FORGE,4],[...ANVIL,4],[...MINE,8],[...QUAY,7],[...MARKET,7],[...BRICKS,8],[...ESTATE,9],[...CANAL,7],[...YARD,12],[...CAMP,9],[...ZIG,17],[...GATE,6],[...SCRIBE,5],[...RING,9],[7,-20,6],[-5,-20,6],[-12,-17,5]],
 tint(x,z,up,r,gr,h){const fld=Math.abs(x-ESTATE[0]-3)<9&&Math.abs(z-ESTATE[1]-3)<8;return h>21+Math.sin(x*.3+z*.2)*2.5?'#efe6da':up<.8?'#a8836a':r<11?'#d9b98a':Math.hypot(x-YARD[0],z-YARD[1])<4.8?'#ecd6a4':Math.hypot(x-ZIG[0],z-ZIG[1])<17?'#e0c493':Math.hypot(x-MARKET[0],z-MARKET[1])<5.5||Math.hypot(x-BRICKS[0],z-BRICKS[1])<6?'#cfa878':fld?(Math.sin(x*1.4)>0?'#c9b04a':'#9db04e'):Math.hypot(x-LAKE[0],z-LAKE[1])<LAKE[2]+9?'#8fb054':r>74?'#c2a267':gr>.45?'#dcc07e':gr>-.05?'#cdb26c':gr>-.5?'#b3ad5c':'#9aa552'},
 trees(many){const palm=h=>{const p=[[taper([[0,0,0],[.1,h*.35,0],[.3,h*.7,.05],[.45,h,.1]],.2,.12,7),'#8a6444']];for(let i=0;i<9;i++){const a=i*.7,c=i%2?'#5f9a4a':'#74ad52';p.push([cone(.24,2.3,4),c,m4(.45+Math.cos(a)*.95,h-.15-(i%3)*.12,.1+Math.sin(a)*.95,Math.sin(a)*1.95,0,-Math.cos(a)*1.95,1,1,.35)])}p.push([ball(.22,1),'#a8582e',m4(.5,h-.25,.2)]);return bake(p,.08)};
  many(palm(4.6),60,.4,2.6,.8,1.3,.1);many(palm(3.4),34,.4,2.6,.8,1.3,.1);many(bake([[ball(.9,1),'#8fa554',m4(0,.35,0,0,0,0,1.2,.8,1)],[ball(.6,1),'#a3b763',m4(.7,.3,.2)]],.1),30,.6,2.6,.6,1.2,.1);many(bake([[ball(1,1),'#c2a077',m4(0,.35,0,.3,.5,0,1.2,.8,1)],[ball(.62,1),'#ad8a64',m4(.95,.25,.3)]]),14,1.2,3,.5,1.3,.15)},
 build(v){V=v;stn=v.o.stn||'serf';estate=stn==='lord';mode=null;court=champ=canal=lines=false;wins=poured=sold=drove=raidN=deals=worked=mirrors=hauls=0;esc=null;guards=[];gauge(null);pad(null);
  const nm=[...(v.o.men||[])],name=()=>nm.pop()||['Belu','Lykos','Ramun','Doros','Anshar','Kuri'][R()*6|0],look=(b=R()<.6)=>({skin:R()*6|0,hair:R()*5|0,style:R()*4|0,nose:R()*3|0,jaw:R()*3|0,beard:b,bg:R()*4|0});
  const man=(x,z,fur,big=1.02,k=look())=>{const n=name(),b=person(k,fur,big);H.scene.add(b.g);return{...b,name:n,m:{name:n,t:[],k},x,z,a:Math.atan2(-x,-z),ph:R()*6,sp:0,cd:0}};
  const arm=p=>{p.s=p.hs.map(l=>{const b=blade(1.05);l.add(b.g);return b});return p};
  for(const[x,z,ry,w,t,h]of[[-8,-3,1.1,'#d99e6e','#2a6fb0',1],[7,-7,-.7,'#e9c79a','#c9485b',0],[-2.5,-11,.1,'#c98a5c','#e0a13a',1],[-15,-1.5,1.4,'#e9c79a','#2f8f8a',0]]){put(mesh(house(w,t,h)),x,z,ry);solid(x,z,3.1)}
  /* ziggurat and palace gate */
  {const p=[],W=[22,16.5,11.5,7],c=['#c98a5c','#d99e6e','#e3b184','#2a6fb0'];let y=-2;W.forEach((w,i)=>{const h=i?3.4:5.4;p.push([box(w,h,w),c[i],m4(0,y+h/2,0)],[box(w+.3,.35,w+.3),'#a5563a',m4(0,y+h,0)]);for(let k=0;k<w/2.4-1;k++)for(const s of[1,-1]){p.push([box(.5,h-.6,.3),'#b87a4e',m4((k-(w/2.4-2)/2)*2.4,y+h/2,s*w/2)],[box(.3,h-.6,.5),'#b87a4e',m4(s*w/2,y+h/2,(k-(w/2.4-2)/2)*2.4)])}y+=h});
   for(let i=0;i<14;i++)p.push([box(3,.5,1),'#f0d9b0',m4(0,-.2+i*.66,16.6-i*.74)]);p.push([box(2,2.2,.3),'#ffce6b',m4(0,y-1.9,3.55)],[cone(1.2,1.6,4),'#e0a13a',m4(0,y+.9,0,0,PI/4)]);
   const a=Math.atan2(-ZIG[0],-ZIG[1]);put(mesh(p),...ZIG,a);solid(...ZIG,12.4)}
  {const a=Math.atan2(-GATE[0],-GATE[1]),b=[];for(const q of[1,-1])b.push(...brick(1.7,5,1.7,'#2a6fb0',q*2.2,2.2,0),[box(1.74,.3,1.74),'#ffce6b',m4(q*2.2,3.6,0)],[box(1.74,.3,1.74),'#ffce6b',m4(q*2.2,1.4,0)],[cone(.3,.7,4),'#ffce6b',m4(q*2.2,5.3,0,0,PI/4)]);b.push([box(4.6,.8,1.4),'#2a6fb0',m4(0,4.3,0)],[box(4.6,.2,1.44),'#ffce6b',m4(0,4.7,0)]);put(mesh(b),...GATE,a);for(const q of[1,-1])solid(GATE[0]+Math.cos(a)*q*2.2,GATE[1]-Math.sin(a)*q*2.2,1);
   gateM=put(mesh([[box(2.7,3.6,.25),'#7a4f30',m4(0,1.7,0)],[box(.12,3.6,.3),'#e0a13a',m4(0,1.7,0)],[box(2.7,.15,.3),'#e0a13a',m4(0,2.6,0)]]),...GATE,a);solid(...GATE,1.2);keeper=arm(man(GATE[0]+Math.sin(a)*2.2+Math.cos(a)*1.9,GATE[1]+Math.cos(a)*2.2-Math.sin(a)*1.9,'#2a6fb0',1.12,{...look(true),jaw:2}));keeper.sulk=0}
  /* forge, anvil, old mine */
  put(mesh([[cyl(.7,1.05,2,9),'#a5563a',m4(0,.9,0)],[cyl(.45,.55,.5,9),'#7f4630',m4(0,2.05,0)],[ball(.38,1),'#ffb23e',m4(0,2.28,0)],[box(.55,.5,.3),'#ff7a2e',m4(0,.4,.95)],[box(1.5,.1,.8),'#94653d',m4(1.9,.8,0)],[cyl(.2,.14,.3,8),'#7f4630',m4(1.6,1,0)],[cyl(.2,.14,.3,8),'#7f4630',m4(2.2,1,.1)],[ball(.15,1),'#e0a94f',m4(1.6,1.12,0)]]),...FORGE,-PI/2-.3);solid(...FORGE,1.25);
  put(mesh([[cyl(.5,.6,.7,8),'#6b4630',m4(0,.3,0)],[box(.9,.3,.5),'#8f8a86',m4(0,.78,0)],[box(1.5,.08,.7),'#94653d',m4(1.5,.75,0)],[cyl(.28,.28,.04,14),'#f0c878',m4(1.3,.9,.05,.5)],[box(.1,.03,.9),'#e0a94f',m4(1.8,.82,0,0,.5)]]),...ANVIL,-2);solid(...ANVIL,.8);
  {const a=Math.atan2(-MINE[0],-MINE[1]),p=[],c=['#b98f66','#a07a54','#c9a077'];for(let i=0;i<9;i++){const q=i/8*PI;p.push([ball(1.5,1),c[i%3],m4(Math.cos(q)*2.5,Math.sin(q)*2.5,0,i,i,0)])}for(let i=0;i<7;i++)p.push([ball(2.3+R(),1),c[i%3],m4((i-3)*1.3,1.1+R(),-2.8-R()*1.4,i,i*2,0)]);p.push([ball(2.3,1),'#1a0f12',m4(0,.9,-1.1,0,0,0,1,1,.55)]);for(let i=0;i<12;i++){const q=R()*PI;p.push([ball(.15+R()*.14,0),i%3?'#2fa58c':'#57cdb0',m4(Math.cos(q)*(3+R()*.7),.3+Math.sin(q)*(2.9+R()*.6),.6+R()*.5,i,i,0)])}put(mesh(p),...MINE,a);solid(MINE[0]-Math.sin(a)*2.4,MINE[1]-Math.cos(a)*2.4,3.1)}
  /* ship and quay */
  {const a=Math.atan2(LAKE[0]-QUAY[0],LAKE[1]-QUAY[1]),dx=Math.sin(a),dz=Math.cos(a),q=new H.T3.Group();q.add(mesh([[box(2.2,.2,8),'#94653d',m4(0,.25,4.5)],...[1,-1].flatMap(s=>[2,5,8].map(z=>[cyl(.12,.14,2.4,6),'#5b3b29',m4(s,-.4,z)]))]));q.position.set(QUAY[0],Math.max(ground(...QUAY),-.2)-.1,QUAY[1]);q.rotation.y=a;H.scene.add(q);
   shipM=mesh([[taper([[0,1.5,-4.6],[0,.5,-3.4],[0,.15,0],[0,.5,3.4],[0,2,4.8]],.5,.3,8),'#7a4f30'],[ball(1,1),'#94653d',m4(0,.45,0,0,0,0,1.25,.6,3.9)],[box(1.7,.1,5),'#c9a06c',m4(0,.98,0)],[cyl(.08,.1,5,6),'#5b3b29',m4(0,3.2,0)],[box(3.6,2.5,.08),'#fff3d6',m4(0,4,.1)],[box(3.64,.5,.1),'#c9485b',m4(0,4,.1)],[cyl(.05,.05,3.9,5),'#5b3b29',m4(0,5.3,.1,0,0,PI/2)],[cyl(.3,.22,.7,7),'#b8603c',m4(.4,1.35,1.5)],[cyl(.3,.22,.7,7),'#b8603c',m4(-.4,1.35,1.8)],[box(.6,.4,.5),'#aebac2',m4(0,1.2,-1.4)]]);shipM.position.set(QUAY[0]+dx*8+dz*3,-.55,QUAY[1]+dz*8-dx*3);shipM.rotation.y=a+.15;H.scene.add(shipM)}
  /* market, brickworks, estate, canal, yard */
  {const a=Math.atan2(3-MARKET[0],16-MARKET[1]);put(mesh([...stall('#2a6fb0',4.4),...Array.from({length:8},(_,i)=>[ball(.17,1),i%3?'#d99a4e':'#e9c07a',m4((i-3.5)*.4,.98,.4+(i%2)*.25,0,0,0,1.4,.75,1)])]),...MARKET,a);solid(...MARKET,1.9);
   traders=[man(QUAY[0]-1.6,QUAY[1]+1.6,'#2a6fb0',1.05),man(MARKET[0]+Math.sin(a+.8)*2.7,MARKET[1]+Math.cos(a+.8)*2.7,'#c9485b',1)].map((t,i)=>({...t,d:DEALS[i],stock:TUNE.stock,sulk:0}))}
  {const p=[];for(let k=0;k<4;k++)for(let y=0;y<4-k%2;y++)for(let x=0;x<5;x++)p.push([box(.62,.3,.34),(x+y+k)%3?'#c98a5c':'#b87a4e',m4(-4+k*2.6+x*.02,.18+y*.32,-1.5+x*.38)]);p.push(...stall('#e0a13a',3.2).map(q=>{q[2].premultiply(m4(0,0,-4.5));return q}));put(mesh(p),...BRICKS,PI);solid(BRICKS[0],BRICKS[1]+1.2,2.6);foreman=man(BRICKS[0]-1.5,BRICKS[1]-3.2,'#e0a13a',1.1,{...look(true),jaw:2});foreman.a=PI}
  {put(mesh([...house('#f0d9b0','#c9485b',1),[box(.9,.5,.05),'#e8604c',m4(-3.4,2,2.6)],[cyl(.05,.06,2.3,5),'#5b3b29',m4(-3.8,1.1,2.6)]]),ESTATE[0]+2,ESTATE[1]-5,-.9);solid(ESTATE[0]+2,ESTATE[1]-5,3.1);const p=[];for(let i=0;i<150;i++)p.push([cone(.06,.9+R()*.4,3),i%3?'#e0bb4e':'#c9a23c',m4((i%15-7)*.95+R()*.3,.4,((i/15|0)-4.5)*1.1+R()*.3,0,R()*3,R()*.2)]);const g=mesh(p);put(g,ESTATE[0]+5,ESTATE[1]+4,0);
   workers=[0,1,2].map(i=>({...man(ESTATE[0]-3+i*2.3,ESTATE[1]-1.2+i%2,'#8f6543'),hired:0,tm:TUNE.shift*(.6+i*.2)}))}
  {const a=Math.atan2(LAKE[0]-CANAL[0],LAKE[1]-CANAL[1]),p=[],w=[];for(let i=0;i<7;i++){p.push([box(.5,.5,2.1),'#a8794f',m4(1.1,.1,i*2-7)],[box(.5,.5,2.1),'#a8794f',m4(-1.1,.1,i*2-7)]);w.push([box(1.8,.08,2.1),'#3fa3c9',m4(0,.12,i*2-7)])}put(mesh(p),CANAL[0],CANAL[1]+5,.5);waterM=put(mesh(w),CANAL[0],CANAL[1]+5,.5);waterM.visible=false}
  put(mesh([...Array.from({length:12},(_,i)=>[cyl(.09,.11,1.2,5),'#8a5a34',m4(Math.sin(i*.5236)*5,.5,Math.cos(i*.5236)*5)]),...[1,-1].flatMap(q=>[[cyl(.07,.08,3.4,5),'#5b3b29',m4(q*3.2,1.6,-4)],[box(1.2,1.5,.05),'#c9485b',m4(q*3.2+.6,2.5,-4)]])]),...YARD,1.4);
  fighters=[0,1,2,3].map(i=>arm(man(YARD[0]-3+i*1.5,YARD[1]-2.8-(i%2)*.7,i===3?'#e0a13a':'#7a4f30',[1,1.08,1.16,1.34][i],{...look(i>0),jaw:2})));fighters[3].x=YARD[0]-4.5;fighters[3].z=YARD[1]+2;
  const pool=[0,1,2,3].map(i=>({...man(YARD[0]-3+i*1.9,YARD[1]+9+(i%2)*.8,'#2f8f8a',1.06,{...look(),jaw:2}),hired:0}));pool.forEach(c=>{const b=blade(.8,'#d9a24a',false);c.hs[0].add(b.g)});V.pool=pool;
  {const a=Math.atan2(-SCRIBE[0],-SCRIBE[1]);put(mesh([...stall('#f6ead2',3),...Array.from({length:6},(_,i)=>[box(.34,.07,.46),i%2?'#c9a077':'#b98f66',m4((i-2.5)*.4,.95,.5,-.1)])]),...SCRIBE,a);solid(...SCRIBE,1.4);scribeP=man(SCRIBE[0]+Math.sin(a+.9)*2.2,SCRIBE[1]+Math.cos(a+.9)*2.2,'#f6ead2',.98,{...look(false)})}
  /* bandit camp */
  for(const[x,z,r]of[[-4,3,.6],[3.5,4,2],[0,-5,0]])put(mesh([[cone(1.9,2.5,7),'#6b4a3a',m4(0,1.2,0)],[cone(1.5,2,7),'#82604a',m4(0,1.6,0,0,.3,0)],[box(.9,1.3,.2),'#2a1210',m4(0,.6,1.5,-.5)]]),CAMP[0]+x,CAMP[1]+z,r);
  chiefA=spawn('chief',...CAMP);chiefA.own=1;for(const q of[-4,4]){const b=bandit(CAMP[0]+q,CAMP[1]-3,{camp:1,st:'sit'});b.hx=b.x;b.hz=b.z}
  /* old stones */
  for(let i=0;i<7;i++){const a=i/7*6.283,up=(i||v.o.circle)&&i!==3,m=put(mesh([[box(1.1,4,.75),i%2?'#b5aea5':'#a29b92',m4(0,1.8,0)]]),RING[0]+Math.sin(a)*5.5,RING[1]+Math.cos(a)*5.5,a);if(!up)m.rotation.x=1.5;else solid(m.position.x,m.position.z,.8)}
  V.crew=[...workers,...traders,...fighters,...pool,foreman,keeper,scribeP];
  if(stn==='lord'){workers[0].hired=workers[1].hired=1;guards=pool.slice(0,2);guards.forEach(g=>g.hired=1)}
  if(stn==='soldier'){V.sword=1;V.dmg++}if(stn==='smith'){V.bag.copper+=2;V.bag.tin+=2}if(stn==='trader')V.bag.silver+=3;if(stn==='free')V.bag.silver+=2;
 },
 marks:()=>[...workers.map(c=>({pl:1,n:c.name,y:2.5,sub:()=>c.hired?'works for you':estate?`wants work: ${TUNE.wage} bread`:"the lord's man",at:()=>dist(c,V)<14?[c.x,c.z]:null})),...V.pool.map(c=>({pl:1,n:c.name,y:2.6,sub:()=>c.hired?'your guard':`guard for hire: ${TUNE.guard} silver`,at:()=>dist(c,V)<12?[c.x,c.z]:null})),
  {n:'Forge',pl:1,y:3.4,sub:()=>'2 copper + 1 tin',at:()=>FORGE},{n:'Old mine',pl:1,y:4.8,sub:()=>'copper',at:()=>MINE},{n:'Ship',pl:1,y:4,sub:()=>'tin and perfume',at:()=>QUAY},{n:'Market',pl:1,y:4,sub:()=>'bread, and buys bronze',at:()=>MARKET},{n:'Brickworks',pl:1,y:4,sub:()=>'work for silver',at:()=>BRICKS},
  {n:'Anvil',pl:1,y:2.2,sub:()=>'make things',at:()=>near(ANVIL,20)?ANVIL:null},{n:'Estate',pl:1,y:5,sub:()=>estate?'yours':`for sale: ${TUNE.estate} silver`,at:()=>estate&&!near(ESTATE,20)?null:ESTATE},{n:'Canal',pl:1,y:2.2,sub:()=>canal?'you cleared this':'full of mud',at:()=>near(CANAL,canal?8:24)?CANAL:null},
  {n:'Palace',pl:1,y:6.4,sub:()=>court?'they know you':'guarded',at:()=>GATE},{n:'Scribe',pl:1,y:3.4,sub:()=>lines?'you can write':'learn to write',at:()=>lines&&!near(SCRIBE,10)?null:SCRIBE},
  {n:'Fight yard',pl:1,y:4,sub:()=>champ?'undefeated':wins<3?`${wins} of 3 beaten`:"king's champion",at:()=>YARD},{n:'Bandit camp',pl:1,y:3.4,at:()=>chiefA.dead?null:[chiefA.x,chiefA.z]},{n:'Bandit',riv:1,y:2.6,sub:()=>'throw something',at:()=>{const a=V.an.find(a=>a.kind==='raider'&&!a.dead&&a.st==='in');return a?[a.x,a.z]:null}},{n:'Caravan',pl:1,y:2.6,sub:()=>esc?`${esc.left} of 3 crates`:'',at:()=>esc?[esc.d.x,esc.d.z]:null},
  {n:'Old painting',pl:1,y:6,at:()=>near(H.WALL,40)?H.WALL:null},{n:'Stone circle',pl:1,y:5.4,at:()=>near(RING,30)?RING:null}],
 act(){
  if(near(GATE,4.2)&&court)return V.bag.bronze?{t:`Sell ${V.bag.bronze} bronze to the palace (${V.bag.bronze*3} silver)`,go:()=>{const n=V.bag.bronze;V.bag.bronze=0;V.bag.silver+=n*3;sold+=n;V.pts('trade');hud();rep(CH,3);K(500,900,.2,'triangle',.08);say(`${n*3} silver`,'The king waves. He is waving at someone else, but still.',2)}}:{t:'Bring bronze to sell',go(){}};
  if(dist(keeper,V)<3.2||near(GATE,3.4))return{t:'Talk to the guard',go:palace};
  for(const t of traders)if(dist(t,V)<3.1)return{t:`Trade with ${t.name}`,go:()=>trade(t)};
  if(dist(foreman,V)<3.4)return stn==='serf'&&V.bag.silver>=TUNE.free?{t:`Buy your freedom: ${TUNE.free} silver`,go:boss}:stn==='serf'&&!V.h7?{t:`Talk to ${foreman.name}`,go:()=>{V.h7=1;boss()}}:{t:`Haul bricks (${stn==='serf'?TUNE.pay.serf:TUNE.pay.other} silver)`,go:()=>{mode={k:'work',at:[V.x,V.z],t:0}}};
  for(const c of workers)if(estate&&!c.hired&&dist(c,V)<3)return{t:`Hire ${c.name} (${TUNE.wage} bread)`,go:()=>{if(V.bag.bread<TUNE.wage){say(`${c.name} wants ${TUNE.wage} bread`,'He works better full.',2);return}V.bag.bread-=TUNE.wage;c.hired=1;V.pts('hire');hud();gain(WI,4,`You hired ${c.name}`,'He works. Silver appears. You could get used to this.')}};
  for(const c of V.pool)if(!c.hired&&dist(c,V)<2.5)return{t:`Hire ${c.name}, guard (${TUNE.guard} silver)`,go:()=>hireGuard(c)};
  if(near(FORGE,3.2))return V.bag.copper>=2&&V.bag.tin?{t:'Mix bronze',go:mixStart}:{t:'You need 2 copper and 1 tin',go:()=>say('Not enough to melt','Copper from the old mine. Tin from the ship.',2.2)};
  if(near(ANVIL,2.7))return{t:'Make something',go:craft};
  if(near(MINE,5))return{t:'Dig copper',go:()=>{mode={k:'dig',at:MINE,t:0}}};
  if(near(CANAL,4)&&!canal)return{t:'Clear the canal',go:()=>{mode={k:'canal',at:[V.x,V.z],t:0}}};
  if(near(ESTATE,5)&&!estate)return stn==='serf'?{t:'Serfs cannot own land',go(){say('You are on the list of things this land comes with','Buy your freedom at the brickworks.',2.6)}}:{t:`Buy the estate (${TUNE.estate} silver)`,go:()=>{if(V.bag.silver<TUNE.estate){say('Not yet',`It costs ${TUNE.estate} silver.`,2);return}V.bag.silver-=TUNE.estate;estate=true;stn='lord';V.pts('claim');hud();gain(WI,8,'You are a lord','Men will work your fields, and you can keep up to four guards.');K(300,900,.5,'triangle',.1)}};
  if(near(YARD,6.2)&&!champ){const o=fighters[wins];if((V.lick||0)>V.time)return{t:'Catch your breath',go(){}};return wins<3?{t:`Fight ${o.name} (${wins+1} of 3)`,go:()=>duel(o,TUNE.spar[wins],o.name)}:{t:"Challenge the king's champion",go:()=>duel(fighters[3],TUNE.champ,`${fighters[3].name}, the king's champion`)}}
  if(dist(scribeP,V)<3.2&&!lines)return(V.lick2||0)>V.time?{t:'He is fixing what you wrote',go(){}}:{t:'Learn to write',go:tablet};
  if(near(V.wallP,4.5))return{t:'Look at the old painting',go:()=>say(V.o.painted?'Your ancestor is a tourist attraction':'Very old. Very full of himself.',V.o.painted?'A boy is charging people to look. You do not get a discount.':'Not one of yours. You can tell by the good technique.',3.2)};
  if(near(RING,5))return{t:'Look at the stones',go:()=>say('One has fallen over','A priest is explaining what it means. He is guessing.',3)};
  if(near([0,0],4)){if(V.bag.bread>=3)return{t:'Share 3 bread with everyone',go:()=>{V.bag.bread-=3;V.pts('feast');gain(HE,step_([9,8,7,6,5,5,4],V.feasts++),'You fed the street','They will remember this until lunch tomorrow.');K(400,600,.2,'triangle',.08)}};if(V.time>60)return{t:'End the day early',go:()=>V.time=H.DAY}}
  return null},
 strike(s,a){s.l=9;H.scene.remove(s.m);hit(a,V.dmg)},
 think(a,d){const D=dist(V,a),away=Math.atan2(a.x-V.x,a.z-V.z);let sp=0,ts=2,to=a.ta;a.tm-=d;const on=mode&&(mode.k==='duel'||mode.k==='tablet');
  if(a.cargo){if(!esc)return;const t=CARGO[esc.i];to=Math.atan2(t[0]-a.x,t[1]-a.z);if(Math.hypot(t[0]-a.x,t[1]-a.z)<1.2){if(++esc.i>=CARGO.length){escDone();return}}const thr=V.an.some(b=>b.car&&!b.dead&&b.st==='in'&&dist(b,a)<9);sp=D>17||thr?0:2.5;esc.s+=a.sp*d;if(D>17&&!esc.far){esc.far=1;say('The donkey is waiting for you','',1.4)}if(D<14)esc.far=0;if(esc.amb.length&&esc.s/esc.len>esc.amb[0]){esc.amb.shift();const q=R()*6.28;for(let i=0;i<(estate?3:2);i++)bandit(a.x+Math.sin(q+i*.4)*21,a.z+Math.cos(q+i*.4)*21,{car:1});say('Ambush','They want the crates.',1.6);K(500,250,.3,'triangle',.08)}}
  else if(a.kind==='chief'){if(a.st==='charge'){sp=a.run;to=away+PI;ts=1.8;if(D<a.r+.9&&V.inv<V.time){a.ouch='The chief got you';hurt(a)}if(a.st==='charge'&&(a.tm<0||Math.hypot(a.x-a.hx,a.z-a.hz)>32)){a.st='calm';a.tm=5}}else if(a.st==='calm'){sp=2.4;to=Math.atan2(a.hx-a.x,a.hz-a.z);if(a.tm<0)a.st='graze'}else if(D<10&&V.inv<V.time){a.st='charge';a.tm=7;say('The bandit chief','Throw, sidestep, repeat.',2);K(110,60,.8,'sawtooth',.12)}else{if(a.tm<0){a.tm=3+R()*3;a.go=R()<.5;to=Math.hypot(a.x-a.hx,a.z-a.hz)>3?Math.atan2(a.hx-a.x,a.hz-a.z):R()*6.28}sp=a.go?a.walk:0}}
  else if(a.kind==='raider'){ts=5;if(a.st==='gone'){sp=a.run;to=away;if(a.tm<0||D>46){H.scene.remove(a.g);a.dead=a.got=a.rm=1;a.fall=1}}
   else if(a.st==='sit'){if(D<15&&!on)a.st='in'}
   else if(a.car&&esc){const t=esc.d,q=Math.hypot(t.x-a.x,t.z-a.z);to=Math.atan2(t.x-a.x,t.z-a.z);sp=q>1.5?a.walk:0;if(q<=1.7){a.w=(a.w||0)+d;if(a.w>2.4){esc.left=Math.max(0,esc.left-1);a.st='gone';a.tm=8;say('They took a crate',`${esc.left} left.`,1.6);K(300,120,.3,'sawtooth',.08)}}}
   else{to=away+PI;sp=on?0:a.walk;if(D<1.5&&!on&&V.inv<V.time){const ks=me.loot.filter(k=>V.bag[k]);if(ks.length){const k=ks.sort((x,y)=>V.bag[y]*me.worth[y]-V.bag[x]*me.worth[x])[0],n=Math.max(1,Math.round(V.bag[k]*(.4-.06*V.home)*(V.guardS?.5:1)));V.bag[k]-=n;a.got2=[k,n];hud();say('Robbed',`He took ${amt(k,n)}. Hit him to get it back.`,2.4);K(300,120,.3,'sawtooth',.08)}else say('He robbed you','You have nothing. He looks embarrassed.',2);a.st='gone';a.tm=10}if(a.tm<-45){a.st='gone';a.tm=8}}}
  else return;
  a.ta=to;turn(a,to,ts*d);a.sp=lerp(a.sp,sp,1-Math.exp(-d*5));a.x+=Math.sin(a.a)*a.sp*d;a.z+=Math.cos(a.a)*a.sp*d;slide(a,.35);a.ph+=a.sp*d*(a.kind==='donkey'?2.2:1.05)},
 step(d){play(d);
  for(const c of workers)if(c.hired){c.tm-=d;if(c.tm<0){c.tm=TUNE.shift;V.bag.silver++;hud()}}
  for(const t of[...traders,...workers,foreman,keeper,scribeP,...fighters,...V.pool.filter(c=>!c.hired)])if(dist(t,V)<7&&t!==mode?.o)turn(t,Math.atan2(V.x-t.x,V.z-t.z),d*4);
  if(mode?.k==='duel')turn(mode.o,Math.atan2(V.x-mode.o.x,V.z-mode.o.z),d*6);
  for(const t of traders){t.re=(t.re||0)+d;if(t.re>12&&t.stock<TUNE.stock){t.re=0;t.stock++}}
  guards.forEach((g,i)=>{const f=mode?.k==='duel'?null:foe(g.x,g.z,17),q=V.yaw+PI+(i-(guards.length-1)/2)*.8,tx=f?f.x:V.x+Math.sin(q+PI)*2.8,tz=f?f.z:V.z+Math.cos(q+PI)*2.8,D=Math.hypot(tx-g.x,tz-g.z);g.cd-=d;g.sp=D>(f?1.5:1)?Math.min(f?5.8:V.speed*1.15,D*2.2):0;if(D>.3)turn(g,Math.atan2(tx-g.x,tz-g.z),d*7);g.x+=Math.sin(g.a)*g.sp*d;g.z+=Math.cos(g.a)*g.sp*d;slide(g,.4);if(f&&D<1.9&&g.cd<0){g.cd=1.5;hit(f,1,g.name)}});
  if(shipM)shipM.rotation.z=Math.sin(V.real*.9)*.03;
  while(raidN<TUNE.raids.length&&V.time>TUNE.raids[raidN]&&!(mode&&(mode.k==='duel'||mode.k==='tablet'))){const n=(raidN>1?2:1)+(estate?1:0);raidN++;const q=Math.atan2(V.x,V.z)+(R()-.5)*2.4;for(let i=0;i<n;i++)bandit(V.x+Math.sin(q+i*.25)*30,V.z+Math.cos(q+i*.25)*30);say(n>1?`${n} bandits`:'A bandit',estate?'They heard you own land.':'He wants what you have. Two good throws.',2.2);K(500,250,.3,'triangle',.08)}
  V.an=V.an.filter(a=>!a.rm)},
 extra:()=>(estate?10:0)+workers.filter(c=>c.hired).length*2+guards.length*2,
 tally:()=>[champ&&"beat the king's champion",estate?'ended the day a lord':stn==='serf'?'ended the day a serf':stn==='free'?'ended the day a free man':`worked as a ${NAME[stn].toLowerCase()}`,poured&&`cast ${poured} bronze`,deals&&`made ${deals} deal${deals>1?'s':''}`,lines&&'learned to write',court&&'got into the palace',drove&&`drove off ${drove} bandit${drove>1?'s':''}`].filter(Boolean).join(', ')
};
window.valley.bronze={nochamp(){champ=false},TUNE,answer,next,get s(){return{mode,stn,estate,court,wins,champ,canal,lines,esc,guards,workers,traders,fighters,foreman,keeper,scribeP,poured,drove}},set stn(x){stn=x},set wins(x){wins=x},places:{FORGE,ANVIL,MINE,QUAY,MARKET,BRICKS,ESTATE,CANAL,YARD,CAMP,GATE,SCRIBE}};
return me};
