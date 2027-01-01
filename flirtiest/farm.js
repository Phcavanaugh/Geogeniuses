/* Survival of the Flirtiest, era 2: First farms, 8000 BC. Same valley, 2,000 years later. Loaded by valley.js as eras[1]. */
window.valley.eras[1]=H=>{
const {M:m4,mesh,bake,ball,cyl,cone,box,taper,tube,clamp,lerp,ground,LAKE,put,solid,spawn,say,gain,rep,fail,soft,hud,hurt,dist,turn,slide,puff,person,thiefHit}=H,R=Math.random;
const ST=0,WI=1,CH=2,HE=3;   // the four parts of status, as in valley.js
const GROW=28,YIELD=3,JAR=6,PEN=[-14,23],HIVE=[45,29],RING=[2,-41],OVEN=[-4.6,6.2],BULL=[-26,40],
 WILD=[[28,18],[6,31],[-27,18],[-31,-3],[-19,-27],[14,-31]],REGROW=50;   // wild grain: 1 each, back after this many seconds
let wild=[];
let V,plots=[],pen=0,harvest=0,driven=0,bees=null,raid=16,ring,goats=0;
const lakeD=()=>Math.hypot(V.x-LAKE[0],V.z-LAKE[1]),near=(p,d)=>Math.hypot(V.x-p[0],V.z-p[1])<d;
const wheat=(st,top)=>{const p=[];for(let i=0;i<20;i++){const x=(i%5-2)*.38+(R()-.5)*.2,z=((i/5|0)-1.5)*.48+(R()-.5)*.2,l=(R()-.5)*.25;p.push([cyl(.02,.03,1.1,4),st,m4(x,.55,z,l,0,l)],[cone(.075,.36,5),top,m4(x-l*.95,1.2,z+l*.95,l,0,l)])}return p};
const beast=kind=>{const T3=H.T3,g=new T3.Group(),legs=[];let body;
  const L=(xs,zs,y,r,h,col,ft)=>{for(const z of zs)for(const x of xs){const m=mesh([[cyl(r,r*.8,h,6),col,m4(0,-h/2,0)],[cyl(r,r*1.05,h*.15,6),ft,m4(0,-h*.93,0)]]);m.position.set(x,y,z);legs.push(m);g.add(m)}};
  if(kind==='goat'){const f=['#f1e6d2','#b07c50','#7a6a60','#d9c1a0'][R()*4|0],d='#4a3428';
    body=mesh([[ball(.36,2),f,m4(0,.82,-.05,0,0,0,.82,.88,1.5)],[cyl(.12,.2,.48,7),f,m4(0,1.1,.5,.55)],[ball(.16,2),f,m4(0,1.36,.7,.3,0,0,.85,.95,1.45)],[ball(.07,1),'#d99f8c',m4(0,1.29,.92)],[cone(.07,.3,4),'#fff',m4(0,1.1,.78,Math.PI)],
      ...[1,-1].flatMap(s=>[[taper([[s*.07,1.48,.6],[s*.13,1.72,.48],[s*.2,1.74,.25],[s*.26,1.6,.12]],.04,.012,8),d],[ball(.09,1),f,m4(s*.2,1.38,.58,0,0,s*-.5,1.5,.45,.7)],[ball(.032,1),'#ffd24a',m4(s*.115,1.41,.77)],[ball(.018,0),'#1c0b08',m4(s*.13,1.41,.79)]]),[cone(.06,.22,4),f,m4(0,1.05,-.6,-2.2)]]);L([.17,-.17],[.32,-.38],.62,.06,.62,f,d)}
  else if(kind==='boar'){const f='#5b4438',d='#33241e',h=[];for(let i=0;i<9;i++)h.push([cone(.06,.26,4),d,m4(0,1.08-.012*(i-4)**2,.42-i*.13,-.35)]);
    body=mesh([[ball(.42,2),f,m4(0,.7,-.05,0,0,0,.82,.92,1.4)],[ball(.32,2),f,m4(0,.72,.55,0,0,0,.85,.9,1.2)],[cyl(.1,.17,.34,7),'#6f5548',m4(0,.62,.92,1.45)],[cyl(.1,.1,.05,7),'#c98d80',m4(0,.6,1.1,1.45)],...h,...[1,-1].flatMap(s=>[[cone(.03,.18,4),'#fff3d6',m4(s*.12,.68,.98,-.3,0,-s*.3)],[cone(.08,.2,4),d,m4(s*.2,1.0,.5,0,0,-s*.4)],[ball(.03,0),'#ffce6b',m4(s*.2,.8,.8)]])]);L([.2,-.2],[.4,-.4],.42,.08,.42,d,'#1c0f0a')}
  else if(kind==='crow'){const f='#241c26';body=mesh([[ball(.17,1),f,m4(0,.24,0,.3,0,0,.8,.85,1.5)],[ball(.1,1),f,m4(0,.42,.2)],[cone(.035,.16,4),'#e9a13b',m4(0,.41,.34,1.57)],[box(.2,.03,.26),f,m4(0,.2,-.3,.3)],[ball(.02,0),'#fff',m4(.07,.45,.26)],[ball(.02,0),'#fff',m4(-.07,.45,.26)]]);
    for(const s of[1,-1]){const m=mesh([[box(.5,.025,.24),f,m4(s*.25,0,0)]]);m.position.set(s*.08,.3,0);legs.push(m);g.add(m)}}
  else{const f='#3c2620',d='#251612',w='#e9dcc4';
    body=mesh([[ball(.85,2),f,m4(0,1.55,-.25,0,0,0,.82,.88,1.5)],[ball(.72,2),d,m4(0,1.78,.55,0,0,0,.85,1,.95)],[cyl(.32,.5,.7,8),d,m4(0,1.7,1.15,1.1)],[ball(.34,2),f,m4(0,1.55,1.55,.35,0,0,.85,1,1.4)],[ball(.2,1),w,m4(0,1.32,1.93)],[ball(.05,0),d,m4(.08,1.36,2.1)],[ball(.05,0),d,m4(-.08,1.36,2.1)],
      ...[1,-1].flatMap(s=>[[taper([[s*.2,1.85,1.45],[s*.7,1.95,1.5],[s*.95,2.15,1.95],[s*.8,2.45,2.3]],.1,.02,10),'#fff3d6'],[ball(.12,1),f,m4(s*.42,1.7,1.38,0,0,-s*.3,1.6,.6,.7)],[ball(.06,1),'#fff',m4(s*.25,1.66,1.8)],[ball(.035,0),'#1c0b08',m4(s*.27,1.66,1.85)]]),[taper([[0,1.95,-1.4],[0,1.4,-1.6],[0,.8,-1.55]],.05,.03,6),d],[ball(.1,0),d,m4(0,.75,-1.55)]]);L([.38,-.38],[.6,-.95],.98,.17,.98,f,'#140b08')}
  g.add(body);return{g,legs,body}};
const eating=()=>plots.filter(p=>p.s>=2);
/* ---------- hired men: farmhands work the field and keep a third, the guard chases thieves and boars ---------- */
const PAY={hand:['grain',4],guard:['bread',2]};
const boss=c=>c.job==='hand'?'farmhand':'guard';
function crewStep(c,d){c.sp=0;if(!c.hired){if(dist(c,V)<8)turn(c,Math.atan2(V.x-c.x,V.z-c.z),d*4);return}
  const walk=(x,z,gap,sp)=>{const q=Math.hypot(x-c.x,z-c.z);if(q<=gap)return true;turn(c,Math.atan2(x-c.x,z-c.z),d*6);c.x+=Math.sin(c.a)*sp*d;c.z+=Math.cos(c.a)*sp*d;c.sp=sp;slide(c,.35);return false};
  if(c.job==='hand'){const ok=p=>(p.s===3||p.s===1||p.s===0&&V.bag.grain>2);
    if(!c.p||!ok(c.p)){if(c.p)c.p.by=null;c.p=plots.filter(p=>ok(p)&&!p.by).sort((a,b)=>(b.s===3)-(a.s===3)||(b.s===1)-(a.s===1)||Math.hypot(a.x-c.x,a.z-c.z)-Math.hypot(b.x-c.x,b.z-c.z))[0]||null;if(c.p)c.p.by=c;c.t=0}
    if(!c.p){walk(...c.home,1,2.4);return}
    if(walk(c.p.x,c.p.z+.7,.6,3.3)){c.t+=d;if(c.t>1.5){const p=c.p;p.by=null;c.p=null;if(p.s===3){p.s=0;p.g=0;V.bag.grain+=YIELD-1;harvest+=YIELD-1;V.pts('harvest')}else if(p.s===1)p.s=2;else{V.bag.grain--;p.s=1}show(p);hud()}}}
  else{let t=null,bd=17;if(V.th&&V.th.st!=='off'&&dist(V.th,V)<17)t=V.th;else for(const a of V.an)if((a.kind==='boar'||a.kind==='crow'&&(a.up||0)<1)&&a.st!=='gone'&&!a.dead){const q=dist(a,c);if(q<bd){bd=q;t=a}}
    if(t){if(walk(t.x,t.z,1.5,6.4)){if(t===V.th)thiefHit();else{t.st='gone';t.plot=null;V.pts('drive');say(`${c.name} saw off a ${t.kind}`,'Worth every loaf.',1.5)}}}else walk(V.x,V.z,3,clamp(dist(c,V)*1.2,2,6.2))}}
window.valley.plots=()=>plots.map(p=>p.s+(p.by?'*':''));
const stop=()=>{if(bees){H.scene.remove(bees.m);bees=null}};
const me={
 name:'farm',rivalAt:70,linen:1,water:'#3f9fc4',motes:'#fff0a8',ripen:1,
 start:['Get known before the harvest ends','Your field is on the right. Plant, water, then bake.'],over:['The harvest is over','Time to go home.'],
 items:{grain:'Grain',water:'Water',bread:'Bread',goat:'Goats',honey:'Honey'},bag:{grain:7},food:[['grain',2],['bread',1]],gifts:['bread','honey','grain'],homeCost:[0,{grain:5},{grain:8,bread:1},{grain:12,bread:2},{grain:16,bread:3,honey:1}],
 homeModel(t){if(!t)return H.leanTo();const w=['','#cf9f72','#e0b98c','#efd3ab','#fbe6c6'][t],s=[0,.72,1,1.12,1.25][t],p=[[box(4.4*s,2.5,3.6*s),w,m4(0,1.2,0)],[box(4.7*s,.26,3.9*s),'#b0603c',m4(0,2.55,0)],[box(1,1.8,.14),'#3d251b',m4(.6*s,.9,1.8*s)],[box(1.3,.16,.24),'#8a5a34',m4(.6*s,1.9,1.84*s)],[box(.6,.5,.12),'#3d251b',m4(-1.1*s,1.5,1.8*s)]];
  if(t>1)p.push([cyl(.3,.22,.6,8),'#b8603c',m4(1.9*s,.3,2.2*s)],[cyl(.24,.2,.45,8),'#5fb7b0',m4(1.4*s,.22,2.35*s)],[box(4.72*s,.12,.06),'#5fb7b0',m4(0,2.2,1.82*s)]);
  if(t>2)p.push([box(2.9*s,2.1,2.5*s),w,m4(-.5,3.7,-.3)],[box(3.2*s,.24,2.8*s),'#b0603c',m4(-.5,4.85,-.3)],[box(.6,.7,.12),'#3d251b',m4(-.9,3.8,1.25*s-.3)],[box(.6,.7,.12),'#3d251b',m4(.3,3.8,1.25*s-.3)]);
  if(t>3){p.push([box(1.6,1.6,1.5),w,m4(-.9,5.7,-.4)],[box(1.9,.22,1.8),'#b0603c',m4(-.9,6.6,-.4)]);for(const q of[1,-1])p.push([cyl(.06,.08,4.6,6),'#5b3b29',m4(q*2.9,2.3,2.6)],[box(.7,1.3,.05),'#e8604c',m4(q*2.9+.36,3.8,2.6)])}return p},worth:{grain:1,bread:3,goat:8,honey:5},loot:['grain','bread','honey'],
 rich(v){v.bag.grain+=Math.round(v.w/14)},
 wants:[
  {bar:0,want:'bread',n:1,hello:'I have been chewing raw grain since spring. I heard you can do something to it with fire?',thanks:'It is soft. It is warm. I may cry.',spot:[6,5]},
  {bar:14,want:'goat',n:1,hello:'Everybody promises me the stars. I want a goat.',thanks:'A goat! With legs and everything.',spot:[-12.5,-9.5]},
  {bar:26,want:'joke',n:0,hello:'All day it is wheat, wheat, wheat. Say something that is not about wheat.',thanks:'Ha! I have not laughed since we invented work.',spot:[13,-15]},
  {bar:42,want:'honey',n:1,hello:'I am sweet on anyone who brings me something sweet. That was a hint.',thanks:'You got stung for this. That is the nicest part.',spot:[-37,-19]},
  {bar:56,want:'feat',n:0,hello:'Anyone can own a goat. I want the man who tames that enormous bull.',thanks:'He just follows you around? Incredible. So will I.',spot:[16,40]}],
 featNote:'Wants: whoever tames the wild bull.',
 snub:['Do you even own a field?','I only talk to men with livestock.','Oh, you are the one who planted rocks.','Come back when you are somebody.'],
 nope:['I would rather marry the goat.','No. But the wheat looks nice.','I am washing my hair until autumn.'],
 jokes:[{q:'Why did we stop wandering and settle down?',o:['Somebody sat on the map.','Because farming supports more people per acre.','We were tired.']},{q:'What do you call a goat in the house?',o:['My brother-in-law.','A problem. Goats belong outside.','A goat.']},{q:'How is your wheat this year?',o:['Outstanding in its field.','About average, thank you.','It is a type of grass, really.']},{q:'Why did the farmer marry the potter?',o:['He heard she threw things nicely.','They had similar interests.','Pottery is useful for storing grain.']},{q:'I named my goat Winter.',o:['Because he eats everything and leaves.','Because he is white.','I also have one named Goat.']}],
 laugh:8,meh:['You tamed a bull. Did you teach it anything?','You grew wheat in straight lines. Riveting.','Everybody laughs at your jokes. I keep waiting for the rest.','You fed the village. So does rain, eventually.'],
 heir:['So what have you tamed?','I knew your father. He would have planted earlier.','Your father told that one better.','Your father fed this whole village. You look hungry.'],
 wow:['A man a bull listens to. All right.','That was clever. I do not say that often. I have never said it.','I have not stopped laughing since the harvest.','You look after people. I noticed.'],
 tags:{bread:'wants bread',goat:'wants a goat',joke:'wants to laugh',honey:'wants honey',feat:'wants the bull tamed'},
 kinds:{goat:{hp:9,r:.75,y:.85,walk:.8,run:7,name:'a goat'},boar:{hp:2,r:.85,y:.7,walk:3.2,run:8,name:'a boar'},crow:{hp:1,r:.65,y:.4,walk:5,run:9,name:'a crow'},bull:{hp:99,r:1.6,y:1.5,walk:.7,run:8.3,name:'the bull'}},beast,
 clear:[[22,-.4,9.5],[...PEN,7],[...HIVE,5],[...RING,9],[...BULL,9],...WILD.map(w=>[...w,2.6])],
 tint(x,z,up,r,gr,h){return h>19+Math.sin(x*.3+z*.2)*2.5?'#f3f6f2':up<.8?(r>70?'#8b9184':'#97897a'):r<9.5?'#c4a274':Math.abs(x-22)<7.4&&Math.abs(z+.4)<3.8?'#8f6a45':r>74?'#7d9a5e':gr>.6?'#c9c46a':gr>.2?'#9dbb58':gr>-.3?'#86ae52':'#77a34d'},
 trees(many,pine){const round=(a,b,fl)=>bake([[cyl(.17,.26,1.9,6),'#6b4630',m4(0,.9,0)],[ball(1.25,1),a,m4(0,2.7,0,0,0,0,1.05,.95,1)],[ball(.85,1),b,m4(.75,2.3,.35)],[ball(.8,1),b,m4(-.7,2.45,-.2)],[ball(.75,1),a,m4(.1,3.45,-.1)],...(fl?Array.from({length:16},(_,i)=>[ball(.11,0),fl,m4(Math.cos(i*2.4)*1.2,2.3+(i%6)*.26,Math.sin(i*2.4)*1.1)]):[])],.08);
   many(round('#5f9a45','#73ad4e'),46,.5,2.6,.8,1.5,.1);many(round('#7aa94a','#8dba58','#ffd9e2'),30,.5,2.6,.7,1.2,.1);many(pine('#3f7a4c','#4d8a56',0),44,.55,2.6,.8,1.6,.1);many(bake([[ball(1,1),'#a19a90',m4(0,.35,0,.3,.5,0,1.2,.8,1)],[ball(.62,1),'#8b857c',m4(.95,.25,.3)],[ball(.5,1),'#7f9f55',m4(-.2,.95,.1,0,0,0,1.2,.35,1)]]),18,1.2,3,.5,1.3,.15)},
 held:()=>bake([[ball(.055,1),'#9a938c',m4(0,.075,-.03,0,0,0,1.15,.9,1)]]),
 shot:()=>bake([[ball(.1,1),'#9a938c']]),
 build(v){V=v;V.crew=(v.o.men||['Ox','Bram','Tuk']).map((name,j)=>{const b=person({skin:R()*6|0,hair:R()*5|0,style:j,nose:1,jaw:1,beard:j!==1},['#6f8f4e','#6f8f4e','#7a2f3a'][j],j===2?1.1:1),h=[[14.5,8.5],[17,9.6],[-8.5,10.5]][j];H.scene.add(b.g);return{...b,name,job:j<2?'hand':'guard',home:h,x:h[0],z:h[1],a:R()*6,ph:R()*6,sp:0}});plots=[];harvest=driven=goats=0;raid=16;bees=null;pen=0;V.raise=0;
  for(const [x,z,ry,s] of[[-8,-3,1.1,1],[7,-7,-.7,1.05],[-2.5,-11,.1,.95],[11,3,-1.7,.9]]){const w='#d9b48a',p=[[box(5,2.7,4.2),w,m4(0,1.25,0)],[box(5.3,.28,4.5),'#b98d63',m4(0,2.7,0)],[box(2.6,1.3,2.4),'#e2c199',m4(-1,3.3,-.6)],[box(2.8,.2,2.6),'#b98d63',m4(-1,4,-.6)],[box(1.05,1.85,.12),'#3d251b',m4(.7,.95,2.1)],[box(1.3,.16,.2),'#8a5a34',m4(.7,1.95,2.12)],[box(.6,.5,.1),'#3d251b',m4(-1.3,1.6,2.1)],[cyl(.32,.24,.6,8),'#b8603c',m4(2,.3,2.6)],[cyl(.25,.2,.45,8),'#c97a4e',m4(2.55,.24,2.3)]];
    for(let i=0;i<6;i++)p.push([cyl(.07,.07,.5,5),'#7a4f30',m4(-2+i*.8,2.45,2.25,Math.PI/2)]);for(const q of[0,.5])p.push([cyl(.04,.04,3.2,5),'#7a4f30',m4(1.6+q,1.5,2.45,-.18)]);for(let i=0;i<6;i++)p.push([cyl(.03,.03,.55,5),'#7a4f30',m4(1.85,.35+i*.48,2.67-i*.088,0,0,Math.PI/2)]);
    put(mesh(p),x,z,ry,s);solid(x,z,3*s)}
  put(mesh([[ball(.85,1),'#c98a5c',m4(0,.35,0,0,0,0,1,1,1)],[box(.55,.42,.3),'#2a1210',m4(0,.38,.72)],[box(.4,.18,.3),'#ff8a3c',m4(0,.27,.76)],[cyl(.14,.18,.4,7),'#b8744a',m4(0,1.2,-.1)],[box(1.1,.5,.6),'#a9a096',m4(1.35,.25,.1)],[ball(.2,1),'#e0a458',m4(1.2,.6,.1,0,0,0,1.3,.75,1)],[ball(.18,1),'#d3924a',m4(1.6,.6,.15,0,0,0,1.3,.75,1)]]),...OVEN,.6);solid(...OVEN,1);
  for(let i=0;i<8;i++){const x=18+(i%4)*2.7,z=-2+(i/4|0)*3.2,soil=c=>{const p=[];for(let k=0;k<4;k++)p.push([cyl(.19,.25,2.1,8),c,m4(0,0,(k-1.5)*.5,0,0,Math.PI/2)]);return mesh(p,false)};
    const P={x,z,s:0,g:0,dry:put(soil('#a87b50'),x,z,0,1,.03),wet:put(soil('#6b452c'),x,z,0,1,.03),up:put(mesh(wheat('#7fae3e','#93bf4a')),x,z),gold:put(mesh(wheat('#d9a83c','#f0c455')),x,z)};plots.push(P);show(P)}
  {const p=[],r=4.6;for(let i=0;i<18;i++){const a=i/18*6.283+.18;if(i===0||i===17)continue;p.push([cyl(.08,.1,1.3,5),'#7a4f30',m4(Math.sin(a)*r,.6,Math.cos(a)*r)]);if(i<16){const b=a+.175;for(const y of[.45,.9])p.push([cyl(.05,.05,1.65,5),'#94653d',m4(Math.sin(b)*r*.985,y,Math.cos(b)*r*.985,0,b,Math.PI/2)])}}put(mesh(p),...PEN,2.4)}
  {const b='#6d4c37';put(mesh([[cyl(.45,.75,5,8),b,m4(0,2.4,0,0,0,.08)],[cyl(.14,.3,2.6,6),b,m4(1.1,4.6,0,0,0,-.9)],[cyl(.12,.26,2.4,6),b,m4(-1,5.2,.2,.2,0,.8)],[cyl(.1,.2,1.8,6),b,m4(.1,5.6,-.3,-.4)],[ball(.55,2),'#f0b03c',m4(1.35,3.75,.1,0,0,0,.85,1.2,.85)],[cyl(.48,.5,.12,9),'#d18f26',m4(1.35,3.95,.1)],[cyl(.42,.46,.12,9),'#d18f26',m4(1.35,3.5,.1)],[ball(.1,0),'#3a1f10',m4(1.35,3.6,.56)]]),...HIVE,-2.4);solid(...HIVE,.9)}
  {const s=c=>[[box(1.1,4.2,.75),c,m4(0,1.9,0)],[box(.9,.4,.6),'#a9a29a',m4(0,4.1,0,0,0,.1)],[box(.55,.12,.1),'#8c3526',m4(0,2.6,.38,0,0,.5)],[box(.55,.12,.1),'#8c3526',m4(0,2.2,.38,0,0,-.5)]];
   for(let i=1;i<7;i++){const a=i/7*6.283,x=RING[0]+Math.sin(a)*5.5,z=RING[1]+Math.cos(a)*5.5;put(mesh(s(i%2?'#b5aea5':'#a29b92')),x,z,a);solid(x,z,.8)}ring=put(mesh(s('#c4bcb0')),RING[0],RING[1]+5.5,0);ring.rotation.x=1.5}
  wild=WILD.map(([x,z])=>{const p=[];for(let i=0;i<11;i++){const a=i*2.4,r=.18+i*.07,X=Math.cos(a)*r,Z=Math.sin(a)*r,l=(R()-.5)*.35;p.push([cyl(.018,.026,.9,4),i%3?'#b9a54a':'#8fa548',m4(X,.45,Z,l,0,l)],[cone(.055,.28,5),'#e3bd58',m4(X-l*.8,.98,Z+l*.8,l,0,l)])}return{x,z,re:0,m:put(mesh(p),x,z)}});
  for(let i=0;i<6;i++)spawn('goat',(i<3?-34:-4)+R()*10,(i<3?6:-56)+R()*9).own=1;spawn('bull',...BULL).own=1;
 },
 marks:()=>[...V.crew.map(c=>({pl:1,n:c.name,y:2.5,sub:()=>c.hired?'your '+boss(c):'wants work',at:()=>c.hired&&dist(c,V)>14?null:[c.x,c.z]})),{n:'Home',pl:1,y:5.5,at:()=>[0,0]},{n:'Your field',pl:1,y:2.6,at:()=>[22,-.4]},{n:'Oven',pl:1,y:2.4,at:()=>OVEN},{n:'Goat pen',pl:1,y:2.6,at:()=>PEN},{n:'Wild bull',pl:1,y:3.4,at:()=>{const b=V.an.find(a=>a.kind==='bull');return b&&!b.tame?[b.x,b.z]:null}},{n:'Beehive',pl:1,y:6,at:()=>HIVE},{n:'Stone circle',pl:1,y:5.4,at:()=>RING},{n:'Wild grain',pl:1,y:2,at:()=>{let b,bd=V.bag.grain<3?90:16;for(const w of wild)if(w.m.visible){const d=dist(w,V);if(d<bd){bd=d;b=w}}return b?[b.x,b.z]:null}},{n:'Old painting',pl:1,y:6,at:()=>H.WALL},{n:'Goats',pl:1,y:2.2,at:()=>{let b,bd=70;for(const a of V.an)if(a.kind==='goat'&&!a.tame){const d=dist(a,V);if(d<bd){bd=d;b=a}}return b?[b.x,b.z]:null}}],
 act(){const K=V.kit;
  let g=null,gd=3.4;for(const a of V.an)if(!a.tame&&(a.kind==='goat'||a.kind==='bull'&&a.st==='tired')){const d=dist(a,V)-(a.kind==='bull'?1.2:0);if(d<gd){gd=d;g=a}}
  if(g)return V.bag.grain?{t:g.kind==='bull'?`Feed the bull (${g.fed||0} of 2)`:'Offer grain',go:()=>{V.bag.grain--;K.beep(420,640,.14,'triangle',.08);if(g.kind==='bull'){g.fed=(g.fed||0)+1;if(g.fed<2){g.st='graze';g.tm=1.6;g.wary=V.time+1.6;hud();say('He chews. He glares.','Once more. Get ready to dodge.',2.2)}else{g.tame=1;V.big='bull';V.perks.shield=true;V.pts('bull');hud();gain(ST,30,'You tamed the bull','He is yours now. He has opinions.')}}
     else{g.tame=1;V.bag.goat++;goats++;V.pts('goat');hud();gain(CH,6,'A goat likes you','Lead it to the pen, or give it to a woman who wants one.')}}}:{t:'You need grain to offer',go:()=>say('No grain','Harvest some, or pick the wild kind.')};
  for(const c of V.crew)if(!c.hired&&dist(c,V)<3){const [k,n]=PAY[c.job],w=`${n} ${k}`;return{t:`Hire ${c.name}, ${boss(c)} (${w})`,go:()=>{if(V.bag[k]<n){say(`${c.name} wants ${w}`,'He does not work for compliments.',2);return}V.bag[k]-=n;c.hired=1;V.pts('hire');K.beep(420,700,.18,'triangle',.08);hud();gain(WI,c.job==='guard'?5:4,`You hired ${c.name}`,c.job==='guard'?'He follows you and deals with thieves and boars.':'He works your field and keeps a third.')}}}
  let p=null,pd=2.1;for(const q of plots){const d=Math.hypot(q.x-V.x,q.z-V.z);if(d<pd&&(q.s===0&&V.bag.grain||q.s===1&&V.bag.water||q.s===3)){pd=d;p=q}}
  if(p){if(p.s===3)return{t:'Harvest',go:()=>{p.s=0;p.g=0;show(p);V.bag.grain+=YIELD;harvest+=YIELD;V.pts('harvest');K.beep(500,760,.1,'triangle',.08);puff(p.x,ground(p.x,p.z)+.8,p.z,'#f0c455',8);const u=rep(WI,2);say(u?u[0]:`Grain ${V.bag.grain}`,`Two make bread. One grows three more. +${soft(2)} Wits`,1.8)}};
   if(p.s===0)return{t:'Plant grain',go:()=>{V.bag.grain--;p.s=1;show(p);hud();K.beep(200,260,.08,'triangle',.08);if(!V.h1){V.h1=1;say('Planted','It needs water. Fill your jar at the lake.',3)}}};
   return{t:'Water the seeds',go:()=>{V.bag.water--;for(const q of plots)if(q.s===1&&Math.hypot(q.x-V.x,q.z-V.z)<3.4){q.s=2;show(q)}hud();K.beep(700,300,.2,'sine',.08);puff(p.x,ground(p.x,p.z)+.6,p.z,'#8fd0f0',8);if(!V.h2){V.h2=1;say('It is growing','Boars and crows want it too. Throw stones at them.',3.2)}}}}
  for(const w of wild)if(w.m.visible&&near([w.x,w.z],2.5))return{t:'Pick wild grain',go:()=>{w.m.visible=false;w.re=V.time+REGROW;V.bag.grain++;hud();K.beep(420,620,.1,'triangle',.08);say('Wild grain','Plant it and it becomes three.',1.5)}};
  if(near(OVEN,2.9)&&V.bag.grain>=2)return{t:'Bake bread (2 grain)',go:()=>{V.bag.grain-=2;V.bag.bread++;hud();K.beep(300,520,.2,'triangle',.08);say('Bread','Some woman will love you for this. Or feed everyone at the fire.',2.4)}};
  if(lakeD()<LAKE[2]+5.6&&V.bag.water<JAR)return{t:'Fill your water jar',go:()=>{V.bag.water=JAR;hud();K.beep(300,700,.3,'sine',.07)}};
  if(near(HIVE,3.2)&&!bees&&V.bag.honey<3)return{t:'Grab honey',go:()=>{V.bag.honey++;rep(WI,9);const T3=H.T3,a=new Float32Array(150),geo=new T3.BufferGeometry();geo.setAttribute('position',new T3.BufferAttribute(a,3));const m=new T3.Points(geo,new T3.PointsMaterial({color:'#2c1a08',size:.11}));m.frustumCulled=false;H.scene.add(m);bees={m,x:HIVE[0],z:HIVE[1],t:14,s:.9};say('Bees',`Run. They hate the lake. +${soft(9)} Wits for the honey.`,2.8);K.beep(180,230,1.2,'sawtooth',.05)}};
  if(!V.perks.scan&&Math.hypot(V.x-RING[0],V.z-RING[1]-5.5)<4.6)return{t:V.raise?'Lifting...':'Raise the last stone',go:()=>{V.raise=V.raise||.01}};
  if(near(V.wallP,4.5))return{t:'Look at the old painting',go:()=>say(V.o.painted?'That is your ancestor':'Somebody else\'s ancestor',V.o.painted?'Two thousand years later, still showing off.':'Yours had the chance and did not paint.',3.5)};
  if(near([0,0],4)){if(V.bag.bread)return{t:'Share bread with everyone',go:()=>{V.bag.bread--;V.pts('feast');gain(HE,[9,8,7,6,5,5,4][Math.min(6,V.feasts++)],'You fed the village','Nobody has ever been this full.');K.beep(400,600,.2,'triangle',.08)}};if(V.time>60)return{t:'End the season early',go:()=>V.time=H.DAY}}
  return null},
 give(f){if(f.w.want==='goat'){const g=V.an.find(a=>a.tame&&a.kind==='goat'&&!a.owner);if(g){g.owner=f;g.pen=0}}},
 strike(s,a){V.kit.beep(260,120,.12,'square',.07);s.l=9;H.scene.remove(s.m);puff(s.p.x,s.p.y,s.p.z,'#e2d3b8',5);
  if(a.kind==='goat'){a.st='flee';a.tm=5;const m=fail(CH,1);say('That was a goat',`Goats prefer grain to rocks. ${m}`,1.8)}
  else if(a.kind==='bull'){if(a.st!=='charge'){a.st='charge';a.tm=4;say('You hit the bull with a rock','He noticed.',1.8);V.kit.beep(150,90,.5,'sawtooth',.1)}}
  else{a.hp-=V.dmg;if(a.hp<=0){a.st='gone';a.plot=null;driven++;V.pts('drive');const u=rep(ST,3);if(driven===5){V.perks.rapid=true;say('Defender of the wheat','Five thieves driven off.',2.4)}else say(u?u[0]:a.kind==='boar'?'Boar driven off':'Crow driven off',`+${soft(3)} Strength`,1.3)}else say('Hit','One more should do it.',1)}
  return true},
 think(a,d){const D=dist(V,a),away=Math.atan2(a.x-V.x,a.z-V.z);let sp=0,ts=2,to=a.ta;a.tm-=d;
  const follow=(x,z,gap)=>{const q=Math.hypot(x-a.x,z-a.z);to=Math.atan2(x-a.x,z-a.z);ts=5;sp=q>gap?clamp((q-gap)*2,0,6.4):0};
  if(a.tame){if(a.owner)follow(a.owner.x+1.3,a.owner.z-.8,1);else if(a.pen)follow(PEN[0]+Math.sin(a.ph0??=R()*6)*2,PEN[1]+Math.cos(a.ph0)*2,.8);else{follow(V.x,V.z,a.kind==='bull'?4:2.6+(V.an.indexOf(a)%3)*.7);if(a.kind==='goat'&&Math.hypot(a.x-PEN[0],a.z-PEN[1])<4.8){a.pen=1;pen++;V.kit.beep(500,800,.15,'triangle',.08);V.pts('goat');gain(HE,5,'Goat in the pen',pen===1?'You own livestock. You are basically a king.':'The herd grows.')}}}
  else if(a.kind==='goat'){const run=Math.hypot(V.vx,V.vz)>V.speed*.62;if(a.st!=='flee'&&D<(run?7.5:1.4)){a.st='flee';a.tm=1.8;if(!V.h3){V.h3=1;say('You spooked it','Walk up slowly. Push the stick only halfway.',3)}}
   if(a.st==='flee'){sp=a.run;to=away;ts=6;if(Math.hypot(a.x,a.z)>66)to=Math.atan2(-a.x,-a.z)+.9;if(a.tm<0)a.st='graze'}else{if(a.tm<0){a.tm=2+R()*4;a.go=R()<.5;a.ta=to=Math.hypot(a.x-a.hx,a.z-a.hz)>9?Math.atan2(a.hx-a.x,a.hz-a.z):R()*6.28}sp=a.go&&D>6?a.walk:0;if(D<5){to=away+Math.PI;sp=0}}}
  else if(a.kind==='bull'){if(a.st==='charge'){sp=a.run;to=away+Math.PI;ts=1.0;if(D<a.r+.9&&V.inv<V.time)hurt(a);if(a.st==='charge'&&a.tm<0){a.st='tired';a.tm=7;say('He is winded','Feed him now.',2)}}
   else if(a.st==='tired'){to=away+Math.PI;if(a.tm<0){a.st='graze';a.tm=2;a.wary=V.time+2}}
   else if(a.st==='calm'){sp=2;to=Math.atan2(a.hx-a.x,a.hz-a.z);if(a.tm<0)a.st='graze'}
   else{if(D<10&&!((a.wary||0)>V.time)&&V.inv<V.time){a.st='charge';a.tm=2.8;say('The bull charges','Sidestep. When he tires, feed him.',2.2);V.kit.beep(150,90,.6,'sawtooth',.1)}else if(a.tm<0){a.tm=3;a.go=R()<.4;a.ta=to=Math.hypot(a.x-a.hx,a.z-a.hz)>8?Math.atan2(a.hx-a.x,a.hz-a.z):R()*6.28}sp=a.go?a.walk:0}}
  else{ /* boars and crows after the wheat */
   if(a.st==='gone'||(a.kind==='crow'&&D<3.6)){a.st='gone';sp=a.run;to=Math.atan2(a.x-22,a.z);ts=6;a.plot=null;if(Math.hypot(a.x-22,a.z)>48){H.scene.remove(a.g);a.dead=a.got=1;a.fall=1;a.rm=1}}
   else{if(!a.plot||a.plot.s<2){a.plot=eating().sort(()=>R()-.5)[0];a.eat=0}if(!a.plot)a.st='gone';else{const q=Math.hypot(a.plot.x-a.x,a.plot.z-a.z);to=Math.atan2(a.plot.x-a.x,a.plot.z-a.z);ts=4;if(q>.7)sp=Math.min(a.walk*1.3,q*3);else{a.eat+=d;if(a.eat>(a.kind==='boar'?5:9)){a.plot.s=0;a.plot.g=0;show(a.plot);say(a.kind==='boar'?'A boar ate your wheat':'Crows ate your wheat','Throw stones at them sooner.',2);a.plot=null}}}}
   if(a.kind==='crow')a.up=lerp(a.up??7,sp>1.5?(a.st==='gone'?9:3.2):.1,1-Math.exp(-d*2.4))}
  a.ta=to;turn(a,to,ts*d);a.sp=lerp(a.sp,sp,1-Math.exp(-d*5));a.x+=Math.sin(a.a)*a.sp*d;a.z+=Math.cos(a.a)*a.sp*d;if(a.kind!=='crow')slide(a,a.kind==='bull'?.8:.3);a.ph+=a.sp*d*(a.kind==='bull'?1.4:2.4);
  if(a.kind==='crow'){const f=a.up>.6?Math.sin(V.real*22)*.9:0;a.wing=f}},
 step(d){for(const w of wild)if(!w.m.visible&&V.time>w.re)w.m.visible=true;for(const c of V.crew)crewStep(c,d);for(const p of plots)if(p.s===2){p.g+=d/GROW;if(p.g>=1){p.s=3;show(p)}else p.up.scale.set(1,.12+p.g*.88,1)}
  raid-=d;if(raid<0){raid=15+R()*9;const n=V.an.filter(a=>!a.dead&&(a.kind==='boar'||a.kind==='crow')).length;if(eating().length&&n<3){const k=R()<.55?'boar':'crow',s=R()*1.6-.5,a=spawn(k,22+Math.cos(s)*30,Math.sin(s)*30);a.own=1;a.st='raid';if(Math.hypot(V.x-22,V.z)>14||!V.h4){V.h4=1;say(k==='boar'?'A boar is after your wheat':'Crows are after your wheat','Two good throws will do it.'.replace('Two good throws',k==='boar'&&V.dmg<2?'Two good throws':'One good throw'),2.4)}if(k==='crow'){const b=spawn('crow',a.x+2,a.z+2);b.own=1;b.st='raid'}}}
  V.an=V.an.filter(a=>!a.rm);
  if(V.raise&&!V.perks.scan){if(Math.hypot(V.x-RING[0],V.z-RING[1]-5.5)>5.2)V.raise=0;else{V.raise+=d/4.5;if(V.raise>=1){V.perks.scan=true;V.pts('paint');gain(WI,16,'The circle is finished','Nobody knows what it is for. It is very impressive.');V.kit.beep(90,50,.5,'square',.12)}else if((V.raise*18|0)!==V.rt){V.rt=V.raise*18|0;V.kit.beep(110,90,.08,'square',.05)}}}
  ring.rotation.x=1.5*(1-Math.min(1,V.perks.scan?1:V.raise||0));
  if(bees){const b=bees;b.t-=d;b.s-=d;const D=Math.hypot(V.x-b.x,V.z-b.z);if(D>.6){b.x+=(V.x-b.x)/D*5.7*d;b.z+=(V.z-b.z)/D*5.7*d}if(D<1.4&&b.s<0){b.s=1.6;V.safe=0;const m=fail(HE,2);V.hurt=.5;V.kit.beep(900,500,.1,'sawtooth',.07);say('Stung',`${m} Get to the lake.`,1.4)}
   const a=b.m.geometry.attributes.position,y=ground(b.x,b.z)+1.5;for(let i=0;i<50;i++)a.setXYZ(i,b.x+Math.sin(V.real*(5+i%5)+i)*.8,y+Math.sin(V.real*(6+i%3)+i*2)*.55,b.z+Math.cos(V.real*(4+i%7)+i*3)*.8);a.needsUpdate=true;
   if(b.t<0||lakeD()<LAKE[2]+4){const w=lakeD()<LAKE[2]+4;stop();say(w?'The bees give up':'The bees lose interest','You still have the honey.',1.8)}}},
 extra:()=>V.crew.filter(c=>c.hired).length*4,
 tally:()=>[V.crew.some(c=>c.hired)&&`${V.crew.filter(c=>c.hired).length} hired`,harvest&&`${harvest} grain harvested`,goats&&`${goats} goat${goats>1?'s':''} tamed`,driven&&`${driven} thieves driven off`].filter(Boolean).join(', ')
};
function show(p){p.dry.visible=p.s<2;p.wet.visible=p.s>1;p.up.visible=p.s===2;p.gold.visible=p.s===3;if(p.s===2)p.up.scale.set(1,.12,1)}
return me};
