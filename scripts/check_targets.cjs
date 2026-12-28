// Isolated browser, synthetic seeds and public build statistics only.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
(async()=>{
 const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'});
 try{
  const p=await b.newPage({viewport:{width:1440,height:960}});
  const errors=[];
  p.on('pageerror',e=>{errors.push(e.message);console.log(e.message);});
  p.on('dialog',d=>d.accept('组二'));
  p.setDefaultTimeout(6000);
  p.setDefaultNavigationTimeout(30000);
  await p.route('**/personal/*',r=>r.abort());
  await p.goto(pathToFileURL(resolve(__dirname,'../index.html')).href);
  const first=s=>p.locator(s).first(),click=s=>first(s).click(),nav=v=>click('[data-view="'+v+'"]');
  await click('[data-group=tools]');
  await nav('calc-trends');
  await click('[data-rank]');
  assert.ok(await p.locator('.bt-main-line').count());
  await click('[data-size="2"]');await click('[data-rank]');await click('[data-breakdown="0"]');
  const match=await p.evaluate(()=>{
    const skill=+document.querySelector('[data-rank][aria-pressed=true]').dataset.rank;
    const rows=SENDOU_BUILDS.rows.filter(r=>[2,5,8].includes(r[3].slice(3).split(String.fromCharCode(65+skill)).length-1));
    const expected=Array.from({length:25},(_,i)=>rows.filter(r=>r[3].slice(0,3).includes(String.fromCharCode(65+i))).length).filter(Boolean).sort((a,b)=>b-a);
    return [expected,Array.from(document.querySelectorAll('.bt-main-line b'),el=>+el.textContent.replaceAll(',',''))];
  });
  assert.deepEqual(...match);
  await click('[data-breakdown="1"]');
  await click('.bt-pairs [data-want]');await click('#targetSave');
  await nav('targets');
  assert.equal(await p.locator('.target-row').count(),1);
  await click('[data-action=group]');
  await first('.target-row').dragTo(p.locator('.target-panel').last());
  assert.equal(await p.locator('[data-group-id="1"] .target-row').count(),1);
  await click('[data-done]');
  assert.ok(await p.evaluate(()=>JSON.parse(collectAllData().data.splat3_targets_v1)[1].items[0].done));
  const sample=await p.evaluate(async()=>{
    const gear={},main='MainInk_Save',subs=Array(3).fill('SubInk_Save');
    for(const [slot,names] of [['head',['五分割帽','露营帽','有色眼镜']],['clothes',['薄荷绿T恤']],['shoes',['海马鞋 黄色']]]){
      for(const name of names)gear[slot+':'+name]={name,main,slot,seed:200044915,subSlots:3,brand:'B17',subs:[null,null,null]};
    }
    GEARS=[];DONE=[];rekey();saveStore();
    GEAR_DATA.save({gear});
    const limits={pool:[],advance:0,drinks:0,fragments:0};
    const build=Array.from({length:3},()=>[main,...subs]);
    const auto=await AutoBuild.solve(build,true,()=>true,limits);
    const targets=Array.from({length:4},()=>({slot:'head',main,subs}));
    const picks=await GearTargets.solveGroup(targets,limits);
    const allocated=picks.filter(x=>x.r);
    AutoBuild.open(build);
    return [auto.options[0].length,allocated.length,new Set(allocated.map(x=>x.r.gear.name)).size];
  });
  assert.deepEqual(sample,[3,3,3]);
  await click('#autoBuild summary.work-gear');
  const initial=await first('#autoBuild summary.work-gear b').innerText();
  await click('#autoBuild [data-replace="1"]');
  assert.notEqual(await first('#autoBuild summary.work-gear b').innerText(),initial);
  await click('#autoBuild form button');
  await click('[data-action=new]');await click('[data-ability=MainInk_Save]');
  for(let i=0;i<3;i++)await click('[data-ability=SubInk_Save]');
  await click('#targetSave');
  await click('.route-limits summary');
  for(const k of ['advance','drinks']){
    assert.ok(await first('[data-limit='+k+']').isDisabled());
    await click('label:has([data-cap='+k+']) .sl');
    await first('[data-limit='+k+']').fill('0');
  }
  await click('label:has([data-cap=fragments]) .sl');
  await click('[data-action=solve]');
  await click('.target-result summary');
  assert.equal(await p.locator('.target-result [data-replace]').count(),3);
  await click('[data-replace="1"]');
  const name=(await first('.target-result summary b').innerText()).split(' · ')[1];
  await nav('calc-seed');await nav('targets');
  assert.equal((await first('.target-result summary b').innerText()).split(' · ')[1],name);
  await click('[data-import]');
  assert.equal(await p.evaluate(()=>GEARS.at(-1)?.name),name);
  await first('.target-row .gear-status').hover();
  assert.equal(await p.locator('#gearMatchTip img').count(),5);
  await click('.target-row .gear-status');
  assert.equal(await p.inputValue('#search'),name);
  assert.equal(await p.locator('.view.active .card.gear-hit').count(),1);
  await nav('targets');await click('[data-action=find]');
  assert.equal(await p.locator('#view-calc-filter.active .fl-row').count(),2);
  await click('label:has(#flExTodo) .sl');await click('#flGo');
  await first('.fl-name .gear-status').hover();
  assert.equal(await p.locator('#gearMatchTip .sc').count(),4);
  await click('.fl-name .gear-status');
  assert.equal(await p.locator('.view.active').getAttribute('id'),'view-library');
  await nav('calc-filter');await click('[data-filter-mode=quick]');
  for(const w of [1700,1280,800,390]){
    await p.setViewportSize({width:w,height:900});
    const coords=await p.evaluate(()=>['#flSkills','#flDrinks'].map(s=>Array.from($(s).querySelectorAll('.chip'),c=>[c.offsetLeft,c.offsetWidth])));
    assert.deepEqual(...coords);
  }
  await p.setViewportSize({width:1440,height:960});
  for(const k of ['Skills','Drinks']){
    await click('[data-clear="'+k+'"]');assert.equal(await p.locator('#fl'+k+' .chip.on').count(),0);
    await click('[data-all="'+k+'"]');assert.equal(await p.locator('#fl'+k+' .chip.on').count(),14);
  }
  for(const k of ['Advance','Drinks']){
    await click('label:has(#flLimit'+k+') .sl');await first('#flMax'+k).fill('0');
  }
  await click('#flGo');
  assert.ok(await p.locator('.fl-row').count());
  assert.ok(await p.evaluate(()=>Array.from(document.querySelectorAll('.fl-row')).every(tr=>Number(tr.cells[5].textContent)===0&&!tr.cells[6].querySelector('img'))));
  // 已完成标签根据装备名称定位，即使当前筛选目标与成品不同。
  await p.evaluate(()=>{
    DONE=[{slot:'头',name:'五分割帽',main:'MainInk_Save',subs:['HumanMove_Up','HumanMove_Up','HumanMove_Up']}];
    GEARS=[];rekey();saveStore();
    const g={name:'五分割帽',main:'MainInk_Save',slot:'head',seed:8424647,subSlots:3,brand:'B17',subs:[null,null,null]};
    GEAR_DATA.save({gear:{'head:五分割帽':g}});
    CALC.filterPopularGear('MainInk_Save',['MainInk_Save','MainInk_Save','MainInk_Save'],'head');
  });
  await click('label:has(#flExDone) .sl');await click('#flGo');
  await first('.fl-name [data-gear-status=done]').hover();
  assert.equal(await p.locator('#gearMatchTip .small img[src*=HumanMove_Up]').count(),3);
  await click('.fl-name [data-gear-status=done]');
  assert.equal(await p.inputValue('#doneSearch'),'五分割帽');
  assert.equal(await p.locator('#view-done.active .gear-hit').count(),1);
  await nav('calc-trends');
  await first('[data-rank] + .bt-actions [data-gear-status=done]').hover();
  assert.equal(await p.locator('#gearMatchTip .face').count(),1);
  // 提示仅包括从当前种子喝一次或用一次碎片的 0.3，以及自然推进至多三步的 0.2。
  const results=await p.evaluate(()=>{
    return [8424647,740502,0x12345678].map(seed=>[2,3].map(n=>CALC.G.wheel.flatMap(id=>{
      const r=CALC.searchRoute(seed,seed===0x12345678?'B04':'B17',Array(n).fill(id),true,3,CALC.G.wheel,true,[],{suggestion:n});
      return r?[[r.advance,r.drinks,r.chunks]]:[];
    })));
  });
  assert.deepEqual(results,[[[[0,0,0]],[[0,1,0]]],[[[0,0,0]],[[0,0,1]]],[[],[]]]);
  assert.deepEqual(errors,[]);
  console.log('排行、分组拖动、备份、两种求解器、同价替换、导入、标签跳转和筛选检查通过');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
