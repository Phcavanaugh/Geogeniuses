/* Survival of the Flirtiest: first-person seasons, about 4 minutes each. The engine and the Ice Age live here;
   each later era is its own file that registers window.valley.eras[n] (see farm.js).
   window.valley.run({me, folk, rival, kit, done}) -> done({won, status, perks, log}) */
{
const DAY=240,SIZE=78;                       // seconds of daylight, walkable radius in metres
/* STATUS has four parts, matching the four traits: V.own is what he earned, V.dad is what is left of his father's. */
const ST=0,WI=1,CH=2,HE=3,AREA=['Strength','Wits','Charm','Health'],HUE=['#ff7a5c','#6fc3ff','#ff9ed0','#8fe07a'];
const GAIN={rabbit:5,elk:11,mammoth:24,bear:16,rival:7,      // Strength
  paint:15,stone:9,                                         // Wits
  laugh:11,yes:5,no:-3,                                      // Charm (gifts: see giftFame)
  feast:[9,8,7,6,5,5,4],feed:2,safe:3,hurt:-5};             // Health (safe: every 30 seconds unhurt)
const FAME=42,MINE=30;   // an automatic yes needs this much in what she admires, and this much of it his own
const TIERS=[[80,'Legend'],[55,'Admired'],[35,'Respected'],[15,'Known'],[-99,'Nobody']];
const LEGEND=80,DRAIN=190;                   // women with no standout trait say yes to a Legend; seconds for a father's name to fade
const sum=a=>a.reduce((x,y)=>x+y,0);
const tierOf=s=>TIERS.find(t=>s>=t[0])[1],R=Math.random,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),lerp=(a,b,t)=>a+(b-a)*t,$=i=>document.getElementById(i);
const SKIN=['#f8d3ae','#ecb88c','#d89c6e','#b87b51','#986040','#7b4c34'],HAIR=['#2a1610','#6b3a1c','#b8552a','#d9a441','#8b8078'],FUR=['#8a5a34','#a8492f','#5d4a3f','#b98a4e','#6d6a72'];
const ITEMS={meat:'Meat',berries:'Berries',stone:'Shiny stones'};
/* What each person wants. bar = status needed before they will talk. */
let C=null;
const WANTS=[
 {bar:0,want:'berries',n:3,hello:'I have eaten snow for three days. Do you have any berries?',thanks:'Real food. You are now my favorite.',spot:[5,5]},
 {bar:14,want:'meat',n:1,hello:'My last partner brought me a stick. Just a stick. Bring meat.',thanks:'Now this is a relationship.',spot:[-11,-7]},
 {bar:26,want:'joke',n:0,hello:'Everyone here only talks about mammoths. Make me laugh.',thanks:'Ha! Finally, a man with a personality.',spot:[24,-17]},
 {bar:42,want:'stone',n:2,hello:'I like shiny things. I will not be explaining further.',thanks:'It is so shiny. You are also fine.',spot:[-38,-20]},
 {bar:56,want:'feat',n:0,hello:'I am holding out for a man who has taken down something bigger than he is.',thanks:'I heard about what you did. Everyone heard.',spot:[16,40]}];
const SNUB=['Sorry, who are you?','I do not talk to men I have not heard stories about.','You are the one who hides in the bush, right?','Come back when you are somebody.'];
/* what she says when he is famous for the wrong thing: by what he is famous for */
const MEH=['Another mammoth. How nice for you.','You painted a wall. Can you lift one?','Everybody laughs at your jokes. I keep waiting for the rest.','You fed everyone. So does summer.'];
const HEIR=['So what have you killed?','I knew your father. He would have thought of something better.','Your father told that one better.','Your father fed this whole valley. You look hungry.'];
const WOW=['I heard what you brought down. Everyone felt it land.','That was clever. I do not say that often. I have never said it.','I have not stopped laughing since noon.','You look after people. I noticed.'];
const NOPE=['Bold. No.','I would rather date the lake.','Let us stay two people who met once.'];
const JOKES=[
 {q:'Why did the mammoth cross the ice?',o:['It did not. That is why we have mammoth soup.','To reach the other ice.','Mammoths are dangerous and you should respect them.']},
 {q:'What do you call a hunter with no spear?',o:['Lunch.','A gatherer.','Unprepared. Always bring a spear.']},
 {q:'My hut has a leak.',o:['I told him to go outside.','You should patch it with hide.','Mine too. It is wet.']},
 {q:'How do you hide a mammoth?',o:['Stand behind it and act natural.','You cannot. They are very large.','In a cave, if the cave is big.']},
 {q:'I asked the wise man how to live longer.',o:['He said to stop asking bears.','He said to eat well and rest.','He was not in.']}];

const ERAS=[()=>({items:ITEMS,bag:{},wants:WANTS,snub:SNUB,nope:NOPE,jokes:JOKES,meh:MEH,heir:HEIR,wow:WOW,worth:{meat:4,berries:2,stone:8},homeCost:[0,{meat:2},{meat:3,stone:1},{meat:5,stone:2}],homeModel:iceHome,food:[['berries',1],['meat',1]],gifts:['berries','meat','stone'],loot:['meat','berries','stone'],featNote:'Wants: a man who has killed a mammoth or the cave bear.',
  start:['Get known before dark','Hunt, forage, flirt. Then keep them all fed.'],over:['It is getting dark','Time to go home.'],
  tags:{berries:'wants berries',meat:'wants meat',joke:'wants to laugh',stone:'wants a shiny stone',feat:'wants a big hunter'}})];
let T3,ren,scene,cam,raf=0,V=null;
/* ---------- geometry helpers ---------- */
const mat4=(x=0,y=0,z=0,rx=0,ry=0,rz=0,sx=1,sy=sx,sz=sx)=>new T3.Matrix4().compose(new T3.Vector3(x,y,z),new T3.Quaternion().setFromEuler(new T3.Euler(rx,ry,rz)),new T3.Vector3(sx,sy,sz));
function bake(parts,jit=.05){const P=[],C=[];
  for(const [g0,col,m] of parts){const g=g0.index?g0.toNonIndexed():g0.clone();if(m)g.applyMatrix4(m);const a=g.attributes.position.array,c=new T3.Color(col);
    for(let i=0;i<a.length;i+=9){const k=1+(R()-.5)*2*jit;for(let j=0;j<9;j++)P.push(a[i+j]);for(let j=0;j<3;j++)C.push(c.r*k,c.g*k,c.b*k)}}
  const o=new T3.BufferGeometry();o.setAttribute('position',new T3.Float32BufferAttribute(P,3));o.setAttribute('color',new T3.Float32BufferAttribute(C,3));o.computeVertexNormals();return o}
let MAT;
const mesh=(parts,sh=true)=>{const m=new T3.Mesh(bake(parts),MAT);m.castShadow=sh;m.receiveShadow=true;return m};
const cyl=(a,b,h,n=7)=>new T3.CylinderGeometry(a,b,h,n),ball=(r,d=1)=>new T3.IcosahedronGeometry(r,d),cone=(r,h,n=7)=>new T3.ConeGeometry(r,h,n),box=(x,y,z)=>new T3.BoxGeometry(x,y,z);
const tube=(pts,r,n=10)=>new T3.TubeGeometry(new T3.CatmullRomCurve3(pts.map(p=>new T3.Vector3(...p))),n,r,6,false);
const taper=(pts,r0,r1,n=12)=>{const g=tube(pts,1,n),cv=new T3.CatmullRomCurve3(pts.map(p=>new T3.Vector3(...p))),p=g.attributes.position;for(let i=0;i<=n;i++){const c=cv.getPointAt(i/n),r=lerp(r0,r1,i/n);for(let j=0;j<=6;j++){const k=i*7+j;p.setXYZ(k,c.x+(p.getX(k)-c.x)*r,c.y+(p.getY(k)-c.y)*r,c.z+(p.getZ(k)-c.z)*r)}}return g};

/* ---------- your place: levels 0-4, one model per level ---------- */
const HOME=[10.5,13.5],HOMER=[1.3,2,2.6,3.2,3.6];
const leanTo=()=>[[box(2.2,.08,2),'#a9784d',mat4(0,1,0,.65)],[cyl(.05,.06,1.9,5),'#5b3b29',mat4(-1,.8,.75)],[cyl(.05,.06,1.9,5),'#5b3b29',mat4(1,.8,.75)],[box(1.5,.14,.9),'#7a5a3c',mat4(0,.12,.1)],[ball(.2,1),'#c9a27a',mat4(-.5,.26,.1,0,0,0,1.4,.6,1)]];
function iceHome(t){if(!t)return leanTo();const s=[0,.78,1,1.28,1.45][t],p=[[cone(2.6*s,3.7*s,9),'#b5703f',mat4(0,1.8*s,0)],[cone(2.02*s,2.7*s,9),'#d99a5c',mat4(0,2.42*s,0,0,.3,0)],[box(1.1*s,1.8*s,.2),'#38211a',mat4(0,.9*s,1.98*s,-.52,0,0)],[cone(1.05*s,1.1*s,9),'#e8604c',mat4(0,3.42*s,0)]];
  if(t>1)for(const q of[1,-1])p.push([taper([[q*1.05*s,0,2.65*s],[q*1.25*s,1.5*s,2.35*s],[q*.6*s,2.6*s,1.8*s],[0,2.9*s,1.5*s]],.16*s,.06),'#fff3d6']);
  if(t>2){for(const q of[1,-1])p.push([cyl(.07,.1,3.2,6),'#5b3b29',mat4(q*2.6,1.6,3)],[ball(.28,1),'#f3ead6',mat4(q*2.6,3.3,3)],[taper([[q*2.6,3.1,3.1],[q*3.1,3.5,3.3],[q*3.2,4,3.1]],.07,.02,8),'#fff3d6']);p.push([box(1.6,.9,.07),'#8c3526',mat4(0,2.9*s,1.62*s,-.52)])}return p}
function setHome(t){const o=V.homeM;if(o){scene.remove(o);o.geometry.dispose()}V.home=t;const m=mesh(C.homeModel(t)),[x,z]=HOME;m.position.set(x,ground(x,z)-.05,z);m.rotation.y=Math.atan2(3-x,17-z)-.5;scene.add(m);V.homeM=m;V.homeS[2]=HOMER[t]}
const costText=c=>Object.entries(c).map(([k,n])=>`${n} ${(n===1?lower(k):C.items[k].toLowerCase())}`).join(', ');
function homeAct(){if(Math.hypot(V.x-HOME[0],V.z-HOME[1])>HOMER[V.home]+2.2)return null;const c=C.homeCost[V.home+1];if(!c)return null;const nm=V.o.homes[V.home+1];
  return{t:`${V.home?'Move up to':'Claim'} ${nm[0].toLowerCase()+nm.slice(1)} (${costText(c)})`,go:()=>{if(Object.entries(c).some(([k,n])=>V.bag[k]<n)){say('Not yet',`That takes ${costText(c)}.`,2.2);return}for(const k in c)V.bag[k]-=c[k];setHome(V.home+1);V.x+=(V.x-HOME[0])*.25;V.z+=(V.z-HOME[1])*.25;hud();V.o.pts('home'+V.home);V.kit.beep(200,600,.4,'triangle',.1);puff(HOME[0],ground(...HOME)+1.5,HOME[1],'#ffe3a3',16,6);gain(CH,[0,4,5,6,8][V.home],nm,'Women notice a man with a nice place.')}}}

/* ---------- land ---------- */
const LAKE=[36,-28,17],DEN=[52,34],WALL=[-54,-34];
const bump=(x,z)=>Math.sin(x*.07+1)*Math.cos(z*.06)*1.6+Math.sin(x*.021+z*.034)*2.4+Math.sin(x*.19+z*.13)*.35;
function ground(x,z){const r=Math.hypot(x,z);let h=bump(x,z)*clamp((r-9)/18,0,1);const l=Math.hypot(x-LAKE[0],z-LAKE[1]);h=lerp(-1.1,h,clamp((l-LAKE[2]+1)/9,0,1));
  if(r>70){const k=Math.min(1,(r-70)/44),q=Math.atan2(z,x);h+=k*k*(3-2*k)*27*(1+.42*Math.sin(q*6+1)+.28*Math.sin(q*13+r*.05)+.12*Math.sin(q*31+r*.2))+k*Math.sin(x*.31)*Math.cos(z*.27)*3.2}return h}

/* ---------- people ---------- */
function person(k,fur,big=1,wear){const ln=C.linen,lc=wear?wear:ln?(C.garb?C.garb[R()*C.garb.length|0]:'#efe3c8'):fur,fe=!!k.f;const sk=SKIN[k.skin],hr=HAIR[k.hair],g=new T3.Group();
  const spikes=[];if(!ln)for(let i=0;i<11;i++){const a=i/11*6.28;spikes.push([cone(.13,.3,4),i%2?fur:'#4a3022',mat4(Math.cos(a)*.36,.62,Math.sin(a)*.3,Math.PI,0,0)])}
  if(ln)spikes.push([cyl(.41,.47,.42,10),lc,mat4(0,.52,0,0,0,0,1,1,.82)],[cyl(.475,.48,.07,10),fur,mat4(0,.36,0,0,0,0,1,1,.82)],[box(.17,.95,.06),fur,mat4(.02,1.1,.3,-.2,0,.45)],[cyl(.17,.2,.07,9),'#5fb7b0',mat4(0,1.43,0)]);
  else for(let i=0;i<9;i++){const a=i/9*6.28;spikes.push([cone(.12,.24,4),'#e9dcc4',mat4(Math.cos(a)*.25,1.4,Math.sin(a)*.21,Math.PI+.5*Math.sin(a),0,-.5*Math.cos(a))])}
  if(fe)for(let i=0;i<9;i++){const a=i/9*6.28;spikes.push([ball(.035,0),i%2?'#fff3d6':'#e8604c',mat4(Math.cos(a)*.17,1.4-Math.max(0,Math.sin(a))*.07,Math.sin(a)*.17+.02)])}
  const body=mesh([...(fe?[[cyl(.27,.19,.42,10),lc,mat4(0,1.24,0,0,0,0,1,1,.78)],[cyl(.19,.44,.68,10),lc,mat4(0,.75,0,0,0,0,1,1,.85)],[cyl(.205,.215,.08,10),ln?fur:'#3a241a',mat4(0,1.05,0,0,0,0,1,1,.82)]]:[[cyl(.24,.42,.85,9),lc,mat4(0,1.02,0,0,0,0,1,1,.82)],[cyl(.36,.37,.08,9),'#3a241a',mat4(0,.9,0,0,0,0,1,1,.84)]]),...spikes,[cyl(fe?.08:.11,fe?.1:.12,.18,7),sk,mat4(0,1.52,0)]]);
  const head=mesh([[ball(.25,3),sk,mat4(0,0,0,0,0,0,fe?.94:1,1.14,.98)],[ball(.07,1),sk,mat4(.25,0,0)],[ball(.07,1),sk,mat4(-.25,0,0)],
    [ball(.052,1),'#ffffff',mat4(.092,.045,.205,0,0,0,1,.85,1)],[ball(.052,1),'#ffffff',mat4(-.092,.045,.205,0,0,0,1,.85,1)],[ball(.03,1),'#2c0a12',mat4(.088,.043,.237)],[ball(.03,1),'#2c0a12',mat4(-.088,.043,.237)],
    [box(fe?.1:.13,fe?.018:.035,.05),hr,mat4(.095,.135,.22,0,0,-.12)],[box(fe?.1:.13,fe?.018:.035,.05),hr,mat4(-.095,.135,.22,0,0,.12)],...(fe?[1,-1].map(q=>[box(.115,.016,.03),'#2c0a12',mat4(q*.096,.092,.235,0,0,q*-.1)]):[]),[ball(fe?.043:.06,1),sk,mat4(0,-.03,.26,0,0,0,1,1.15,1.1)],
    ...(k.beard?[[ball(.2,1),hr,mat4(0,-.2,.08,0,0,0,1.05,1,.85)]]:[]),[box(.07,.03,.03),(fe?'#c42e4c':'#8e2a38'),mat4(0,-.135,k.beard?.25:.226)],[box(.05,.028,.03),(fe?'#c42e4c':'#8e2a38'),mat4(.052,-.122,k.beard?.245:.218,0,0,.5)],[box(.05,.028,.03),(fe?'#c42e4c':'#8e2a38'),mat4(-.052,-.122,k.beard?.245:.218,0,0,-.5)],
    [ball(.275,1),hr,mat4(0,.11,-.055,0,0,0,1.02,.95,1)],
    ...(fe?[[ball(.24,2),hr,mat4(0,-.14,-.13,0,0,0,1.12,1.5,.62)],[ball(.1,1),hr,mat4(.235,-.12,0,0,0,0,.6,2.3,.9)],[ball(.1,1),hr,mat4(-.235,-.12,0,0,0,0,.6,2.3,.9)],...(k.style===3?[[ball(.13,1),hr,mat4(0,.37,-.06)]]:k.style===1?[0,1,2,3].map(i=>[ball(.075-i*.008,1),hr,mat4(.2,-.3-i*.12,.1)]):k.style===2?[0,1,2,3,4,5,6].map(i=>[ball(.12,1),hr,mat4(Math.sin(i*.9-2.7)*.24,.14+Math.cos(i*.9-2.7)*.2,-.1)]):[]),...[0,1,2].map(i=>[ball(.045,1),['#ffe07a','#ff8ea0','#fff'][i],mat4(.2-i*.03,.2+i*.045,.12-i*.01)])]:k.style===1?[[ball(.17,1),hr,mat4(.19,-.14,-.07,0,0,0,.6,1.5,1)],[ball(.17,1),hr,mat4(-.19,-.14,-.07,0,0,0,.6,1.5,1)]]:k.style===2?[0,1,2,3,4].map(i=>[cone(.08,.24,4),hr,mat4((i-2)*.1,.34,0,0,0,(2-i)*.25)]):k.style===3?[[ball(.14,1),hr,mat4(0,.4,-.05)],[cyl(.025,.025,.42,5),'#f3ead6',mat4(0,.4,-.05,0,0,1.4)]]:[])]);
  head.position.y=1.76;
  const limb=(x,y,parts)=>{const m=mesh(parts);m.position.set(x,y,0);g.add(m);return m};
  const arm=s=>limb(s*(fe?.29:.32),1.36,[[cyl(fe?.065:.085,fe?.055:.07,.56,6),sk,mat4(0,-.28,0)],[ball(.085,1),sk,mat4(0,-.58,0)],[cyl(.12,.13,.2,6),lc,mat4(0,-.06,0)]]);
  const leg=s=>limb(s*.15,.62,[[cyl(.1,.08,.56,6),sk,mat4(0,-.28,0)],...(ln?[]:[[cyl(.12,.13,.24,6),'#4a3022',mat4(0,-.48,0)]]),[box(.18,.1,.32),'#4a3022',mat4(0,-.57,.05)]]);
  const o={g,head,a:[arm(1),arm(-1)],l:[leg(1),leg(-1)]};g.add(body,head);g.scale.setScalar(big);o.hs=o.a;return o}   // hs: the arms, since .a becomes the facing angle once he is placed
/* ---------- animals: all face +z ---------- */
function beast(kind){const g=new T3.Group();let legs=[],body,ln;
  const L=(xs,zs,y,r,h,col,foot)=>{for(const z of zs)for(const x of xs){const m=mesh([[cyl(r,r*.8,h,7),col,mat4(0,-h/2,0)],[cyl(r*.95,r,h*.14,7),foot,mat4(0,-h*.93,0)]]);m.position.set(x,y,z);legs.push(m);g.add(m)}};
  if(kind==='mammoth'){const f='#74412a',d='#56301f',hair=[];
    for(let i=0;i<26;i++){const a=i/26*6.28;hair.push([cone(.34,1.15,4),i%2?f:d,mat4(Math.cos(a)*1.02,1.55,Math.sin(a)*1.6-.15,Math.PI,0,0)])}
    for(let i=0;i<7;i++)hair.push([cone(.2,.7,4),d,mat4((i-3)*.17,2.75,2.2-.03*Math.abs(i-3),Math.PI+.15,0,0)]);
    body=mesh([[ball(1.3,2),f,mat4(0,2.35,-.2,0,0,0,.95,.92,1.4)],[ball(.8,1),d,mat4(0,3.2,.55,0,0,0,1,.85,1)],[ball(.85,2),f,mat4(0,2.95,1.6,0,0,0,.92,1.05,.9)],[ball(.5,1),d,mat4(0,3.72,1.5)],...hair,
      [taper([[0,2.7,2.25],[0,1.9,2.65],[0,1.05,2.6],[0,.6,2.85],[0,.65,3.15]],.33,.12),f],
      [taper([[.42,2.3,2.1],[.72,1.45,2.7],[.8,1.05,3.5],[.5,1.45,4.2],[.2,2,4.3]],.15,.03),'#fff3d6'],[taper([[-.42,2.3,2.1],[-.72,1.45,2.7],[-.8,1.05,3.5],[-.5,1.45,4.2],[-.2,2,4.3]],.15,.03),'#fff3d6'],
      [ball(.42,1),d,mat4(.85,2.95,1.35,0,.5,0,.28,1.1,.85)],[ball(.42,1),d,mat4(-.85,2.95,1.35,0,-.5,0,.28,1.1,.85)],[ball(.09,1),'#1c0b08',mat4(.6,3.05,2.15)],[ball(.09,1),'#1c0b08',mat4(-.6,3.05,2.15)],[ball(.03,0),'#ffffff',mat4(.63,3.09,2.23)],[ball(.03,0),'#ffffff',mat4(-.63,3.09,2.23)],[tube([[0,2.6,-1.95],[0,1.9,-2.25],[0,1.4,-2.2]],.07),d]]);
    L([.6,-.6],[.85,-1.1],1.5,.36,1.5,d,'#c9b08c')}
  else if(kind==='elk'){const f='#a8683c',b='#e6d3b1',an='#efe0c2',H=[];
    for(const s of[1,-1]){H.push([taper([[s*.08,1.95,.95],[s*.35,2.25,.8],[s*.75,2.35,.75]],.05,.05,6),an],[box(.42,.05,.5),an,mat4(s*.92,2.45,.75,0,0,s*.5)]);for(let i=0;i<5;i++)H.push([cone(.045,.42,4),an,mat4(s*(1.02+.05*i),2.72,.5+i*.13,0,0,-s*.3)])}
    body=mesh([[ball(.45,2),f,mat4(0,1.2,-.1,0,0,0,.8,.88,1.6)],[ball(.36,1),b,mat4(0,1.04,-.1,0,0,0,.75,.75,1.5)],[cyl(.15,.27,.85,7),f,mat4(0,1.6,.68,.55,0,0)],[ball(.2,1),b,mat4(0,1.3,.62,0,0,0,1,1.5,.8)],[ball(.19,1),f,mat4(0,1.93,.98,.25,0,0,.8,.9,1.5)],[ball(.09,1),'#3a241a',mat4(0,1.86,1.24)],[ball(.035,1),'#1c0b08',mat4(.13,1.98,1.03)],[ball(.035,1),'#1c0b08',mat4(-.13,1.98,1.03)],[cone(.06,.24,4),f,mat4(.2,2,.82,0,0,-1.2)],[cone(.06,.24,4),f,mat4(-.2,2,.82,0,0,1.2)],[ball(.12,1),'#ffffff',mat4(0,1.4,-.8)],...H]);
    L([.2,-.2],[.4,-.55],1.02,.085,1.02,f,'#3a241a')}
  else if(kind==='bear'){const f='#4d3428',d='#38241b';
    body=mesh([[ball(.75,2),f,mat4(0,1.15,-.1,0,0,0,.9,.88,1.45)],[ball(.5,1),d,mat4(0,1.55,.45)],[ball(.42,2),f,mat4(0,1.4,1.2)],[ball(.2,1),'#8a6448',mat4(0,1.28,1.58,0,0,0,1,.8,1.1)],[ball(.07,1),'#120806',mat4(0,1.34,1.78)],[ball(.13,1),d,mat4(.3,1.75,1.1)],[ball(.13,1),d,mat4(-.3,1.75,1.1)],[ball(.05,1),'#ffce6b',mat4(.17,1.5,1.56)],[ball(.05,1),'#ffce6b',mat4(-.17,1.5,1.56)],[cone(.03,.12,4),'#fff',mat4(.08,1.14,1.68,Math.PI)],[cone(.03,.12,4),'#fff',mat4(-.08,1.14,1.68,Math.PI)]]);
    L([.38,-.38],[.6,-.75],.8,.24,.8,d,'#1c0f0a')}
  else{const f='#efe6da';body=mesh([[ball(.24,1),f,mat4(0,.26,-.05,0,0,0,.85,.95,1.25)],[ball(.15,1),f,mat4(0,.43,.24)],[ball(.07,1),'#fff',mat4(0,.3,-.36)],[cone(.05,.32,4),'#d9b9a4',mat4(.06,.66,.2,-.25,0,-.12)],[cone(.05,.32,4),'#d9b9a4',mat4(-.06,.66,.2,-.25,0,.12)],[ball(.025,0),'#1c0b08',mat4(.1,.46,.33)],[ball(.025,0),'#1c0b08',mat4(-.1,.46,.33)]]);L([.09,-.09],[.12,-.2],.14,.05,.14,f,'#d9c9b8')}
  g.add(body);return{g,legs,body}}
const KIND={rabbit:{hp:1,r:.75,y:.35,walk:1.2,run:7.5,fear:7,meat:1,name:'a rabbit'},elk:{hp:2,r:1.25,y:1.3,walk:1.1,run:8.6,fear:13,meat:2,name:'a giant elk'},mammoth:{hp:7,r:2.5,y:2.2,walk:.8,run:8.4,fear:0,meat:4,name:'a mammoth'},bear:{hp:4,r:1.3,y:1.2,walk:.6,run:6.9,fear:0,meat:2,name:'the cave bear'}};

/* ---------- page parts ---------- */
document.head.insertAdjacentHTML('beforeend',`<style>
#val{-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;position:fixed;inset:0;z-index:2;display:none;touch-action:none;background:#cfe6ee;overflow:hidden}
#val.on{display:block}#val canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
#val>.h{position:absolute;pointer-events:none}
#vtop{top:10px;left:12px;right:118px;display:grid;grid-template-columns:minmax(0,1fr);gap:6px}
#vday{height:26px;border-radius:13px;background:linear-gradient(90deg,#ffb46b,#8fd0f0 30%,#ffd07a 72%,#e8604c 90%,#26304f);position:relative;border:2px solid #260610}
#vday i{position:absolute;top:50%;width:20px;height:20px;margin:-10px 0 0 -10px;border-radius:50%;background:#fff4c9;border:3px solid #ff9440}
#vst{background:#260610d9;border-radius:12px;padding:7px 10px 9px;font-size:14px;line-height:1.2}
#vst div{display:flex;justify-content:space-between;gap:8px}#vst b{font:400 17px "Bowlby One",Impact,sans-serif;color:#ffce6b}
#vst u{display:flex;height:13px;border-radius:6px;background:#fbe9cb2e;margin-top:6px;overflow:hidden;text-decoration:none}#vst u i{display:block;height:100%}#vst u .dad{background-image:linear-gradient(#fffa,#fffa)}
#vleg{display:grid;grid-template-columns:1.25fr .85fr 1fr 1fr;gap:3px;margin-top:6px;font-size:12px;line-height:1.15}#vleg span{display:block;border-radius:5px;padding:1px 3px;white-space:nowrap}#vleg em,#vdad em{display:inline-block;width:8px;height:8px;border-radius:3px;margin-right:3px}#vst #vleg b{display:block;font:700 14px/1.15 Rubik,sans-serif;color:#fbe9cb}#vleg .fm{background:#ffce6b;color:#2c0a12}#vst #vleg .fm b{color:#2c0a12}#vdad{font-size:13px;margin-top:7px}#vdad em{background:#ffe0d6}
#vtags .ad{color:#fff;font-weight:700}#vtalk .adm{font-size:14px;font-weight:700;margin:1px 0 4px}
#vscore{margin-top:7px;font-weight:700;font-variant-numeric:tabular-nums}
#vbag{white-space:nowrap;width:calc(100vw - 24px);word-spacing:1px;font-size:14px;font-weight:500;text-shadow:0 0 5px #260610,0 1px 3px #260610,0 0 2px #260610}
#vcom{left:12px;right:12px;top:var(--vt,190px);height:26px;overflow:hidden;border-radius:9px;background:#26061066}
#vcom span{position:absolute;top:3px;left:0;min-width:20px;height:20px;border-radius:10px;padding:0 6px;font-size:13px;line-height:20px;font-weight:700;text-align:center;color:#2c0a12;background:#ffce6b;white-space:nowrap;will-change:transform}
#vcom .won{background:#a9f2dc}#vcom .gone{background:#a59a97}#vcom .bad{background:#e8604c}#vcom .pl{background:#fbe9cb}
#vmsg{left:16px;right:16px;top:calc(var(--vt,190px) + 38px);text-align:center;font:400 19px/1.2 "Bowlby One",Impact,sans-serif;color:#ffce6b;text-shadow:0 2px 0 #260610,0 0 8px #260610,0 0 3px #260610;transition:opacity .25s}
#vmsg small{display:block;font:500 15px/1.3 Rubik,sans-serif;color:#fbe9cb;margin-top:4px}
#vtags span{position:absolute;left:0;top:0;font-size:14px;font-weight:700;text-align:center;white-space:nowrap;text-shadow:0 0 4px #260610,0 0 4px #260610,0 1px 2px #260610;will-change:transform}
#vtags small{display:block;font-size:13px;font-weight:500}
#vx{left:50%;top:50%;width:30px;height:30px;margin:-15px;border:2.5px solid #fff;border-radius:50%;opacity:.8;box-shadow:0 0 4px #0008}
#vx::after{content:"";position:absolute;inset:10px;border-radius:50%;background:#fff}#vx.on{border-color:#e8604c;transform:scale(1.25);opacity:1}#vx.on::after{background:#e8604c}
#vjoy{width:108px;height:108px;border-radius:50%;border:3px solid #ffffff88;background:#26061033}#vjoy i{position:absolute;left:50%;top:50%;width:48px;height:48px;margin:-24px;border-radius:50%;background:#fbe9cbcc}
#vtalk .lv{height:9px;border-radius:5px;background:#2c0a1222;overflow:hidden;margin:3px 0 7px}#vtalk .lv i{display:block;height:100%;background:#e8604c;border-radius:5px}
#val button.v{position:absolute;right:18px;touch-action:none}
#vthrow{bottom:34px;width:92px;height:92px;border-radius:50%;background:#e8604c;color:#2c0a12;font:400 17px "Bowlby One",Impact,sans-serif;border:4px solid #fbe9cb}
#vgauge{left:50%;top:60%;width:min(300px,78vw);transform:translateX(-50%);text-align:center}#vgauge b{font:400 17px "Bowlby One",Impact,sans-serif;text-shadow:0 0 6px #260610,0 1px 3px #260610}#vgauge>div{position:relative;height:30px;margin-top:6px;border-radius:15px;background:#260610cc;border:3px solid #fbe9cb;overflow:hidden}#vgauge u{position:absolute;top:0;bottom:0;background:#4fbf7a}#vgauge i{position:absolute;left:0;bottom:0;height:100%;background:#e8604c}#vgauge i.thin{height:7px;background:#ffce6b}#vgauge em{position:absolute;top:-2px;bottom:-2px;width:7px;margin-left:-3px;background:#fff;border-radius:4px;box-shadow:0 0 5px #000}
#vpad{position:absolute;left:10px;right:10px;bottom:20px;max-width:520px;margin:auto;text-align:center}#vpad[hidden]{display:none}#val:has(#vpad:not([hidden])) :is(#vtags,#vx){visibility:hidden}#vpad p{min-height:1.5em;margin:0 0 6px;font:400 17px "Bowlby One",Impact,sans-serif;text-shadow:0 0 6px #260610,0 1px 3px #260610}#vpad>div{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px}#vpad button{min-height:86px;border-radius:16px;background:#fbe9cb;color:#2c0a12;font-weight:700;font-size:17px;line-height:1.15;border:4px solid #2c0a12;touch-action:none}#vpad button:active,#vpad .on{background:#ffce6b;border-color:#fff}#vthrow.dn{background:#ffce6b;transform:scale(.93)}
#vact{bottom:142px;min-height:52px;max-width:62vw;padding:10px 18px;border-radius:16px;background:#ffce6b;color:#2c0a12;font-weight:700;box-shadow:0 4px 0 #b97a1e;display:none}
#vtalk{position:absolute;left:0;right:0;bottom:0;z-index:2;max-width:560px;margin:auto;padding:12px;display:none}
#vtalk .card{gap:8px 12px;grid-template-columns:92px minmax(0,1fr)}#vtalk q{quotes:none;font-weight:500;font-size:17px;line-height:1.35}
#vtalk .ch{display:grid;gap:8px}#vtalk .ch button{min-height:46px;border-radius:12px;background:#ffce6b;font-weight:700;padding:9px 12px;line-height:1.25}#vtalk .ch .lo{background:#2c0a1218}
#vfade{inset:0;background:#260610;opacity:0;transition:opacity .7s}#vhurt{inset:0;box-shadow:inset 0 0 110px 40px #c0202a;opacity:0}
@media(min-width:800px){#vtop{right:auto;width:340px}#vcom{left:372px;right:240px;width:auto;top:12px}#vmsg{top:56px}}
</style>`);
document.body.insertAdjacentHTML('beforeend',`<div id="val"><div class="h" id="vtags"></div><div class="h" id="vx"></div><div class="h" id="vhurt"></div>
<div class="h" id="vtop"><div id="vday"><i></i></div><div id="vst"><div><b id="vtier"></b><span id="vyes"></span></div><u id="vbar"></u><section id="vleg"></section><div><span id="vscore"></span><span id="vdad"></span></div></div><div id="vbag"></div></div>
<div class="h" id="vcom"></div><div class="h" id="vmsg"></div><div class="h" id="vjoy" hidden><i></i></div>
<div class="h" id="vgauge" hidden><b></b><div><u></u><i></i><em></em></div></div><div id="vpad" hidden><p></p><div></div></div><button class="v" id="vact"></button><button class="v" id="vthrow">Throw</button><div id="vtalk"></div><div class="h" id="vfade"></div></div>`);
const el=$('val');

/* ---------- build the valley ---------- */
function build(o){
  C=ERAS[o.era||0](H);const old=!C.build;
  scene=new T3.Scene();cam=new T3.PerspectiveCamera(80,1,.05,420);cam.rotation.order='YXZ';scene.add(cam);MAT=new T3.MeshLambertMaterial({vertexColors:true});
  const kit=o.kit,me=o.me,st=kit.stats(me),fx=f=>kit.fx(me,f);
  V={o,kit,me,st,w:o.wealth||0,dad:[...(o.dad||[0,0,0,0])],dad0:[...(o.dad||[0,0,0,0])],own:st.map(x=>clamp((x-5)*.8+1.5,0,5)),get status(){return Math.min(100,sum(V.own)+sum(V.dad))},soft:1-(o.wealth||0)*.003-sum(o.dad||[0])*.004,feasts:0,gifts:0,safe:0,t:0,time:0,x:3,z:19,yaw:.12,pit:.02,vx:0,vz:0,bob:0,cd:0,arm:0,bag:{...Object.fromEntries(Object.keys(C.items).map(k=>[k,0])),...C.bag},pts:o.pts,solids:[],an:[],folk:[],spears:[],bits:[],kids:[],lost:0,bush:[],gems:[],perks:{},log:[],kills:0,big:null,msgT:0,inv:0,
    speed:5.3*(fx('fast')?1.3:fx('slow')?.72:1)*(1+(st[3]-5)*.015),reload:fx('rapid')?.65:1.1,dmg:st[0]>=8?2:1,shaky:fx('shaky'),blind:fx('blind'),keen:fx('scan'),tough:fx('shield'),charm:(st[2]-5)*2+(fx('charm')?12:0)-(fx('ugh')?12:0),wits:st[1]};
  /* land */
  const pg=new T3.PlaneGeometry(240,240,124,124).toNonIndexed();pg.rotateX(-Math.PI/2);const p=pg.attributes.position,col=[],c=new T3.Color();
  for(let i=0;i<p.count;i++)p.setY(i,ground(p.getX(i),p.getZ(i)));pg.computeVertexNormals();
  const nn=pg.attributes.normal;for(let i=0;i<p.count;i+=3){const x=(p.getX(i)+p.getX(i+1)+p.getX(i+2))/3,z=(p.getZ(i)+p.getZ(i+1)+p.getZ(i+2))/3,r=Math.hypot(x,z),up=nn.getY(i),gr=Math.sin(x*.13+2)*Math.sin(z*.11)+Math.sin(x*.05-z*.07)*.6;
    c.set(C.tint?C.tint(x,z,up,r,gr,(p.getY(i)+p.getY(i+1)+p.getY(i+2))/3):up<.8?(r>70?'#8494a6':'#9a9088'):r<9.5?'#b39573':gr>.55&&r<72?'#a3a96c':gr>.42&&r<72?'#c3c9a4':gr>.28&&r<72?'#d6dccb':'#dfe9f0');c.multiplyScalar(.96+R()*.07);for(let j=0;j<3;j++)col.push(c.r,c.g,c.b)}
  pg.setAttribute('color',new T3.Float32BufferAttribute(col,3));V.landM=MAT.clone();const land=new T3.Mesh(pg,V.landM);land.receiveShadow=true;scene.add(land);
  const ice=new T3.Mesh(new T3.CircleGeometry(LAKE[2]+4,40),new T3.MeshPhongMaterial({color:C.water||'#8cc9dd',specular:'#ffffff',shininess:70,transparent:true,opacity:.93}));ice.rotation.x=-Math.PI/2;ice.position.set(LAKE[0],-.55,LAKE[1]);ice.receiveShadow=true;scene.add(ice);
  const put=(m,x,z,ry=0,s=1,y=0)=>{m.position.set(x,ground(x,z)+y,z);m.rotation.y=ry;m.scale.setScalar(s);scene.add(m);return m},solid=(x,z,r)=>V.solids.push([x,z,r]);Object.assign(H._,{put,solid});if(C.water)solid(LAKE[0],LAKE[1],LAKE[2]+1.6);
  /* trees and rocks, instanced */
  const free=(x,z,pad)=>Math.hypot(x,z)>17&&Math.hypot(x-LAKE[0],z-LAKE[1])>LAKE[2]+4&&Math.hypot(x-DEN[0],z-DEN[1])>11&&Math.hypot(x-WALL[0],z-WALL[1])>14&&(C.clear||[]).every(q=>Math.hypot(x-q[0],z-q[1])>q[2])&&Math.hypot(x-HOME[0],z-HOME[1])>7&&C.wants.every(w=>Math.hypot(x-w.spot[0],z-w.spot[1])>5)&&!(Math.abs(x+z*.1)<5&&z>10&&z<30)&&V.solids.every(s=>Math.hypot(x-s[0],z-s[1])>s[2]+pad);
  const many=(geo,n,rad,pad,lo,hi,sink)=>{const im=new T3.InstancedMesh(geo,V.landM,n),m=new T3.Matrix4();im.castShadow=im.receiveShadow=true;let k=0;for(let i=0;i<n*25&&k<n;i++){const a=R()*6.28,r=14+Math.sqrt(R())*80,x=Math.cos(a)*r,z=Math.sin(a)*r;if(!free(x,z,pad)||r<62&&Math.sin(x*.08)*Math.cos(z*.09+1)<-.05)continue;const s=lo+R()*(hi-lo);m.copy(mat4(x,ground(x,z)-sink,z,0,R()*6,0,s));im.setMatrixAt(k++,m);solid(x,z,rad*s)}im.count=k;im.frustumCulled=false;scene.add(im)};
  const pine=(g1,g2,sn=1)=>bake([[cyl(.18,.28,1.6,6),'#5b3b29',mat4(0,.7,0)],[cone(1.75,2.5,8),g1,mat4(0,2.3,0)],[cone(1.4,2.2,8),g2,mat4(0,3.7,0,0,.4,0)],[cone(1,1.9,8),g1,mat4(0,5,0)],...(sn?[[cone(1.28,1,8),'#f4fafc',mat4(0,4.55,0,0,.4,0)],[cone(.72,1.15,8),'#f4fafc',mat4(0,5.6,0)]]:[])],.07);
  if(C.trees)C.trees(many,pine);else{many(pine('#2f5f57','#3a7065'),75,.55,2.6,.8,1.7,.1);many(pine('#426b4e','#517c56'),55,.55,2.6,.7,1.35,.1);
  many(bake([[ball(1,1),'#8b8f98',mat4(0,.4,0,.3,.5,0,1.2,.85,1)],[ball(.62,1),'#767a86',mat4(.95,.25,.3)],[ball(.75,1),'#f4fafc',mat4(-.05,.8,0,.2,0,0,1.15,.5,1)]]),26,1.25,3,.6,1.5,.15)}
  /* camp */
  if(old)for(const [x,z,ry,s] of[[-8,-3,1.1,1],[7,-7,-.7,1.12],[-2.5,-11,.1,.95],[11,2.5,-1.7,.85]]){const ps=[[cone(2.6,3.7,9),'#a9784d',mat4(0,1.8,0)],[cone(2.02,2.7,9),'#c79a68',mat4(0,2.42,0,0,.3,0)],[box(1.25,1.9,.2),'#38211a',mat4(0,.95,1.98,-.52,0,0)],[ball(.26,1),'#fff3d6',mat4(0,2.7,1.35)],[cone(1.1,1.15,9),'#f4fafc',mat4(0,3.4,0)]];
    for(const q of[1,-1])ps.push([taper([[q*1.05,0,2.65],[q*1.2,1.5,2.3],[q*.6,2.5,1.75],[0,2.75,1.5]],.15,.06),'#fff3d6']);for(let i=0;i<5;i++)ps.push([cyl(.05,.06,1.4,5),'#5b3b29',mat4(Math.cos(i*1.25)*.22,4,Math.sin(i*1.25)*.22,Math.sin(i*1.25)*.4,0,-Math.cos(i*1.25)*.4)]);
    put(mesh(ps),x,z,ry,s);solid(x,z,2.6*s)}
  const pit=[];for(let i=0;i<9;i++)pit.push([ball(.3,1),i%2?'#8b8f98':'#6d717c',mat4(Math.cos(i*.7)*1.05,.12,Math.sin(i*.7)*1.05)]);for(let i=0;i<4;i++)pit.push([cyl(.1,.12,1.3,6),'#4a2d1e',mat4(0,.25,0,1.15,i*1.6,0)]);put(mesh(pit),0,0);solid(0,0,1.2);
  const flame=(r,h,cl)=>{const m=new T3.Mesh(cone(r,h,6),new T3.MeshBasicMaterial({color:cl}));m.position.y=h/2+.15;scene.add(m);return m};V.fire=[flame(.6,1.5,'#ff7a2e'),flame(.38,1.1,'#ffb23e'),flame(.2,.7,'#fff0a8')];
  V.fireL=new T3.PointLight('#ff8a3c',1.1,22);V.fireL.position.set(0,1.8,0);scene.add(V.fireL);
  for(const [x,z,r] of[[2.8,2.2,.8],[-3,1.6,-.9],[.6,-3.2,1.6]])put(mesh([[cyl(.32,.34,2.2,8),'#6b4630',mat4(0,.3,0,0,0,Math.PI/2)],[cyl(.28,.28,2.22,8),'#d9b483',mat4(0,.3,0,0,0,Math.PI/2,.8,1.005,.8)]]),x,z,r);
  if(old)put(mesh([[cyl(.06,.08,2.5,5),'#5b3b29',mat4(-1.2,1.2,0)],[cyl(.06,.08,2.5,5),'#5b3b29',mat4(1.2,1.2,0)],[cyl(.05,.05,2.8,5),'#5b3b29',mat4(0,2.2,0,0,0,Math.PI/2)],[box(1.7,1.4,.06),'#b0603c',mat4(0,1.45,0)],[box(1.2,.9,.07),'#d98a56',mat4(0,1.45,0)]]),-7.4,5.5,1);
  /* painted cliff */
  {const g=new T3.Group(),ps=[];for(let i=0;i<9;i++)ps.push([ball(3.4,1),i%2?'#9c8470':'#87715f',mat4((i-4)*2.1,2.2+Math.sin(i*2)*1.1,-5-R(),R(),R(),0,1,1.4,.9)]);ps.push([box(9.4,5,1),'#b99a78',mat4(0,2.5,-.62)],[ball(3.5,1),old?'#f4fafc':'#86ae52',mat4(0,6.6,-4.6,0,0,0,2.4,.4,1)]);g.add(mesh(ps));
   const cv=document.createElement('canvas');cv.width=1024;cv.height=512;V.wc=cv.getContext('2d');V.wt=new T3.CanvasTexture(cv);wall(o.painted?1:0);const w=new T3.Mesh(new T3.PlaneGeometry(9,4.5),new T3.MeshLambertMaterial({map:V.wt,emissive:'#fff',emissiveMap:V.wt,emissiveIntensity:.42}));w.position.set(0,2.45,-.1);g.add(w);
   V.wallA=Math.atan2(-WALL[0],-WALL[1]);put(g,...WALL,V.wallA);for(let i=-4;i<=4;i++)solid(WALL[0]+Math.cos(V.wallA)*i*1.9-Math.sin(V.wallA)*2,WALL[1]-Math.sin(V.wallA)*i*1.9-Math.cos(V.wallA)*2,2.2);V.wallP=[WALL[0]+Math.sin(V.wallA)*2,WALL[1]+Math.cos(V.wallA)*2]}
  /* bear den */
  if(old){const a=Math.atan2(-DEN[0],-DEN[1]),bx=DEN[0]-Math.sin(a)*5,bz=DEN[1]-Math.cos(a)*5,ps=[];for(let i=0;i<8;i++){const q=i/7*Math.PI;ps.push([ball(2.1,1),i%2?'#767a86':'#8b8f98',mat4(Math.cos(q)*3.6,Math.sin(q)*3.6,0,i,i,0)])}ps.push([ball(3.4,1),'#1c1216',mat4(0,1,-1.6,0,0,0,1,1,.6)],[ball(2.6,1),'#f4fafc',mat4(0,5.3,-.3,0,0,0,1.6,.4,1)],[ball(4.2,1),'#767a86',mat4(0,1.6,-4.4)]);put(mesh(ps),bx,bz,a);solid(bx-Math.sin(a)*2,bz-Math.cos(a)*2,5);
   for(let i=0;i<4;i++){const x=DEN[0]+Math.cos(i*1.9+1)*3.2,z=DEN[1]+Math.sin(i*1.9+1)*3.2,cl=['#59d6c4','#ff8ea0','#ffe07a','#7cc4ff'][i],m=new T3.Mesh(bake([[cone(.17,.8,5),cl,mat4(0,.4,0)],[cone(.12,.55,5),cl,mat4(.2,.25,.05,0,0,-.5)],[cone(.12,.5,5),cl,mat4(-.17,.22,.05,0,0,.5)]],.2),new T3.MeshLambertMaterial({vertexColors:true,emissive:cl,emissiveIntensity:.45}));put(m,x,z,i);V.gems.push({m,x,z})}}
  /* berries */
  if(old)for(let i=0,k=0;k<11&&i<600;i++){const a=R()*6.28,r=k<4?18+R()*10:22+R()*44,x=Math.cos(a)*r,z=Math.sin(a)*r;if(!free(x,z,1.6)||V.bush.some(b=>Math.hypot(b.x-x,b.z-z)<9))continue;k++;
    put(mesh([[ball(.62,1),'#4f7f4b',mat4(0,.4,0,0,0,0,1.1,.85,1)],[ball(.42,1),'#62935a',mat4(.45,.32,.25)],[ball(.38,1),'#4f7f4b',mat4(-.45,.3,.2)]]),x,z);const bs=[];for(let j=0;j<20;j++){const q=R()*6.28,e=R()*1.3;bs.push([ball(.062,1),'#d3203a',mat4(Math.cos(q)*Math.cos(e)*.74,.4+Math.sin(e)*.56,Math.sin(q)*Math.cos(e)*.68)])}V.bush.push({x,z,m:put(mesh(bs,false),x,z)})}
  /* animals */
  const spawn=(kind,x,z)=>{const b=(C.beast||beast)(kind),a={...b,...(C.kinds||KIND)[kind],kind,x,z,hx:x,hz:z,a:R()*6.28,ta:R()*6.28,st:'graze',tm:R()*3,ph:R()*6,sp:0};scene.add(b.g);V.an.push(a);return a};H._.spawn=spawn;
  if(C.build)C.build(V);else{spawn('mammoth',-24,38);spawn('mammoth',-33,46);spawn('mammoth',-20,50);for(let i=0;i<6;i++)spawn('elk',(i<3?-6:-34)+R()*14,(i<3?-48:8)+R()*12);for(let i=0;i<7;i++){const a=i*.9+.4;spawn('rabbit',Math.cos(a)*(22+R()*22),Math.sin(a)*(22+R()*22))}spawn('bear',DEN[0]-1,DEN[1])}
  /* people */
  o.folk.forEach((m,i)=>{const w0=C.wants[i],w=V.w>=45&&w0.want in C.items?{...w0,n:w0.n+1}:w0,b=person(m.k,FUR[i%5],.97+R()*.1);scene.add(b.g);V.folk.push({m,w,...b,x:w.spot[0],z:w.spot[1],a:R()*6,bar:Math.round(clamp(w.bar-V.charm,0,75)),met:false,sat:false,won:false,gone:false,i,adm:kit.admire(m),sees:i%2===1&&sum(o.dad||[0])>=5,wait:0,ph:R()*6,j:i%3})});
  {const b=person(o.rival.k,'#b8323e',1.17);scene.add(b.g);V.riv={...b,x:-15,z:9,a:0,st:'idle',tm:(C.rivalAt||32)*(1-(o.wealth||0)*.005),ph:0,name:o.rival.name,home:[-15,9]}}
  /* a thief, only for rich men's sons */
  if(V.w>=45){const b=person({...o.rival.k,hair:0,style:0,beard:false},'#3b3a44',.95);b.g.visible=false;scene.add(b.g);V.th={...b,x:0,z:0,a:0,sp:0,y:1.2,r:.8,st:'off',tm:V.w>=70?35:55,ph:0,got:null}}
  C.rich?.(V);
  V.homeS=[HOME[0],HOME[1],1.3];V.solids.push(V.homeS);setHome(o.home||0);
  /* your hand and spear */
  const spearGeo=bake([[cyl(.022,.028,2.1,6),'#8a5a34',mat4(0,0,0,Math.PI/2,0,0)],[cone(.06,.26,4),'#59616e',mat4(0,0,-1.17,-Math.PI/2,0,0)],[cyl(.036,.036,.13,6),'#e8604c',mat4(0,0,-1,Math.PI/2,0,0)]]);V.sg=C.shot?C.shot():spearGeo;
  V.hand=new T3.Group();V.held=new T3.Mesh(C.held?C.held():spearGeo,MAT);V.held.position.set(0,.03,C.held?0:-.25);const sk=SKIN[me.k.skin];V.hand.add(V.held,mesh([[ball(.07,2),sk,mat4(0,0,0,0,0,0,1,.95,1.2)],[cyl(.045,.065,.42,10),sk,mat4(.03,-.13,.2,1.0,0,0)],[cyl(.1,.12,.2,7),old?'#8a5a34':'#efe3c8',mat4(.05,-.28,.4,1.0,0,0)],...[0,1,2,3].map(i=>[ball(.024,2),sk,mat4(-.05,.028,-.055+i*.036,0,0,0,1.7,1,.85)])],false));cam.add(V.hand);
  V.fill=new T3.PointLight('#fff1e0',.42,7);cam.add(V.fill);
  /* sky, light, snow, birds */
  V.sky=new T3.Mesh(new T3.SphereGeometry(380,24,14),new T3.ShaderMaterial({side:T3.BackSide,depthWrite:false,fog:false,uniforms:{top:{value:new T3.Color()},hor:{value:new T3.Color()},sc:{value:new T3.Color()},sd:{value:new T3.Vector3()}},vertexShader:'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform vec3 top,hor,sc,sd;varying vec3 d;void main(){vec3 n=normalize(d);vec3 c=mix(hor,top,smoothstep(0.,.5,n.y));float s=max(dot(n,sd),0.);c+=sc*(pow(s,9.)*.28+smoothstep(.9975,.9985,s));gl_FragColor=vec4(c,1.);}'}));scene.add(V.sky);
  scene.fog=new T3.Fog('#fff',V.blind?4:28,V.blind?32:165);V.sun=new T3.DirectionalLight('#fff',1);V.sun.castShadow=true;V.sun.shadow.mapSize.set(1024,1024);Object.assign(V.sun.shadow.camera,{left:-30,right:30,top:30,bottom:-30,near:1,far:160});V.sun.shadow.bias=-.0012;V.sun.shadow.normalBias=.05;V.hemi=new T3.HemisphereLight('#cfe6ff','#c9b8a8',.6);scene.add(V.sun,V.sun.target,V.hemi);
  const sp=new Float32Array(900);for(let i=0;i<900;i++)sp[i]=(R()-.5)*(i%3===1?16:34);const sg=new T3.BufferGeometry();sg.setAttribute('position',new T3.BufferAttribute(sp,3));V.snow=new T3.Points(sg,new T3.PointsMaterial({color:C.motes||'#fff',size:.05,transparent:true,opacity:.85}));V.snow.frustumCulled=false;scene.add(V.snow);
  V.birds=Array.from({length:7},(_,i)=>{const m=mesh([[box(.9,.03,.22),'#2c1a1c',mat4(.42,.08,0,0,0,.2)],[box(.9,.03,.22),'#2c1a1c',mat4(-.42,.08,0,0,0,-.2)],[ball(.12,0),'#2c1a1c',mat4(0,0,0,0,0,0,1,1,2.4)]],false);scene.add(m);return{m,p:i*.35}});
  /* tags and compass */
  V.marks=[...(V.th?[{riv:1,th:1,n:'Thief',y:2.5,at:()=>V.th.st==='off'?null:[V.th.x,V.th.z]}]:[]),...V.folk.map(f=>({f,n:f.m.name,y:2.5,at:()=>[f.x,f.z]})),{riv:1,n:V.riv.name,y:2.9,at:()=>[V.riv.x,V.riv.z]},{n:'Your place',pl:1,y:4.6,at:()=>HOME},...(C.marks?C.marks():[{n:'Camp',pl:1,y:5,at:()=>[0,0]},{n:'Painted rock',pl:1,y:6,at:()=>WALL},{n:'Shiny stones',pl:1,y:5,at:()=>DEN},{n:'Mammoths',pl:1,y:5,at:()=>{const a=V.an.find(a=>a.kind==='mammoth'&&!a.dead);return a?[a.x,a.z]:null}},{n:'Elk',pl:1,y:3.2,at:()=>{let b,bd=1e9;for(const a of V.an)if(a.kind==='elk'&&!a.dead){const d=Math.hypot(a.x-V.x,a.z-V.z);if(d<bd){bd=d;b=a}}return b&&bd<(V.keen?90:45)?[b.x,b.z]:null}}])];
  $('vtags').innerHTML='';$('vcom').innerHTML='';const l=V.marks;V.marks=[];l.forEach(mark)
}
function mark(m){m.e=document.createElement('span');m.c=document.createElement('span');m.c.textContent=m.pl?m.n:m.n.slice(0,1);if(m.pl)m.c.className='pl';if(m.riv||m.kid)m.c.className='bad';$('vtags').append(m.e);$('vcom').append(m.c);V.marks.push(m)}
function wall(done){const c=V.wc;c.fillStyle='#c9a77f';c.fillRect(0,0,1024,512);for(let i=0;i<260;i++){c.fillStyle=i%2?'#a8855f22':'#e6cba522';c.beginPath();c.ellipse(R()*1024,R()*512,20+R()*70,10+R()*40,R()*3,0,7);c.fill()}
  const run=(x,y,s,col)=>{c.save();c.translate(x,y);c.scale(s,s);c.strokeStyle=c.fillStyle=col;c.lineWidth=7;c.lineCap='round';c.beginPath();c.moveTo(-50,-8);c.quadraticCurveTo(-10,-34,40,-14);c.quadraticCurveTo(66,-32,74,-20);c.lineTo(62,-6);c.quadraticCurveTo(38,16,-44,12);c.closePath();c.fill();c.beginPath();for(const[a,b]of[[-40,-56],[-26,-20],[30,46],[40,66]]){c.moveTo(a,8);c.lineTo(b,46)}c.moveTo(62,-26);c.quadraticCurveTo(56,-56,76,-62);c.moveTo(64,-26);c.quadraticCurveTo(80,-46,96,-46);c.stroke();c.restore()};
  run(200,150,1.25,'#8c3526');run(420,115,.9,'#5a2a1e');run(260,330,.85,'#a8492f');
  c.strokeStyle='#5a2a1e';c.lineWidth=7;c.lineCap='round';for(const x of[90,480]){c.beginPath();c.arc(x,350,11,0,7);c.moveTo(x,362);c.lineTo(x,410);c.lineTo(x-16,440);c.moveTo(x,410);c.lineTo(x+16,440);c.moveTo(x-26,372);c.lineTo(x+34,388);c.stroke()}
  if(done>0){c.save();c.beginPath();c.rect(560,0,464*done,512);c.clip();c.fillStyle='#8c3526';c.beginPath();c.ellipse(790,220,110,72,0,0,7);c.ellipse(690,190,52,56,0,0,7);c.fill();c.strokeStyle='#8c3526';c.lineWidth=26;c.beginPath();for(const x of[720,765,820,865]){c.moveTo(x,250);c.lineTo(x,345)}c.moveTo(655,200);c.quadraticCurveTo(620,280,650,330);c.stroke();c.strokeStyle='#fff3d6';c.lineWidth=11;c.beginPath();c.moveTo(672,240);c.quadraticCurveTo(600,300,590,220);c.stroke();
    c.strokeStyle='#2c0a12';c.lineWidth=9;c.beginPath();c.arc(945,240,20,0,7);c.moveTo(945,262);c.lineTo(945,340);c.lineTo(918,400);c.moveTo(945,340);c.lineTo(972,400);c.moveTo(972,300);c.lineTo(905,270);c.moveTo(985,230);c.lineTo(850,300);c.stroke();c.font='700 0px x';c.restore()}
  if(V.wt)V.wt.needsUpdate=true}

/* ---------- messages and status ---------- */
function say(a,b='',t=2.6){$('vmsg').innerHTML='';$('vmsg').append(a);if(b){const s=document.createElement('small');s.textContent=b;$('vmsg').append(s)}V.msgT=t}
const soft=n=>n>0?Math.max(1,Math.round(n*V.soft)):n;
const known=()=>{const m=Math.max(...V.dad0);return m>=5?V.dad0.indexOf(m):-1};                       // what the family is known for
const famed=i=>V.own[i]>=MINE&&V.own[i]+V.dad[i]>=FAME;
/* earn status in one area. Matching his father's area locks that part in as his own. Returns a headline when something changed. */
function rep(i,n){n=soft(n);const a=tierOf(V.status),fa=famed(i),lock=Math.min(V.dad[i],n);V.dad[i]-=lock;V.own[i]=Math.min(100,V.own[i]+n+lock);const b=tierOf(V.status);hud();
  if(b==='Legend'&&!V.leg){V.leg=1;V.o.pts('legend')}
  return !fa&&famed(i)?[`Famous for your ${AREA[i]}`,`Women who admire ${AREA[i]} will say yes.`]:a!==b?[b==='Legend'?'You are a Legend':`You are now ${b}`,b==='Legend'?'Women who go by overall status will say yes. The rest still want what they want.':'']:null}
/* lose status. Failing at what the family is known for costs more. Comes out of his father's share first. Returns the text to show. */
function fail(i,n){n=Math.abs(n);const k=known()===i;if(k)n=Math.round(n*1.8);const d=Math.min(V.dad[i],n);V.dad[i]-=d;V.own[i]=Math.max(0,V.own[i]-(n-d));hud();return `\u2212${n} ${AREA[i]}.${k?' Your father would have managed.':''}`}
function gain(i,n,a,b=''){const up=rep(i,n),s=`+${soft(n)} ${AREA[i]}`;if(up)say(up[0],`${a}. ${up[1]?up[1]+' ':''}${s}`,4);else say(a,b?b+' '+s:s)}
const giftFame=()=>Math.max(1,5-(V.gifts++>>1));
function hud(){const T=Math.max(100,sum(V.own)+sum(V.dad));$('vtier').textContent=tierOf(V.status);
  $('vbar').innerHTML=AREA.map((_,i)=>`<i style="width:${V.own[i]/T*100}%;background-color:${HUE[i]}"></i><i class="dad" style="width:${V.dad[i]/T*100}%;background-color:${HUE[i]}"></i>`).join('');
  $('vleg').innerHTML=AREA.map((n,i)=>`<span class="${famed(i)?'fm':''}"><em style="background:${HUE[i]}"></em>${n}<b>${Math.round(V.own[i]+V.dad[i])}</b></span>`).join('');
  const dd=Math.round(sum(V.dad));$('vdad').innerHTML=dd?`<em></em>Your father's: ${dd}`:'';
  const n=V.kids.filter(k=>!k.dead).length;$('vyes').textContent=n===1?'1 son':n+' sons';$('vbag').textContent=Object.entries(C.items).filter(([k])=>V.bag[k]).map(([k,v])=>`${v} ${V.bag[k]}`).join('\u2002');
  const h=$('vtop').offsetHeight;if(h&&h!==V.th0){V.th0=h;V.top=innerWidth<800?h+(V.bag&&$('vbag').textContent?18:36):56;$('val').style.setProperty('--vt',V.top+'px')}}
/* ---------- how a woman decides. f.adm: the areas she admires; empty means she goes by overall status.
   f.sees: she knew his father and does not count that part. ---------- */
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),barOf=f=>Math.max(0,f.bar+(f.gone?8:0)-2*(V.home||0)),standing=f=>f.sees?Math.min(100,sum(V.own)):V.status;
const smitten=f=>f.adm.length?f.adm.some(famed):standing(f)>=LEGEND&&sum(V.own)>=50;
const need=f=>smitten(f)?'yes':standing(f)<barOf(f)?'low':f.sat?'yes':'want';
const admires=f=>'Admires: '+(f.adm.length?f.adm.map(i=>AREA[i]).join(' or '):'Overall status');
/* she is off with someone else, or has walked out: the same rules win her back, starting over */
function lose(f){f.won=false;f.gone=true;f.sat=false;f.laughed=0;if(f.w.want==='feat')f.w={...f.w,want:C.gifts[0],n:2,hello:'I have seen the big hero act. This time bring something.',thanks:'Better. We will call the rest of it a phase.'}}

/* ---------- family: women who are with you, and the sons ----------
   love 0-100 per woman, food 0-100 per boy. Tune the numbers here. */
const FAM={love:60,fade:.15,jealous:19,again:55,rest:36,gift:20,wanted:42,sweet:8,court:3,hungryMum:.55,grief:35,   // women
  eat:1.33,mum:.68,grown:130,warn:38,meal:72,max:8};                                                             // boys
const lower=k=>({berries:'berries',stone:'shiny stone',goat:'goat'})[k]||C.items[k].toLowerCase();
function love(f,n,why){if(!f.won)return;const was=f.love;f.love=clamp(f.love+n,0,100);if(n<0&&why)f.why=why;
  if(f.love<=0){lose(f);const r=V.riv.st==='court'&&V.riv.who===f,b=V.kids.some(k=>k.mum===f);say(`${f.m.name} left you`,(r?`${V.riv.name} talked her into it. `:f.why?f.why+' ':'')+(b?'The boys are still yours.':''),4);V.kit.beep(400,150,.6,'triangle',.08);fail(CH,4)}
  else if(was>=26&&f.love<26)say(`${f.m.name} is about to leave`,f.why||'She wants more than this. Bring her something.',3)}
function born(f,k){f.last=V.time;const first=!f.won;f.won=true;f.gone=false;f.love=first?Math.max(f.love||0,FAM.love):clamp(f.love+4,0,100);
  for(const o of V.folk)if(o!==f&&o.won)love(o,-FAM.jealous*(smitten(o)?.5:1),`She heard about ${f.m.name}.`);
  const b=person({...k.k,beard:false},'#b98a4e',.42);scene.add(b.g);const c={...b,k,mum:f,food:80,age:0,x:f.x+.9,z:f.z+.7,a:R()*6,ph:R()*6,sp:0,tm:0,tx:f.x+1,tz:f.z+1};V.kids.push(c);
  mark({n:k.name,kid:c,y:1.4,sub:()=>c.age>=FAM.grown?'grown':c.food<FAM.warn?'hungry':'your son',at:()=>c.dead?null:c.food<FAM.warn||dist(c,V)<16?[c.x,c.z]:null});
  if(first){V.pts('yes');gain(CH,GAIN.yes,`${k.name} is born`,`${f.m.name} is with you now. Feed the boy, and do not neglect her.`)}else{V.pts('again');gain(CH,2,`${k.name} is born`,'Another mouth to feed.')}hud()}
function mateWith(f,luck){close();letGo();V.o.mate(f.m,luck,V.perks,k=>born(f,k))}
function askHow(f){if(!V.kids.length&&!V.lost){mateWith(f,false);return}panel(f,'Well, come on then.',[['Race to the egg',()=>mateWith(f,false)],['Leave it to chance',()=>mateWith(f,true),1]])}
function family(f){const L=f.love,ks=V.kids.filter(k=>k.mum===f&&!k.dead),hungry=ks.find(k=>k.food<FAM.warn),ch=[],wait=FAM.rest+ks.length*6-(V.time-f.last);
  let line=hungry?`${hungry.k.name} is hungry. I am telling you first and everybody else second.`:L>75?'There you are. I saved you the warm spot.':L>=FAM.again?'You are not the worst decision I have made.':L>30?(f.why?f.why+' I would like to discuss that.':'I see you remembered where I live.'):'Give me one reason to stay. A shiny one, if possible.';
  if(L>=FAM.again&&wait<=0&&V.kids.length<FAM.max)ch.push([ks.length?'Try for another':'Try for a son',()=>askHow(f)]);
  const has=C.gifts.filter(k=>V.bag[k]>0).sort((a,b)=>(b===f.w.want)-(a===f.w.want)).slice(0,2);
  for(const k of has)ch.push([`Give her ${k==='stone'?'a ':''}${lower(k)}${k===f.w.want?' (her favorite)':''}`,()=>{V.bag[k]--;f.why='';love(f,k===f.w.want?FAM.wanted:FAM.gift);rep(CH,1);V.kit.beep(500,760,.15,'triangle',.08);family(f)}]);
  if((f.sweet||-99)+30<V.time)ch.push(['Say something sweet',()=>{f.sweet=V.time;love(f,FAM.sweet);family(f)},1]);
  panel(f,line,ch,L>=FAM.again?(wait>0?`Give her a little time. About ${Math.ceil(wait/5)*5} seconds.`:''):`She will not have you again until she is happier.`)}
const mood=f=>f.love<26?'about to leave':f.love<FAM.again?'restless':f.love>75?'devoted':'happy with you';
function famStep(d){
  for(const f of V.folk)if(f.won){const hungry=V.kids.some(k=>k.mum===f&&!k.dead&&k.food<FAM.warn);love(f,-FAM.fade*(1-.1*V.home)*d);if(hungry)love(f,-FAM.hungryMum*d,'You let the boy go hungry.')}
  for(const c of V.kids){if(c.dead)continue;c.age+=d;const g=c.age>=FAM.grown,mum=c.mum.won;
    if(!g){const h=V.kit.stats(c.k)[3];c.food-=FAM.eat*(mum?FAM.mum:1)*(1-.07*V.home)*clamp(1-(h-5)*.05,.6,1.4)*d;
      if(c.food<FAM.warn&&!c.told){c.told=1;say(`${c.k.name} is hungry`,'Bring him food. He is marked in red.',2.6);V.kit.beep(700,500,.3,'triangle',.07)}if(c.food>=FAM.warn)c.told=0;
      if(c.food<=0){c.dead=1;V.lost=(V.lost||0)+1;scene.remove(c.g);V.o.lost(c.k);say(`${c.k.name} did not make it`,'He starved. Children need feeding.',4);V.kit.beep(300,90,1,'triangle',.09);fail(HE,5);love(c.mum,-FAM.grief,`${c.k.name} is gone.`);hud();continue}}
    c.g.scale.setScalar(.42+.4*Math.min(1,c.age/FAM.grown));c.tm-=d;c.sp=0;const D=dist(c,V),beg=c.food<FAM.warn&&D<24;
    if(c.tm<0){c.tm=2+R()*3;const q=mum?c.mum:{x:HOME[0]-3,z:HOME[1]+3},a=R()*6.28,r=1.2+R()*2.6;c.tx=q.x+Math.sin(a)*r;c.tz=q.z+Math.cos(a)*r}
    const tx=beg?V.x:c.tx,tz=beg?V.z:c.tz,q=Math.hypot(tx-c.x,tz-c.z);if(q>(beg?1.6:.5)){c.sp=beg?3.6:1.7;turn(c,Math.atan2(tx-c.x,tz-c.z),d*6);c.x+=Math.sin(c.a)*c.sp*d;c.z+=Math.cos(c.a)*c.sp*d;slide(c,.25)}else if(D<5)turn(c,Math.atan2(V.x-c.x,V.z-c.z),d*5)}}
function feedAct(){let c=null,bd=2.8;for(const k of V.kids)if(!k.dead&&k.age<FAM.grown&&k.food<65){const d=dist(k,V);if(d<bd){bd=d;c=k}}if(!c)return null;const m=C.food.find(([k,n])=>V.bag[k]>=n);if(!m)return c.food<FAM.warn?{t:`${c.k.name} needs food`,go:()=>say('Nothing to give him',`He eats ${C.food.map(x=>C.items[x[0]].toLowerCase()).join(' or ')}.`,2)}:null;
  return{t:`Feed ${c.k.name} (${m[1]} ${lower(m[0])})`,go:()=>{V.bag[m[0]]-=m[1];c.food=Math.min(100,c.food+FAM.meal);c.told=0;V.pts('feed');love(c.mum,5);const up=rep(HE,GAIN.feed);V.kit.beep(500,900,.15,'triangle',.08);say(up?up[0]:`${c.k.name} is fed`,`+${soft(GAIN.feed)} Health`,1.4)}}}

/* ---------- talking ---------- */
function talk(f){if(f.won){V.busy=f;V.joy=V.look=null;$('vjoy').hidden=true;$('vthrow').style.display='none';f.a=Math.atan2(V.x-f.x,V.z-f.z);family(f);return}V.busy=f;V.joy=null;V.look=null;$('vjoy').hidden=true;f.a=Math.atan2(V.x-f.x,V.z-f.z);$('vthrow').style.display='none';if(f.w.want==='feat'&&V.big)f.sat=true;
  const n=need(f);let line,first=!f.met;if(n!=='low')f.met=true;
  const top=V.own.indexOf(Math.max(...V.own)),big=V.own[top]+V.dad[top]>=FAME||V.status>=55,heir=sum(V.dad)>=4&&sum(V.own)<sum(V.dad0)+14,kn=Math.max(0,known());
  if(f.wait>V.time)line='I need a minute after that last one.';
  else if(n==='low')line=f.gone?`I am with ${V.riv.name} now. It is mostly the arms.`:f.sees?['I knew your father. You have his spear.',C.heir[kn]][(f.i>>1)%2]:C.snub[(f.j+(V.time/20|0))%4];
  else if(n==='yes')line=smitten(f)?(f.gone?`${V.riv.name} who? `:'')+(f.adm.length?C.wow[f.adm.find(famed)]:'I only go for legends. You will do.'):f.w.thanks;
  else if(f.gone)line=`${V.riv.name} is fine. Fine. ${f.w.hello}`;
  else if(big&&f.adm.length&&!f.adm.includes(top))line=C.meh[top]+(f.w.want==='joke'?' Say something funny instead.':'');
  else if(heir&&f.sees)line=['I knew your father. You have his spear.',C.heir[kn]][(f.i>>1)%2]+' '+f.w.hello;
  else line=f.w.hello;
  panel(f,line)}
function panel(f,line,extra,memo){const n=need(f),free=!f.won&&f.wait<=V.time,ch=[];
  if(extra)ch.push(...extra);else if(free){
    if(n==='yes')ch.push([['Come sit under my hide','Come back to my place','Come see my place','You have to see my place','Yes, that one is mine'][V.home],()=>{V.kit.beep(440,880,.25,'triangle',.1);askHow(f)}]);
    if(n==='want'){const w=f.w;
      if(w.want in C.items){if(V.bag[w.want]>=w.n)ch.push([`Give ${w.n>1?w.n+' ':''}${(w.n===1?lower(w.want):C.items[w.want].toLowerCase())}`,()=>{V.bag[w.want]-=w.n;C.give?.(f);f.sat=true;const g=giftFame()+1;rep(CH,g);V.kit.beep(500,700,.15,'triangle',.08);panel(f,w.thanks,null,`+${soft(g)} Charm.`)}])}
      ch.push(['Just ask anyway',()=>{const ok=R()<.12+V.st[2]*.02;if(ok){f.sat=true;panel(f,'You know what? Fine. The nerve of it.')}else{f.wait=V.time+20;const m=fail(CH,GAIN.no);panel(f,C.nope[Math.random()*3|0],null,m)}},1])}
    if(n!=='low'){const g=C.gifts.find(k=>V.bag[k]>0&&!(n==='want'&&k===f.w.want));if(g&&(f.gave||0)<2)ch.push([`Give her ${lower(g)} anyway`,()=>{V.bag[g]--;f.gave=(f.gave||0)+1;const q=Math.max(1,giftFame()-2);rep(CH,q);V.kit.beep(500,700,.15,'triangle',.08);panel(f,n==='yes'?'You did not have to do that. Do it again some time.':'That is sweet. It is not what I asked for.',null,`+${soft(q)} Charm.`)},1])}
    if(!f.laughed)ch.push(['Tell a joke',()=>joke(f),n==='want'&&f.w.want==='joke'?0:1])}
  ch.push([extra||n!=='yes'?'Leave':'Not right now',close,1]);
  const T=V.kit.T,t=f.m.t,note=memo?memo:!free||extra?'':n==='low'?`Won't talk until your status is ${barOf(f)}. ${f.sees&&sum(V.dad)>=1?`She does not count your father's. You have ${Math.round(standing(f))}.`:`You have ${Math.round(V.status)}.`}`:n==='want'&&f.w.want==='joke'?'Wants: a good laugh.':n==='want'&&f.w.want in C.items?`Wants: ${f.w.n>1?f.w.n+' ':''}${C.items[f.w.want].toLowerCase()}. You have ${V.bag[f.w.want]}.`:n==='want'&&f.w.want==='feat'?C.featNote:'';
  $('vtalk').innerHTML=`<div class="card"><div class="pic">${V.kit.face(f.m,V.o.era||0)}</div><div><h3>${f.m.name}</h3><p class="adm">${admires(f)}</p>${f.won?`<p class="note" style="color:#8a2a3c;font-weight:700">${mood(f)}</p><div class="lv"><i style="width:${f.love}%"></i></div>`:''}<ul class="tr">${t.slice(0,2).map(x=>`<li class="${T[x].good?'':'b'}">${x}</li>`).join('')}<li class="h">Something hidden</li></ul></div><q class="full">${line}</q>${note?`<p class="note full"><b>${note}</b></p>`:''}<div class="ch full">${ch.map((c,i)=>`<button class="${c[2]?'lo':''}" data-i="${i}">${c[0]}</button>`).join('')}</div></div>`;
  $('vtalk').style.display='block';$('vtalk').querySelectorAll('.ch button').forEach((b,i)=>b.onclick=ch[i][1])}
function joke(f){f.q??=f.i%C.jokes.length;const J=C.jokes[f.q];let o=J.o.map((x,i)=>[x,i===0]);if(V.wits>=8)o=o.filter((x,i)=>i!==1);o.sort(()=>R()-.5);
  panel(f,`You say: "${J.q}" Finish it.`,o.map(([x,ok])=>[x,()=>{if(ok){f.laughed=1;const mine=f.w.want==='joke';if(mine)f.sat=true;rep(CH,C.laugh||GAIN.laugh);V.o.pts('laugh');V.kit.beep(500,900,.2,'triangle',.08);const n=need(f);panel(f,mine?f.w.thanks:'Ha! All right. That was good.',null,`+${soft(C.laugh||GAIN.laugh)} Charm.${n==='low'?` She still wants to see status ${barOf(f)}.`:n==='want'&&f.w.want in C.items?` She still wants ${lower(f.w.want)}.`:''}`)}else{f.wait=V.time+18;f.q=(f.q+1)%C.jokes.length;const m=fail(CH,3);panel(f,'That was information, not a joke.',null,m)}},1]))}
function close(){if(!V)return;V.busy=null;$('vtalk').style.display='none';$('vthrow').style.display='';V.act=null}

/* a plain conversation with anyone or anything that is not one of the five women: {name, sub, pic, line, note, ch:[[label,fn,quiet]]} */
function ask(who,o){V.busy=who;letGo();$('vthrow').style.display='none';if(who.a!==undefined)who.a=Math.atan2(V.x-who.x,V.z-who.z);
  $('vtalk').innerHTML=`<div class="card">${o.pic?`<div class="pic">${V.kit.face(o.pic,V.o.era||0)}</div>`:''}<div class="${o.pic?'':'full'}"><h3>${o.name}</h3>${o.sub?`<p class="note">${o.sub}</p>`:''}</div><q class="full">${o.line}</q>${o.note?`<p class="note full"><b>${o.note}</b></p>`:''}<div class="ch full">${o.ch.map(c=>`<button class="${c[2]?'lo':''}">${c[0]}</button>`).join('')}</div></div>`;
  $('vtalk').style.display='block';$('vtalk').querySelectorAll('.ch button').forEach((b,j)=>b.onclick=o.ch[j][1])}
/* the meter used by the small games: v 0-1, optional green zone lo-hi, done 0-1 */
function gauge(o){const g=$('vgauge');g.hidden=!o;if(!o)return;g.children[0].textContent=o.label;const b=g.children[1];b.children[0].style.cssText=o.hi?`left:${o.lo*100}%;width:${(o.hi-o.lo)*100}%`:'width:0';b.children[1].style.width=clamp(o.hi?o.done:o.v,0,1)*100+'%';b.children[1].className=o.hi?'thin':'';b.children[2].style.cssText=o.hi?`left:${clamp(o.v,0,1)*100}%`:'display:none'}

/* three big buttons for fights and writing: {b:[left,middle,right], go(i)}; pad(null) hides it. cue() sets the line above, lit() flashes a button */
function pad(o){const p=$('vpad');p.hidden=!o;$('vthrow').style.display=o||V.busy?'none':'';if(!o)return;letGo();p.lastChild.innerHTML='';p.lastChild.style.gridTemplateColumns=`repeat(${o.b.length},minmax(0,1fr))`;o.b.forEach((t,j)=>{const b=document.createElement('button');b.textContent=t;b.onpointerdown=e=>{e.preventDefault();e.stopPropagation();pad.go(j)};p.lastChild.append(b)});pad.go=o.go;pad.cue('')}
pad.cue=t=>{$('vpad').firstChild.textContent=t};pad.lit=j=>{const b=$('vpad').lastChild.children[j];if(!b)return;b.classList.add('on');setTimeout(()=>b.classList.remove('on'),260)};

/* ---------- actions ---------- */
function findAct(){
  {const q=C.busy?.();if(q)return q}
  {const h=feedAct();if(h&&/^Feed/.test(h.t))return h}
  let b=null,bd=3.4;for(const f of V.folk){const d=dist(V,f);if(d<bd){bd=d;b={t:`Talk to ${f.m.name}`,go:()=>talk(f)}}}
  const r=V.riv;if(r.st==='court'&&dist(V,r)<5)b={t:`Tell ${r.name} to get lost`,go:shoo};
  if(b)return b;
  const hungry=feedAct();   // 'needs food' only shows when there is nothing else to do here
  {const h=homeAct();if(h)return h}
  if(C.act)return C.act()||hungry;
  for(const u of V.bush)if(u.m.visible&&Math.hypot(u.x-V.x,u.z-V.z)<2.6)return{t:'Pick berries',go:()=>{u.m.visible=false;u.re=V.time+50;V.bag.berries++;hud();V.kit.beep(300,500,.1,'triangle',.08);say('Berries','For her, or for a hungry boy.',1.6)}};
  for(const u of V.gems)if(u.m.visible&&Math.hypot(u.x-V.x,u.z-V.z)<2.4)return{t:'Grab shiny stone',go:()=>{u.m.visible=false;V.bag.stone++;V.kit.beep(900,1500,.2,'triangle',.07);gain(WI,GAIN.stone,'Shiny stone','Right past the bear.')}};
  if(!V.perks.scan&&Math.hypot(V.wallP[0]-V.x,V.wallP[1]-V.z)<5)return{t:V.paint?'Painting...':'Paint yourself on the wall',go:()=>{V.paint??=0.01}};
  if(Math.hypot(V.x,V.z)<4){if(V.bag.meat)return{t:'Share meat with everyone',go:()=>{V.bag.meat--;V.o.pts('feast');gain(HE,GAIN.feast[Math.min(6,V.feasts++)],'You fed the camp','They chant your name, roughly.');V.kit.beep(400,600,.2,'triangle',.08)}};if(V.time>45)return{t:'End the day early',go:()=>V.time=DAY}}
  return hungry}
function shoo(){const r=V.riv,rs=18+V.time*.13;if(V.status>=rs){r.st='leave';r.tm=40;r.who=null;V.o.pts('rival');gain(ST,GAIN.rival,`${r.name} backs down`,'Everybody saw.');V.kit.beep(200,90,.3,'sawtooth',.06)}else{V.act=null;r.laugh=V.time+6;const m=fail(ST,4);say(`${r.name} laughs at you`,`You need status ${Math.ceil(rs)}. ${m}`)}}
function hurt(a){if(V.inv>V.time)return;V.inv=V.time+3.5;const c=V.tough?5:12;V.time+=c;V.hurt=1;const q=Math.atan2(V.x-a.x,V.z-a.z);V.kx=Math.sin(q)*16;V.kz=Math.cos(q)*16;V.safe=0;const m=fail(HE,GAIN.hurt);say(a.ouch||(a.kind==='bear'?'Mauled by the bear':'Trampled'),`You lose some daylight and some dignity. ${m}`,3);V.kit.beep(160,40,.5,'sawtooth',.12);a.st='calm';a.tm=5}

/* ---------- spears ---------- */
const v3=()=>new T3.Vector3();
function aim(){const o=V;let best=null,bs=.09;for(const a of V.th&&V.th.st!=='off'?[...V.an,V.th]:V.an){if(a.dead||a.tame)continue;const dx=a.x-o.x,dz=a.z-o.z,d=Math.hypot(dx,dz);if(d>44)continue;const dy=ground(a.x,a.z)+a.y-(ground(o.x,o.z)+1.6);let ya=Math.atan2(-dx,-dz)-o.yaw;ya=Math.atan2(Math.sin(ya),Math.cos(ya));const pa=Math.atan2(dy,d)-o.pit,off=Math.max(0,Math.hypot(ya,pa)-Math.atan2(a.r*.8,d));if(off<bs){bs=off;best=a}}return best}
function toss(){if(V.cd>0||V.busy||!$('vpad').hidden)return;V.cd=V.reload;V.arm=1;const m=new T3.Mesh(V.sg,MAT);m.castShadow=true;const sp=36,ey=ground(V.x,V.z)+1.6,p=new T3.Vector3(V.x+Math.cos(V.yaw)*.25,ey+.02,V.z-Math.sin(V.yaw)*.25),d=new T3.Vector3(-Math.sin(V.yaw)*Math.cos(V.pit),Math.sin(V.pit)+.035,-Math.cos(V.yaw)*Math.cos(V.pit)),a=aim();
  if(a){const t0=dist(V,a)/sp,tx=a.x+Math.sin(a.a)*a.sp*t0,tz=a.z+Math.cos(a.a)*a.sp*t0,D=Math.hypot(tx-p.x,tz-p.z),t=D/sp;d.set((tx-p.x)/t/sp,(ground(tx,tz)+a.y-p.y+.5*13*t*t)/t/sp,(tz-p.z)/t/sp)}
  if(V.shaky){d.x+=(R()-.5)*.09;d.y+=(R()-.5)*.06;d.z+=(R()-.5)*.09}
  scene.add(m);V.spears.push({m,p,v:d.multiplyScalar(sp),l:0});if(V.spears.length>14)scene.remove(V.spears.shift().m);V.kit.beep(500,160,.16,'triangle',.07)}
/* the thief: sneaks up, grabs some goods, runs. Hit him to get them back. */
function thief(d){const t=V.th;t.tm-=d;t.sp=0;const D=Math.hypot(V.x-t.x,V.z-t.z);
  if(t.st==='off'){if(t.tm<0){if(!C.loot.some(k=>V.bag[k])){t.tm=8;return}const a=V.yaw+(R()<.5?1:-1)*(1.1+R()*.8);t.x=V.x-Math.sin(a)*25;t.z=V.z-Math.cos(a)*25;slide(t,.4);t.got=null;t.st='in';t.tm=22;t.g.visible=true;say('A thief','He heard you come from money. Throw something at him.',2.6);V.kit.beep(500,250,.3,'triangle',.08)}return}
  let to=Math.atan2(V.x-t.x,V.z-t.z);
  if(t.st==='in'){t.sp=4.9;if(t.tm<0)t.st='out';if(D<1.5){const ks=C.loot.filter(k=>V.bag[k]);if(ks.length){const k=ks.sort((a,b)=>V.bag[b]*(C.worth[b]||1)-V.bag[a]*(C.worth[a]||1))[0],n=Math.max(1,Math.round(V.bag[k]*(.4-.07*V.home)));V.bag[k]-=n;t.got=[k,n];hud();say('Robbed',`He took ${n} ${C.items[k].toLowerCase()}. Hit him to get it back.`,2.6);V.kit.beep(300,120,.3,'sawtooth',.08)}t.st='out';t.tm=11}}
  else{t.sp=5.5;to+=Math.PI;if(t.tm<0||D>42){if(t.got)say('He got away','That is what you get for having things.',2);thiefOff()}}
  if(t.st!=='off'){turn(t,to,d*5);t.x+=Math.sin(t.a)*t.sp*d;t.z+=Math.cos(t.a)*t.sp*d;slide(t,.4)}}
function thiefOff(){const t=V.th;t.st='off';t.g.visible=false;t.tm=V.w>=70?32:50}
function thiefHit(){const t=V.th;puff(t.x,ground(t.x,t.z)+1.2,t.z,'#ffce6b',8);if(t.got){V.bag[t.got[0]]+=t.got[1];hud()}V.pts('drive');V.kit.beep(260,120,.15,'square',.08);gain(ST,3,'Thief driven off',t.got?'You got your things back.':'Your things stay yours.');thiefOff()}
function puff(x,y,z,col,n,s=3){for(let i=0;i<n&&V.bits.length<70;i++){const m=new T3.Mesh(V.bg??=new T3.TetrahedronGeometry(.11),new T3.MeshBasicMaterial({color:col}));m.position.set(x,y,z);scene.add(m);V.bits.push({m,v:new T3.Vector3((R()-.5)*s,R()*s,(R()-.5)*s),l:.5+R()*.4})}}
function strike(s,a){if(C.strike)return C.strike(s,a);a.hp-=V.dmg;puff(s.p.x,s.p.y,s.p.z,'#b8323e',7);V.kit.beep(140,60,.18,'square',.08);s.l=9;s.stuck=1;a.g.worldToLocal(s.p);s.m.position.copy(s.p);const q=a.g.quaternion.clone().invert();s.m.quaternion.premultiply(q);s.m.scale.divideScalar(a.g.scale.x);a.g.add(s.m);
  if(a.hp<=0){a.dead=1;a.fall=0;a.sp=0;V.kills++;V.o.pts(a.kind);if(a.kind==='mammoth'||a.kind==='bear'){V.big=a.kind;V.perks.shield=true}if(V.kills>=4)V.perks.rapid=true;gain(ST,GAIN[a.kind],`You got ${a.name}`,'Walk up to take the meat.');if(a.kind==='mammoth')V.kit.beep(300,80,1,'sawtooth',.1)}
  else{if(a.kind==='mammoth'||a.kind==='bear'){a.st='charge';a.tm=8;say(a.kind==='bear'?'The bear is coming':'It is coming at you',`Sidestep it. ${Math.ceil(a.hp/V.dmg)} more hit${Math.ceil(a.hp/V.dmg)>1?'s':''}.`,2);V.kit.beep(220,420,.6,'sawtooth',.1);if(a.kind==='mammoth')for(const b of V.an)if(b.kind==='mammoth'&&b!==a&&!b.dead){b.st='flee';b.tm=5}}else{a.st='flee';a.tm=6;say('Hit','One more should do it.',1.3)}}}

/* ---------- every frame ---------- */
const slide=(o,rad)=>{for(const[x,z,r]of V.solids){const dx=o.x-x,dz=o.z-z,d=Math.hypot(dx,dz),m=r+rad;if(d<m&&d>.001){o.x=x+dx/d*m;o.z=z+dz/d*m}}const r=Math.hypot(o.x,o.z);if(r>SIZE){o.x*=SIZE/r;o.z*=SIZE/r}};
const turn=(o,to,s)=>{const d=Math.atan2(Math.sin(to-o.a),Math.cos(to-o.a));o.a+=clamp(d,-s,s);return Math.abs(d)};
function walkAnim(b,sp,t){b.ph+=sp*t*2.1;const s=Math.min(1,sp/3)*.75;b.l[0].rotation.x=Math.sin(b.ph)*s;b.l[1].rotation.x=-Math.sin(b.ph)*s;b.a_=b.a_||0;b.arms=b.arms||0;return s}
function step(d){
  V.real=(V.real||0)+d;V.msgT-=d;
  if(V.over)return;
  if(!V.busy){V.time+=d;if(V.time>=DAY){V.over=true;V.joy=null;say(...C.over,4);$('vfade').style.opacity=1;setTimeout(finish,1500);return}}
  const K=V.keys,sl=K.shift?.5:1;let mx=0,mz=0;if(!V.busy){if(V.joy){mx=V.joy.x;mz=V.joy.y}mx+=(K.d||K.arrowright?1:0)-(K.a||K.arrowleft?1:0);mz+=(K.s||K.arrowdown?1:0)-(K.w||K.arrowup?1:0)}
  const l=Math.hypot(mx,mz);if(l>1){mx/=l;mz/=l}mx*=sl;mz*=sl;const sn=Math.sin(V.yaw),cs=Math.cos(V.yaw),k=1-Math.exp(-d*10);V.vx=lerp(V.vx,(mx*cs+mz*sn)*V.speed,k);V.vz=lerp(V.vz,(-mx*sn+mz*cs)*V.speed,k);
  V.kx=(V.kx||0)*Math.exp(-d*4);V.kz=(V.kz||0)*Math.exp(-d*4);const ox=V.x,oz=V.z;V.x+=(V.vx+V.kx)*d;V.z+=(V.vz+V.kz)*d;slide(V,.45);const moved=Math.hypot(V.x-ox,V.z-oz);V.bob+=moved*1.5;
  if(V.paint){if(Math.hypot(V.wallP[0]-V.x,V.wallP[1]-V.z)>5.5)V.paint=null;else{V.paint+=d/4;if((V.paint*20|0)!==V.pl){V.pl=V.paint*20|0;wall(Math.min(1,V.paint));V.kit.beep(200+R()*200,180,.08,'triangle',.05)}if(V.paint>=1){V.paint=null;V.perks.scan=true;V.o.pts('paint');gain(WI,GAIN.paint,'A masterpiece','You are the big one.')}}}
  V.cd-=d;V.arm=Math.max(0,V.arm-d*3.2);V.hurt=Math.max(0,(V.hurt||0)-d);
  if(V.busy)return;
  /* animals */
  C.step?.(d);
  for(const a of V.an){
    if(a.own&&!a.dead){C.think(a,d);continue}
    if(a.dead){if(a.fall<1){a.fall=Math.min(1,a.fall+d*2.2)}if(!a.got&&dist(V,a)<a.r+2.4){a.got=1;V.bag.meat+=a.meat;hud();say(`Meat ${a.meat}`,'Feed a boy, give it to her, or share it at the fire.',2.2);V.kit.beep(300,420,.12,'triangle',.08)}continue}
    a.tm-=d;const D=dist(V,a),away=Math.atan2(a.x-V.x,a.z-V.z);let sp=0,ts=1.6;
    if(a.kind==='bear'&&a.st==='graze'&&D<12){a.st='charge';a.tm=9;say('Cave bear',`${Math.ceil(a.hp/V.dmg)} good hits, or run.`,2);V.kit.beep(120,70,.6,'sawtooth',.12)}
    if(a.fear&&D<a.fear*(l>.6?1:.6)&&a.st!=='flee'){a.st='flee';a.tm=2.5+R()*2}
    if(a.st==='flee'){sp=a.run;a.ta=away+Math.sin(V.time*2+a.ph)*.4;if(Math.hypot(a.x,a.z)>66)a.ta=Math.atan2(-a.x,-a.z)+.9;ts=5;if(a.tm<0)a.st='graze'}
    else if(a.st==='charge'){sp=a.run;a.ta=away+Math.PI;ts=a.kind==='bear'?2.1:1.05;if(D<a.r+1&&V.inv<V.time)hurt(a);if(a.tm<0||(a.kind==='bear'&&Math.hypot(a.x-a.hx,a.z-a.hz)>27)){a.st='calm';a.tm=5}}
    else if(a.st==='calm'){sp=a.walk*2;a.ta=Math.atan2(a.hx-a.x,a.hz-a.z);if(a.tm<0&&Math.hypot(a.hx-a.x,a.hz-a.z)<4)a.st='graze'}
    else{if(a.tm<0){a.tm=2+R()*4;a.go=R()<.55;a.ta=Math.hypot(a.x-a.hx,a.z-a.hz)>11?Math.atan2(a.hx-a.x,a.hz-a.z):R()*6.28}sp=a.go?a.walk:0}
    turn(a,a.ta,ts*d);a.sp=lerp(a.sp,sp,1-Math.exp(-d*4));a.x+=Math.sin(a.a)*a.sp*d;a.z+=Math.cos(a.a)*a.sp*d;slide(a,a.kind==='mammoth'?1.1:.4);a.ph+=a.sp*d*(a.kind==='mammoth'?1.3:a.kind==='rabbit'?4:2)}
  /* people */
  for(const f of V.folk){const D=dist(V,f);if(D<9)turn(f,Math.atan2(V.x-f.x,V.z-f.z),d*4)}
  const r=V.riv;r.tm-=d;r.sp=0;const go=(x,z)=>{const D=Math.hypot(x-r.x,z-r.z);if(D>2){turn(r,Math.atan2(x-r.x,z-r.z),d*4);r.x+=Math.sin(r.a)*4.2*d;r.z+=Math.cos(r.a)*4.2*d;slide(r,.4);r.sp=4.2;return false}return true};
  if(r.st==='idle'&&r.tm<0){const c=V.folk.filter(f=>!f.gone).sort((a,b)=>(a.won?a.love:50+R()*30)-(b.won?b.love:50+R()*30));if(c.length){r.who=R()<.65?c[0]:c[R()*c.length|0];r.w0=r.who.won;r.st='go'}else r.tm=99}
  else if(r.st==='go'){if(r.who.won!==r.w0){r.st='leave';r.tm=30}else if(go(r.who.x+1.2,r.who.z+.6)){r.st='court';r.tm=17;say(`${r.name} is flirting with ${r.who.m.name}`,'Get over there or lose her.',3)}}
  else if(r.st==='court'){turn(r,Math.atan2(r.who.x-r.x,r.who.z-r.z),d*4);if(r.who.won!==r.w0){r.st='leave';r.tm=26}else if(r.w0){love(r.who,-FAM.court*d,`${r.name} listens to her.`);if(r.tm<0){r.st='leave';r.tm=28}}else if(r.tm<0){lose(r.who);say(`${r.who.m.name} went for ${r.name}`,'Win her back the usual way: be famous for what she admires, or bring what she wants.',4);r.st='leave';r.tm=24}}
  else if(r.st==='leave'&&go(...r.home)&&r.tm<0){r.st='idle';r.tm=0}
  V.safe+=d;if(V.safe>=30){V.safe=0;const up=rep(HE,GAIN.safe);if(up||V.msgT<=0)say(up?up[0]:'Still in one piece',`+${soft(GAIN.safe)} Health`,1.6)}
  for(let i=0;i<4;i++)if(V.dad[i]>0)V.dad[i]=Math.max(0,V.dad[i]-V.dad0[i]/DRAIN*d);V.hudT=(V.hudT||0)+d;if(V.hudT>.6){V.hudT=0;if(sum(V.dad0)>0)hud()}
  famStep(d);for(const u of V.bush)if(!u.m.visible&&V.time>u.re)u.m.visible=true;
  if(V.th)thief(d);
  /* spears */
  for(const s of V.spears){if(s.l>8)continue;const n=3;for(let i=0;i<n&&s.l<8;i++){s.v.y-=13*d/n;s.p.addScaledVector(s.v,d/n);s.l+=d/n;for(const a of V.an){if(a.dead||a.tame)continue;const dx=s.p.x-a.x,dy=s.p.y-ground(a.x,a.z)-a.y,dz=s.p.z-a.z;if(dx*dx+dy*dy*.8+dz*dz<a.r*a.r){s.m.position.copy(s.p);strike(s,a);break}}
      if(s.l<8&&V.th&&V.th.st!=='off'&&Math.hypot(s.p.x-V.th.x,s.p.z-V.th.z)<.85&&s.p.y<ground(V.th.x,V.th.z)+2.3){s.l=9;s.v.set(0,0,0);scene.remove(s.m);thiefHit()}
      if(s.l<8){for(const f of[...V.folk,V.riv])if(Math.hypot(s.p.x-f.x,s.p.z-f.z)<.5&&s.p.y<ground(f.x,f.z)+2){s.l=9;s.v.set(0,0,0);const m=fail(CH,6);say(f===V.riv?`You hit ${f.name}`:`You nearly hit ${f.m.name}`,`Not a good look. ${m}`)}
        if(s.p.y<ground(s.p.x,s.p.z)){s.l=9;puff(s.p.x,s.p.y+.1,s.p.z,'#ffffff',6)}}}
    if(!s.stuck){s.m.position.copy(s.p);if(s.v.lengthSq()>1)s.m.quaternion.setFromUnitVectors(new T3.Vector3(0,0,-1),s.v.clone().normalize())}}
  for(const b of V.bits){b.l-=d;b.v.y-=9*d;b.m.position.addScaledVector(b.v,d);b.m.rotation.x+=d*9}V.bits=V.bits.filter(b=>b.l>0||(scene.remove(b.m),b.m.material.dispose(),false));
}
const KEYS=[[0,'#6fa6c9','#ffdcb8','#ffcf9c',.85,.5],[.25,'#3f8bcb','#cfe6ee','#fff1d8',.8,.52],[.62,'#4b8abf','#f7e3c0','#ffe0a8',.82,.5],[.85,'#4a6a9a','#ffb070','#ffa050',.85,.42],[1,'#1f2c4c','#e8604c','#ff6a3c',.45,.34]].map(k=>({p:k[0],c:k.slice(1,4),i:k[4],h:k[5]}));
const tc=[],prv={};
function paintDay(){const p=clamp(V.time/DAY,0,1);let i=0;while(i<KEYS.length-2&&KEYS[i+1].p<p)i++;const a=KEYS[i],b=KEYS[i+1],t=clamp((p-a.p)/(b.p-a.p),0,1),cl=j=>(tc[j]??=new T3.Color()).set(a.c[j]).lerp((prv.c??=new T3.Color()).set(b.c[j]),t),u=V.sky.material.uniforms;
  u.top.value.copy(cl(0));u.hor.value.copy(cl(1));u.sc.value.copy(cl(2));scene.fog.color.copy(tc[1]);V.sun.color.copy(tc[2]);V.sun.intensity=lerp(a.i,b.i,t);V.hemi.intensity=lerp(a.h,b.h,t);const az=lerp(-1.9,1.5,p),e=.2+Math.sin(clamp(p*1.03,0,1)*Math.PI)*.6-(p>.8?(p-.8)*.8:0);
  if(C.ripen)V.landM.color.setRGB(1+p*.16,1-p*.03,1-p*.34);
  u.sd.value.set(Math.sin(az)*Math.cos(e),Math.sin(e),-Math.cos(az)*Math.cos(e)).normalize();const y=ground(V.x,V.z);V.sun.target.position.set(V.x-Math.sin(V.yaw)*13,y,V.z-Math.cos(V.yaw)*13);V.sun.position.copy(V.sun.target.position).addScaledVector(u.sd.value,75);V.fireL.intensity=.7+p*p*1.5+Math.sin(V.real*17)*.12}
function draw(){
  const y=ground(V.x,V.z)+1.65+(V.ride||0),w=V.real,sw=V.shaky?.012:.003;V.ey=V.ey===undefined?y:lerp(V.ey,Math.max(y,-.55+1.65),.35);
  cam.position.set(V.x,V.ey+Math.sin(V.bob*2)*.035,V.z);cam.rotation.set(V.pit+Math.sin(w*1.7)*sw,V.yaw+Math.sin(w*1.1)*sw,V.hurt*Math.sin(w*30)*.05);
  if(V.busy){const f=V.busy,dx=f.x-V.x,dz=f.z-V.z,ty=Math.atan2(-dx,-dz),k=.12;V.yaw+=Math.atan2(Math.sin(ty-V.yaw),Math.cos(ty-V.yaw))*k;V.pit=lerp(V.pit,-.34,k)}
  const th=V.arm>0?Math.sin(V.arm*Math.PI):0,dn=V.down?1:0;V.dn=lerp(V.dn||0,dn,.25);V.hand.visible=!V.busy&&$('vpad').hidden;V.hand.position.set(.27-V.dn*.03,-.27+Math.sin(V.bob)*.014+V.dn*.1,-.5+V.dn*.2-th*.35);V.hand.rotation.set(.05+V.dn*.06-th*.3,.1,0);V.held.visible=V.cd<=.18;
  for(const a of V.an){a.g.position.set(a.x,ground(a.x,a.z)+(a.kind==='rabbit'?Math.abs(Math.sin(a.ph))*Math.min(.35,a.sp*.06):0)+(a.up||0),a.z);a.g.rotation.set(0,a.a,a.dead?a.fall*1.45:0);if(a.dead)a.g.position.y+=a.fall*a.r*.22;const s=clamp(a.sp/3,0,1)*.6;if(a.wing!==undefined)a.legs.forEach((l,i)=>l.rotation.z=a.wing*(i?-1:1));else a.legs.forEach((l,i)=>l.rotation.x=Math.sin(a.ph*2+(i===0||i===3?0:Math.PI))*s);a.body.position.y=Math.abs(Math.sin(a.ph*2))*s*.08}
  for(const f of [...V.folk,V.riv,...(V.th?[V.th]:[]),...(V.crew||[]),...V.kids.filter(k=>!k.dead)]){const sp=f.sp||0,s=walkAnimV(f,sp);f.g.position.set(f.x,Math.max(ground(f.x,f.z),-.55),f.z);f.g.rotation.y=f.a;f.head.rotation.x=Math.sin(w*1.4+f.ph)*.05;f.head.position.y=1.76+Math.sin(w*2+f.x)*.008;
    if(f.won&&f.love>=26&&dist(f,V)<14){f.a_[0]=-2.7+Math.sin(w*6)*.3}else if(f===V.riv&&f.st==='court'){f.a_[0]=-2;f.a_[1]=-2}else if(V.busy===f)f.a_[0]=-.7+Math.sin(w*4)*.25;if(f.hs)for(const j of[0,1]){const q=f.pose?.[j];if(q)f.hs[j].rotation.set(q[0],q[1],q[2]);else f.hs[j].rotation.set(f.a_[j],0,0)}}
  V.fire.forEach((m,i)=>{m.scale.set(1+Math.sin(w*9+i)*.12,1+Math.sin(w*13+i*2)*.2,1);m.rotation.y=w*(1+i)});
  V.birds.forEach((b,i)=>{const q=w*.14+b.p;b.m.position.set(Math.cos(q)*38,22+Math.sin(w+i)*1.5,Math.sin(q)*38);b.m.rotation.set(0,-q,Math.sin(w*7+i)*.25)});
  {const a=V.snow.geometry.attributes.position,p=a.array;for(let i=0;i<p.length;i+=3){p[i+1]-=.02+(i%5)*.004;p[i]+=Math.sin(w+i)*.006;if(p[i+1]<-8)p[i+1]=8}a.needsUpdate=true;V.snow.position.copy(cam.position)}
  V.sky.position.copy(cam.position);paintDay();ren.render(scene,cam);
  /* overlay */
  const W=el.clientWidth,H=el.clientHeight,q=v3(),cw=$('vcom').clientWidth,taken=[],tagged=[];
  for(const m of V.marks){const at=m.at(),f=m.f;if(m.th)m.c.textContent='!';if(!at||V.busy){m.e.style.display=m.c.style.display='none';if(V.busy)continue;continue}const D=Math.hypot(at[0]-V.x,at[1]-V.z);
    let a=Math.atan2(at[0]-V.x,-(at[1]-V.z))+V.yaw;a=Math.atan2(Math.sin(a),Math.cos(a));m.c.style.display=m.kid&&m.kid.food>=FAM.warn?'none':'';m.c.style.transform=`translateX(${clamp(cw/2+a/1.75*cw/2,14,cw-14)}px) translateX(-50%)`;if(m.pl){const wd=m.c.offsetWidth/2+3,cx=cw/2+a/1.75*cw/2;if(Math.abs(a)>1.45||cx<wd||cx>cw-wd||taken.some(t=>Math.abs(t[0]-cx)<t[1]+wd))m.c.style.display='none';else taken.push([cx,wd])}else taken.push([clamp(cw/2+a/1.75*cw/2,14,cw-14),11]);if(f)m.c.className=f.won?(f.love<26?'bad':'won'):f.gone?'gone':'';
    q.set(at[0],Math.max(ground(at[0],at[1]),-.55)+m.y,at[1]).project(cam);const vis=q.z<1&&Math.abs(q.x)<1.1&&D<(m.pl?(m.n==='Elk'?90:200):V.keen?200:42)&&(!m.pl||D>9)&&Math.abs(a)<1.4&&!(m.pl&&tagged.some(t=>Math.abs(t[0]-q.x*W/2)<78&&Math.abs(t[1]-q.y*H/2)<38));if(vis)tagged.push([q.x*W/2,q.y*H/2]);m.e.style.display=vis?'':'none';
    if(vis){const s=f?(f.won?mood(f):smitten(f)?'impressed by you':standing(f)<barOf(f)?`needs status ${barOf(f)}`:f.gone?`with ${V.riv.name}`:f.met||f.sat?C.tags[f.w.want]:'talk to me'):m.sub?m.sub():m.th?(V.th.got?'has your things':'throw something'):m.riv?(V.riv.st==='court'?'flirting':'your rival'):Math.round(D)+' m';const tx=m.n+'|'+s;if(m.tx!==tx){m.tx=tx;m.e.innerHTML='';m.e.append(m.n);const z=document.createElement('small');z.textContent=s;m.e.append(z);if(f&&!f.won){const y=document.createElement('small');y.textContent=admires(f);y.className='ad';m.e.append(y)}}m.e.style.color=m.riv||m.kid?.food<FAM.warn||f?.won&&f.love<26?'#ffb070':m.kid?'#a9f2dc':f?.won?'#a9f2dc':m.pl?'#fff':'#ffe3a3';m.e.style.transform=`translate(${f?clamp((q.x+1)/2*W,94,W-94):(q.x+1)/2*W}px,${clamp((1-q.y)/2*H,V.top+96,H)}px) translate(-50%,-100%)`}}
  $('vday').firstChild.style.left=clamp(V.time/DAY,.04,.96)*100+'%';$('vmsg').style.opacity=V.msgT>0&&!V.busy?1:0;$('vhurt').style.opacity=V.hurt;$('vx').style.display=V.busy?'none':'';$('vx').classList.toggle('on',!V.busy&&!!aim());
  if(!V.busy&&!V.over){const a=findAct();V.act=a;const b=$('vact');b.style.display=a?'block':'none';if(a&&b.textContent!==a.t)b.textContent=a.t}else $('vact').style.display='none';
}
function walkAnimV(f,sp){f.ph+=sp*.032;const s=Math.min(1,sp/3)*.7;f.l[0].rotation.x=Math.sin(f.ph)*s;f.l[1].rotation.x=-Math.sin(f.ph)*s;f.a_=[-Math.sin(f.ph)*s,Math.sin(f.ph)*s];return s}

/* ---------- input ----------
   Phones sometimes swallow the "finger lifted" event. So: the first finger down clears anything older,
   a new thumb on the left always takes over the stick, and no fingers on the screen means full stop. */
const letGo=()=>{if(!V)return;V.joy=V.look=null;V.down=false;$('vjoy').hidden=true;$('vthrow').classList.remove('dn')};
for(const n of['touchend','touchcancel'])addEventListener(n,e=>{if(!e.touches.length)letGo()},{capture:true,passive:true});
for(const n of['pagehide','contextmenu'])addEventListener(n,letGo);document.addEventListener('visibilitychange',letGo);
el.addEventListener('touchstart',e=>{if(e.cancelable&&!e.target.closest('#vtalk,#vact,#vpad,#vf,#vwar'))e.preventDefault()},{passive:false});
el.addEventListener('contextmenu',e=>e.preventDefault());
el.addEventListener('lostpointercapture',e=>up(e,1));
el.addEventListener('pointerdown',e=>{if(!V||V.busy||V.over||e.target.closest('#vtalk,#vact,#vpad,#vf,#vwar'))return;const thr=e.target.id==='vthrow';if(e.cancelable)e.preventDefault();if(e.pointerType!=='mouse'&&e.isPrimary)letGo();try{el.setPointerCapture(e.pointerId)}catch{}
  if(e.pointerType==='mouse'&&!thr){if(document.pointerLockElement===el){toss();return}try{const p=el.requestPointerLock();p?.catch?.(()=>{})}catch{}V.look={id:e.pointerId,x:e.clientX,y:e.clientY};return}
  if(thr){V.down=true;$('vthrow').classList.add('dn');V.look={id:e.pointerId,x:e.clientX,y:e.clientY,thr:1};return}
  if(e.clientX<el.clientWidth*.46){V.joy={id:e.pointerId,ox:e.clientX,oy:e.clientY,x:0,y:0};const j=$('vjoy');j.hidden=false;j.style.left=e.clientX-54+'px';j.style.top=e.clientY-54+'px';j.firstChild.style.transform=''}
  else if(!V.look)V.look={id:e.pointerId,x:e.clientX,y:e.clientY}});
el.addEventListener('pointermove',e=>{if(!V||V.busy)return;if(document.pointerLockElement===el){turnBy(e.movementX*.45,e.movementY*.45);return}
  if(V.joy?.id===e.pointerId){let x=(e.clientX-V.joy.ox)/50,y=(e.clientY-V.joy.oy)/50;const l=Math.hypot(x,y);if(l>1){x/=l;y/=l}V.joy.x=x;V.joy.y=y;$('vjoy').firstChild.style.transform=`translate(${x*36}px,${y*36}px)`}
  if(V.look?.id===e.pointerId){turnBy(e.clientX-V.look.x,e.clientY-V.look.y);V.look.x=e.clientX;V.look.y=e.clientY}});
const turnBy=(x,y)=>{V.yaw-=x*.0062;V.pit=clamp(V.pit-y*.0052,-1.1,1.1)};
const up=(e,cancel)=>{if(!V)return;if(V.joy?.id===e.pointerId){V.joy=null;$('vjoy').hidden=true}if(V.look?.id===e.pointerId){if(V.look.thr&&!cancel)toss();V.look=null}if(!V.look?.thr){V.down=false;$('vthrow').classList.remove('dn')}};
el.addEventListener('pointerup',e=>up(e));el.addEventListener('pointercancel',e=>up(e,1));
$('vact').onclick=()=>{if(V&&!V.busy&&V.act){const a=V.act;V.act=null;try{document.exitPointerLock?.()}catch{}a.go()}};
addEventListener('keydown',e=>{if(!V||e.repeat)return;const k=e.key.toLowerCase();V.keys[k]=1;if(k==='e'||k==='enter'&&!V.busy)$('vact').click();if(!$('vpad').hidden){const j={arrowleft:0,a:0,'1':0,arrowup:1,w:1,' ':1,'2':1,arrowright:2,d:2,'3':2}[k];if(j!==undefined){e.preventDefault();pad.go(j);return}}if(k===' '){e.preventDefault();if(!V.busy)toss()}if(k==='escape'&&V.busy)close()});
addEventListener('keyup',e=>{if(V)V.keys[e.key.toLowerCase()]=0});addEventListener('blur',()=>{if(V){V.keys={};V.joy=V.look=null;V.down=false;$('vjoy').hidden=true}});
function fit(){if(!ren||!cam)return;const w=innerWidth,h=innerHeight;ren.setPixelRatio(Math.min(devicePixelRatio||1,V?.low?1:1.75));ren.setSize(w,h,false);cam.aspect=w/h;cam.fov=clamp(2*Math.atan(Math.tan(.48)/cam.aspect)*57.3,62,84);cam.updateProjectionMatrix()}
addEventListener('resize',fit);
let last=0,slow=0;
function loop(n){if(!V)return;raf=requestAnimationFrame(loop);const ms=n-last;last=n;if(document.hidden||window.paused||V.hold)return;const d=Math.min(.045,ms/1000||0);
  if(V.real>2&&!V.low&&ms<400){slow=slow*.97+ms*.03;if(slow>30){V.low=true;V.sun.castShadow=false;V.sun.shadow.map?.dispose();fit()}}if(V.cine){V.cine.step(d);if(V&&V.cine)V.cine.draw(d);return}step(d);if(V)draw()}
function finish(){if(!V)return;const r={won:V.folk.filter(f=>f.won).map(f=>f.m),lost:V.lost,status:Math.round(Math.min(100,sum(V.own))),fame:V.own.map(Math.round),tier:tierOf(Math.min(100,sum(V.own))),perks:V.perks,kills:V.kills,home:V.home,big:V.big,tally:C.tally?.(),goods:Object.entries(C.worth||{}).reduce((a,[k,n])=>a+n*(V.bag[k]||0),0)+(V.big==='bull'?15:0)+(C.extra?.()||0)},done=V.o.done;stop();done(r)}
function stop(){cancelAnimationFrame(raf);el.classList.remove('on');window.valley.on=false;try{document.exitPointerLock?.()}catch{}scene?.traverse(o=>{o.geometry?.dispose?.();const m=o.material;m&&(m.map?.dispose(),m.dispose())});V?.sun.shadow.map?.dispose();V=null;scene=null}
/* lets a fight take over the camera and stop the clock: cine({step,draw}), cine(null) to hand it back */
const cine=o=>{V.cine=o;letGo();V.keys={};el.classList.toggle('cine',!!o);document.body.classList.toggle('cine',!!o);$('vthrow').style.display='';if(!o){V.ey=undefined;V.act=null}},paint=()=>{V.hand.visible=false;V.sky.position.copy(cam.position);V.snow.position.copy(cam.position);$('vhurt').style.opacity=V.hurt;ren.render(scene,cam)};
const H={cine,paint,cam:()=>cam,V:()=>V,el,M:mat4,mesh,bake,ball,cyl,cone,box,taper,tube,clamp,lerp,ground,LAKE,WALL,DAY,say,gain,rep,fail,soft,hud,hurt,dist,turn,slide,puff,person,thiefHit,leanTo,ask,close,gauge,pad,put:(...a)=>H._.put(...a),solid:(...a)=>H._.solid(...a),spawn:(...a)=>H._.spawn(...a),_:{},get T3(){return T3},get scene(){return scene}};
window.valley={on:false,eras:ERAS,ready:()=>{if(!window.THREE)return false;if(ren)return true;try{T3=THREE;ren=new T3.WebGLRenderer({antialias:true,powerPreference:'high-performance'});ren.shadowMap.enabled=true;ren.shadowMap.type=T3.PCFSoftShadowMap;el.prepend(ren.domElement);return true}catch{return false}},
  run(o){build(o);V.keys={};gauge(null);pad(null);el.classList.add('on');this.on=true;$('vfade').style.opacity=0;$('vtalk').style.display='none';$('vthrow').style.display='';slow=16;fit();hud();say(...C.start,6);last=performance.now();raf=requestAnimationFrame(loop)},
  hold(){letGo();V.hold=true;el.classList.remove('on');this.on=false},
  resume(){el.classList.add('on');this.on=true;V.hold=false;last=performance.now();$('vthrow').style.display='';fit()},
  dbg:()=>({V,need,smitten,famed,standing,barOf,rep,fail,known,C,born,family,step,draw,toss,talk,ground,aim,findAct,DAY})};
}
