/* Survival of the Flirtiest, era 3: Copper Age, 5500 BC. Same valley, 2,500 years after the farms. eras[2].
   Core: dig ore, smelt it, spend the copper. Everything else (fishing, crafting, wrestling, the well, the lion) is optional. */
window.valley.eras[2]=H=>{
const {M:m4,mesh,bake,ball,cyl,cone,box,taper,clamp,lerp,ground,LAKE,put,solid,spawn,say,gain,rep,fail,soft,hud,hurt,dist,turn,slide,puff,person,ask,close,gauge}=H,R=Math.random,PI=Math.PI;
const ST=0,WI=1,CH=2,HE=3;
/* ---------- places and tuning ---------- */
const FURN=[13.5,3],ANVIL=[17,7],MINE1=[28,-4],MINE2=[28,9],WELL=[-1.5,10.5],MAT=[-23,3],LION=[-28,42],RING=[2,-41],
 STALLS=[[-8,17.5],[-12.5,20],[-7,22.5]],HANDS=[[23.5,13],[22.5,5.5]];
const TUNE={dig:1.5,chief:1,own:3,claim:3,wage:['fish',2],shift:15,cavein:.13,   // digging: seconds, ore kept in the chief's mine, ore from your own
 cool:.34,pump:.15,lo:.52,hi:.82,hold:3.4,limit:13,                                 // smelting: keep the heat between lo and hi for `hold` seconds
 raids:[48,88,126,162,200],stock:5};
let V,claim=false,mode=null,smelts=0,dug=0,drove=0,wins=0,deals=0,raidN=0,rock=null,bob,wheel,smoke=0,men=[],traders=[],wrestlers=[],cartM,wellM,wellDone=false,haul={};
const near=(p,d)=>Math.hypot(V.x-p[0],V.z-p[1])<d,lakeD=()=>Math.hypot(V.x-LAKE[0],V.z-LAKE[1]),K=(...a)=>V.kit.beep(...a);
const edge=i=>V.st[i]>=7;                                     // a skill of 7 gives an edge at the matching job
const fameOf=(list,n)=>list[Math.min(list.length-1,n)];
/* ---------- models ---------- */
const beast=kind=>{const T3=H.T3,g=new T3.Group(),legs=[];
  if(kind==='raider'){const p=person({skin:R()*6|0,hair:0,style:R()*3|0,nose:1,jaw:2,beard:true},'#4a3a44',1.04);return{g:p.g,legs:[p.l[0],p.l[1]],body:{position:{y:0}},arms:p.a}}
  const L=(xs,zs,y,r,h,col,ft)=>{for(const z of zs)for(const x of xs){const m=mesh([[cyl(r,r*.8,h,6),col,m4(0,-h/2,0)],[cyl(r*1.05,r*1.1,h*.13,6),ft,m4(0,-h*.94,.02)]]);m.position.set(x,y,z);legs.push(m);g.add(m)}};let body;
  if(kind==='lion'){const f='#d09a52',d='#8a4f26',mn=[];for(let i=0;i<14;i++){const a=i/14*6.28;mn.push([cone(.2,.55,5),i%2?d:'#a8642f',m4(Math.cos(a)*.34,1.42+Math.sin(a)*.38,.86,1.35*Math.sin(a)*-.4,0,-a+PI/2*3)])}
    body=mesh([[ball(.5,2),f,m4(0,1.08,-.25,0,0,0,.78,.82,1.75)],[ball(.44,2),d,m4(0,1.22,.6,0,0,0,.95,1.1,.85)],...mn,[ball(.3,2),f,m4(0,1.46,1.02,0,0,0,.95,1,1)],[ball(.17,1),'#ecd0a0',m4(0,1.34,1.28,0,0,0,1,.75,.9)],[ball(.06,1),'#3a1f18',m4(0,1.42,1.42)],[ball(.09,1),f,m4(.22,1.74,.95)],[ball(.09,1),f,m4(-.22,1.74,.95)],
      ...[1,-1].flatMap(s=>[[ball(.05,1),'#ffe07a',m4(s*.12,1.54,1.26)],[ball(.025,0),'#1c0b08',m4(s*.12,1.54,1.31)],[cone(.022,.1,4),'#fff',m4(s*.06,1.24,1.36,PI)]]),[taper([[0,1.2,-1.05],[0,1.05,-1.5],[0,.7,-1.75],[0,.75,-2]],.06,.03,8),f],[ball(.11,1),d,m4(0,.78,-2.05)]]);L([.24,-.24],[.5,-.75],.85,.13,.85,f,'#b9823f')}
  else{const f='#8d8078',d='#4a403c';body=mesh([[ball(.42,2),f,m4(0,.98,-.1,0,0,0,.8,.85,1.55)],[cyl(.13,.22,.6,7),f,m4(0,1.28,.55,.6)],[ball(.18,2),f,m4(0,1.56,.84,.45,0,0,.8,.9,1.6)],[ball(.1,1),'#e6dcd0',m4(0,1.44,1.08)],[cone(.06,.38,5),f,m4(.1,1.86,.68,-.1,0,-.2)],[cone(.06,.38,5),f,m4(-.1,1.86,.68,-.1,0,.2)],[box(.05,.34,.7),d,m4(0,1.5,.36,-.95)],[ball(.03,0),'#1c0b08',m4(.13,1.6,.9)],[ball(.03,0),'#1c0b08',m4(-.13,1.6,.9)],
      [box(.3,.42,.6),'#b8603c',m4(.42,1.05,-.1,0,0,.12)],[box(.3,.42,.6),'#3f8f8a',m4(-.42,1.05,-.1,0,0,-.12)],[box(.8,.06,.5),'#e9d8b4',m4(0,1.36,-.1)]]);L([.18,-.18],[.38,-.5],.72,.07,.72,f,d)}
  g.add(body);return{g,legs,body}};
const ROCK=['#a8794f','#8f6543','#b98a5e'];
function mine(x,z,own){const a=Math.atan2(-x,-z),p=[];for(let i=0;i<9;i++){const q=i/8*PI;p.push([ball(1.5,1),ROCK[i%3],m4(Math.cos(q)*2.5,Math.sin(q)*2.5,0,i,i,0)])}for(let i=0;i<7;i++)p.push([ball(2.3+R(),1),ROCK[i%3],m4((i-3)*1.3,1.1+R(),-2.8-R()*1.4,i,i*2,0)]);
  p.push([ball(2.3,1),'#1a0f12',m4(0,.9,-1.1,0,0,0,1,1,.55)],[cyl(.13,.15,2.9,6),'#6b4630',m4(-1.5,1.3,.75)],[cyl(.13,.15,2.9,6),'#6b4630',m4(1.5,1.3,.75)],[cyl(.14,.14,3.6,6),'#7a5236',m4(0,2.7,.75,0,0,PI/2)]);
  for(let i=0;i<16;i++){const q=R()*PI;p.push([ball(.16+R()*.16,0),i%3?'#2fa58c':'#57cdb0',m4(Math.cos(q)*(3+R()*.7),.3+Math.sin(q)*(2.9+R()*.6),.6+R()*.5,i,i,0)])}
  p.push([cone(1,.7,8),'#9a7350',m4(2.9,.2,2)],[ball(.2,0),'#2fa58c',m4(2.7,.55,2.1)],[ball(.17,0),'#57cdb0',m4(3.15,.48,2.2)]);
  if(own)p.push([cyl(.05,.06,2.6,5),'#5b3b29',m4(-2.9,1.3,1.6)],[box(.9,.55,.04),'#e8604c',m4(-2.42,2.25,1.6)]);
  const m=put(mesh(p),x,z,a);solid(x-Math.sin(a)*2.4,z-Math.cos(a)*2.4,3.1);return m}
const house=(w,blue)=>{const p=[[box(5,2.7,4.2),w,m4(0,1.25,0)],[box(5.3,.28,4.5),'#8f4f34',m4(0,2.7,0)],[box(5.04,.3,4.24),blue,m4(0,2.2,0)],[box(1.05,1.85,.12),'#3d251b',m4(.7,.95,2.1)],[box(1.3,.16,.2),'#8a5a34',m4(.7,1.95,2.12)],[box(.55,.5,.1),'#3d251b',m4(-1.3,1.45,2.12)],[box(3,1.5,2.6),w,m4(-.8,3.5,-.5)],[box(3.2,.2,2.8),'#8f4f34',m4(-.8,4.3,-.5)],[cyl(.34,.24,.7,8),'#b8603c',m4(2,.35,2.6)],[cyl(.25,.2,.5,8),'#2f8f8a',m4(2.6,.25,2.3)],[box(.1,1.1,1.5),'#c9485b',m4(2.58,1.6,-.4)]];return p};
const hang=(c)=>[...[-1.5,1.5].flatMap(x=>[-.9,.9].map(z=>[cyl(.06,.07,2.3,5),'#6b4630',m4(x,1.1,z)])),[box(3.5,.08,2.4),c,m4(0,2.3,0,.12)],[box(3.5,.3,.05),'#fbe9cb',m4(0,2.05,1.2)],[box(2.8,.12,.9),'#94653d',m4(0,.85,.5)],[box(2.8,.75,.06),'#7a4f30',m4(0,.45,.92)]];

/* ---------- small games ---------- */
const stop=()=>{mode=null;gauge(null);if(bob)bob.visible=false};
function smelt(){const n=Math.min(3,V.bag.ore);V.bag.ore-=n;hud();const w=edge(WI)?.05:0;mode={k:'smelt',at:FURN,n,h:.3,good:0,t:0,lo:TUNE.lo-w,hi:TUNE.hi+w};say('Keep the fire in the green','Tap Pump. Not too much.',2.2)}
function pour(ok,over){const n=mode.n;stop();if(ok){V.bag.copper+=n;smelts++;V.pts('smelt');K(300,900,.35,'triangle',.1);gain(WI,fameOf([8,7,6,5,5,4,4,3],smelts-1),`${n} copper`,smelts===1?'It was a green rock. Now it is not.':'A clean pour.');if(smelts===1&&!V.h5)V.h5=1}
  else{const k=n>1?1:0;V.bag.copper+=k;const m=fail(WI,2);K(200,70,.4,'sawtooth',.08);say(over?'Too hot':'It went cold',`${k?'You saved 1 copper. ':'Nothing but slag. '}${m}`,2.4)}hud()}
function dig(own){mode={k:'dig',at:own?MINE2:MINE1,own,t:0}}
function dugUp(own){stop();const n=own?TUNE.own+(wheel?1:0):TUNE.chief+(wheel?1:0);V.bag.ore+=n;dug+=n;V.pts('dig');hud();K(700,500,.1,'triangle',.08);if(!own&&!V.h6){V.h6=1;say('1 ore','The chief keeps the other two. Smelt yours at the furnace.',3.2)}else say(`${n} ore`,own?'All of it yours.':'The chief keeps the other two.',1.3);
  if(R()<TUNE.cavein){rock={x:V.x,z:V.z,t:1.5};say('The roof is coming down','Move!',1.5);K(90,40,1,'sawtooth',.12)}}
function wrestle(i){mode={k:'wrestle',at:MAT,i,p:.5,t:0};say(`${wrestlers[i].name} grabs you`,'Tap Push as fast as you can.',1.8)}
function cast(){mode={k:'fish',at:[V.x,V.z],t:1.4+R()*2.6,bite:0};const a=Math.atan2(LAKE[0]-V.x,LAKE[1]-V.z);bob.visible=true;bob.position.set(V.x+Math.sin(a)*5.5,-.45,V.z+Math.cos(a)*5.5);K(500,300,.12,'sine',.06)}
/* what the action button does while a small game is running */
const busy=()=>{if(!mode)return null;const m=mode;
  if(m.k==='smelt')return{t:'Pump',go:()=>{m.h=Math.min(1.1,m.h+TUNE.pump);K(180+m.h*200,120,.08,'triangle',.07)}};
  if(m.k==='wrestle')return{t:'Push',go:()=>{m.p+=.062+Math.max(0,V.st[ST]-5)*.007;K(160,120,.05,'square',.05)}};
  if(m.k==='fish')return m.bite?{t:'Pull',go:()=>{const n=R()<.25?2:1;stop();V.bag.fish+=n;V.pts('fish');hud();K(400,900,.15,'triangle',.08);say(n>1?'Two fish':'A fish','Feed a boy, trade it, or share it at the fire.',1.4)}}:{t:'Wait for it',go:()=>{stop();say('Too soon','Pull when it bites.',1.2)}};
  return{t:m.k==='well'?'Digging the well':'Digging',go(){}}};
function play(d){const m=mode;if(!m)return;if(!near(m.at,m.k==='fish'?1.6:5)){const k=m.k;stop();if(k==='smelt'){say('You left the fire','It went cold.',1.6)}else if(k==='wrestle')lost();return}m.t+=d;
  if(m.k==='smelt'){m.h=Math.max(0,m.h-TUNE.cool*d);if(m.h>=m.lo&&m.h<=m.hi)m.good+=d;gauge({v:m.h,lo:m.lo,hi:m.hi,done:m.good/TUNE.hold,label:'Heat'});smoke-=d*3;if(m.h>1.02)pour(false,true);else if(m.good>=TUNE.hold)pour(true);else if(m.t>TUNE.limit)pour(false,false)}
  else if(m.k==='dig'){if((m.t*3|0)!==m.b){m.b=m.t*3|0;K(220+R()*80,120,.06,'square',.06);puff(V.x-Math.sin(V.yaw)*1.6,ground(V.x,V.z)+1.2,V.z-Math.cos(V.yaw)*1.6,'#57cdb0',3)}if(m.t>=TUNE.dig)dugUp(m.own)}
  else if(m.k==='well'){if((m.t*2|0)!==m.b){m.b=m.t*2|0;K(140,90,.07,'triangle',.07);puff(WELL[0],ground(...WELL)+.8,WELL[1],'#a8794f',3)}gauge({v:m.t/7,done:m.t/7,label:'Digging'});if(m.t>=7){stop();wellDone=true;wellM.visible=true;V.pts('well');gain(HE,15,'Clean water','Fewer people are dying. They have noticed.')}}
  else if(m.k==='wrestle'){const r=[.22,.3,.38][m.i];m.p-=r*d*(1+m.t*.02);const o=wrestlers[m.i];gauge({v:m.p,lo:0,hi:0,done:m.p,label:`You against ${o.name}`});if(m.p>=1){const i=m.i;stop();wins=i+1;o.beat=1;V.pts('wrestle');gain(ST,[8,10,12][i],`You beat ${o.name}`,i===2?'Nobody is left to wrestle.':'The next one is bigger.');K(300,700,.3,'triangle',.1)}else if(m.p<=0)lost()}
  else if(m.k==='fish'){bob.position.y=-.5+Math.sin(V.real*3)*.05-(m.bite?.18:0);if(!m.bite&&m.t>0&&(m.w=(m.w||0)+d)>1.2+(m.r??=R()*2.4)){m.bite=1;m.b2=1.15;K(900,500,.12,'sine',.1)}else if(m.bite&&(m.b2-=d)<0){stop();say('It got away','',1)}}}
function lost(){const o=mode?wrestlers[mode.i]:null;stop();const m=fail(ST,3);V.lick=V.time+12;say(o?`${o.name} throws you`:'You walked away',`You land badly. ${m}`,2.2);K(150,60,.3,'sawtooth',.08)}

/* ---------- trading: shake on it, ask for more, or pretend to leave ---------- */
const one={ore:'ore',copper:'copper',beads:'beads',fish:'fish',cloth:'fine cloth'},amt=(k,n)=>k==='beads'?`${n} string${n>1?'s':''} of beads`:`${n} ${one[k]}`;
const DEALS=[{name:'fish',hi:'Fresh this morning. Some morning.',pal:'#3f8f8a',list:[['copper',1,'fish',3],['fish',3,'copper',1]]},
 {name:'cloth',hi:'Feel that. No, wash your hands. Now feel that.',pal:'#c9485b',list:[['copper',2,'cloth',1]]},
 {name:'beads',hi:'Everybody wants beads. Nobody knows why. I do not ask.',pal:'#e0a13a',list:[['copper',1,'beads',1],['beads',3,'copper',2]]}];
function trade(t,line){const d=t.d,ok=([g,n])=>V.bag[g]>=n,left=([, ,k,n])=>k!=='copper'||t.stock>=n,ch=d.list.filter(x=>ok(x)&&left(x)).map(x=>[`${amt(x[0],x[1])} for ${amt(x[2],x[3])}`,()=>haggle(t,x)]);
  const wants=d.list.filter(x=>!ok(x)).map(x=>`${amt(x[0],x[1])} gets you ${amt(x[2],x[3])}`);ch.push(['Leave',close,1]);ask(t,{name:t.name,sub:`Trades ${d.name}`,pic:t.m,line:line||d.hi,note:t.sulk>V.time?'He is still annoyed with you.':!ch[1]?`${wants.join('. ')}.`:'',ch:t.sulk>V.time?[['Leave',close,1]]:ch})}
function haggle(t,x){const [g,n,k,m]=x,c=V.st[CH]-5+(edge(CH)?1:0),p1=clamp(.6+c*.06,.25,.92),p2=clamp(.34+c*.06,.1,.8),hard=Math.ceil(m*.8),do_=(extra,f,why)=>{V.bag[g]-=n;V.bag[k]+=m+extra;if(k==='copper')t.stock-=m;else if(g==='copper')t.stock+=n;deals++;V.pts('trade');const q=Math.max(1,f-(deals>>2));rep(CH,q);K(500,800,.15,'triangle',.08);trade(t,`${why} You got ${amt(k,m+extra)}. +${soft(q)} Charm.`)},
   no=()=>{t.sulk=V.time+18;const s=fail(CH,2);K(250,140,.25,'sawtooth',.06);ask(t,{name:t.name,sub:`Trades ${t.d.name}`,pic:t.m,line:['My children would starve. I do not have children, but still.','Then go. See if I watch you leave.','That is not a price. That is an insult with numbers.'][R()*3|0],note:`No deal for a while. ${s}`,ch:[['Leave',close,1]]})};
  ask(t,{name:t.name,sub:`Trades ${t.d.name}`,pic:t.m,line:`${amt(g,n)}, and you get ${amt(k,m)}. That is a fair price.`,ch:[['Shake on it',()=>do_(0,2,'Pleasure.')],[`Ask for one more (${Math.round(p1*100)}%)`,()=>R()<p1?do_(1,5,'Fine. One more. You are robbing me.'):no()],[`Pretend to walk away (${Math.round(p2*100)}%)`,()=>R()<p2?do_(Math.max(2,hard),8,'Wait. Come back. Please.'):no()],['Never mind',()=>trade(t),1]]})}
function craft(){const at={x:ANVIL[0],z:ANVIL[1]},c=V.bag.copper,ch=[];
  if(c>=1)ch.push(['Beads: 1 copper makes 2',()=>{V.bag.copper--;V.bag.beads+=2;K(900,1300,.1,'triangle',.08);const f=(V.made=(V.made||0)+1)<4?2:0;if(f)rep(WI,f);hud();craft()}]);
  if(c>=2&&!V.head)ch.push(['Copper spearhead: 2 copper',()=>{V.bag.copper-=2;V.head=1;V.dmg++;close();gain(WI,4,'A copper spearhead','Your throws hit harder.');K(600,1200,.2,'square',.06)}]);
  if(c>=3&&!wheel)ch.push(['Something round: 3 copper',()=>{V.bag.copper-=3;wheel=true;cartM.visible=true;V.perks.scan=true;V.pts('wheel');close();gain(WI,15,'You invented the wheel','You are 2,000 years early. Nobody writes it down. You can haul more ore.');K(200,800,.6,'triangle',.1)}]);
  ch.push(['Leave',close,1]);ask(at,{name:'The anvil',sub:`You have ${c} copper`,line:c?'What will it be?':'You need copper first.',ch})}

const me={
 name:'copper',rivalAt:55,linen:1,garb:['#d9a05a','#c9683f','#3f8f8a','#e6d3a8','#b8485b'],water:'#2f93b0',motes:'#ffd9a0',ripen:0,busy,
 start:['Everybody wants copper','Dig green rock on the right. Smelt it. Spend it. The rest is up to you.'],over:['The sun is going down','Time to go home.'],
 items:{ore:'Ore',copper:'Copper',beads:'Beads',fish:'Fish',cloth:'Cloth'},bag:{},worth:{ore:.5,copper:2,beads:1,fish:.5,cloth:4},loot:['copper','cloth','beads','ore'],
 food:[['fish',1]],gifts:['beads','cloth','fish'],homeCost:[0,{copper:1},{copper:3},{copper:4,cloth:1},{copper:6,cloth:2}],
 homeModel(t){if(!t)return H.leanTo();const s=[0,.72,.95,1.1,1.25][t],w=['','#c99a6a','#dcb487','#ecd0a4','#f7e6c8'][t],p=[[box(4.4*s,2.5,3.6*s),w,m4(0,1.2,0)],[box(4.7*s,.26,3.9*s),'#8f4f34',m4(0,2.55,0)],[box(4.44*s,.3,3.64*s),'#2f8f8a',m4(0,2.1,0)],[box(1,1.8,.14),'#3d251b',m4(.6*s,.9,1.8*s)],[box(.6,.5,.12),'#3d251b',m4(-1.1*s,1.4,1.8*s)]];
  if(t>1)for(const q of[1,-1])p.push([box(.22,1,2.4),w,m4(q*2.3*s,.45,1.8*s+1)]);if(t>2)p.push([box(2.9*s,2.1,2.5*s),w,m4(-.5,3.7,-.3)],[box(3.2*s,.24,2.8*s),'#8f4f34',m4(-.5,4.85,-.3)],[box(.6,.7,.12),'#3d251b',m4(-.9,3.8,1.25*s-.3)],[box(.6,.7,.12),'#3d251b',m4(.3,3.8,1.25*s-.3)]);
  if(t>3){p.push([box(1.6,1.6,1.5),w,m4(-.9,5.7,-.4)],[cone(1.3,1,4),'#d9783c',m4(-.9,7,-.4,0,PI/4)]);for(const q of[1,-1])p.push([cyl(.07,.09,4.6,6),'#d9783c',m4(q*2.9,2.3,2.8)],[box(.7,1.3,.05),'#2f8f8a',m4(q*2.9+.36,3.8,2.8)])}return p},
 rich(v){v.bag.copper+=Math.round(v.w/40)},
 wants:[
  {bar:0,want:'fish',n:2,hello:'I have eaten wheat every day of my life. Everybody has. Do you have literally anything else?',thanks:'It has a face and I do not care.',spot:[6,5]},
  {bar:14,want:'beads',n:1,hello:'My sister has beads. I am not saying anything else.',thanks:'They are bigger than hers. I checked.',spot:[-12.5,-9.5]},
  {bar:26,want:'joke',n:0,hello:'All anyone says now is copper, copper, copper. Surprise me.',thanks:'Ha! That was worth more than copper. Do not tell them.',spot:[12,-18]},
  {bar:42,want:'cloth',n:1,hello:'I would like to wear something that did not recently have legs.',thanks:'It is so soft. What is it? Do not tell me.',spot:[-31,-14]},
  {bar:56,want:'feat',n:0,hello:'There is a lion on the hill. I notice you are down here.',thanks:'I saw the whole thing. I will need you to describe it anyway.',spot:[14,33]}],
 featNote:'Wants: the man who kills the lion.',
 snub:['Do you own anything? At all?','I only talk to men with copper.','You dig for the chief. I have seen you.','Come back when you are somebody.'],
 nope:['I would sooner marry the furnace.','No. But I like the confidence. Less of it.','Let us both forget this.'],laugh:8,
 jokes:[{q:'How do you make a small fortune in copper?',o:['Start with a large one.','Dig carefully and save.','Find a good mine.']},{q:'Why does the chief never visit his mine?',o:['He is afraid someone will hand him a shovel.','He is a busy man.','It is dark and dangerous.']},{q:'I told the smith I wanted something for my wife.',o:['He said it was a fair trade.','He made her a necklace.','He asked what she liked.']},{q:'What is the difference between ore and my brother?',o:['Ore gets brighter when you heat it.','Ore is a mineral.','About the same weight.']},{q:'My neighbor says he invented fire.',o:['I said, that was old news.','He did not. It is much older.','I wished him well.']}],
 meh:['You wrestled a man to the ground. And then what did you say?','You melted a rock. I was there. It took a while.','You got a good price. I am not a price.','You dug a hole and water came out. Well done.'],
 heir:['So what have you fought?','I knew your father. He would have checked the temperature.','Your father could sell a man his own hat.','Your father kept this village alive. You look thirsty.'],
 wow:['You are the one who did that? Stand there a moment.','You understand things. It is very annoying. Sit down.','I know you are working on me. Keep going.','Everyone here is alive because of you. That is quite attractive.'],
 tags:{fish:'wants fish',beads:'wants beads',joke:'wants to laugh',cloth:'wants fine cloth',feat:'wants the lion gone'},
 kinds:{lion:{hp:6,r:1.2,y:1.15,walk:.8,run:7.4,name:'the lion'},raider:{hp:2,r:.8,y:1.2,walk:4.4,run:5.6,name:'a raider'},donkey:{hp:99,r:.1,y:1,walk:.5,run:1,name:'a donkey'}},beast,
 clear:[[...MINE1,8],[...MINE2,8],[...ANVIL,4],[...FURN,4],[...MAT,7],[...LION,8],[...RING,9],[-9.5,20,9],[...WELL,3],[20,2,8]],
 tint(x,z,up,r,gr,h){return h>21+Math.sin(x*.3+z*.2)*2.5?'#efe6da':up<.8?(r>70?'#a8836a':'#a3805f'):r<9.5?'#c9a06c':Math.hypot(x-MAT[0],z-MAT[1])<4.4?'#e6c98f':Math.hypot(x+9.5,z-20)<7?'#c9a06c':r>74?'#b39a5e':gr>.55?'#d6b968':gr>.15?'#c2b25e':gr>-.35?'#a9a653':'#93994c'},
 trees(many){const olive=(a,b)=>bake([[cyl(.2,.32,1.5,6),'#6f5644',m4(0,.7,0,0,0,.1)],[ball(1.05,1),a,m4(.1,2.1,0,0,0,0,1.2,.8,1.1)],[ball(.75,1),b,m4(.85,1.9,.3)],[ball(.7,1),b,m4(-.8,2,-.2)]],.1),cyp=bake([[cyl(.14,.2,1,6),'#5b3b29',m4(0,.4,0)],[cone(.75,4.6,8),'#3f6b48',m4(0,3,0)],[cone(.55,2.6,8),'#4d7c52',m4(0,4.4,0)]],.08);
  many(olive('#8a9a58','#9fac68'),46,.5,2.8,.8,1.5,.1);many(cyp,40,.45,2.8,.8,1.5,.1);many(bake([[ball(1,1),'#b28d68',m4(0,.35,0,.3,.5,0,1.2,.8,1)],[ball(.62,1),'#9a7653',m4(.95,.25,.3)],[ball(.16,0),'#2fa58c',m4(-.5,.85,.5)],[ball(.12,0),'#57cdb0',m4(.3,.95,.55)]]),22,1.2,3,.5,1.4,.15)},
 build(v){V=v;claim=v.w>=45;mode=null;smelts=dug=drove=wins=deals=raidN=0;rock=null;wheel=wellDone=false;haul={};gauge(null);
  const nm=[...(v.o.men||[])],name=()=>nm.pop()||['Belu','Lykos','Ramun','Doros'][R()*4|0],look=(b=R()<.6)=>({skin:R()*6|0,hair:R()*5|0,style:R()*4|0,nose:R()*3|0,jaw:R()*3|0,beard:b,bg:R()*4|0});
  const man=(x,z,fur,big,k=look())=>{const n=name(),b=person(k,fur,big);H.scene.add(b.g);return{...b,name:n,m:{name:n,t:[],k},x,z,a:Math.atan2(-x,-z),ph:R()*6,sp:0}};
  for(const [x,z,ry,s,w,b] of[[-8,-3,1.1,1,'#e0b98c','#2f8f8a'],[7,-7,-.7,1.05,'#ecd0a4','#c9485b'],[-2.5,-11,.1,.95,'#dcb487','#d9a03c']]){put(mesh(house(w,b)),x,z,ry,s);solid(x,z,3*s)}
  /* furnace, anvil, cart, well */
  put(mesh([[cyl(.62,.95,2,9),'#a5603f',m4(0,.9,0)],[cyl(.42,.5,.5,9),'#7f4630',m4(0,2.05,0)],[ball(.36,1),'#ffb23e',m4(0,2.25,0)],[box(.55,.5,.3),'#2a1210',m4(0,.4,.85)],[box(.4,.3,.3),'#ff7a2e',m4(0,.36,.9)],[ball(.42,1),'#8a5a34',m4(1.3,.35,.3,0,0,0,1.3,.7,.8)],[cyl(.07,.07,.8,5),'#5b3b29',m4(.8,.35,.3,0,0,PI/2)],[cone(.5,.5,7),'#3a2a26',m4(-1.2,.2,.5)],[ball(.16,0),'#2fa58c',m4(-1.1,.5,.9)],[ball(.14,0),'#57cdb0',m4(-.8,.15,1.1)]]),...FURN,-PI/2-.3);solid(...FURN,1.15);
  put(mesh([[cyl(.5,.6,.7,8),'#6b4630',m4(0,.3,0)],[box(.9,.3,.5),'#8f8a86',m4(0,.78,0)],[cyl(.04,.04,.6,5),'#8a5a34',m4(.2,1,.1,0,0,1.2)],[box(.16,.16,.3),'#d9783c',m4(-.08,1.08,.1)],[box(1.5,.08,.7),'#94653d',m4(1.5,.75,0)],[cyl(.05,.05,.7,5),'#6b4630',m4(.9,.35,.2)],[cyl(.05,.05,.7,5),'#6b4630',m4(2.1,.35,-.2)],[ball(.1,1),'#e8904c',m4(1.3,.86,.1)],[ball(.1,1),'#e8904c',m4(1.6,.86,-.1)]]),...ANVIL,-2);solid(...ANVIL,.8);
  {const w=(x,z)=>[[cyl(.55,.55,.12,12),'#8a5a34',m4(x,.5,z,0,0,PI/2)],[cyl(.14,.14,.2,8),'#d9783c',m4(x,.5,z,0,0,PI/2)]];cartM=put(mesh([[box(1.3,.12,1.8),'#a8774a',m4(0,.75,0)],[box(.08,.45,1.8),'#94653d',m4(.62,1,0)],[box(.08,.45,1.8),'#94653d',m4(-.62,1,0)],[cyl(.05,.05,1.7,5),'#6b4630',m4(.4,.7,1.6,PI/2)],[cyl(.05,.05,1.7,5),'#6b4630',m4(-.4,.7,1.6,PI/2)],...w(.8,-.2),...w(-.8,-.2),[ball(.25,0),'#2fa58c',m4(.1,.95,-.3)],[ball(.22,0),'#57cdb0',m4(-.2,.95,.2)]]),20.5,1,1.2);cartM.visible=false}
  put(mesh([...Array.from({length:10},(_,i)=>[ball(.26,1),i%2?'#b9a48c':'#a08a72',m4(Math.sin(i*.628)*1,.12,Math.cos(i*.628)*1)])]),...WELL);solid(...WELL,.9);
  wellM=put(mesh([...Array.from({length:12},(_,i)=>[ball(.27,1),i%2?'#c9b59c':'#ab957c',m4(Math.sin(i*.523)*1,.55,Math.cos(i*.523)*1)]),[cyl(.85,.85,.1,12),'#2f93b0',m4(0,.55,0)],[cyl(.06,.07,2.4,5),'#6b4630',m4(1.05,1.2,0)],[cyl(.06,.07,2.4,5),'#6b4630',m4(-1.05,1.2,0)],[cyl(.07,.07,2.4,6),'#7a5236',m4(0,2.3,0,0,0,PI/2)],[cyl(.17,.13,.3,7),'#b8603c',m4(0,1.5,0)]]),...WELL);wellM.visible=false;
  mine(...MINE1,false);mine(...MINE2,true);
  /* market */
  traders=STALLS.map(([x,z],j)=>{const a=Math.atan2(3-x,16-z),g={fish:['#9fc4cf','#7fb0bf'],cloth:['#c9485b','#3f6bb0'],beads:['#e8604c','#ffd24a']}[DEALS[j].name];put(mesh([...hang(DEALS[j].pal),...Array.from({length:7},(_,i)=>j===1?[box(.34,.14+.1*(i%3),.6),g[i%2],m4((i-3)*.37,1,.5)]:[ball(.13,1),g[i%2],m4((i-3)*.36,.98,.35+(i%2)*.3,0,0,0,j?1:1.7,.7,1)])]),x,z,a);solid(x,z,1.5);
    const t=man(x+Math.sin(a+.75)*2.5,z+Math.cos(a+.75)*2.5,['#3f8f8a','#b8485b','#d9a03c'][j],1.02);return{...t,a,d:DEALS[j],stock:TUNE.stock,sulk:0}});
  for(const [x,z] of[[-16,23],[-13,25],[-3,25.5]]){const k=spawn('donkey',x,z);k.own=k.tame=1}
  /* wrestling circle */
  put(mesh(Array.from({length:22},(_,i)=>[ball(.2,0),i%2?'#8f6543':'#d9c19a',m4(Math.sin(i*.2856)*4.3,.05,Math.cos(i*.2856)*4.3)])),...MAT);
  wrestlers=[0,1,2].map(i=>man(MAT[0]-3.2+i*1.1,MAT[1]-2.2-i*.9,'#8a5a34',[1,1.13,1.3][i],{...look(i>0),jaw:2}));wrestlers.forEach(w=>w.a=.9);
  men=HANDS.map(([x,z])=>({...man(x,z,'#8f6543',1.02),hired:0,tm:TUNE.shift}));
  V.crew=[...men,...traders,...wrestlers];
  /* the stone circle still stands */
  for(let i=0;i<7;i++){const a=i/7*6.283,up=i||v.o.circle,m=put(mesh([[box(1.1,4.2,.75),i%2?'#b5aea5':'#a29b92',m4(0,1.9,0)],[box(.9,.4,.6),'#a9a29a',m4(0,4.1,0,0,0,.1)]]),RING[0]+Math.sin(a)*5.5,RING[1]+Math.cos(a)*5.5,a);if(!up)m.rotation.x=1.5;else solid(m.position.x,m.position.z,.8)}
  bob=put(mesh([[ball(.16,1),'#e8604c'],[cyl(.02,.02,.4,4),'#fff',m4(0,.25,0)]]),30,-10);bob.visible=false;
  spawn('lion',...LION).own=1;
 },
 marks:()=>[...men.map(c=>({pl:1,n:c.name,y:2.5,sub:()=>c.hired?'your miner':claim?'wants work':"the chief's man",at:()=>dist(c,V)<16||claim&&!c.hired&&dist(c,V)<30?[c.x,c.z]:null})),{n:'Furnace',pl:1,y:3.4,at:()=>FURN},{n:"Chief's mine",pl:1,y:4.8,at:()=>claim&&!near(MINE1,14)?null:MINE1},{n:'Mine',pl:1,y:4.8,sub:()=>claim?'yours':`for sale: ${TUNE.claim} copper`,at:()=>MINE2},{n:'Market',pl:1,y:4,at:()=>[-9.5,19.5]},{n:'Village',pl:1,y:6,at:()=>near([0,0],23)?null:[0,0]},
  {n:'Anvil',pl:1,y:2.2,sub:()=>'make things',at:()=>near(ANVIL,20)?ANVIL:null},...traders.map(t=>({pl:1,n:t.name,y:2.5,sub:()=>`trades ${t.d.name}`,at:()=>near([t.x,t.z],12)?[t.x,t.z]:null})),{n:'Well',pl:1,y:2.4,sub:()=>wellDone?'you dug this':'half dug',at:()=>near(WELL,wellDone?8:18)?WELL:null},{n:'Wrestling',pl:1,y:3.2,at:()=>wins<3?MAT:null},{n:'Lion',pl:1,y:2.8,at:()=>{const l=V.an.find(a=>a.kind==='lion'&&!a.dead);return l?[l.x,l.z]:null}},{n:'Fishing',pl:1,y:2,at:()=>{const a=Math.atan2(V.x-LAKE[0],V.z-LAKE[1]);return near(LAKE,46)?[LAKE[0]+Math.sin(a)*(LAKE[2]+3),LAKE[1]+Math.cos(a)*(LAKE[2]+3)]:null}},
  {n:'Raider',riv:1,y:2.6,at:()=>{const l=V.an.find(a=>a.kind==='raider'&&!a.dead);return l?[l.x,l.z]:null},sub:()=>'throw something'},{n:'Old painting',pl:1,y:6,at:()=>near(H.WALL,40)?H.WALL:null},{n:'Stone circle',pl:1,y:5.4,at:()=>near(RING,34)?RING:null}],
 act(){
  for(const t of traders)if(dist(t,V)<3)return{t:`Trade with ${t.name}`,go:()=>trade(t)};
  for(const c of men)if(claim&&!c.hired&&dist(c,V)<3){const [k,n]=TUNE.wage;return{t:`Hire ${c.name}, miner (${n} fish)`,go:()=>{if(V.bag[k]<n){say(`${c.name} wants ${n} fish`,'Men who dig get hungry.',2);return}V.bag[k]-=n;c.hired=1;c.tm=TUNE.shift;V.pts('hire');hud();gain(WI,4,`You hired ${c.name}`,'He digs. You take the ore. This is called business.')}}}
  if(near(FURN,3.2))return V.bag.ore?{t:`Smelt ${Math.min(3,V.bag.ore)} ore`,go:smelt}:{t:'You need ore to smelt',go:()=>say('No ore','Dig some at the mine.',1.6)};
  if(near(ANVIL,2.7))return{t:'Make something',go:craft};
  if(near(MINE2,5))return claim?{t:'Dig in your mine',go:()=>dig(true)}:{t:`Buy this mine (${TUNE.claim} copper)`,go:()=>{if(V.bag.copper<TUNE.claim){say('Not yet',`It costs ${TUNE.claim} copper. The chief's mine is next door.`,2.4);return}V.bag.copper-=TUNE.claim;claim=true;V.pts('claim');gain(WI,6,'You own a mine','Everything you dig is yours. Men will work for you now.');K(300,900,.5,'triangle',.1)}};
  if(near(MINE1,5))return{t:"Dig in the chief's mine",go:()=>dig(false)};
  if(near(MAT,4.4)&&wins<3)return(V.lick||0)>V.time?{t:'Catch your breath',go(){}}:{t:`Wrestle ${wrestlers[wins].name} (${wins+1} of 3)`,go:()=>wrestle(wins)};
  if(near(WELL,2.9)&&!wellDone)return{t:'Finish digging the well',go:()=>{mode={k:'well',at:WELL,t:0}}};
  if(lakeD()<LAKE[2]+5.6)return{t:'Fish',go:cast};
  if(near(V.wallP,4.5))return{t:'Look at the old painting',go:()=>say(V.o.painted?'Still up there':'Still not your family',V.o.painted?'4,500 years later. He would be unbearable about it.':'Somebody else\'s ancestor, still showing off.',3.2)};
  if(near(RING,5))return{t:'Look at the stones',go:()=>say(V.o.circle?'Your family finished this':'One is still lying down',V.o.circle?'Still nobody knows what it is for.':'Your family had the chance.',3)};
  if(near([0,0],4)){if(V.bag.fish>=2)return{t:'Share 2 fish with everyone',go:()=>{V.bag.fish-=2;V.pts('feast');gain(HE,fameOf([9,8,7,6,5,5,4],V.feasts++),'You fed the village','Somebody cried. It may have been the smoke.');K(400,600,.2,'triangle',.08)}};if(V.time>60)return{t:'End the day early',go:()=>V.time=H.DAY}}
  return null},
 strike(s,a){K(140,60,.18,'square',.08);s.l=9;H.scene.remove(s.m);puff(s.p.x,s.p.y,s.p.z,a.kind==='lion'?'#b8323e':'#e2d3b8',6);a.hp-=V.dmg;
  if(a.kind==='lion'){if(a.hp<=0){a.dead=a.got=1;a.fall=0;a.sp=0;V.big='lion';V.perks.shield=true;V.pts('lion');K(300,70,1,'sawtooth',.1);gain(ST,26,'You killed the lion','Everyone in the village suddenly saw it too.')}else{const n=Math.ceil(a.hp/V.dmg);a.st='charge';a.tm=8;say('The lion is coming',`Sidestep. ${n} more hit${n>1?'s':''}.`,1.8);K(120,70,.6,'sawtooth',.12)}}
  else if(a.hp<=0){if(a.got2){V.bag[a.got2[0]]+=a.got2[1];hud()}a.st='gone';a.tm=9;a.beat=1;drove++;V.pts('drive');if(drove===4)V.perks.rapid=true;const pay=edge(ST)?1:0;if(pay){V.bag.copper++;hud()}gain(ST,7,'Raider driven off',`${a.got2?'You got your things back. ':''}${pay?'The traders pay you 1 copper.':''}`);a.got2=null}
  else say('Hit','One more should do it.',1);return true},
 think(a,d){const D=dist(V,a),away=Math.atan2(a.x-V.x,a.z-V.z);let sp=0,ts=2,to=a.ta;a.tm-=d;
  if(a.kind==='lion'){if(a.st==='charge'){sp=a.run;to=away+PI;ts=1.7;if(D<a.r+1&&V.inv<V.time){a.ouch='The lion got you';hurt(a)}if(a.st==='charge'&&(a.tm<0||Math.hypot(a.x-a.hx,a.z-a.hz)>34)){a.st='calm';a.tm=5}}
   else if(a.st==='calm'){sp=2.2;to=Math.atan2(a.hx-a.x,a.hz-a.z);if(a.tm<0)a.st='graze'}
   else if(D<11&&V.inv<V.time){a.st='charge';a.tm=7;say('Lion','Spears, or run. Ideally spears.',2);K(110,60,.8,'sawtooth',.14)}
   else{if(a.tm<0){a.tm=3+R()*3;a.go=R()<.5;to=Math.hypot(a.x-a.hx,a.z-a.hz)>7?Math.atan2(a.hx-a.x,a.hz-a.z):R()*6.28}sp=a.go?a.walk:0}}
  else if(a.kind==='raider'){ts=5;if(a.st==='gone'){sp=a.run;to=away;if(a.tm<0||D>46){H.scene.remove(a.g);a.dead=a.got=a.rm=1;a.fall=1;if(!a.beat&&a.got2)say('The raider got away','With your things.',2)}}
   else{const you=D<20||a.seen;if(you)a.seen=1;const tx=you?V.x:-9.5,tz=you?V.z:19;to=Math.atan2(tx-a.x,tz-a.z);sp=a.walk;if(you&&D<1.5){const ks=me.loot.filter(k=>V.bag[k]);if(ks.length&&V.inv<V.time){const k=ks.sort((x,y)=>V.bag[y]*me.worth[y]-V.bag[x]*me.worth[x])[0],n=Math.max(1,Math.round(V.bag[k]*(.4-.07*V.home)));V.bag[k]-=n;a.got2=[k,n];hud();say('Robbed',`He took ${amt(k,n)}. Hit him to get it back.`,2.4);K(300,120,.3,'sawtooth',.08)}a.st='gone';a.tm=11}else if(!you&&Math.hypot(tx-a.x,tz-a.z)<4){a.w=(a.w||0)+d;sp=0;if(a.w>6){a.st='gone';a.tm=10;for(const t of traders)t.stock=Math.max(1,t.stock-1);say('Raiders hit the market','The traders have less to spend.',2)}}if(a.tm<-45){a.st='gone';a.tm=9}}}
  else{if(a.tm<0){a.tm=3+R()*5;a.go=R()<.35;to=Math.hypot(a.x-a.hx,a.z-a.hz)>2.5?Math.atan2(a.hx-a.x,a.hz-a.z):R()*6.28}sp=a.go?a.walk:0}
  a.ta=to;turn(a,to,ts*d);a.sp=lerp(a.sp,sp,1-Math.exp(-d*5));a.x+=Math.sin(a.a)*a.sp*d;a.z+=Math.cos(a.a)*a.sp*d;slide(a,a.kind==='lion'?.5:.35);a.ph+=a.sp*d*(a.kind==='raider'?1.05:2.2)},
 step(d){play(d);
  if(rock){rock.t-=d;if(R()<.5)puff(rock.x+(R()-.5)*2,ground(rock.x,rock.z)+3,rock.z+(R()-.5)*2,'#8f6543',1,1);if(rock.t<0){const r=rock;rock=null;puff(r.x,ground(r.x,r.z)+.5,r.z,'#a8794f',14,5);K(80,35,.6,'sawtooth',.14);if(Math.hypot(V.x-r.x,V.z-r.z)<2.6)hurt({x:r.x+.3,z:r.z+.3,kind:'rock',ouch:'The roof got you'})}}
  for(const c of men)if(c.hired){c.tm-=d;if(c.tm<0){c.tm=TUNE.shift;V.bag.ore++;dug++;hud()}}
  for(const t of[...traders,...wrestlers,...men])if(dist(t,V)<7)turn(t,Math.atan2(V.x-t.x,V.z-t.z),d*4);
  for(const t of traders){t.re=(t.re||0)+d;if(t.re>25&&t.stock<TUNE.stock){t.re=0;t.stock++}}
  smoke-=d;if(smoke<0){smoke=.5;puff(FURN[0],ground(...FURN)+2.9,FURN[1],'#6b5a55',1,1.2)}
  while(raidN<TUNE.raids.length&&V.time>TUNE.raids[raidN]){const n=raidN>1?2:1;raidN++;const q=Math.atan2(V.x,V.z)+(R()-.5)*2.4;for(let i=0;i<n;i++){const a=spawn('raider',clamp(V.x+Math.sin(q+i*.25)*30,-70,70),clamp(V.z+Math.cos(q+i*.25)*30,-70,70));a.own=1;a.st='in';a.tm=0}say(n>1?'Two raiders':'A raider','They want what you have. Two good throws each.',2.4);K(500,250,.3,'triangle',.08)}
  V.an=V.an.filter(a=>!a.rm)},
 extra:()=>(claim?8:0)+men.filter(c=>c.hired).length*3,
 tally:()=>[claim?'owned a mine':'dug for the chief',smelts&&`poured copper ${smelts} time${smelts>1?'s':''}`,deals&&`made ${deals} deal${deals>1?'s':''}`,wins&&`won ${wins} wrestling match${wins>1?'es':''}`,drove&&`drove off ${drove} raider${drove>1?'s':''}`].filter(Boolean).join(', ')
};
window.valley.copper={get claim(){return claim},get mode(){return mode},set claimed(x){claim=x},TUNE};
return me};
