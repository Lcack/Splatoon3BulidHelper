// 本地快照对比。使用全新浏览器上下文，不读取浏览器配置文件，也不打印装备名和种子。
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');

function compare(){
  const C=CALC, db=Object.values(GEAR_DATA.load().gear);
  const slots=['head','clothes','shoes'], names=['头','身','脚'];
  const part=g=>names[slots.indexOf(g.slot)];
  const busy=new Set([...GEARS,...DONE].map(g=>g.slot+':'+g.name));
  const all=db.filter(g=>!busy.has(part(g)+':'+g.name)&&g.seed&&g.brand&&
    !GEAR_DATA.isFest(g)&&g.main&&g.main!=='ExSkillDouble');
  const free=all.filter(g=>g.subSlots>=3);
  const natural={pairs:0,triples:0};
  for(const g of free){
    const first=C.nextRoll(g.seed,g.brand,null),second=C.nextRoll(first.seed,g.brand,null);
    if(first.skill!==second.skill)continue;
    natural.pairs++;
    if(C.nextRoll(second.seed,g.brand,null).skill===first.skill)natural.triples++;
  }
  const full=GEARS.filter(g=>g.plan?.main&&g.plan.subs?.filter(s=>C.G.wheel.includes(s)).length===3);
  const targets=[...new Map(full.map(g=>[[g.slot,g.plan.main,...g.plan.subs.slice().sort()].join(),g])).values()];
  const totals=()=>({goals:0,advance:0,fragments:0,drinkRolls:0,mixed:0,changed:0,extraSlots:0,gear:new Set()});
  const legacy={advance:1,draw:1,first:0,repeat:0,extra:0,fragments:5,replaceDraw:1};
  const out={legacy:totals(),noChunks:totals(),weight5:totals(),weight7:totals(),weight8:totals(),changeMain:totals(),unlock:totals()};
  const assignments=Object.fromEntries(Object.keys(out).map(mode=>[mode,[]]));
  const savings=[],shortage=new Map();
  for(const {slot,plan} of targets){
    const pool=free.filter(g=>part(g)===slot);
    const rows=[],mismatch=[],unlock=[],noChunks=[],weighted={5:[],7:[],8:[]};
    const same=g=>part(g)===slot&&g.main===plan.main;
    const want=targets.filter(t=>t.slot===slot&&t.plan.main===plan.main).length;
    if(want>free.filter(same).length)shortage.set(slot+' '+C.skillName(plan.main),{want,full:free.filter(same).length,all:all.filter(same).length});
    for(const g of all.filter(g=>same(g)&&g.subSlots<3)){
      const r=C.searchRoute(g.seed,g.brand,plan.subs,true,30,C.G.wheel,false,[],{weights:legacy});
      // 假定开槽不改种子。先最小化新增槽数，路线成本只用于同等开槽数的比较。
      if(r)unlock.push({...r,gear:g,cost:r.cost+100*(targets.length+1)*(3-g.subSlots)});
    }
    for(const g of pool){
      const rolls=new Map();
      function append(list,chunks,weights){
        const r=C.searchRoute(g.seed,g.brand,plan.subs,chunks,30,C.G.wheel,false,[],{weights,rolls});
        if(r)list.push({...r,gear:g});
      }
      if(g.main!==plan.main){append(mismatch,true,legacy);continue;}
      append(rows,true,legacy);
      append(noChunks,false,legacy);
      for(const fragments of [5,7,8])append(weighted[fragments],true,{...RouteWeights.defaults,fragments});
    }
    const best=rows.sort(C.compareRoutes)[0],other=mismatch.sort(C.compareRoutes)[0];
    if(best&&other)savings.push(best.cost-other.cost);
    const changes=mismatch.map(r=>({...r,changed:true,cost:r.cost+22.5,fragments:r.fragments+45}));
    const picks={legacy:rows,noChunks,weight5:weighted[5],weight7:weighted[7],weight8:weighted[8],
      unlock:rows.concat(unlock),changeMain:rows.concat(changes)};
    for(const [mode,list] of Object.entries(picks))assignments[mode].push(list.sort(C.compareRoutes));
  }
  for(const [mode,matrix] of Object.entries(assignments)){
    for(const r of GearTargets.assign(matrix)){
      if(!r)continue;
      const x=out[mode];
      x.goals++;
      x.advance+=r.advance;
      x.fragments+=r.fragments;
      x.drinkRolls+=r.drinks;
      x.extraSlots+=3-r.gear.subSlots;
      x.changed+=Number(!!r.changed);
      x.mixed+=Number(r.drinkKinds>1);
      x.gear.add(r.gear);
    }
  }
  for(const x of Object.values(out)){x.uniqueGear=x.gear.size;delete x.gear;}
  savings.sort((a,b)=>a-b);
  const n=savings.length;
  return {natural,shortage:Object.fromEntries(shortage),snapshot:{library:db.length,pending:GEARS.length,done:DONE.length,eligible:free.length,targets:targets.length},
    beforeMainChange:{n,cheaper:savings.filter(x=>x>0).length,
      median:n?(savings[Math.floor((n-1)/2)]+savings[Math.floor(n/2)])/2:null,max:savings.at(-1)},out};
}
(async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'});
  try{
    const page=await browser.newPage();
    await page.goto(pathToFileURL(resolve(__dirname,'../index.html')).href);
    console.log(await page.evaluate(compare));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
