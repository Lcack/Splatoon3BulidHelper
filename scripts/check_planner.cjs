// 浏览器回归检查。需 Node、Playwright 和 Chrome，使用临时浏览器上下文及合成装备。
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { resolve } = require('node:path');
const { chromium } = require('playwright');

// 用无饮料的实际抽取序列穷举起点，独立核对四个圆圈的 3⁴ 种状态。
async function checkPatterns(page){
  await page.evaluate(()=>{
    for(const id of ['flChunks','flExTodo','flExDone'])if($('#'+id).checked)$('#'+id).click();
    document.querySelectorAll('#flSkills .on').forEach(b=>{
      if(b.dataset.flskill!=='HumanMove_Up')b.click();
    });
    document.querySelectorAll('#csFilter .drinkchip.on').forEach(b=>b.click());
    $('#flCount').value='100';
    const ref='HumanMove_Up';
    const gear=GEAR_DATA.list();
    for(let n=0;n<81;n++){
      const marks=[...document.querySelectorAll('#flPattern button')].map((button,index)=>{
        const mark=['?','✓','✕'][Math.floor(n/3**index)%3];
        for(let i=0;i<2 && button.textContent!==mark;i++)button.click();
        return mark;
      });
      $('#flGo').click();
      const same=marks.slice(1).filter(m=>m==='✓').length;
      const length=marks.slice(1).filter(m=>m!=='?').length;
      const expected=new Map();
      for(const g of gear){
        if(marks[0]!=='?' && (marks[0]==='✓')!==(g.main===ref))continue;
        let seed=g.seed;
        for(let adv=0;adv<=30;adv++){
          const subs=CALC.rollSequence(seed,g.brand,null,length).map(r=>r.skill);
          if(subs.filter(id=>id===ref).length===same){
            expected.set(g.name,{cost:length?String(adv+length):'—',subs});
            break;
          }
          seed=CALC.advance(seed);
        }
      }
      for(const row of document.querySelectorAll('#flOut .fl-row')){
        const name=row.querySelector('.fl-item-name').textContent;
        const actual=[...row.cells[1].querySelectorAll('.sc.small:not(.empty) img')].map(img=>img.src.split('/').pop().slice(0,-4));
        const match=expected.get(name);
        if(!match || match.cost!==row.querySelector('.fl-cost').textContent || actual.join()!==match.subs.join())
          throw Error('组合结果不符 '+marks.join('')+' '+name);
        expected.delete(name);
      }
      if(expected.size)throw Error('组合漏项 '+marks.join(''));
    }
    $('#flReset').click();
  });
}

// 当前目标是三主省。分别覆盖有饮料、三副省、仅两副省和无需提示。
async function checkCheaperCombos(p) {
  const click = s=>p.locator(s).first().click();
  const nav = v=>click('[data-view="'+v+'"]');
  await p.evaluate(()=>{
    const gear={};
    GEARS=[];DONE=[];saveStore();
    for(const [name,seed,main,slot,subSlots] of [
      ['露营帽',740502,'InkRecovery_Up','head',3],
      ['五分割帽',200044915,'HumanMove_Up','head',3],
      ['薄荷绿T恤',8424647,'SquidMove_Up','clothes',2],
      ['海马鞋 黄色',1650411,'MainInk_Save','shoes',1]
    ])gear[slot+':'+name]={name,seed,main,slot,subSlots,brand:'B17',subs:Array(subSlots).fill(null)};
    GEAR_DATA.save({gear});
  });
  await nav('calc-seed');await click('[data-smode=filter]');
  await click('[data-filter-mode=target]');await click('#flReset');
  await click('[data-fc=sub0]');
  for(let i=0;i<3;i++)await click('.inline-skillbar [data-isb=MainInk_Save]');
  await click('#flGo');
  for(const mode of ['target','quick']){
    if(mode==='quick'){
      await click('[data-filter-mode=quick]');
      await click('#flReset');
      await p.locator('#flSkills .on').evaluateAll(chips=>chips.forEach(c=>{
        if(c.dataset.flskill!=='MainInk_Save')c.click();
      }));
      await click('#flGo');
    }
    const row=name=>p.locator('.fl-row').filter({hasText:name});
    const icons=locator=>locator.locator('.sc img').evaluateAll(imgs=>imgs.map(img=>img.src.split('/').pop().slice(0,-4)));
    const triple=row('五分割帽').locator('.fl-better');
    const pair=row('薄荷绿T恤').locator('.fl-better');
    const sub='SubInk_Save',main='MainInk_Save';
    assert.deepEqual(await icons(triple),['HumanMove_Up',sub,sub,sub]);
    assert.deepEqual(await icons(pair),['SquidMove_Up',sub,sub,'Unknown']);
    await triple.hover();
    const tip=p.locator('.fl-alt-tip:visible');
    assert.match(await tip.innerText(),/代价 3（原目标 12\.25）/);
    assert.match(await row('五分割帽').locator('.fl-cost').getAttribute('title'),/首槽替换前自然抽取 1 × 0.25/);
    assert.deepEqual(await tip.locator('li span:nth-child(2)').allTextContents(),Array(3).fill('不喝饮料'));
    assert.deepEqual(await tip.locator('li b').allTextContents(),['+1','+2','+3']);
    const drink=row('露营帽').locator('.fl-better');
    // 需要饮料的 0.2 不再提示。
    assert.equal(await drink.count(),0);
    await p.mouse.move(0,0);
    assert.equal(await tip.count(),0);
    assert.equal(await row('海马鞋 黄色').locator('.fl-better').count(),0);
    assert.equal(await row('薄荷绿T恤').locator('.fl-slots').innerText(),'仅2个小技能槽');
    assert.deepEqual(await icons(row('五分割帽').locator('td').nth(1)),['HumanMove_Up',main,main,main]);
    for(const width of [1600,1280]){
      await p.setViewportSize({width,height:900});
      assert.ok(await p.evaluate(()=>$('#flOut').scrollWidth<=$('#flOut').clientWidth &&
        [...document.querySelectorAll('.fl-better')].every(b=>Math.abs(b.getBoundingClientRect().right-
          b.closest('.fl-name').getBoundingClientRect().right)<1)));
    }
    // 限制为副省饮料后，原目标仍能做，备选所需的主省饮料未选中。
    await p.locator('#csFilter .drinkchip.on').evaluateAll(chips=>chips.forEach(c=>{
      if(c.dataset.drink!=='SubInk_Save')c.click();
    }));
    await click('#flGo');
    assert.equal(await row('露营帽').count(),1);
    assert.equal(await drink.count(),0);
    await p.locator('#csFilter .drinkchip:not(.on)').evaluateAll(chips=>chips.forEach(c=>c.click()));
    await click('#flGo');
  }
  await click('[data-filter-mode=target]');
  await p.locator('.fl-row').filter({hasText:'五分割帽'}).locator('.fl-name').click();
  await click('.fl-detail:visible [data-addtodo]');
  await click('#atGo');
  assert.deepEqual(await p.evaluate(()=>GEARS.at(-1).plan.subs),Array(3).fill('MainInk_Save'));
  // 纯自然三同不能被需要喝两种饮料的两同误报为更优。
  await p.evaluate(()=>{
    const g={slot:'head',name:'样本',main:'MainInk_Save',subs:[null,null,null],brand:'B17',seed:12218283};
    GEAR_DATA.save({gear:{'head:样本':g}});
  });
  await click('#flReset');
  await click('[data-fc=sub0]');
  for(let i=0;i<3;i++)await click('.inline-skillbar [data-isb=JumpTime_Save]');
  await click('#flGo');
  assert.equal(await p.locator('.fl-cost').innerText(),'3');
  assert.equal(await p.locator('.fl-better').count(),0);
  await click('.fl-name');
  await click('[data-addtodo]');
  assert.equal(await p.locator('#atAlternatives').count(),0);
  await click('#atClose');
  // 预推进上限为零仍可在第一槽自然抽取后替换。
  await p.evaluate(()=>{
    const g={slot:'head',name:'样本',main:'MainInk_Save',subs:[null,null,null],brand:'B17',seed:31};
    GEAR_DATA.save({gear:{'head:样本':g}});
  });
  await click('#flReset');
  await click('[data-fc=sub0]');
  for(let i=0;i<2;i++)await click('.inline-skillbar [data-isb=OpInkEffect_Reduction]');
  await click('#flDrinks [data-clear]');
  await click('label:has(#flLimitAdvance) .sl');
  await p.fill('#flMaxAdvance','0');
  await click('#flGo');
  assert.equal(await p.locator('.fl-cost').innerText(),'8.25');
  await click('.fl-name');
  assert.match(await p.locator('.fl-detail:visible').innerText(),/从当前种子[\s\S]*不使用饮料券[\s\S]*碎片替换/);
}

async function checkFastest(page){
  const click=selector=>page.locator(selector).first().click();
  await page.evaluate(()=>{
    const g={slot:'head',name:'五分割帽',main:'MainInk_Save',brand:'B04',subs:[null,null,null],seed:0x12345678};
    GEAR_DATA.save({gear:{'head:五分割帽':g,'head:样本':{...g,name:'样本',seed:0x16e1011c,subSlots:2}}});
    localStorage.removeItem('splat3_seed_ui');
    // 配置为旧评分，保留单件路线的精确种子与步骤回归样本。
    localStorage.setItem('splat3_route_weights_v1',JSON.stringify({advance:1,draw:1,first:0,repeat:0,extra:0,fragments:5,replaceDraw:1}));
  });
  await page.reload();
  await click('[data-view=calc-seed]');
  await page.fill('#csGearSearch','五分割帽');
  await click('#csGearList .gsearch-item');
  await click('#csDrinkNone');
  await click('[data-stab=fastest]');
  assert.equal(await page.locator('#csDrinks .drinkchip.on').count(),14);
  assert.equal(await page.locator('#csOptions input#csFastScan[type=number]').count(),1);
  assert.ok(await page.evaluate(()=>$('#csFastScan').getBoundingClientRect().bottom <
    $('#csFastChunks').closest('label').getBoundingClientRect().top));
  assert.deepEqual(await page.locator('#csTabs .tab').evaluateAll(nodes=>nodes.map(n=>n.dataset.stab)),['list','fastest','plan','recover']);
  assert.ok(await page.locator('#csDirection').isHidden());
  const best=n=>'[data-fast-size="'+n+'"] details:first-of-type';
  const positions=n=>page.locator(best(n)+' li b').allTextContents();
  assert.deepEqual(await positions(2),['+1','+3','+5']);
  assert.deepEqual(await positions(3),['+2','+4','+5','+7']);
  for(const n of [2,3]){
    await click(best(n)+' summary');
    assert.ok(await page.locator(best(n)+' ol').isHidden());
    assert.equal(await page.innerText(best(n)+' .cs-fast-advance'),(n-1)+' 次');
    assert.ok(await page.locator(best(n)+' .cs-fast-drinks').isVisible());
    assert.equal(await page.innerText(best(n)+' .cs-fast-chunks'),'—');
  }
  assert.deepEqual(await page.locator(best(2)+' .cs-fast-drinks img').evaluateAll(
    imgs=>imgs.map(img=>img.src.split('/').pop())),['SubSpec_Up.png','SpecialIncrease_Up.png']);
  assert.match(await page.innerText(best(3)+' .cs-fast-drinks'),/×2/);
  const initialSize=page.viewportSize();
  for(const [width,height] of [[320,640],[390,844],[768,1024],[820,1180],[844,390],[1024,768],[1440,900]]){
    await page.setViewportSize({width,height});
    assert.equal(await page.locator('#navToggle').isVisible(),width<=920);
    await page.evaluate(()=>{
      const doc=document.documentElement;
      if(doc.scrollWidth>doc.clientWidth)throw Error('Page overflow at '+innerWidth);
      for(const section of document.querySelectorAll('[data-fast-size]')){
        const head=section.querySelector('.cs-fast-head');
        for(const summary of section.querySelectorAll('summary')){
          if(summary.scrollWidth>summary.clientWidth)throw Error('Route overflow at '+innerWidth);
          for(let i=1;i<5;i++){
            const x=el=>el.children[i].getBoundingClientRect().left;
            if(Math.abs(x(head)-x(summary))>1)throw Error('Misaligned route at '+innerWidth);
          }
        }
      }
    });
  }
  await page.setViewportSize({width:390,height:844});
  await click('#navToggle');
  if(!await page.locator('#subnav-tools').isVisible())await click('[data-group=tools]');
  assert.ok(await page.locator('#subnav-tools').isVisible());
  await click('[data-view=calc-seed]');
  assert.equal(await page.getAttribute('#navToggle','aria-expanded'),'false');
  assert.ok(await page.locator('#subnav-tools').isHidden());
  await page.setViewportSize(initialSize);
  if(!await page.locator(best(2)+' ol').isVisible())await click(best(2)+' summary');
  await click(best(2)+' button');
  // 这件装备的三同需要两杯饮料，两同也依赖饮料。
  assert.equal(await page.locator('#atAlternatives').count(),0);
  await click('#atGo');
  const item=await page.evaluate(()=>GEARS.at(-1));
  assert.equal(item.id,'Hed_CAP007');
  assert.equal(item.file,'Hed_CAP007 五分割帽.png');
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem(STORE_KEY)).gears.at(-1).steps),item.steps);
  assert.deepEqual(item.plan.subs,['JumpTime_Save','JumpTime_Save','']);
  assert.deepEqual(item.steps.map(s=>s.t),['seed','drink','drink']);
  assert.equal(item.steps[0].x,1);
  assert.deepEqual(item.steps.slice(1).map(s=>s.d),['SubSpec_Up','SpecialIncrease_Up']);
  await click('#csDrinkNone');
  await click('label:has(#csFastChunks) .sl');
  assert.ok(await page.locator('#csFastSlot').isHidden());
  await page.fill('#csFastScan','0');
  assert.equal(await page.locator('.cs-fast-route').count(),0);
  await page.fill('#csFastScan','137');
  // Independent minimum for natural rolls. Compare every skill with its first consecutive run.
  await page.evaluate(()=>{
    const seq=CALC.rollSequence(0x12345678,'B04',null,140).map(r=>r.skill);
    for(const n of [2,3]){
      const expected=new Map();
      for(let i=0;i<=137;i++){
        const id=seq[i];
        if(!expected.has(id) && seq.slice(i,i+n).every(x=>x===id))expected.set(id,i+n);
      }
      const rows=[...document.querySelectorAll('[data-fast-size="'+n+'"] details')];
      if(rows.length!==expected.size||rows.some((r,i)=>expected.get(r.dataset.skill)!==+r.dataset.cost ||
        (i>0 && +rows[i-1].dataset.cost>+r.dataset.cost)))throw Error('Incorrect minimum for 0.'+n);
    }
  });
  await click('label:has(#csFastChunks) .sl');
  await page.selectOption('#csFastSlot','all');
  assert.match(await page.textContent('[data-fast-size="3"] [data-skill=HumanMove_Up]'),/碎片 30/);
  const runSummary='[data-fast-size="3"] [data-skill=HumanMove_Up] summary';
  assert.equal(await page.innerText(runSummary+' .cs-fast-drinks'),'不喝');
  assert.match(await page.innerText(runSummary+' .cs-fast-chunks'),/×30/);
  assert.match(await page.getAttribute(runSummary+' .cs-fast-chunks img','src'),/HumanMove_Up\.png$/);
  await page.fill('#csSeed','');
  assert.equal(await page.locator('.cs-fast-route').count(),0);
  await page.fill('#csGearSearch','样本');
  await click('#csGearList .gsearch-item');
  assert.equal(await page.locator('[data-fast-size="3"] .cs-fast-warning').count(),1);
  assert.equal(await page.getAttribute(best(3),'data-cost'),'3');
  await click(best(3)+' button');
  await click('#atGo');
  assert.deepEqual(await page.evaluate(()=>GEARS.at(-1).plan.subs),Array(3).fill('RespawnSpecialGauge_Save'));
  await click('[data-stab=list]');
  assert.ok(await page.locator('#csTimelineSection .tl-svg').isVisible());
  assert.ok(await page.locator('#csDirection').isVisible());
  assert.ok(await page.locator('#csFastControls').isHidden());
}

async function checkDrinkFilters(page){
  await page.evaluate(()=>{
    const a={t:'drink',d:'MainInk_Save',g:'HumanMove_Up'};
    const b={...a,d:'SubInk_Save'};
    const plain={t:'no_drink',g:a.g};
    const prep={t:'level',x:1,d:'SquidMove_Up'};
    GEARS=[
      [plain,plain], [{...prep,d:''},a], [prep,a], [a,plain], [a,b],
      [prep,plain], [{...a,ok:1},plain], [{...prep,d:a.d},a,a]
    ].map((steps,i)=>({name:'样本'+i,slot:'头',steps,drink:prep.d}));
    saveStore(); // 故意写入旧分组，重载时按实际操作纠正。
  });
  await page.reload();
  for(const [view,filter,attr,rows] of [
    ['library','#libDrinkFilter','data-libdrink','#libGrid .card .name'],
    ['todo','#todoDrinkFilter','data-drink','#todoBody .row .who']
  ]){
    await page.click('[data-view="'+view+'"]');
    assert.equal(await page.locator(filter+' ['+attr+'="SquidMove_Up"]').count(),0);
    for(const [key,expected] of [['none',[0,5,6]],['MainInk_Save',[1,2,3,4,7]],['SubInk_Save',[4]],['multi',[4]]]){
      const chip=page.locator(filter+' ['+attr+'="'+key+'"]');
      await chip.click();
      const shown=await page.locator(rows).evaluateAll(els=>els.map(el=>Number(el.textContent.match(/样本(\d+)/)[1])).sort());
      assert.deepEqual(shown,expected,view+' '+key);
      await chip.click();
    }
  }
  const group=i=>page.evaluate(i=>JSON.parse(localStorage.getItem(STORE_KEY)).gears[i].drink,i);
  const card=(name)=>page.locator('#libGrid .card').filter({hasText:name});
  await page.click('#todoDrinkFilter [data-drink="MainInk_Save"]');
  await page.locator('#todoBody .row').filter({hasText:'样本3'}).locator('input[data-si="0"]').click();
  assert.equal(await group(3),'none');
  assert.equal(await page.locator('#todoBody .row').filter({hasText:'样本3'}).count(),0);
  await page.click('[data-view=library]');
  await page.click('#libDrinkFilter [data-libdrink="none"]');
  await card('样本3').locator('input[data-si="0"]').click();
  assert.equal(await group(3),'MainInk_Save');
  assert.equal(await card('样本3').count(),0);
  await page.click('#libDrinkFilter [data-libdrink="none"]');
  await card('样本4').locator('input[data-si="0"]').click();
  assert.equal(await group(4),'SubInk_Save');
  assert.equal(await page.locator('#libDrinkFilter [data-libdrink="multi"]').count(),0);
}

async function checkMatchSlots(page){
  await page.evaluate(()=>{
    const d='MainInk_Save',plain={t:'no_drink',g:d},roll={t:'drink',d,g:d};
    const shirt={slot:'身',name:'3D针织衫 鲨鱼',plan:{subs:[d,d,d]},
      steps:[{t:'seed',x:1,ok:1},plain,{t:'level',x:3},roll]};
    const mask={slot:'头',name:'异界面具',plan:{subs:[d,d,'']},
      steps:[{t:'seed',x:1},{t:'chunk',g:d},{...roll}]};
    const db={gear:{'head:异界面具':{subs:[d,null,null],subSlots:3}}};
    localStorage.setItem('splat3_exp_per_match','1000');
    const levels=g=>DrinkPlan.summary([g],d,db).items[0].steps.map(v=>v.level).filter(Boolean).join();
    if(levels({...shirt,steps:[plain,{t:'other',text:'练至即将升到 3 级'},roll]})!=='2,3' ||
       levels({...shirt,steps:[{...plain,ok:1},{t:'chunk_replace'},roll,plain]})!=='2,3')
      throw Error('slot inference');
    showStatsDetail('身',DrinkPlan.summary([shirt],d,db),d,[shirt]);
    if(DrinkPlan.summary([mask],d,db).drink!==6 || levels(mask)!=='2')throw Error('two-slot plan');
  });
  const detail=page.locator('#statsDetail');
  assert.deepEqual(await detail.locator('.match-slot').allTextContents(),['第 2 槽','第 3 槽']);
  assert.deepEqual(await detail.locator('.match-count').allTextContents(),['预练 7 + 升级 1 = 8 局','预练 13 = 13 局','升级 1 = 1 局']);
  const size=page.viewportSize();
  for(const width of [768,1024,1280]){
    await page.setViewportSize({width,height:844});
    assert.ok(await detail.locator('.match-step').evaluateAll(rows=>rows.every(row=>{
      const css=getComputedStyle(row);
      return parseFloat(css.paddingLeft)>=10 && parseFloat(css.paddingRight)>=10 && row.scrollWidth<=row.clientWidth;
    })));
  }
  await page.setViewportSize(size);
  await page.click('#statsClose');
}

async function checkExpansions(page){
  const results=await page.evaluate(()=>{
    localStorage.setItem('splat3_exp_per_match','1000');
    const d='MainInk_Save',roll=()=>({t:'drink',g:d,d}),chunk={t:'chunk',g:d};
    const plan=n=>({subs:Array(n).fill(d)});
    const test=(n,steps,subSlots,subs=[],exp=0,lastImport=1)=>{
      const g={name:'样本',slot:'头',plan:plan(n),steps};
      const item={subs,subSlots,exp,lastImport};
      DrinkPlan.ensureExpansion(g,item);
      if(DrinkPlan.ensureExpansion(g,item))throw Error('duplicate expansion');
      const lv=new Map(),counts=estimateBattles(g,item,lv);
      return [steps.map(s=>s.text||s.t).join(','),[...counts.values()],[...lv.values()]];
    };
    const preview=CALC.routeSteps({gear:{subSlots:1},steps:Array.from({length:3},()=>({t:'draw',drink:d,skill:d}))},plan(3).subs);
    const old=[chunk,{t:'level',x:3,d},roll()];
    const done={...chunk,ok:1,completedAt:2000};
    return [
      test(3,preview,1),
      test(3,[chunk,roll(),{t:'level',x:3},roll()],2),
      test(2,[chunk,roll()],1,[d],27000),
      test(2,old,2,[d]),
      test(2,[done,roll()],3,[d],7765),
      test(2,[done,roll()],3,[d],7765,3),
      test(3,[{...roll(),ok:1},roll()],3,[d]),
      test(2,[{t:'no_drink'},{t:'chunk_replace'},roll()],1),
      test(2,[chunk,{t:'other',text:'扩槽'},roll()],1)
    ];
  });
  assert.deepEqual(results,[
    ['drink,扩充槽位至 3 槽,drink,drink',[2,6,10],[1,2,3]],
    ['chunk,drink,扩充槽位至 3 槽,level,drink',[6,13,1],[1,2,3,3]],
    ['chunk,扩充槽位至 2 槽,drink',[6],[1,2]],
    ['chunk,level,drink',[5,1],[1,2,2]],
    ['chunk,drink',[6],[1,2]],
    ['chunk,drink',[1],[1,2]],
    ['drink,drink',[10],[2,3]],
    ['no_drink,chunk_replace,扩充槽位至 2 槽,drink',[2,6],[1,2]],
    ['chunk,扩槽,drink',[6],[1,2]]
  ]);
  await page.evaluate(()=>{
    const d='MainInk_Save';
    GEAR_DATA.save({gear:{'head:样本':{name:'样本',slot:'head',subSlots:1,seed:31,brand:'B17',subs:[d],exp:27000}}});
    GEARS=[{name:'样本',slot:'头',plan:{subs:[d,d]},steps:[{t:'chunk',g:d,ok:1},{t:'drink',d,g:d}]}];
    saveStore();
  });
  await page.reload();
  await page.click('[data-view=library]');
  const expand=page.locator('#libGrid label.step').filter({hasText:'扩充槽位至 2 槽'});
  assert.equal(await expand.count(),1);
  await expand.locator('input').check();
  await page.reload();
  assert.deepEqual(await page.evaluate(()=>{
    const g=GEARS[0],db=GEAR_DATA.load();
    return [g.steps.map(s=>s.t),g.steps[1].ok,db.gear['head:样本'].seed,DrinkPlan.summary([g]).drink];
  }),[['chunk','other','drink'],1,31,6]);
  await page.click('[data-view=library]');
  await expand.locator('input').uncheck();
  assert.equal(await page.evaluate(()=>computeStepPlan(GEARS)[0].type),'other');
}

async function checkTicketPlan(page){
  const click=s=>page.locator(s).first().click();
  const snapshot=()=>page.evaluate(()=>GEARS.map(g=>g.steps));
  const stored=()=>page.evaluate(()=>localStorage.getItem(GEAR_DATA.KEY));
  await page.evaluate(()=>{
    const d='MainInk_Save';
    const roll={t:'drink',d,g:'HumanMove_Up'}, plain={t:'no_drink',g:'HumanMove_Up'};
    const l={t:'level',x:2},late={t:'level',x:3};
    const plans=[[l,roll],[l,roll],[late,roll],[late,roll],[l,roll,plain],
      [{...l,ok:1},roll],[l,plain,roll],[l,{...roll,ok:1},plain],[{...l,d:'SubInk_Save'},roll]];
    GEARS=plans.map((steps,i)=>({name:'券'+i,slot:['头','头','头','身','脚'][i]||'脚',steps}));
    localStorage.setItem('splat3_exp_per_match','1000');
    rekey();
    saveStore();
  });
  await page.reload();
  const initial=await snapshot(),db=await stored();
  const detail=async (library)=>{
    await click(library?'[data-view=library]':'[data-view=todo]');
    await click(library?'#btnLibLayout':'[data-layout=columns]');
    await click(library?'[data-libdrink=MainInk_Save]':'#todoDrinkFilter [data-drink=MainInk_Save]');
    assert.equal(await page.locator('[data-ticket-open]').count(),0);
    await click('.view.active .statscard[data-slot="头"]');
  };
  await detail(true);
  await click('#statsDetail [data-ticket-open]');
  assert.equal(await page.inputValue('#ticketBudget'),'20');
  const options=page.locator('#ticketDialog [data-option]');
  const totals=()=>page.locator('#ticketCompare .ticket-total td').allTextContents();
  // 头有 17 局余量，两个 5 局方案与一个 9 局方案不能同时选；按实际节省量择优。
  assert.deepEqual(await totals(),['3 → 17']);
  assert.equal(await page.locator('#ticketDialog [data-option]:checked').count(),2);
  assert.match(await page.innerText('.ticket-list'),/券2/);
  await page.fill('#ticketBudget','21');
  assert.ok(await page.isDisabled('#ticketApply'));
  await page.fill('#ticketBudget','1');
  assert.ok(await page.isDisabled('#ticketApply'));
  await page.fill('#ticketBudget','13');
  assert.deepEqual(await totals(),['3 → 13']);
  await options.nth(0).uncheck();
  assert.deepEqual(await totals(),['3 → 8']);
  assert.deepEqual(await snapshot(),initial);
  await page.keyboard.press('Escape');
  assert.deepEqual(await snapshot(),initial);
  await click('#statsClose');
  await detail(false);
  await click('#statsDetail [data-ticket-open]');
  await page.fill('#ticketBudget','13');
  await options.nth(0).uncheck();
  await click('#ticketApply');
  const after=await snapshot();
  for(const [i,steps] of after.entries()){
    if(i===1){
      assert.equal(steps[0].d,'MainInk_Save');
      assert.deepEqual(steps.slice(1),initial[i].slice(1));
    }else assert.deepEqual(steps,initial[i]);
  }
  assert.equal(await stored(),db);
  await page.reload();
  await detail(true);
  await click('#statsDetail [data-ticket-undo]');
  assert.deepEqual(await snapshot(),initial);
  await page.fill('#search','券1');
  await click('#libStats .statscard[data-slot="头"]');
  await click('#statsDetail [data-ticket-open]');
  assert.equal(await options.count(),1);
  await click('#ticketApply');
  await click('#libGrid input[data-si="0"]');
  assert.equal(await page.locator('[data-ticket-undo]:visible').count(),0);
  assert.equal((await snapshot())[1][0].ok,1);
  assert.equal(await stored(),db);
}

async function checkTicketPicks(page){
  const click=s=>page.locator(s).first().click();
  const pick=(key,value)=>click('[data-pick="'+key+'"][data-value="'+value+'"]');
  const items=page.locator('.ticket-results tbody tr');
  await page.evaluate(()=>{
    const gear={},brand='B00';
    function add(slot,name,drink,n,extra={}){
      let seed=1;
      while(CALC.rollSequence(seed,brand,drink,3).filter(x=>x.skill===drink).length!==n)seed++;
      gear[slot+':'+name]={slot,name,brand,main:'ComeBack',subSlots:3,subs:[null,null,null],seed,...extra};
    }
    const m='MainInk_Save';
    add('head','两同',m,2);
    add('shoes','隐跳鞋',m,2,{main:'SuperJumpSign_Hide'});
    add('head','三同',m,3);
    add('clothes','游速衣','SquidMove_Up',3,{main:'ThermalInk'});
    add('head','孔位不足',m,2,{subSlots:2});
    add('head','已有技能',m,2,{subs:[m,null,null]});
    add('head','主技能相同',m,2,{main:m});
    add('head','已安排',m,2);
    add('head','已做完',m,2);
    GEAR_DATA.save({gear});
    GEARS=[{slot:'头',name:'已安排',steps:[]}];DONE=[{slot:'头',name:'已做完',subs:[]}];rekey();
  });
  await click('[data-view=calc-filter]');await click('[data-filter-mode=ticket]');
  assert.equal(await page.isChecked('#ticketChunks'),false);
  assert.equal(await page.isVisible('#ticketChunkSlot'),false);
  assert.equal(await page.inputValue('#ticketMaxDrinks'),'3');
  assert.equal(await page.isChecked('#ticketAdjacent'),true);
  assert.ok(await items.filter({hasText:'隐跳鞋'}).count());
  const combo=page.locator('[data-ticket-group]').filter({hasText:/两同|孔位不足/}).first();
  const more=combo.locator('[data-ticket-expand]');
  assert.match(await more.innerText(),/还有 1 件/);
  assert.equal(await combo.locator('tr').count(),1);
  await more.click();
  assert.equal(await combo.locator('tr').count(),2);
  assert.match(await combo.innerText(),/两同/);
  assert.match(await combo.innerText(),/仅2个小技能槽/);
  await more.click();
  assert.equal(await combo.locator('tr').count(),1);
  assert.doesNotMatch(await page.innerText('#ticketTable'),/已有技能|主技能相同|已做完|已安排/);
  assert.ok(await page.evaluate(()=>{
    const stats=BuildTrends.ticketStats('MainInk_Save',2);
    const rows=SENDOU_BUILDS.rows.map(x=>x[3]).filter(s=>(s.slice(3).match(/A/g)||[]).length%3===2);
    const hits=rows.filter(s=>s.slice(0,3).includes('W')&&s.slice(3).includes('E')).length;
    return stats.total===rows.length && stats.hits('SuperJumpSign_Hide','SquidMove_Up')===hits && hits>0;
  }));
  await pick('slot','head');assert.equal(await items.filter({hasText:'隐跳鞋'}).count(),0);
  await pick('size',3);assert.match(await page.innerText('#ticketTable'),/三同/);
  assert.equal(await page.isVisible('#ticketPairControl'),false);
  await pick('slot','clothes');await pick('drink','SquidMove_Up');
  assert.match(await page.innerText('#ticketTable'),/游速衣/);
  await click('#ticketReset');await click('#ticketAdjacent');await page.fill('#ticketScan','3');
  const checkRows=async order=>page.evaluate(order=>{
    const rows=[...document.querySelectorAll('.ticket-results tbody tr')];
    const values=rows.map(tr=>{
      const td=tr.cells,n=Number(td[5].querySelector('small').textContent.split('/')[0].replaceAll(',',''));
      const cost=+td[7].textContent;
      return order==='rate'?n:order==='cost'?-cost:n/(1+cost);
    });
    return values.length>1 && values.every((x,i)=>!i||x<=values[i-1]);
  },order);
  assert.ok(await checkRows('score'));
  for(const order of ['cost','rate']){await pick('sort',order);assert.ok(await checkRows(order));}
  await page.fill('#ticketQuery','隐跳鞋');
  const expected=await items.first().evaluate(tr=>[...tr.querySelectorAll('td:nth-child(n+3):nth-child(-n+5)')].map(td=>[
    td.innerText.trim()==='喝'?'drink':'no_drink',td.querySelector('img').src.split('/').pop().replace('.png','')
  ]));
  const advance=Number(await items.first().locator('td').nth(6).innerText());
  await click('[data-ticket-add]');
  assert.equal(await items.count(),0);
  const item=await page.evaluate(()=>JSON.parse(localStorage.getItem(STORE_KEY)).gears.at(-1));
  assert.equal(item.name,'隐跳鞋');
  assert.equal(item.plan.main,'SuperJumpSign_Hide');
  assert.deepEqual(item.plan.subs,expected.map(s=>s[1]));
  assert.equal(item.steps[0].t==='seed'?item.steps[0].x:0,advance);
  assert.deepEqual(item.steps.slice(-3).map(s=>[s.t,s.g]),expected);
  assert.ok(item.steps.every(s=>s.t!=='drink'||s.d==='MainInk_Save'));
  await click('[data-filter-mode=target]');await click('[data-filter-mode=ticket]');
  assert.equal(await page.inputValue('#ticketQuery'),'隐跳鞋');
  assert.equal(await items.count(),0);
  await page.evaluate(()=>{
    const gear={};
    for(const [name,seed,slots] of [['一槽替换',573,1],['两槽直装',1341,2],['旧版一槽',1341,1],
      ['全槽替换',1,3],['连续三喝',20,3],['连排对照',2848,3]]){
      gear['head:'+name]={name,seed,slot:'head',brand:'B00',main:'ComeBack',
        subSlots:name==='旧版一槽'?undefined:slots,subs:Array(slots).fill(null)};
    }
    GEAR_DATA.save({gear});
  });
  await click('#ticketReset');await page.fill('#ticketScan','2');
  await page.fill('#ticketQuery','连排对照');
  const pair=()=>items.evaluateAll(rows=>rows.map(tr=>[...tr.querySelectorAll('.combo .small img')]
    .map(img=>img.src.split('/').pop().replace('.png',''))).find(subs=>subs.includes('OpInkEffect_Reduction')));
  const m='MainInk_Save';
  assert.equal((await pair())[1],m);
  await click('#ticketAdjacent');
  assert.deepEqual(await pair(),[m,'OpInkEffect_Reduction',m]);
  await click('#ticketReset');await pick('size',3);
  await page.fill('#ticketQuery','连续三喝');
  assert.equal(await items.count(),1);
  await page.fill('#ticketMaxDrinks','2');assert.equal(await items.count(),0);
  await page.fill('#ticketMaxDrinks','0');await click('#ticketChunks');
  assert.equal(await page.inputValue('#ticketChunkSlot'),'first');
  await page.fill('#ticketQuery','全槽替换');assert.equal(await items.count(),0);
  for(const [name,expected] of [
    ['一槽替换','no_drink,chunk_replace,other,no_drink,no_drink'],
    ['两槽直装','chunk,no_drink,other,no_drink'],
    ['旧版一槽','chunk,other,no_drink,no_drink']
  ]){
    await page.fill('#ticketQuery',name);
    assert.equal(await items.count(),1);
    assert.equal(await items.first().locator('td').count(),9);
    assert.match(await items.first().innerText(),/碎片 ×10/);
    assert.equal(await items.first().locator('.fl-slots').innerText(),name==='两槽直装'?'仅2个小技能槽':'仅1个小技能槽');
    await click('[data-ticket-add]');
    const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem(STORE_KEY)).gears.at(-1));
    assert.deepEqual(saved.plan.subs,[m,m,m]);
    assert.equal(saved.steps.map(s=>s.t).join(','),expected);
    assert.equal(saved.steps.find(s=>s.t==='other').autoExpandTo,3);
  }
  await page.fill('#ticketQuery','全槽替换');await page.selectOption('#ticketChunkSlot','all');
  assert.deepEqual(await items.locator('.ticket-chunk').allTextContents(),['碎片 ×10','碎片 ×20','碎片 ×30']);
  assert.equal(await items.locator('.ticket-on').count(),0);
  await click('#ticketReset');
  assert.equal(await page.isChecked('#ticketChunks'),false);
  assert.equal(await page.inputValue('#ticketMaxDrinks'),'3');
  // 跨部位归为一组。加入备选时应保存备选自己的步骤，不能写成首行。
  await page.evaluate(()=>{
    const brand='B00',main='SquidMove_Up';
    const gear={};
    for(const [slot,name,seed] of [['shoes','备选鞋',1],['head','首选帽',1341],['clothes','备选衣',573]]){
      gear[slot+':'+name]={slot,name,seed,brand,main,subSlots:3,subs:[null,null,null]};
    }
    GEAR_DATA.save({gear});
    GEARS=[];DONE=[];rekey();
  });
  await click('#ticketReset');await pick('size',3);
  await page.fill('#ticketMaxDrinks','0');await click('#ticketChunks');await page.selectOption('#ticketChunkSlot','all');
  assert.equal(await items.count(),1);
  assert.match(await items.first().innerText(),/首选帽[\s\S]*还有 2 件/);
  await click('[data-ticket-expand]');
  const costs=(await items.locator('td:nth-child(8)').allTextContents()).map(Number);
  assert.equal(costs.length,3);
  assert.deepEqual(costs,costs.slice().sort((a,b)=>a-b));
  await items.filter({hasText:'备选衣'}).locator('[data-ticket-add]').click();
  const selected=await page.evaluate(()=>JSON.parse(localStorage.getItem(STORE_KEY)).gears.at(-1));
  assert.equal(selected.name,'备选衣');
  assert.deepEqual(selected.steps.map(s=>s.t),['no_drink','chunk_replace','no_drink','no_drink']);
  assert.equal(await items.count(),2);
  assert.equal(await items.filter({hasText:'备选衣'}).count(),0);
  await click('[data-ticket-expand]');
  assert.match(await items.first().innerText(),/还有 1 件/);
  await page.fill('#ticketQuery','备选鞋');
  assert.equal(await items.count(),1);
  assert.match(await items.first().innerText(),/备选鞋/);
  assert.equal(await page.locator('[data-ticket-expand]').count(),0);
}

async function check(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', dialog => dialog.accept());
  const click = selector => page.locator(selector).first().click();
  const visit = view => click('[data-view="' + view + '"]');
  const run = 'HumanMove_Up';
  const swim = 'SquidMove_Up';
  const chooseRun = async (selector, count) => {
    await click(selector);
    for (let i = 0; i < count; i++) await click('.inline-skillbar [data-isb="HumanMove_Up"]');
  };
  const addResult = async () => {
    await click('.fl-name');
    await click('[data-addtodo]');
    await click('#atGo');
  };
  const checkSlotBadges = async () => {
    const widths = await page.locator('.fl-table th').evaluateAll(ths=>ths.map(th=>th.offsetWidth));
    const [,,cost,brand,,advance,tickets,chunks] = widths;
    assert.ok(cost < brand && advance < tickets && chunks < tickets, '筛选列宽不符合预期 '+widths.join(','));
    const rows = await page.locator('.fl-name').evaluateAll(items=>items.map(el=>({
      n:Number(el.querySelector('.fl-item-name').textContent.match(/\d+$/)[0]),
      badge:el.querySelector('.fl-slots')?.textContent || '',
      slot:el.querySelector('.calc-ap').getBoundingClientRect().left,
      badges:[...el.querySelectorAll('.calc-rate')].map(b=>b.getBoundingClientRect().left),
      nameRight:el.querySelector('.fl-item-name').getBoundingClientRect().right
    })));
    assert.equal(new Set(rows.map(r=>r.slot)).size,1);
    assert.equal(new Set(rows.flatMap(r=>r.badges)).size,1);
    assert.ok(rows.every(r=>r.nameRight<r.slot));
    assert.ok(rows.some(r=>r.n%3===1) && rows.some(r=>r.n%3===2) && rows.some(r=>r.n%3===0));
    for(const {n,badge} of rows)assert.equal(badge,n%3 ? '仅'+(n%3)+'个小技能槽' : '');
  };
  const lastPlan = () => page.evaluate(() => GEARS.at(-1).plan);

  // 和公开部署一致，不加载本机的装备索引或个人数据。
  await page.route('**/personal/*',request=>request.abort());
  await page.goto(pathToFileURL(resolve(__dirname, '../index.html')).href);
  assert.equal(await page.evaluate(()=>GEAR_INDEX.length),870);
  assert.equal(await page.locator('#view-gearlib input[type=file],#btnGlImport').count(),0);
  await page.evaluate(() => GEAR_DATA.clear());
  await visit('gearlib');
  await click('#glMissing');
  assert.deepEqual(await page.locator('#glColumns section').evaluateAll(cols=>cols.map(c=>c.querySelectorAll('li').length)),[266,356,247]);
  await click('#glTemporary');
  assert.equal(await page.locator('#glColumns li').count(),870);
  assert.match(await page.innerText('#glColumns'),/祭典T恤/);
  assert.doesNotMatch(await page.innerText('#glColumns'),/获取方式待核实|undefined/);
  assert.ok(await page.locator('#glColumns img').evaluateAll(async imgs=>{
    await Promise.all(imgs.map(img=>{img.loading='eager';return img.decode();}));
    return imgs.length===870;
  }));
  await page.keyboard.press('Escape');
  await page.evaluate(()=>{
    const items=Object.values(GAME_DATA.gear).filter(g=>g.source!=='Impossible');
    const g=items.find(g=>g.slot==='clothes' && items.some(x=>x.slot==='head' && x.id===g.id));
    const city=items.find(x=>x.slot==='shoes');
    GEAR_DATA.save({gear:{
      one:{slot:g.slot,name:'旧名',gearId:g.id},
      two:{slot:g.slot,name:g.name,gearId:g.id},
      three:{slot:city.slot,name:city.name}
    }});
    GEARLIB.render();
  });
  await page.fill('#glSearch','不存在');
  await click('#glMissing');
  assert.deepEqual(await page.locator('#glColumns section').evaluateAll(cols=>cols.map(c=>c.querySelectorAll('li').length)),[266,355,246]);
  await click('#gearCollection button');
  await click('#btnGlClear');
  await page.evaluate(()=>GEAR_DATA.clear());
  await visit('settings');
  const upload = async (json, message) => {
    const chooser = page.waitForEvent('filechooser');
    await click('#btnGearImport');
    await (await chooser).setFiles({
      name:'test.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(json))
    });
    await page.waitForFunction(msg => document.querySelector('#gearMsg').textContent.includes(msg), message);
  };
  await upload({gear:{data:{headGears:{nodes:[{name:'导入测试帽',headGearId:101,additionalGearPowers:[null,null]}]}}}},'新增 1 件');
  await upload({GearDB:{HaveGearHeadMap:{101:{RandomContext:12345,ExSkillArray:[1,2,3]}}}},'回填种子 1 件');
  await visit('gearlib');
  assert.match(await page.innerText('#glGrid'),/导入测试帽/);
  const imported=await page.evaluate(()=>Object.values(GEAR_DATA.load().gear)[0]);
  assert.equal(imported.seed,12345);
  assert.equal(imported.subSlots,2);
  assert.equal(imported.subs.length,3);

  await visit('library');
  await click('#btnAdd');
  await page.fill('#addSearch',await page.evaluate(()=>GEAR_INDEX.find(g=>g.slot==='头').id));
  await click('#addResults .pick');
  const selects=page.locator('#planRow select');
  assert.equal(await selects.count(),4);
  const chosen=['ComeBack',run,swim,run];
  for(const [i,value] of chosen.entries()){
    const sel=selects.nth(i);
    await sel.click();
    assert.ok(await sel.evaluate(s=>s.matches(':open')));
    assert.ok(await sel.evaluate(s=>[...s.options].every(o=>o.firstElementChild?.tagName==='IMG' &&
      o.firstElementChild.src.endsWith('/'+(o.value||'Unknown')+'.png'))));
    await sel.locator('option img').evaluateAll(imgs=>Promise.all(imgs.map(img=>img.decode())));
    await page.keyboard.press('Escape');
    await sel.selectOption(value);
    assert.ok((await sel.locator('selectedcontent img').getAttribute('src')).endsWith('/'+value+'.png'));
  }
  await click('#btnAddStep');
  assert.deepEqual(await selects.evaluateAll(items=>items.map(s=>s.value)),chosen);
  await click('#btnSave');
  await page.reload();
  assert.deepEqual(await page.evaluate(()=>GEARS[0].plan),{main:'ComeBack',subs:[run,swim,run]});
  await page.evaluate(() => {
    GEARS = [];
    DONE = [];
    saveStore();
    const gear = {};
    for (let i = 1; i <= 12; i++) {
      const name = (i%2 ? '测试' : '测试用特别长的装备名称换行后仍应对齐') + i;
      const slot = ['head','clothes','shoes'][i%3];
      gear[slot+':'+name] = {
        slot, name, brand: 'B17', seed: i * 1234567,
        main: 'HumanMove_Up', subs: ['Action_Up', null, null].slice(0,i%3 || 3)
      };
    }
    GEAR_DATA.save({ gear });
    localStorage.setItem('splat3_gear_plan', '## 备忘录\n第一行');
  });
  await page.reload();
  await visit('plan');
  const memo = page.locator('#memoEditor');
  await memo.press('Control+End');
  await memo.press('Enter');
  await page.keyboard.insertText('第二行\n第三行');
  const heading = page.locator('#memoView h2');
  assert.equal(await heading.innerText(), '备忘录');
  await memo.press('Control+Home');
  await heading.waitFor({state:'hidden'});
  await memo.press('ArrowDown');
  await heading.waitFor({state:'visible'});
  await memo.press('Control+End');
  await page.keyboard.insertText('\n- **测试**');
  assert.equal(await page.locator('#memoView b').isVisible(),false);
  await memo.press('ArrowUp');
  await page.locator('#memoView .md-li b').waitFor({state:'visible'});
  await memo.press('Control+a');
  await heading.waitFor({state:'hidden'});
  await page.keyboard.insertText('跨行替换');
  assert.equal(await memo.inputValue(),'跨行替换');
  await memo.press('Control+z');
  assert.match(await memo.inputValue(),/第三行\n- \*\*测试\*\*$/);
  await memo.press('Control+End');
  await memo.press('Shift+Home');
  await memo.press('Backspace');
  await memo.press('Backspace');
  await memo.press('Control+Home');
  await click('#view-plan .memo-head h2');
  await heading.waitFor({state:'visible'});
  await page.reload();
  await visit('plan');
  assert.equal(await memo.inputValue(), '## 备忘录\n第一行\n第二行\n第三行');

  const note = ('## ' + '中文长标题'.repeat(35) + '\n> 引用\n\n**粗体**\n').repeat(10);
  await memo.fill(note);
  await memo.press('Control+End');
  await page.waitForFunction(()=>{
    const editor=document.querySelector('#memoEditor'),view=document.querySelector('#memoView');
    return editor.scrollTop>0 && editor.scrollTop===view.scrollTop;
  });
  assert.ok(await page.evaluate(()=>{
    const view=document.querySelector('#memoView');
    return view.scrollHeight===document.querySelector('#memoEditor').scrollHeight &&
      [...view.querySelectorAll('.md-render')].every(el=>el.scrollHeight<=el.clientHeight);
  }));
  await memo.press('Control+Home');
  await click('#view-plan .memo-head h2');
  await memo.click({position:{x:1,y:14}});
  assert.equal(await memo.evaluate(el=>el.selectionStart),3);

  const bothOrders = await page.evaluate(() => {
    const target = ['SpecialIncrease_Up', 'MainInk_Save'];
    return [target, target.slice().reverse()].map(skills =>
      CALC.searchRoute(200, 'B17', skills, true, 0, [], false, []));
  });
  assert.equal(bothOrders[0].chunks, 1);
  assert.equal(bothOrders[0].steps[1].skill, 'MainInk_Save');
  assert.deepEqual(bothOrders[0], bothOrders[1]);

  await visit('calc-seed');
  await click('[data-smode=filter]');
  const checkFilterMode = async mode => {
    assert.equal(await page.locator('#flModes.seg button.on[aria-pressed="true"]').getAttribute('data-filter-mode'),mode);
    const gap = await page.locator('#flModes button').evaluateAll(([a,b])=>
      b.getBoundingClientRect().left-a.getBoundingClientRect().right);
    assert.equal(gap,0);
    assert.ok(await page.evaluate(()=>{
      const switches=[$('#flChunks'),$('#flExTodo'),$('#flExDone')];
      const controls=[$('#flCount'),$('#flGo'),$('#flReset')];
      return switches.every(s=>s.checked) && $('#flChunkSlot').value==='first' &&
        ['Advance','Drinks'].every((k,i)=>!$('#flLimit'+k).checked && $('#flMax'+k).disabled &&
          $('#flMax'+k).valueAsNumber===[3,2][i]) &&
        controls.every(el=>el.closest('.frow')===$('#flCount').closest('.frow')) &&
        switches.slice(1).every(s=>s.closest('.frow')===$('#flCount').closest('.frow'));
    }));
  };
  await checkFilterMode('target');
  await chooseRun('[data-fc=main]', 4);
  await click('#flGo');
  await checkSlotBadges();
  await addResult();
  assert.deepEqual(await lastPlan(), { main: run, subs: [run, run, run] });

  await click('[data-filter-mode=quick]');
  await checkFilterMode('quick');
  await click('#flGo');
  await checkSlotBadges();
  const costs = await page.locator('.fl-cost').evaluateAll(nodes => nodes.map(n => +n.textContent));
  assert.equal(costs.length, 10);
  assert.deepEqual(costs, [...costs].sort((a, b) => a - b));
  await addResult();
  const triple = (await lastPlan()).subs;
  assert.ok(triple[0] && triple.length === 3 && new Set(triple).size === 1);
  await checkPatterns(page);
  await checkFilterMode('quick');
  const twoMatching = async()=>{
    assert.deepEqual(await page.locator('#flPattern button').allTextContents(),['?','✓','✓','✓']);
    await click('[data-pattern="3"]');
    await click('[data-pattern="3"]');
    assert.deepEqual(await page.locator('#flPattern button').allTextContents(),['?','✓','✓','?']);
  };
  await twoMatching();
  assert.equal(await page.locator('#flSkills .on').count(), 14);
  assert.deepEqual(await page.locator('#csFilter .bar > .frow > label:first-child')
    .evaluateAll(labels => labels.slice(0,4).map(x => x.textContent)), ['目标组合','部位','小技能','饮料券']);
  await click('[data-flskill="HumanMove_Up"]');
  await click('#flReset');
  assert.equal(await page.locator('#flSkills .on').count(),14);
  await twoMatching();
  await page.locator('[data-flskill]').evaluateAll(chips => chips.forEach(c => {
    if(!['HumanMove_Up','SquidMove_Up'].includes(c.dataset.flskill))c.click();
  }));
  await click('#flGo');
  assert.equal(await page.locator('#flSkills .on').count(), 2);
  await click('[data-flskill="HumanMove_Up"]');
  await click('#flGo');
  await addResult();
  assert.deepEqual((await lastPlan()).subs, [swim, swim, '']);
  await checkSlotBadges();

  await click('[data-pattern="3"]');
  await click('[data-pattern="3"]');
  await click('[data-pattern="0"]');
  await click('#flGo');
  assert.equal(await page.locator('.fl-row').count(),0); // All synthetic gear has Run Speed as main.
  await click('[data-pattern="0"]');
  await click('#flGo');
  await addResult();
  const mixed=(await lastPlan()).subs;
  assert.equal(mixed.filter(x=>x===swim).length,2);
  assert.equal(mixed.filter(x=>x && x!==swim && x!=='*').length,1);
  await click('[data-use2]');
  await page.fill('#csSeed', '0x12345678');
  await visit('library');
  await visit('calc-seed');
  assert.equal(await page.inputValue('#csSeed'), '0x12345678');
  await click('[data-stab=plan]');
  await chooseRun('[data-plc="0"]', 3);
  await click('#plGo');
  await click('[data-route]');
  await click('#atGo');
  await page.reload();
  assert.deepEqual((await lastPlan()).subs, [run, run, run]);

  await page.evaluate(() => {
    const d = 'HumanMove_Up';
    GEARS = [
      { name: '甲', slot: '头', steps: [
        { t: 'drink', d, g: d }, { t: 'level', d, x: 2 },
        { t: 'drink', d: 'SquidMove_Up', g: d }, { t: 'drink', d, g: d, ok: 1 }
      ] },
      { name: '乙', slot: '身', steps: [{ t: 'drink', d, g: d }, { t: 'no_drink' }] },
      { name: '丙', slot: '脚', steps: [{ t: 'chunk' }, { t: 'level', d, x: 1 }] }
    ];
    rekey();
    localStorage.setItem('splat3_exp_per_match', '1500');
  });
  const totals = () => page.locator('.view.active .statscard')
    .evaluateAll(nodes => nodes.map(n => +n.innerText.match(/\d+/)[0]));
  await visit('library');
  await click('#btnLibLayout');
  await click('[data-libdrink="HumanMove_Up"]');
  // 走速饮料每局约 2250 EXP，头第一槽 1 局，第二槽预练 3 局，脚第一槽无需预练。
  assert.deepEqual(await totals(), [4, 1, 0]);
  await click('#libStats .statscard');
  assert.equal(await page.locator('#statsDetail .row').count(), 3);
  await click('#statsClose');
  await click('#libGrid .step input');
  // 头部剩余走速预练、游速升级和已完成的走速升级，不再符合走速筛选。
  assert.deepEqual(await totals(), [0, 1, 0]);
  await visit('todo');
  await click('[data-tab=act]');
  await click('[data-layout=columns]');
  await click('#todoDrinkFilter [data-drink="HumanMove_Up"]');
  assert.deepEqual(await totals(), [0, 1, 0]);
  await checkCheaperCombos(page);
  await checkFastest(page);
  await checkDrinkFilters(page);
  await checkMatchSlots(page);
  await checkExpansions(page);
  await checkTicketPlan(page);
  await checkTicketPicks(page);
  await page.evaluate(()=>{
    const a='MainInk_Save',b='SquidMove_Up',c='HumanMove_Up';
    GEARS=[
      {slot:'头',name:'甲',plan:{main:a,subs:[a,a,a]},steps:[]},
      {slot:'头',name:'乙',plan:{main:b,subs:[a,b,b]},steps:[]},
      {slot:'身',name:'丙',plan:{main:b,subs:[a,a,a]},steps:[]},
      {slot:'脚',name:'丁',plan:{main:b,subs:[a,a,'']},steps:[]},
      {slot:'身',name:'戊',plan:{main:b,subs:[a,b,c]},steps:[]}
    ];
    DONE=[{slot:'脚',name:'己',main:c,subs:[a,a]}];
    rekey();
  });
  for(const [view,button] of [['library','#btnLibSummary'],['done','#btnSummary']]){
    await visit(view);await click(button);
    const summary=await page.evaluate(()=>{
      const id=img=>img.src.split('/').pop().replace('.png','');
      const order=[...document.querySelectorAll('#skillFilter .chip-row:first-child [data-skill]')].slice(1).map(x=>x.dataset.skill);
      const icons=[...document.querySelectorAll('.sum-matrix .sum-skillcell img')].map(id);
      const rows=[...document.querySelectorAll('.sum-pairs tbody tr')].map(r=>{
        r.closest('details').open=true;
        const cell=r.cells[0];
        return [r.querySelector('.sum-gear').textContent,cell.querySelectorAll('.big').length,cell.querySelectorAll('.small').length,
          cell.scrollWidth<=cell.clientWidth,...[...cell.querySelectorAll('img')].map(id)];
      });
      return {order,icons,rows};
    });
    assert.equal(summary.order.length,14);
    assert.deepEqual(summary.icons,summary.order);
    const a='MainInk_Save',b='SquidMove_Up',c='HumanMove_Up';
    assert.deepEqual(summary.rows,[
      ['乙',1,3,true,b,b,b,a],['丙',1,3,true,b,a,a,a],
      ['己',1,3,true,c,a,a,'Unknown'],['丁',1,3,true,b,a,a,'Unknown'],['戊',1,3,true,b,a,b,c]
    ]);
    await click('#sumClose');
  }
  assert.deepEqual(errors, []);
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
  try {
    const page = await browser.newPage({ locale: 'zh-CN' });
    page.setDefaultTimeout(6000);
    await check(page);
    console.log('设置页导入、装备图鉴、技能图标、装备汇总、备忘录、种子筛选、饮料券选装及分部位局数检查通过');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
