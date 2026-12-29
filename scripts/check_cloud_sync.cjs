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
    return send(versions.slice().reverse().map(v=>({sha:v.commit,commit:{message:v.message,committer:{date:v.save.savedAt}}})));
  }
  if(url.pathname.startsWith(api+'/git/blobs/')){
    assert.ok(url.pathname.endsWith(latest.sha));
    return send({sha:latest.sha,encoding:'base64',content:latest.content});
  }
  assert.equal(url.pathname,api+'/contents/splat3-helper.json');
  if(method==='GET'){
    reads++;
    const ref=url.searchParams.get('ref');
    const v=ref?versions.find(r=>r.commit===ref):latest;
    if(!v && fault==='empty')return send({message:'Git Repository is empty.'},409);
    if(!v)return send({},404);
    return send({sha:fault==='changed'&&!ref?sha(999):v.sha,type:'file',size:v.size,encoding:v.size>1048576?'none':'base64',
      content:fault==='corrupt'&&!ref?'e30=':v.size>1048576?'':v.content});
  }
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
  return send({content:{sha:version.sha}},latest?200:201);
}
async function device(browser,local,width){
  const page=await browser.newPage({locale:'zh-CN',viewport:{width,height:1000},hasTouch:width<1000});
  page.setDefaultTimeout(7500);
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
    await c.click('#cloudRemember');await c.tokenNote('已保存');
    for(const client of [b,c]){
      await client.memo('旧版');
      await client.sync();await client.load('download');
      assert.equal(await client.memo(),first);
      assert.deepEqual(await client.page.evaluate(()=>[GEARS[0].steps[0].seedProgress,GEAR_DATA.load().seedHistory.length]),[1,1]);
      await client.check();await client.status('一致');
    }
    await c.memo('平板新进度');await c.sync();await c.status('已上传');
    assert.match(versions[1].message,/\[来源:(Windows|Mac|Linux) · Chrome · 线上网页\]/);
    await a.memo('本地未同步');await a.sync();await a.status('两端都有修改');
    await a.click('#cloudCancel');assert.equal(await a.memo(),'本地未同步');
    await b.sync();await b.load('download');assert.equal(await b.memo(),'平板新进度');
    await a.sync();await a.choice('overwrite');await a.choice('upload');await a.status('已上传');
    assert.equal(versions.length,3);
    await a.click('#cloudHistory');
    const historyEntry=await a.page.locator('[data-choice="'+versions[0].commit+'"]').innerText();
    assert.match(historyEntry,/提交: .+ · (Windows|Mac|Linux) · Chrome · 本地网页/);
    await a.choice(versions[0].commit);
    fault='changed';await a.choice('restore');await a.status('浏览历史期间云端已更新');
    assert.equal(await a.memo(),'本地未同步');
    fault='corrupt';
    await a.click('#cloudHistory');await a.choice(versions[0].commit);await a.load('restore');
    fault='';
    assert.equal(await a.memo(),first);assert.equal(versions.length,3);
    await a.click('#cloudUndo');await a.load('undo');assert.equal(await a.memo(),'本地未同步');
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
    assert.deepEqual(errors,[]);
    console.log('本地文件、HTTPS 双端、空仓库、权限、版本冲突、历史恢复、撤销、种子记录、大文件、令牌隔离检查通过');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
