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
    assert.equal(await cost(),5.5);
    await nav('settings');
    assert.equal(await page.locator('#chunkPenalty').count(),0);
    await set('first',4.5);await set('repeat',0.6);await set('draw',1.2);
    await page.reload();
    assert.equal(await cost(),9.3);
    await nav('settings');await click('#resetWeights');
    assert.equal(await cost(),5.5);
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
    await nav('library');
    await click('#btnLibLayout');await click('[data-libdrink=MainInk_Save]');
    await click('#libStats .statscard');
    assert.match(await page.innerText('#statsDetail'),/3 局 \+ 不喝饮料 21 局/);
    await click('#statsDetail [data-ticket-open]');await click('#ticketApply');
    assert.deepEqual((await steps()).filter(s=>s.t==='drink'),before.filter(s=>s.t==='drink'));
    assert.ok((await steps()).every(s=>s.d==='MainInk_Save'));
    await click('#libStats .statscard');await click('#statsDetail [data-ticket-undo]');
    assert.deepEqual(await steps(),before);
    assert.equal(await page.evaluate(()=>GEAR_DATA.load().gear['head:五分割帽'].seed),31);
    assert.deepEqual(errors,[]);
    console.log('权重与枚举对照、求解分列、折叠存档、预练拆分、批量导入和撤销通过');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
