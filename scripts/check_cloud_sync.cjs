// 离线模拟 GitHub API。三个浏览器上下文各自持有独立的站点存储。
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const root=resolve(__dirname,'..');
const versions=[],errors=[],pat='github_pat_mock_test_only';
const project='example/private-save',api='/repos/'+project;
let fault='',reads=0;
const sha=n=>n.toString(16).padStart(40,'0');
async function github(route,url){
  const req=route.request(),method=req.method();
  const send=(json,status=200)=>route.fulfill({json,status,headers:{'Access-Control-Allow-Origin':'*'}});
  const latest=versions.at(-1);
  assert.equal(req.headers().authorization,'Bearer '+pat);
  if(url.pathname===api){
    if(fault==='auth')return send({},401);
    return send({full_name:project,id:1,private:fault!=='public',default_branch:'main'});
  }
  if(url.pathname===api+'/commits'){
    assert.equal(url.searchParams.get('path'),'splat3-helper.json');
    const offset=(Number(url.searchParams.get('page'))-1)*10;
    return send(versions.slice().reverse().slice(offset,offset+10).map(v=>({sha:v.commit,commit:{message:v.message,committer:{date:v.save.savedAt}}})));
  }
  if(url.pathname.startsWith(api+'/git/blobs/')){
    const v=versions.find(r=>url.pathname.endsWith(r.sha));assert.ok(v);
    return send({sha:v.sha,encoding:'base64',content:fault==='corrupt'&&v===latest?'e30=':v.content});
  }
  if(method==='GET'){
    assert.ok([api+'/contents',api+'/contents/splat3-helper.json'].includes(url.pathname));
    reads++;
    const ref=url.searchParams.get('ref'), historical=ref && ref!=='main';
    const v=historical?versions.find(r=>r.commit===ref):latest;
    if(!v && fault==='empty')return send({message:'Git Repository is empty.'},409);
    if(!v)return send({},404);
    const meta={name:'splat3-helper.json',type:'file',size:v.size,sha:v.sha};
    if(fault==='changed'&&!historical)meta.sha=sha(999);
    if(fault==='badsha')meta.sha='';
    if(fault==='large')meta.size=11534336;
    if(fault==='directory')meta.type='dir';
    if(fault==='missingType')delete meta.type;
    return send(url.pathname===api+'/contents'?[meta]:meta);
  }
  assert.equal(url.pathname,api+'/contents/splat3-helper.json');
  assert.equal(method,'PUT');
  const payload=req.postDataJSON();
  assert.equal(payload.sha,latest?.sha);
  if(fault==='race')return send({},409);
  const content=payload.content,bytes=Buffer.from(content,'base64');
  const save=JSON.parse(bytes.toString('utf8'));
  assert.ok(!JSON.stringify(save).includes(pat));
  assert.ok(!('splat3_seedkey' in save.data));
  assert.ok(!('splat3_theme' in save.data));
  const version={sha:sha(versions.length+10),commit:sha(versions.length+200),save,content,size:bytes.length,message:payload.message};
  versions.push(version);
  return send({content:{sha:version.sha},commit:{sha:version.commit}},latest?200:201);
}
async function device(browser,local,width,automatic=false){
  const page=await browser.newPage({locale:'zh-CN',viewport:{width,height:1000},hasTouch:width<1000});
  page.setDefaultTimeout(7500);
  if(automatic)await page.clock.install();
  else await page.addInitScript(()=>localStorage.setItem('gbh.cloud.auto','0'));
  page.on('pageerror',err=>errors.push(err.message));
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.hostname==='api.github.com')return github(route,url);
    if(url.pathname.includes('/personal/'))return route.abort();
    if(url.protocol==='file:')return route.continue();
    if(url.hostname==='planner.test' && /^\/(index\.html|data\/[\w.-]+\.(js|css))$/.test(url.pathname))
      return route.fulfill({path:resolve(root,url.pathname.slice(1))});
    return route.abort();
  });
  await page.goto(local?pathToFileURL(resolve(root,'index.html')).href:'https://planner.test/index.html');
  const click=s=>page.locator(s).first().click();
  const settings=async(enter=true)=>{
    if(await page.isVisible('#navToggle'))await click('#navToggle');
    await click('.nav[data-view=settings]');
    if(!await page.inputValue('#cloudRepo'))await page.fill('#cloudRepo','git@github.com:'+project+'.git');
    if(enter)await page.fill('#cloudToken',pat);
  };
  const status=async text=>{
    try{await page.waitForFunction(s=>document.querySelector('#cloudStatus').textContent.includes(s),text);}
    catch(e){throw Error('expected '+text+', got '+await page.innerText('#cloudStatus'));}
  };
  const choice=key=>click('[data-choice="'+key+'"]');
  const tokenNote=text=>page.waitForFunction(t=>document.querySelector('#cloudTokenNote').textContent.includes(t),text);
  const load=async key=>{
    const remembered=await page.isChecked('#cloudRemember');
    await Promise.all([page.waitForEvent('load'),choice(key)]);
    assert.equal(await page.inputValue('#cloudToken'),'');
    await settings(!remembered);
    if(remembered)await tokenNote('已载入');
  };
  const memo=value=>page.evaluate(v=>v===undefined?localStorage.getItem(PLAN_KEY):localStorage.setItem(PLAN_KEY,v),value);
  await settings();
  assert.ok(await page.evaluate(()=>$('#cloudSync').scrollWidth<=$('#cloudSync').clientWidth));
  return {page,click,settings,status,choice,load,memo,tokenNote,sync:()=>click('#cloudSyncNow'),check:()=>click('#cloudCheck')};
}
async function checkAuto(browser){
  versions.length=0;
  const a=await device(browser,true,1280,true),p=a.page;
  assert.equal(await p.isChecked('#cloudAuto'),true);
  assert.equal(await p.inputValue('#cloudMinutes'),'1');
  await a.click('#cloudRemember');await a.tokenNote('已保存');
  await p.evaluate(()=>{saveStore();saveProgressValue(PLAN_KEY,'首次');});
  await p.clock.fastForward(61000);
  assert.equal(versions.length,0);
  await a.sync();await a.choice('upload');await a.status('已上传');
  await p.evaluate(()=>{saveProgressValue(PLAN_KEY,'一');saveProgressValue(PLAN_KEY,'二');});
  await p.clock.fastForward(2300);
  await p.waitForFunction(()=>document.querySelector('#cloudSummary').textContent.includes('备忘录 1 字'));
  assert.equal(versions.length,2);
  assert.equal(versions[1].save.data.splat3_gear_plan,'二');
  await p.clock.fastForward(60500);await a.status('自动检查');
  assert.equal(versions.length,2);
  const remote=value=>{
    const save=structuredClone(versions.at(-1).save);
    save.data.splat3_gear_plan=value;
    const bytes=Buffer.from(JSON.stringify(save));
    versions.push({sha:sha(66+versions.length),commit:sha(99+versions.length),save,content:bytes.toString('base64'),size:bytes.length});
  };
  remote('云端更新');
  await p.focus('#cloudMinutes');await p.clock.fastForward(60500);await a.status('编辑结束');
  assert.equal(await a.memo(),'二');
  await p.locator('#cloudMinutes').blur();
  const reloaded=p.waitForEvent('load');
  await p.clock.fastForward(60500);await reloaded;await a.tokenNote('已载入');
  assert.equal(await a.memo(),'云端更新');
  await p.locator('#cloudAuto').uncheck({force:true});
  await p.evaluate(()=>saveProgressValue(PLAN_KEY,'未同步'));
  await p.clock.fastForward(61000);assert.equal(versions.length,3);
  remote('另一端修改');
  await p.locator('#cloudAuto').check({force:true});
  await a.status('两端都有修改');
  assert.ok(await p.isVisible('#cloudAlert'));
  assert.equal(await a.memo(),'未同步');
  assert.equal(versions.length,4);
  console.log('自动同步首次确认、操作合并、分钟检查、编辑保护、下载、关闭与冲突暂停检查通过');
}
(async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'});
  try{
    const a=await device(browser,true,1440),b=await device(browser,false,1280),c=await device(browser,false,820);
    await a.page.evaluate(()=>{
      GEARS=[{name:'样本',slot:'头',plan:{subs:['MainInk_Save']},steps:[{t:'seed',x:2,seedProgress:1,ok:0}]}];
      DONE=[];rekey();saveStore();
      GEAR_DATA.save({gear:{'head:样本':{name:'样本',slot:'head',seed:31,subSlots:3}},seedHistory:[{kind:'apply',key:'head:样本',after:31}]});
      localStorage.setItem('splat3_seedkey','{"key":"private"}');
      localStorage.setItem('splat3_theme','light');
    });
    const first='电脑本地最新 🐙\n第二行';
    await a.memo(first);
    assert.ok(await a.page.evaluate(()=>getComputedStyle($('#cloudToken').closest('.sk-field'),'::after').content.includes('********')));
    fault='public';await a.sync();await a.status('仅允许');assert.equal(reads,0);
    fault='auth';await a.check();await a.status('已过期');await a.page.fill('#cloudToken',pat);
    fault='';await a.check();await a.status('还没有');assert.equal(versions.length,0);
    assert.equal(await a.page.isChecked('#cloudRemember'),false);
    await a.click('#cloudRemember');await a.tokenNote('已保存');
    fault='empty';await a.sync();await a.choice('upload');await a.status('已上传');assert.equal(versions.length,1);
    assert.match(versions[0].message,/\[来源:(Windows|Mac|Linux) · Chrome · 本地网页\]/);
    fault='';
    await a.page.reload();await a.settings(false);await a.tokenNote('已载入');
    assert.equal(await a.page.isChecked('#cloudRemember'),true);
    assert.equal(await a.page.getAttribute('#cloudToken','type'),'password');
    assert.equal(await a.page.getAttribute('#cloudToken','placeholder'),'********');
    assert.equal(await a.page.getAttribute('#cloudEye','aria-pressed'),'false');
    assert.equal(await a.page.evaluate(async()=>{
      const db=await new Promise((ok,err)=>{
        const req=indexedDB.open('gbh-credentials');
        req.onsuccess=()=>ok(req.result);req.onerror=()=>err(req.error);
      });
      const record=await new Promise((ok,err)=>{
        const req=db.transaction('tokens').objectStore('tokens').getAll();
        req.onsuccess=()=>ok(req.result[0]);req.onerror=()=>err(req.error);
      });
      db.close();
      return record.key.extractable===false && record.ciphertext instanceof ArrayBuffer;
    }),true);
    await a.click('#cloudEye');assert.equal(await a.page.inputValue('#cloudToken'),pat);
    await a.click('.nav[data-view=home]');
    assert.equal(await a.page.getAttribute('#cloudToken','type'),'password');
    assert.equal(await a.page.inputValue('#cloudToken'),'');
    await a.settings(false);await a.sync();await a.status('一致');assert.equal(versions.length,1);
    for(const [f,message] of [['badsha','版本号'],['directory','是目录'],['large','11.00 MB'],['missingType','一致']]){
      fault=f;await a.check();await a.status(message);
    }
    fault='';
    await c.click('#cloudRemember');await c.tokenNote('已保存');
    for(const client of [b,c]){
      await client.memo('旧版');
      await client.sync();await client.load('download');
      assert.equal(await client.memo(),first);
      assert.deepEqual(await client.page.evaluate(()=>[GEARS[0].steps[0].seedProgress,GEAR_DATA.load().seedHistory.length]),[1,1]);
      await client.check();await client.status('一致');
    }
    await c.click('#cloudHistory');await c.choice('copy');await c.choice('back');
    await c.click('#cloudCancel');
    await c.memo('平板新进度');await c.sync();await c.status('已上传');
    assert.match(versions[1].message,/\[来源:(Windows|Mac|Linux) · Chrome · 线上网页\]/);
    await a.memo('本地未同步');await a.sync();await a.status('两端都有修改');
    await a.click('#cloudCancel');assert.equal(await a.memo(),'本地未同步');
    await b.sync();await b.load('download');assert.equal(await b.memo(),'平板新进度');
    await b.click('#cloudHistory');
    await b.page.waitForSelector('[data-choice="'+versions[0].commit+'"] .cloud-copy-tag');
    assert.equal(await b.page.locator('[data-choice="copy"]').count(),0);
    await b.click('#cloudCancel');
    // 把同内容的旧版挤到第二页，模拟浏览器第一次核对早期提交。
    for(let i=0;i<9;i++)versions.push({...versions[1],commit:sha(500+i)});
    await b.click('#cloudHistory');await b.choice('next');
    await b.page.waitForSelector('[data-choice="'+versions[0].commit+'"] .cloud-copy-tag');
    assert.equal(await b.page.locator('[data-choice="copy"]').count(),0);
    await b.click('#cloudCancel');versions.length=2;
    await a.sync();await a.choice('overwrite');await a.choice('upload');await a.status('已上传');
    assert.equal(versions.length,3);
    await a.click('#cloudHistory');
    const historyEntry=await a.page.locator('[data-choice="'+versions[0].commit+'"]').innerText();
    assert.match(historyEntry,/提交：.+ · (Windows|Mac|Linux) · Chrome · 本地网页/);
    await a.choice(versions[0].commit);
    fault='changed';await a.choice('restore');await a.status('浏览历史期间云端已更新');
    assert.equal(await a.memo(),'本地未同步');
    fault='corrupt';
    await a.click('#cloudHistory');await a.choice(versions[0].commit);await a.load('restore');
    fault='';
    assert.equal(await a.memo(),first);assert.equal(versions.length,3);
    assert.equal(await a.page.locator('#cloudUndo').count(),0);
    await a.click('#cloudHistory');
    const same='[data-choice="'+versions[2].commit+'"] .cloud-copy-tag';
    assert.equal(await a.page.locator(same).innerText(),'与本机副本同版本');
    assert.equal(await a.page.locator('[data-choice="copy"]').count(),0);
    await a.choice(versions[2].commit);await a.choice('back');
    await a.page.waitForSelector(same);
    await a.choice(versions[2].commit);await a.load('restore');assert.equal(await a.memo(),'本地未同步');
    await a.memo('大'.repeat(380000));fault='race';await a.sync();await a.status('版本有变化');
    assert.equal(versions.length,3);
    fault='corrupt';await b.sync();await b.status('不兼容');assert.equal(await b.memo(),'平板新进度');
    fault='';await b.sync();
    await b.page.waitForSelector('[data-choice="download"]');
    await b.memo('正在本机编辑');await b.choice('download');await b.status('本机数据已变更');
    assert.equal(await b.memo(),'正在本机编辑');await b.memo('平板新进度');
    await b.page.evaluate(()=>{
      const original=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){
        if(k==='gbh.cloud.undo')throw new DOMException('quota','QuotaExceededError');
        return original.call(this,k,v);
      };
    });
    await b.sync();await b.choice('download');await b.status('存储空间不足');
    assert.equal(await b.memo(),'平板新进度');
    await b.page.reload();await b.settings();
    fault='';await a.sync();await a.status('已上传');
    assert.ok(versions.at(-1).size>1048576);
    await b.sync();await b.load('download');assert.equal((await b.memo()).length,380000);
    await b.click('#cloudForget');await b.sync();await b.status('请粘贴');
    await b.click('#cloudHistory');await b.choice('copy');await b.load('undo');
    assert.equal(await b.memo(),'平板新进度');
    assert.equal(await a.page.evaluate(p=>[localStorage,sessionStorage].some(s=>JSON.stringify(s).includes(p))||
      JSON.stringify(collectAllData()).includes(p),pat),false);
    await a.click('#cloudRemember');await a.tokenNote('已删除');
    await a.check();await a.status('一致');
    await a.page.reload();await a.settings(false);await a.check();await a.status('请粘贴');
    await c.click('#cloudForget');await c.tokenNote('已删除');
    await c.page.reload();await c.settings(false);await c.check();await c.status('请粘贴');
    await c.click('#cloudRemember');await c.page.fill('#cloudToken',pat);await c.tokenNote('已保存');
    fault='auth';await c.check();await c.status('已过期');fault='';
    await c.page.reload();await c.settings(false);await c.check();await c.status('请粘贴');
    await checkAuto(browser);
    assert.deepEqual(errors,[]);
    console.log('本地文件、HTTPS 双端、空仓库、权限、版本冲突、历史恢复、撤销、种子记录、大文件、令牌隔离检查通过');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
