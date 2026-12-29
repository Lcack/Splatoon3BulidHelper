// 合成三次连续喝同种饮料的路线，验证计分、切页、存档和优化前后抽取不变。
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
(async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'});
  try{
    const page=await browser.newPage({locale:'zh-CN',viewport:{width:1450,height:900}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('dialog',d=>d.accept());
    page.setDefaultTimeout(6500);
    page.setDefaultNavigationTimeout(30000);
    await page.route('**/personal/*',r=>r.abort());
    await page.goto(pathToFileURL(resolve(__dirname,'../index.html')).href);
    const click=s=>page.locator(s).first().click();
    const nav=v=>click('.nav[data-view="'+v+'"]');
    const set=async (key,val)=>{
      const input=page.locator('[data-weight="'+key+'"]');
      await input.fill(String(val));
      await input.blur();
    };
    const cost=()=>page.evaluate(()=>{
      const d='MainInk_Save';
      return CALC.searchRoute(31,'B17',[d,d,d],false,0,[d],false,[],{}).cost;
    });
    assert.equal(await cost(),8);
    // 同券两次但多推进三步，不能再排在无需推进的两种券路线前面。
    const compare=await page.evaluate(()=>{
      const C=CALC,subs=['OpInkEffect_Reduction','JumpTime_Save','SubEffect_Reduction'];
      return [[0x91b63e24,'B07'],[0x6e416475,'B00']].map(([seed,brand])=>
        C.searchRoute(seed,brand,subs,true,30,C.G.wheel,false,[],{}))
        .sort(C.compareRoutes).map(r=>[r.advance,r.drinks,r.drinkKinds,r.cost]);
    });
    assert.deepEqual(compare,[[0,2,2,9],[3,2,1,9.5]]);
    // 首槽自然抽取后替换与更新一次后直接装碎片，下一次抽取位置相同。
    const chunkRoutes=()=>page.evaluate(()=>{
      const C=CALC,seed=31,brand='B17',skill='OpInkEffect_Reduction',all=[];
      const best=C.searchRoute(seed,brand,[skill,skill],true,1,[],false,[],{},null,all);
      const bounded=C.searchRoute(seed,brand,[skill,skill],true,1,[],false,[],{best:{cost:8.5,advance:1}});
      const direct=C.searchRoute(seed,brand,[skill],true,0,[],false,[],{});
      return {
        direct:[direct.cost,direct.steps[0].t],
        routes:all.map(r=>[r.cost,r.advance,r.fragments,r.steps.map(s=>s.t)]),
        ends:all.map(r=>r.steps.reduce((s,st)=>st.t==='draw'?C.nextRoll(s,brand,st.drink).seed:s,r.seedAfter)),
        title:C.routeCostTitle(best),best:best.cost,bounded:bounded?.cost
      };
    });
    const chunks=await chunkRoutes();
    assert.deepEqual(chunks.direct,[7,'chunk']);
    assert.deepEqual(chunks.routes,[[8.25,0,10,['draw','chunk_replace','draw']],[9,1,10,['chunk','draw']]]);
    assert.equal(chunks.ends[0],chunks.ends[1]);
    assert.equal(chunks.bounded,8.25);
    assert.match(chunks.title,/首槽替换前自然抽取 1 × 0.25/);
    const otherCosts=await page.evaluate(()=>{
      const C=CALC,all=[],d='MainInk_Save';
      C.searchRoute(31,'B17',['OpInkEffect_Reduction'],true,0,[d],true,[],{},null,all);
      const drink=all.find(r=>r.steps[0].drink===d && r.steps[1]?.t==='chunk_replace');
      const later=C.searchRoute(31,'B17',['JumpTime_Save',d],'all',0,[],true,[],{});
      return [drink.cost,later.cost];
    });
    assert.deepEqual(otherCosts,[10,9]);
    await nav('settings');
    assert.equal(await page.locator('#chunkPenalty').count(),0);
    await set('first',4.5);await set('repeat',0.6);await set('draw',1.2);
    await set('replaceDraw',1.5);
    await page.reload();
    assert.equal(await cost(),9.3);
    assert.equal((await chunkRoutes()).best,9.2);
    await nav('settings');await click('#resetWeights');
    assert.equal(await cost(),8);
    assert.equal((await chunkRoutes()).best,8.25);
    // 枚举三个槽的所有饮料顺序，对照带权搜索（含免费推进和非整数权重）。
    await page.evaluate(()=>{
      const pool=CALC.G.wheel.slice(0,3), all=[null,...pool];
      for(const w of [RouteWeights.defaults,{advance:0,draw:0.5,first:0.3,extra:0.8,repeat:1.55,fragments:0}]){
        const expected=new Map();
        let seed=31;
        for(let n=0;n<4;n++){
          for(const x of all)for(const y of all)for(const z of all){
            let next=seed;
            const subs=[],used=new Set();
            let price=n*w.advance;
            for(const d of [x,y,z]){
              const roll=CALC.nextRoll(next,'B17',d);
              subs.push(roll.skill);next=roll.seed;
              price+=w.draw;
              if(d){price+=used.has(d)?w.repeat:used.size?w.extra:w.first;used.add(d);}
            }
            const key=subs.sort().join(',');
            expected.set(key,Math.min(expected.get(key)??Infinity,price));
          }
          seed=CALC.advance(seed);
        }
        for(const [key,c] of expected){
          const r=CALC.searchRoute(31,'B17',key.split(','),false,3,pool,false,[],{weights:w});
          if(!r||Math.abs(c-r.cost)>1e-8)throw Error('route '+key+' expected '+c+' got '+r?.cost);
        }
      }
    });
    await page.evaluate(()=>{
      const main='MainInk_Save',name='五分割帽',slot='head';
      GEARS=[];DONE=[];rekey();saveStore();
      GEAR_DATA.save({gear:{['head:'+name]:{name,slot,brand:'B17',main,subSlots:3,subs:[null,null,null],seed:31}}});
      localStorage.setItem('splat3_targets_v1',JSON.stringify([{name:'练习',items:[{slot,main,subs:[main,main,main]}]}]));
    });
    await nav('targets');
    await click('.route-limits summary');
    await click('label:has([data-cap=advance]) .sl');
    await page.fill('[data-limit=advance]','0');
    await click('[data-pool=none]');await click('[data-pool-id=MainInk_Save]');
    await click('label:has([data-cap=fragments]) .sl');
    await click('[data-action=solve]');
    const summary=()=>page.locator('[data-fold=results] [data-part=head] .result-xp').innerText();
    assert.equal(await summary(),'喝饮料 18 局 + 不喝饮料 0 局');
    const split=async()=>{
      await click('[data-ticket-open]');
      await page.fill('#ticketBudget','3');
      assert.equal(await page.locator('[data-option]').count(),3);
      await click('#ticketApply');
    };
    await split();
    assert.equal(await summary(),'喝饮料 3 局 + 不喝饮料 21 局');
    await click('[data-fold=items]>summary');
    await nav('home');await page.reload();await nav('targets');
    assert.equal(await summary(),'喝饮料 3 局 + 不喝饮料 21 局');
    assert.equal(await page.locator('[data-fold=items][open]').count(),0);
    await click('[data-ticket-undo]');
    assert.equal(await summary(),'喝饮料 18 局 + 不喝饮料 0 局');
    await split();await click('[data-import]');
    await click('[data-fold=items]>summary');
    assert.equal(await page.locator('.target-row .gear-status').innerText(),'待完成');
    const steps=()=>page.evaluate(()=>GEARS[0].steps);
    const before=await steps();
    assert.deepEqual(before.map(st=>st.t),['level','drink','level','drink','level','drink']);
    assert.ok(before.every(st=>st.t==='level'?!st.d:st.d==='MainInk_Save'));
    assert.match(await page.innerText('.target-panel>summary'),/头 1 · 身 0 · 脚 0/);
    await page.evaluate(()=>{
      const db=GEAR_DATA.load();
      db.gear['head:露营帽']={...db.gear['head:五分割帽'],name:'露营帽'};
      GEAR_DATA.save(db);
    });
    await click('[data-action=solve]');
    assert.match(await page.innerText('.target-result summary'),/露营帽/);
    await click('[data-done]');await click('[data-action=solve]');
    assert.equal(await page.locator('.target-result').count(),0);
    await nav('library');
    const checkDrink=async()=>{
      const steps=page.locator('.view.active label.step').filter({hasText:/喝\s*饮料\s*→/});
      assert.equal(await steps.count(),3);
      assert.ok(await steps.evaluateAll(els=>els.every(el=>el.querySelectorAll('img[src*="MainInk_Save"]').length===2)));
    };
    await checkDrink();
    await click('#btnLibLayout');await click('[data-libdrink=MainInk_Save]');
    await click('#libStats .statscard');
    assert.match(await page.innerText('#statsDetail'),/3 局 \+ 不喝饮料 21 局/);
    assert.match(await page.innerText('#statsDetail'),/升级 1 = 1 局/);
    await click('#statsDetail [data-ticket-open]');
    const option=page.locator('.ticket-option').first();
    const mode=option.getByRole('switch');
    const bold=async side=>option.locator(side).evaluate(el=>Number(getComputedStyle(el).fontWeight));
    assert.ok(await mode.isChecked());
    assert.ok(await bold('.ticket-with')>await bold('.ticket-without'));
    await mode.click();
    assert.ok(!await mode.isChecked());
    assert.ok(await bold('.ticket-without')>await bold('.ticket-with'));
    await mode.click();await click('#ticketApply');
    assert.deepEqual((await steps()).filter(s=>s.t==='drink'),before.filter(s=>s.t==='drink'));
    assert.ok((await steps()).every(s=>s.d==='MainInk_Save'));
    await click('#libStats .statscard');await click('#statsDetail [data-ticket-undo]');
    assert.deepEqual(await steps(),before);
    assert.equal(await page.evaluate(()=>GEAR_DATA.load().gear['head:五分割帽'].seed),31);
    await nav('todo');
    await click('[data-tab=drink]');await checkDrink();
    await click('[data-tab=act]');await checkDrink();
    assert.deepEqual(errors,[]);
    console.log('权重与枚举对照、求解分列、折叠存档、预练拆分、批量导入和撤销通过');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
